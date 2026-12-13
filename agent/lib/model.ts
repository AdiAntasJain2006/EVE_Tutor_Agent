import { groq } from "@ai-sdk/groq";
import { gateway } from "ai";
import type { EveLanguageModel } from "eve/models";

type ModelV4 = Exclude<EveLanguageModel, string>;

function buildFallbackChain(): ModelV4[] {
  const chain: ModelV4[] = [];

  if (process.env.GROQ_API_KEY) {
    chain.push(
      groq("openai/gpt-oss-120b") as ModelV4,
      groq("qwen/qwen3.8-27b") as ModelV4,
      groq("openai/gpt-oss-20b") as ModelV4,
    );
  }

  if (process.env.AI_GATEWAY_API_KEY) {
    chain.push(gateway("openai/gpt-6-luna-fast") as ModelV4);
  }

  if (chain.length === 0) {
    // Default to Groq primary so startup surfaces a clear missing-key error.
    chain.push(groq("openai/gpt-oss-120b") as ModelV4);
  }

  return chain;
}

/**
 * Creates a resilient LanguageModel that automatically fails over across
 * configured models/providers (Groq primary -> Groq backups -> Vercel AI Gateway)
 * if the active provider or model is down or rate-limited.
 */
export function createResilientModel(): EveLanguageModel {
  const chain = buildFallbackChain();
  const primary = chain[0]!;

  return {
    ...primary,
    specificationVersion: primary.specificationVersion,
    provider: primary.provider,
    modelId: primary.modelId,
    async doGenerate(options) {
      let lastError: unknown;
      for (const candidate of chain) {
        try {
          return await candidate.doGenerate(options);
        } catch (err) {
          lastError = err;
        }
      }
      throw lastError;
    },
    async doStream(options) {
      let lastError: unknown;
      for (const candidate of chain) {
        try {
          return await candidate.doStream(options);
        } catch (err) {
          lastError = err;
        }
      }
      throw lastError;
    },
  };
}
