import { groq } from "@ai-sdk/groq";
import { defineAgent } from "eve";

// Uses Groq free tier directly via GROQ_API_KEY in .env (no credit card required).
export default defineAgent({
  model: groq("openai/gpt-oss-120b"),
  modelContextWindowTokens: 128_000,
});
