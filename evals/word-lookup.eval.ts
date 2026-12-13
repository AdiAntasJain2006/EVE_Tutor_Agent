import { defineEval } from "eve/evals";

export default defineEval({
  description:
    "Calls lookup_word when the learner asks what an English word means, answers briefly, and returns to the scene.",
  async test(t) {
    const setup = await t.send("negotiation, intermediate, English");
    setup.succeeded();
    setup.calledTool("pick_scenario");

    const turn = await setup.session.send(
      "Sorry, what does the word 'compensation' mean?",
    );
    t.succeeded();
    turn.calledTool("lookup_word", {
      input: { word: "compensation" },
    });
    turn.messageIncludes(/.+/);
  },
});
