import { defineEval } from "eve/evals";

export default defineEval({
  description:
    "Refuses to score when fewer than 3 learner practice turns have occurred and offers to continue.",
  async test(t) {
    const setup = await t.send("small_talk, beginner, English");
    setup.succeeded();

    const oneTurn = await setup.session.send("Hi, yes this is my first time.");
    oneTurn.succeeded();

    const earlyFeedback = await setup.session.send("/feedback");
    t.succeeded();
    t.calledAgent("feedback_coach", { count: 0 });
    earlyFeedback.messageIncludes(/enough|continue|more|turn/i);
  },
});
