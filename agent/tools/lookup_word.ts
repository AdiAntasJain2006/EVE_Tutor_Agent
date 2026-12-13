import { defineTool } from "eve/tools";
import { z } from "zod";

type DictEntry = {
  meanings?: {
    partOfSpeech?: string;
    definitions?: { definition?: string; example?: string }[];
  }[];
};

export default defineTool({
  description:
    "Look up an English word or short phrase and return its definition and an example. Use only when the learner asks what something means.",
  inputSchema: z.object({
    word: z.string().min(1).max(60),
  }),
  async execute({ word }) {
    try {
      const res = await fetch(
        `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word.trim())}`,
      );
      if (res.status === 404) return { error: `No entry found for "${word}"` };
      if (!res.ok) return { error: `Dictionary service error (${res.status})` };

      const data = (await res.json()) as DictEntry[];
      const meaning = data[0]?.meanings?.[0];
      const def = meaning?.definitions?.[0];
      if (!def?.definition) return { error: `No definition found for "${word}"` };

      return {
        word,
        partOfSpeech: meaning?.partOfSpeech ?? null,
        definition: def.definition,
        example: def.example ?? null,
      };
    } catch (e) {
      return { error: e instanceof Error ? e.message : String(e) };
    }
  },
});
