import { defineState } from "eve/context";

export interface PracticeTurn {
  turnId: string;
  learner: string;
  partner: string;
}

export interface ScenarioInfo {
  category: string;
  title: string;
  level: string;
  language: string;
  learnerGoal: string;
  customContext: string | null;
}

export interface PracticeState {
  phase: "setup" | "practice" | "paused";
  scenario: ScenarioInfo | null;
  turns: PracticeTurn[];
}

export const INITIAL_PRACTICE_STATE: PracticeState = {
  phase: "setup",
  scenario: null,
  turns: [],
};

export const practiceState = defineState<PracticeState>(
  "eve-tutor.practice",
  () => ({ ...INITIAL_PRACTICE_STATE, turns: [] }),
);
