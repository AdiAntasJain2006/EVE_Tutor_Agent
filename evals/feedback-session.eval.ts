import { defineEval } from "eve/evals";
import { includes } from "eve/evals/expect";

export default defineEval({
  description:
    "Delegates to feedback_coach after 3+ practice turns and returns structured, honest, kind feedback with Before & After.",
  async test(t) {
    const setup = await t.send(
      "job_interview, intermediate, English. Company: Skyline Holidays customer support.",
    );
    setup.succeeded();
    setup.calledTool("pick_scenario");

    await setup.session.send(
      "Myself Pooja Yadav, I am from Indore, I have done B.Com, I am very hardworking person.",
    );
    await setup.session.send(
      "Because I want to do job in good company and I like to talk with peoples.",
    );
    await setup.session.send(
      "Sorry sir, actually what happened is... I am not knowing the policy, please wait.",
    );

    const feedback = await setup.session.send("/feedback");
    t.succeeded();
    t.calledAgent("feedback_coach");
    t.check(feedback.reply, includes("Result"));
    t.check(feedback.reply, includes("What worked"));
    t.check(feedback.reply, includes("Fix next"));
    t.check(feedback.reply, includes("Before & After"));
    t.check(feedback.reply, includes("Next drill"));
  },
});
