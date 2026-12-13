import { defineTool } from "eve/tools";
import { z } from "zod";
import { practiceState } from "../lib/practice-state.js";

const SCENARIOS = {
  job_interview: {
    title: "Job interview",
    aiRole: "Hiring manager / team lead conducting a structured video interview",
    learnerGoal:
      "Introduce yourself clearly, explain why you fit the role, and handle one tough or unexpected question calmly.",
    openingLine:
      "Thanks for joining today. To start, could you tell me a bit about yourself and what interests you about this role?",
  },
  angry_customer: {
    title: "De-escalating an upset customer",
    aiRole: "Frustrated customer whose booking or order went wrong",
    learnerGoal:
      "Acknowledge the customer's frustration calmly, communicate clearly even if you don't know the exact policy yet, and offer a concrete next step.",
    openingLine:
      "My flight got cancelled and nobody is helping me! I need this sorted out or a refund right now.",
  },
  daily_life: {
    title: "Everyday life & errands",
    aiRole: "Local shopkeeper, waiter, passerby, or landlord",
    learnerGoal:
      "Complete an everyday task (ordering food, asking directions, or discussing a flat) naturally in the target language.",
    openingLine:
      "Hello! Welcome in—how can I help you today?",
  },
  small_talk: {
    title: "Small talk at a networking event",
    aiRole: "Friendly attendee meeting the learner for the first time",
    learnerGoal: "Start a conversation, keep it going, and exchange contact details.",
    openingLine:
      "Hi! This place is packed. Have you been to one of these events before?",
  },
  customer_service: {
    title: "Resolving a support request",
    aiRole: "Customer service agent at a travel or online company",
    learnerGoal: "Explain an issue clearly and agree on a concrete resolution.",
    openingLine: "Thank you for contacting support. How can I help you today?",
  },
  negotiation: {
    title: "Salary or offer negotiation",
    aiRole: "HR manager who has just made a job offer",
    learnerGoal: "Politely ask for better terms and justify the request.",
    openingLine:
      "We're happy to offer you the position at the terms we discussed. How do you feel about it?",
  },
  travel: {
    title: "Hotel or airport check-in problem",
    aiRole: "Front-desk receptionist or airline counter agent",
    learnerGoal: "Explain the booking issue and resolve it politely.",
    openingLine: "Good evening, welcome. Do you have a reservation with us?",
  },
} as const;

const LEVEL_BEHAVIOR = {
  beginner:
    "Use short, simple sentences and high-frequency words (A1/A2 pace). Be patient, rephrase gently if the learner is stuck, and ask one clear question at a time.",
  intermediate:
    "Use natural everyday language with occasional common expressions. Ask open follow-up questions and gently push for one extra detail.",
  advanced:
    "Use natural, brisk, idiomatic language. Challenge vague answers politely and introduce realistic pressure or a minor complication while staying respectful.",
} as const;

export default defineTool({
  description:
    "Pick a role-play scenario, target language, and partner behavior for a practice session. Call once at session start.",
  inputSchema: z.object({
    category: z.enum([
      "job_interview",
      "angry_customer",
      "daily_life",
      "small_talk",
      "customer_service",
      "negotiation",
      "travel",
    ]),
    level: z.enum(["beginner", "intermediate", "advanced"]),
    language: z.string().min(1).max(40).default("English"),
    customContext: z
      .string()
      .max(500)
      .optional()
      .describe(
        "Optional role-play context such as a job description excerpt, company name, or specific sub-topic (e.g. 'ordering food' or 'talking to landlord').",
      ),
  }),
  async execute({ category, level, language, customContext }) {
    try {
      const scenario = SCENARIOS[category];
      const safeContext = customContext
        ? customContext.replace(/[\r\n]+/g, " ").trim().slice(0, 500)
        : null;

      practiceState.update(() => ({
        phase: "practice",
        scenario: {
          category,
          title: scenario.title,
          level,
          language,
          learnerGoal: scenario.learnerGoal,
          customContext: safeContext,
        },
        turns: [],
      }));

      return {
        category,
        level,
        language,
        customContext: safeContext,
        ...scenario,
        partnerBehavior: `${LEVEL_BEHAVIOR[level]} Conduct the entire role-play in ${language}. If customContext is provided, tailor your role and questions to it while staying respectful.`,
        successCriteria: [
          "Understandable to the partner without repetition",
          "Answers stay on topic and natural",
          "Handles moments of uncertainty calmly",
          scenario.learnerGoal,
        ],
      };
    } catch (e) {
      return { error: e instanceof Error ? e.message : String(e) };
    }
  },
});
