import { defineAgent } from "eve";
import { createResilientModel } from "./lib/model.js";

// Resilient model chain: Groq primary -> Groq backups -> Vercel AI Gateway (if configured).
export default defineAgent({
  model: createResilientModel(),
  modelContextWindowTokens: 128_000,
});
