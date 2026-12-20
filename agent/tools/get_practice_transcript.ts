import { defineTool } from "eve/tools";
import { z } from "zod";
import { practiceState } from "../lib/practice-state.js";

const MIN_PRACTICE_TURNS = 3;

export default defineTool({
  description:
    "Return the recorded practice turn count, scenario metadata, and preserved learner/partner transcript for feedback eligibility.",
  inputSchema: z.object({}),
  async execute() {
    try {
      const state = practiceState.get();
      return {
        phase: state.phase,
        practiceTurnCount: state.turns.length,
        minimumRequired: MIN_PRACTICE_TURNS,
        readyForFeedback: state.turns.length >= MIN_PRACTICE_TURNS,
        scenario: state.scenario,
        turns: state.turns.map(({ learner, partner }) => ({ learner, partner })),
      };
    } catch (e) {
      return { error: e instanceof Error ? e.message : String(e) };
    }
  },
});
