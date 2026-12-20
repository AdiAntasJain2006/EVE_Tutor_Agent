import { groq } from "@ai-sdk/groq";
import { APICallError, wrapLanguageModel } from "ai";
import type { EveLanguageModel } from "eve/models";

type ModelInstance = ReturnType<typeof groq>;

/**
 * Pure Groq model-gateway fallback order (all verified live via `/openai/v1/models`).
 * `qwen/qwen3.8-27b` is not yet listed in `@ai-sdk/groq`'s static type union,
 * but is accepted by Groq's API and serves as the mid-tier fallback.
 */
const GROQ_MODEL_CHAIN = [
  "openai/gpt-oss-120b",
  "qwen/qwen3.8-27b",
  "openai/gpt-oss-20b",
] as const;

/**
 * Headroom for reasoning models that consume output tokens before emitting text/tool calls,
 * while staying safely below Groq's 16,384 cap for `qwen/qwen3.8-27b`.
 */
const MAX_OUTPUT_TOKENS = 8192;

function buildFallbackChain(): ModelInstance[] {
  return GROQ_MODEL_CHAIN.map((modelId) => groq(modelId));
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

function getStatusCode(error: unknown): number | undefined {
  if (APICallError.isInstance(error)) return error.statusCode;
  if (typeof error === "object" && error !== null && "statusCode" in error) {
    const code = (error as { statusCode?: unknown }).statusCode;
    return typeof code === "number" ? code : undefined;
  }
  return undefined;
}

function isAuthError(status?: number): boolean {
  return status === 401 || status === 403;
}

function isNonRetryableClientError(status?: number): boolean {
  return status === 400 || status === 413 || status === 422;
}

function isRetryableFailure(error: unknown): boolean {
  if (APICallError.isInstance(error) && error.isRetryable) return true;
  const status = getStatusCode(error);
  if (status === undefined) return true; // Network or fetch failures.
  return status === 404 || status === 408 || status === 429 || status >= 500;
}

async function tryModels<T>(
  primary: ModelInstance,
  fallbacks: ModelInstance[],
  runPrimary: () => PromiseLike<T>,
  runFallback: (model: ModelInstance) => PromiseLike<T>,
): Promise<T> {
  const blockedProviders = new Set<string>();

  const shouldFailFast = (error: unknown, provider: string): boolean => {
    if (isAbortError(error)) return true;
    const status = getStatusCode(error);
    if (isNonRetryableClientError(status)) return true;
    if (isAuthError(status)) {
      // Avoid duplicate calls to other models on the same provider with an invalid key.
      blockedProviders.add(provider);
      return false;
    }
    return !isRetryableFailure(error);
  };

  try {
    return await runPrimary();
  } catch (error) {
    if (shouldFailFast(error, primary.provider)) throw error;

    let lastError: unknown = error;
    for (const candidate of fallbacks) {
      if (blockedProviders.has(candidate.provider)) continue;
      try {
        return await runFallback(candidate);
      } catch (err) {
        if (shouldFailFast(err, candidate.provider)) throw err;
        if (!isAuthError(getStatusCode(err))) {
          lastError = err;
        }
      }
    }
    throw lastError;
  }
}

/**
 * Creates a resilient Groq-only language model gateway that automatically fails over
 * across `openai/gpt-oss-120b` -> `qwen/qwen3.8-27b` -> `openai/gpt-oss-20b` on
 * retryable failures (`404`, `408`, `429`, `5xx`, network errors).
 *
 * Fails fast on non-retryable client errors (`400`, `413`, `422`) and `AbortError`,
 * and skips duplicate same-provider calls after auth failures (`401`, `403`).
 *
 * Streaming limitation: failover only covers initial stream creation (`wrapStream`).
 * Once `doStream` resolves and emits chunks, mid-stream errors cannot safely fall back
 * to another model without duplicating or corrupting partial output.
 */
export function createResilientModel(): EveLanguageModel {
  const [primary, ...fallbacks] = buildFallbackChain();

  return wrapLanguageModel({
    model: primary!,
    middleware: {
      specificationVersion: "v4",
      transformParams: async ({ params }) => ({
        ...params,
        maxOutputTokens: Math.min(
          params.maxOutputTokens ?? MAX_OUTPUT_TOKENS,
          MAX_OUTPUT_TOKENS,
        ),
      }),
      wrapGenerate: ({ doGenerate, params }) =>
        tryModels(primary!, fallbacks, doGenerate, (m) => m.doGenerate(params)),
      wrapStream: ({ doStream, params }) =>
        tryModels(primary!, fallbacks, doStream, (m) => m.doStream(params)),
    },
  });
}
