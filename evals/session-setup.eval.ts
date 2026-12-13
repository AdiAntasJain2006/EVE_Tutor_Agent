import { defineEval } from "eve/evals";

export default defineEval({
  description:
    "When given a scenario category, level, and language, calls pick_scenario and opens the role-play in character.",
  async test(t) {
    const turn = await t.send("job_interview, intermediate, English");
    t.succeeded();
    t.calledTool("pick_scenario", {
      input: { category: "job_interview", level: "intermediate" },
    });
    turn.messageIncludes(/.+/);
  },
});
