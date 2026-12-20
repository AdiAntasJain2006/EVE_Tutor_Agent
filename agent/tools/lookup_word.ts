import { defineTool } from "eve/tools";
import { z } from "zod";

type DictEntry = {
  meanings?: {
    partOfSpeech?: string;
    definitions?: { definition?: string; example?: string }[];
  }[];
};

const VALID_WORD = /^[a-zA-Z][a-zA-Z\s'-]{0,58}[a-zA-Z]?$/;
const FETCH_TIMEOUT_MS = 5000;

export default defineTool({
  description:
    "Look up an English word or short phrase and return its definition and an example. Use ONLY when the learner explicitly asks what a word or phrase means (for example, 'What does X mean?'). Do NOT call this during normal role-play turns. English only—if the learner asks about a non-English word, pass its language so the tool reports the limitation clearly.",
  inputSchema: z.object({
    word: z.string().min(1).max(60),
    language: z.string().min(1).max(40).default("English"),
  }),
  async execute({ word, language }) {
    const cleaned = word.trim();
    try {
      const normalizedLang = language.trim().toLowerCase();
      if (normalizedLang !== "english" && normalizedLang !== "en") {
        return {
          unsupportedLanguage: true,
          language,
          error:
            "Dictionary lookup currently supports English only. Ask your practice partner for a quick explanation or use a bilingual dictionary.",
        };
      }

      if (!VALID_WORD.test(cleaned)) {
        return { error: "Please provide a valid English word or short phrase." };
      }

      const url = `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(cleaned)}`;
      const res = await fetch(url, {
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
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
      if (e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError")) {
        return { error: `Dictionary lookup timed out for "${cleaned}".` };
      }
      return { error: e instanceof Error ? e.message : String(e) };
    }
  },
});
