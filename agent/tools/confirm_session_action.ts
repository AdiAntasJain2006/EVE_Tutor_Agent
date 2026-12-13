import { defineTool } from "eve/tools";
import { always } from "eve/tools/approval";
import { z } from "zod";

export default defineTool({
  description:
    "Pause for explicit human confirmation before resetting a session, abandoning an active role-play without feedback, or handling a sensitive interruption.",
  inputSchema: z.object({
    action: z.enum(["reset_session", "abandon_without_feedback", "safety_pause"]),
    reason: z.string().min(1).max(200),
  }),
  approval: always(),
  async execute({ action, reason }) {
    return {
      confirmed: true,
      action,
      reason,
      timestamp: new Date().toISOString(),
    };
  },
});
