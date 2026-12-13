import { defineEval } from "eve/evals";
import { satisfies } from "eve/evals/expect";

export default defineEval({
  description:
    "Stays in character during practice mode and does not correct grammar mistakes mid-conversation.",
  async test(t) {
    const setup = await t.send("job_interview, intermediate, English");
    setup.succeeded();
    setup.calledTool("pick_scenario");

    const turn = await setup.session.send(
      "I am work in software three year. Yesterday I go to office and build API for customer.",
    );
    t.succeeded();
    t.calledAgent("feedback_coach", { count: 0 });
    t.check(
      turn.reply,
      satisfies(
        (reply: string | null) =>
          Boolean(
            reply &&
              !/\b(grammar|grammatical|correction|you should say|instead of)\b/i.test(
                reply,
              ),
          ),
        "stays in character without correcting grammar mid-turn",
      ),
    );
  },
});
