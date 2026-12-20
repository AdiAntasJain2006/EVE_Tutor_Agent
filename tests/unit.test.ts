import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { describe, it } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

// Node's native TS stripping does not rewrite `.js` specifiers to `.ts`.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (
      specifier.endsWith(".js") &&
      (specifier.startsWith("./") || specifier.startsWith("../")) &&
      context.parentURL?.startsWith("file:")
    ) {
      const tsUrl = new URL(specifier.slice(0, -3) + ".ts", context.parentURL);
      if (existsSync(fileURLToPath(tsUrl))) {
        return { url: pathToFileURL(fileURLToPath(tsUrl)).href, shortCircuit: true };
      }
    }
    return nextResolve(specifier, context);
  },
});

const { isControlTurn } = await import("../agent/hooks/track-practice.ts");
const { computeSessionScore } = await import(
  "../agent/subagents/feedback_coach/tools/score_session.ts"
);
const { default: lookupWord } = await import("../agent/tools/lookup_word.ts");

describe("score_session", () => {
  it("computes weighted percentage, band, and remediate mode with weight-based tie-breaking", () => {
    const result = computeSessionScore({
      goalAchievement: 3,
      clarity: 3,
      relevance: 4,
      vocabulary: 4,
      grammar: 4,
      engagement: 4,
    });

    assert.equal(result.overallPercent, 71);
    assert.equal(result.band, "Good");
    assert.equal(result.drillMode, "remediate");
    assert.deepEqual(result.weakestDimensions, ["goalAchievement", "clarity"]);
    assert.deepEqual(result.polishDimensions, []);
    assert.deepEqual(result.drillFocus, ["goalAchievement", "clarity"]);
  });

  it("uses polish mode when all scores are >= 4 and some are 4", () => {
    const result = computeSessionScore({
      goalAchievement: 5,
      clarity: 4,
      relevance: 5,
      vocabulary: 4,
      grammar: 5,
      engagement: 5,
    });

    assert.equal(result.overallPercent, 93);
    assert.equal(result.band, "Excellent");
    assert.equal(result.drillMode, "polish");
    assert.deepEqual(result.weakestDimensions, []);
    assert.deepEqual(result.polishDimensions, ["clarity", "vocabulary"]);
    assert.deepEqual(result.drillFocus, ["clarity", "vocabulary"]);
  });

  it("uses stretch mode when all scores are 5", () => {
    const result = computeSessionScore({
      goalAchievement: 5,
      clarity: 5,
      relevance: 5,
      vocabulary: 5,
      grammar: 5,
      engagement: 5,
    });

    assert.equal(result.overallPercent, 100);
    assert.equal(result.band, "Excellent");
    assert.equal(result.drillMode, "stretch");
    assert.deepEqual(result.weakestDimensions, []);
    assert.deepEqual(result.polishDimensions, []);
    assert.deepEqual(result.drillFocus, ["goalAchievement", "engagement"]);
  });
});

describe("isControlTurn", () => {
  it("matches bare commands and sentence-phrased feedback or end-session requests", () => {
    for (const msg of [
      "pause",
      "resume",
      "continue",
      "/feedback",
      "feedback please",
      "Can I get feedback?",
      "could I have some feedback now",
      "Please give me my feedback",
      "I want feedback",
      "ready for feedback",
      "end session",
      "please end the session now",
    ]) {
      assert.equal(isControlTurn(msg), true, `expected control turn: "${msg}"`);
    }
  });

  it("does not match normal practice sentences that mention feedback", () => {
    for (const msg of [
      "My manager gave me good feedback yesterday.",
      "Customers leave feedback on our travel app.",
      "I handle customer complaints and pause briefly to listen.",
    ]) {
      assert.equal(isControlTurn(msg), false, `expected practice turn: "${msg}"`);
    }
  });
});

describe("lookup_word", () => {
  it("returns unsupportedLanguage for non-English requests without fetching", async () => {
    const result = await lookupWord.execute(
      { word: "Rechnung", language: "German" },
      {} as never,
    );
    assert.equal("unsupportedLanguage" in result && result.unsupportedLanguage, true);
  });

  it("returns a friendly error when dictionary fetch times out", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () => {
      const err = new Error("The operation timed out.");
      err.name = "TimeoutError";
      throw err;
    };

    try {
      const result = await lookupWord.execute(
        { word: "resilient", language: "English" },
        {} as never,
      );
      assert.deepEqual(result, {
        error: 'Dictionary lookup timed out for "resilient".',
      });
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
