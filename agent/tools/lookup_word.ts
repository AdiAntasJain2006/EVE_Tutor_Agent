import { defineTool } from "eve/tools";
import { once } from "eve/tools/approval";
import { z } from "zod";

type DictEntry = {
  meanings?: {
    partOfSpeech?: string;
    definitions?: { definition?: string; example?: string }[];
  }[];
};

const VALID_WORD = /^[a-zA-Z][a-zA-Z\s'-]{0,58}[a-zA-Z]?$/;

export default defineTool({
  description:
    "Look up an English word or short phrase and return its definition and an example. Use only when the learner asks what something means.",
  inputSchema: z.object({
    word: z.string().min(1).max(60),
  }),
  approval: once(),
  async execute({ word }) {
    try {
      const cleaned = word.trim();
      if (!VALID_WORD.test(cleaned)) {
        return { error: "Please provide a valid English word or short phrase." };
      }

      const res = await fetch(
        `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(cleaned)}`,
      );
      if (res.status === 404) return { error: `No entry found for "${cleaned}"` };
      if (!res.ok) return { error: `Dictionary service error (${res.status})` };

      const data = (await res.json()) as DictEntry[];
      const meaning = data[0]?.meanings?.[0];
      const def = meaning?.definitions?.[0];
      if (!def?.definition) return { error: `No definition found for "${cleaned}"` };

      return {
        word: cleaned,
        partOfSpeech: meaning?.partOfSpeech ?? null,
        definition: def.definition,
        example: def.example ?? null,
      };
    } catch (e) {
      return { error: e instanceof Error ? e.message : String(e) };
    }
  },
});
