import { groq } from "@ai-sdk/groq";
import { defineAgent } from "eve";

export default defineAgent({
  description:
    "Analyze a completed conversation practice transcript and produce honest, kind, evidence-based feedback using score_session.",
  model: groq("openai/gpt-oss-120b"),
  modelContextWindowTokens: 128_000,
});
