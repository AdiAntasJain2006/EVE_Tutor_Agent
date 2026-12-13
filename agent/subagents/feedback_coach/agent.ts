import { defineAgent } from "eve";
import { createResilientModel } from "../../lib/model.js";

export default defineAgent({
  description:
    "Analyze a completed conversation practice transcript and produce honest, kind, evidence-based feedback using score_session.",
  model: createResilientModel(),
  modelContextWindowTokens: 128_000,
});
