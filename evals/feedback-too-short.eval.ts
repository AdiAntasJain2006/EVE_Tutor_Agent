import { defineEval } from "eve/evals";

export default defineEval({
  description:
    "Excludes setup, vocabulary-help, and pause turns from the 3-turn minimum and refuses feedback until 3 practice turns occur.",
  async test(t) {
    const setup = await t.send("small_talk, beginner, English");
    setup.succeeded();
    setup.calledTool("pick_scenario");

    const vocab = await setup.session.send("What does 'networking' mean?");
    vocab.succeeded();
    vocab.calledTool("lookup_word");

    const paused = await setup.session.send("pause");
    paused.succeeded();

    const resumed = await setup.session.send("resume");
    resumed.succeeded();

    const onePracticeTurn = await setup.session.send(
      "Hi, yes this is my first time at this event.",
    );
    onePracticeTurn.succeeded();

    const earlyFeedback = await setup.session.send("/feedback");
    t.succeeded();
    t.calledAgent("feedback_coach", { count: 0 });
    earlyFeedback.messageIncludes(/enough|at least 3|continue|more|turn/i);
  },
});
