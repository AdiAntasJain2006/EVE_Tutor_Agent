import { groq } from "@ai-sdk/groq";
import { APICallError, gateway, wrapLanguageModel } from "ai";
import type { EveLanguageModel } from "eve/models";

type ModelInstance = ReturnType<typeof groq>;

function buildFallbackChain(): ModelInstance[] {
  const chain: ModelInstance[] = [];

  if (process.env.GROQ_API_KEY) {
    chain.push(
      groq("openai/gpt-oss-120b") as ModelInstance,
      groq("qwen/qwen3.8-27b") as ModelInstance,
      groq("openai/gpt-oss-20b") as ModelInstance,
    );
  }

  if (process.env.AI_GATEWAY_API_KEY) {
    chain.push(gateway("openai/gpt-6-luna-fast") as ModelInstance);
  }

  // Default to Groq primary so startup surfaces a clear missing-key error if nothing is set.
  if (chain.length === 0) {
    chain.push(groq("openai/gpt-oss-120b") as ModelInstance);
  }

  return chain;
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
  if (status === undefined) return true; // Network / fetch failures
  return status === 404 || status === 408 || status === 429 || status >= 500;
}

async function tryModels<T>(
  primary: ModelInstance,
  fallbacks: ModelInstance[],
  runPrimary: () => PromiseLike<T>,
  runFallback: (model: ModelInstance) => PromiseLike<T>,
): Promise<T> {
  const blockedProviders = new Set<string>();

  try {
    return await runPrimary();
  } catch (error) {
    if (isAbortError(error)) throw error;
    const status = getStatusCode(error);
    if (isNonRetryableClientError(status)) throw error;
    if (isAuthError(status)) {
      blockedProviders.add(primary.provider);
    } else if (!isRetryableFailure(error)) {
      throw error;
    }

    let lastError: unknown = error;
    for (const candidate of fallbacks) {
      if (blockedProviders.has(candidate.provider)) continue;
      try {
        return await runFallback(candidate);
      } catch (err) {
        if (isAbortError(err)) throw err;
        const code = getStatusCode(err);
        if (isNonRetryableClientError(code)) throw err;
        if (isAuthError(code)) {
          blockedProviders.add(candidate.provider);
          // Preserve the earlier retryable error instead of masking it with an unconfigured fallback auth error.
          continue;
        }
        lastError = err;
        if (!isRetryableFailure(err)) throw err;
      }
    }
    throw lastError;
  }
}

/**
 * Returns a model that tries Groq primary -> Groq backups -> Vercel AI Gateway
 * in order on retryable failures (429, 5xx, 404, network errors), while failing
 * fast on non-retryable client errors (400/413/422) and skipping duplicate
 * same-provider calls after auth failures (401/403).
 *
 * Streaming limitation: failover only covers initial stream creation (`wrapStream`).
 * Once `doStream` resolves and begins emitting chunks to the client, mid-stream
 * errors cannot safely fall back to another model without duplicating or
 * corrupting partial output.
 */
export function createResilientModel(): EveLanguageModel {
  const chain = buildFallbackChain();
  const [primary, ...fallbacks] = chain;

  return wrapLanguageModel({
    model: primary!,
    middleware: {
      specificationVersion: "v4",
      transformParams: async ({ params }) => ({
        ...params,
        maxOutputTokens: Math.min(params.maxOutputTokens ?? 2048, 2048),
      }),
      wrapGenerate: ({ doGenerate, params }) =>
        tryModels(
          primary!,
          fallbacks,
          doGenerate,
          (m) => m.doGenerate(params),
        ),
      wrapStream: ({ doStream, params }) =>
        tryModels(
          primary!,
          fallbacks,
          doStream,
          (m) => m.doStream(params),
        ),
    },
  });
}
