import { groq } from "@ai-sdk/groq";
import { gateway } from "ai";
import type { EveLanguageModel } from "eve/models";

type ModelInstance = Exclude<EveLanguageModel, string>;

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

  // Fallback to Groq primary so startup surfaces a clear missing-key error if nothing is set.
  if (chain.length === 0) {
    chain.push(groq("openai/gpt-oss-120b") as ModelInstance);
  }

  return chain;
}

async function tryModels<T>(
  chain: ModelInstance[],
  run: (model: ModelInstance) => PromiseLike<T>,
): Promise<T> {
  let lastError: unknown;
  for (const model of chain) {
    try {
      return await run(model);
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}

/**
 * Returns a model that tries Groq primary -> Groq backups -> Vercel AI Gateway
 * in order, shifting automatically if a model or provider is unavailable.
 */
export function createResilientModel(): EveLanguageModel {
  const chain = buildFallbackChain();
  const primary = chain[0]!;

  return {
    ...primary,
    doGenerate: (options) => tryModels(chain, (m) => m.doGenerate(options)),
    doStream: (options) => tryModels(chain, (m) => m.doStream(options)),
  };
}
