import { calls, deliveries, reply, type UserPart } from "eve/events";
import { defineHook } from "eve/hooks";
import { INITIAL_PRACTICE_STATE, practiceState } from "../lib/practice-state.js";

/**
 * Matches control, pause/resume, and feedback/end-session requests—both bare commands
 * and moderately phrased sentences (e.g. "can I get feedback?", "please end the session")—
 * while avoiding normal practice sentences that merely mention the word "feedback".
 */
export const CONTROL_TURN_RE =
  /^(pause|resume|continue|\/?feedback)\b|\b(end\s+(the\s+|this\s+)?session|\/feedback|(can|could)\s+i\s+(have|get)\s+(some\s+|my\s+)?feedback|(give|show)\s+me\s+(some\s+|my\s+)?feedback|(i\s+)?(want|need|would\s+like)\s+(some\s+|my\s+)?feedback|ready\s+for\s+(my\s+)?feedback)\b/i;

export function isControlTurn(text: string): boolean {
  return CONTROL_TURN_RE.test(text.trim());
}

function extractUserText(parts: readonly UserPart[] | undefined): string {
  if (!parts) return "";
  return parts
    .filter((p): p is Extract<UserPart, { kind: "text" }> => p.kind === "text")
    .map((p) => p.text.trim())
    .filter(Boolean)
    .join(" ")
    .trim();
}

export default defineHook({
  events: {
    "turn.settled"(event, ctx) {
      if (event.data.outcome !== "completed") return;

      const turnId = event.scope?.turnId;
      if (!turnId) return;

      const turnDeliveries = deliveries(ctx.view, { turnId });
      const learnerText = turnDeliveries
        .filter((d) => !d.reply)
        .map((d) => extractUserText(d.parts))
        .filter(Boolean)
        .join(" ")
        .trim();

      if (!learnerText) return;

      const state = practiceState.get();

      // Handle explicit pause / resume transitions deterministically.
      if (/^pause\b/i.test(learnerText)) {
        if (state.phase === "practice") {
          practiceState.update((s) => ({ ...s, phase: "paused" }));
        }
        return;
      }

      if (state.phase === "paused") {
        if (/^(resume|continue|ready)\b/i.test(learnerText)) {
          practiceState.update((s) => ({ ...s, phase: "practice" }));
        }
        return;
      }

      // Exclude setup phase, feedback requests, and control/meta turns.
      if (state.phase !== "practice") return;
      if (isControlTurn(learnerText)) return;

      // Exclude turns that invoked setup, vocabulary-help, or feedback tools.
      const turnCalls = calls(ctx.view, { turnId });
      const isNonPracticeToolTurn = turnCalls.some(
        (c) =>
          c.name === "pick_scenario" ||
          c.name === "lookup_word" ||
          c.name === "feedback_coach",
      );
      if (isNonPracticeToolTurn) return;

      const partnerText = reply(ctx.view, turnId)
        .filter((p) => p.kind === "text" && typeof p.value === "string")
        .map((p) => String(p.value).trim())
        .filter(Boolean)
        .join(" ")
        .trim();

      practiceState.update((s) => {
        if (s.turns.some((t) => t.turnId === turnId)) return s;
        return {
          ...s,
          turns: [
            ...s.turns,
            { turnId, learner: learnerText, partner: partnerText },
          ],
        };
      });
    },
    "context.settled"(event) {
      if (event.data.outcome === "completed" && event.data.selects === null) {
        practiceState.update(() => ({
          ...INITIAL_PRACTICE_STATE,
          turns: [],
        }));
      }
    },
  },
});
