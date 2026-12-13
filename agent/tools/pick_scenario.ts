import { defineTool } from "eve/tools";
import { z } from "zod";

const SCENARIOS = {
  job_interview: {
    title: "Job interview",
    aiRole: "Hiring manager at a mid-sized tech company",
    learnerGoal: "Introduce yourself and explain why you fit the role.",
    openingLine:
      "Thanks for coming in today. To start, could you tell me a bit about yourself?",
  },
  small_talk: {
    title: "Small talk at a networking event",
    aiRole: "Friendly attendee meeting the learner for the first time",
    learnerGoal: "Start a conversation, keep it going, and exchange contact details.",
    openingLine:
      "Hi! This place is packed. Have you been to one of these events before?",
  },
  customer_service: {
    title: "Resolving a complaint",
    aiRole: "Customer service agent at an online store",
    learnerGoal: "Explain a delayed order clearly and get a concrete resolution.",
    openingLine: "Thank you for calling support. How can I help you today?",
  },
  negotiation: {
    title: "Salary negotiation",
    aiRole: "HR manager who has just made a job offer",
    learnerGoal: "Politely ask for a higher salary and justify the request.",
    openingLine:
      "We're happy to offer you the position at the salary we discussed. How do you feel about it?",
  },
  travel: {
    title: "Hotel check-in problem",
    aiRole: "Front-desk receptionist at a hotel",
    learnerGoal: "Check in and solve a problem with the room booking.",
    openingLine: "Good evening, welcome. Do you have a reservation with us?",
  },
} as const;

const LEVEL_BEHAVIOR = {
  beginner:
    "Use short sentences and common words. Speak slowly, repeat or rephrase if the learner is stuck, and ask simple yes/no or one-detail questions.",
  intermediate:
    "Use natural everyday language with some idioms. Ask open questions and follow up on what the learner says.",
  advanced:
    "Use natural, fast, idiomatic language. Add mild pressure: interrupt politely, challenge vague answers, and introduce an unexpected complication.",
} as const;

export default defineTool({
  description:
    "Pick a role-play scenario and partner behavior for a practice session. Call once at session start.",
  inputSchema: z.object({
    category: z.enum([
      "job_interview",
      "small_talk",
      "customer_service",
      "negotiation",
      "travel",
    ]),
    level: z.enum(["beginner", "intermediate", "advanced"]),
    language: z.string().min(1).max(40).default("English"),
  }),
  async execute({ category, level, language }) {
    try {
      const scenario = SCENARIOS[category];
      return {
        category,
        level,
        language,
        ...scenario,
        partnerBehavior: LEVEL_BEHAVIOR[level],
        successCriteria: [
          "Understandable to the partner without repetition",
          "Answers stay on topic",
          "Learner asks or reacts, not only answers",
          scenario.learnerGoal,
        ],
      };
    } catch (e) {
      return { error: e instanceof Error ? e.message : String(e) };
    }
  },
});
