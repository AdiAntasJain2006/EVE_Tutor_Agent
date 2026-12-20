import { defineAgent } from "eve";
import { createResilientModel } from "./lib/model.js";

/**
 * Root role-play agent backed by a pure Groq resilient model gateway.
 */
export default defineAgent({
  model: createResilientModel(),
  modelContextWindowTokens: 128_000,
});
