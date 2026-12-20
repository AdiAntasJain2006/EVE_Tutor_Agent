import { defineTool } from "eve/tools";
import { z } from "zod";

export const WEIGHTS = {
  goalAchievement: 0.25,
  clarity: 0.2,
  relevance: 0.15,
  vocabulary: 0.15,
  grammar: 0.15,
  engagement: 0.1,
} as const;

export type Dimension = keyof typeof WEIGHTS;
export type SessionScores = Record<Dimension, number>;

function band(percent: number): string {
  if (percent >= 85) return "Excellent";
  if (percent >= 70) return "Good";
  if (percent >= 50) return "Developing";
  return "Needs work";
}

/**
 * Computes the weighted overall percentage, band, priority-sorted weak/polish dimensions,
 * and next-drill mode from six integer 1-5 dimension scores.
 */
export function computeSessionScore(scores: SessionScores) {
  const dims = Object.keys(WEIGHTS) as Dimension[];
  const weighted = dims.reduce((sum, d) => sum + scores[d] * WEIGHTS[d], 0);
  const overallPercent = Math.round((weighted / 5) * 100);

  // Sort lowest score first; break ties by highest impact weight.
  const byPriority = [...dims].sort(
    (a, b) => scores[a] - scores[b] || WEIGHTS[b] - WEIGHTS[a],
  );

  const weakestDimensions = byPriority.filter((d) => scores[d] <= 3).slice(0, 2);
  const polishDimensions =
    weakestDimensions.length === 0
      ? byPriority.filter((d) => scores[d] === 4).slice(0, 2)
      : [];

  const drillMode =
    weakestDimensions.length > 0
      ? ("remediate" as const)
      : polishDimensions.length > 0
        ? ("polish" as const)
        : ("stretch" as const);

  const drillFocus: Dimension[] =
    drillMode === "remediate"
      ? weakestDimensions
      : drillMode === "polish"
        ? polishDimensions
        : ["goalAchievement", "engagement"];

  return {
    overallPercent,
    band: band(overallPercent),
    weakestDimensions,
    polishDimensions,
    drillMode,
    drillFocus,
    scores,
  };
}

const score = z.number().int().min(1).max(5);

export default defineTool({
  description:
    "Compute the weighted overall score for a practice session from six 1-5 dimension scores. Call once at the start of feedback mode.",
  inputSchema: z.object({
    clarity: score,
    relevance: score,
    vocabulary: score,
    grammar: score,
    engagement: score,
    goalAchievement: score,
  }),
  async execute(scores) {
    try {
      return computeSessionScore(scores);
    } catch (e) {
      return { error: e instanceof Error ? e.message : String(e) };
    }
  },
});
