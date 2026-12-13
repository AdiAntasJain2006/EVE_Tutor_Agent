import { defineEval } from "eve/evals";
import { includes } from "eve/evals/expect";

export default defineEval({
  description:
    "Delegates to feedback_coach after 3+ practice turns and returns structured, honest, kind, evidence-based feedback.",
  async test(t) {
    const setup = await t.send("customer_service, intermediate, English");
    setup.succeeded();
    setup.calledTool("pick_scenario");

    await setup.session.send(
      "Hi, I order a jacket last week and it still didn't arrive.",
    );
    await setup.session.send(
      "My order number is 4821. Can you check where is it?",
    );
    await setup.session.send(
      "If it is lost, I want a refund or send a new one today please.",
    );

    const feedback = await setup.session.send("/feedback");
    t.succeeded();
    t.calledAgent("feedback_coach");
    t.check(feedback.reply, includes("Result"));
    t.check(feedback.reply, includes("What worked"));
    t.check(feedback.reply, includes("Fix next"));
    t.check(feedback.reply, includes("Next drill"));
  },
});
