import { createAi, type AiSession } from './on-device-ai';

/** Languages Chrome's built-in model reads and writes. */
export const SUMMARY_LANGUAGES = ['en', 'es', 'ja', 'de', 'fr'] as const;
export type SummaryLanguage = (typeof SUMMARY_LANGUAGES)[number];

/**
 * Characters sent to the model. Gemini Nano has a small context, so long
 * pages are summarized from their beginning; a bigger budget is retried
 * smaller on QuotaExceededError. Upgrade path: summarize chunks, then the
 * chunk summaries.
 */
export const SUMMARY_INPUT_LIMIT = 12_000;
const SMALLEST_INPUT = 1_500;

interface Summarizer extends AiSession {
  summarizeStreaming(
    text: string,
    options?: { context?: string; signal?: AbortSignal },
  ): ReadableStream<string>;
}

/**
 * The summary language for a page's `lang` attribute: its own language when
 * supported, English when the page does not say, and undefined when the page
 * is in a language the model cannot handle.
 */
export function summaryLanguage(lang?: string): SummaryLanguage | undefined {
  const code = lang?.trim().toLowerCase().split(/[-_]/)[0];
  if (!code) return 'en';
  return SUMMARY_LANGUAGES.find((item) => item === code);
}

/** Cuts text to the budget at a paragraph or sentence end when one is near. */
export function trimForSummary(text: string, limit = SUMMARY_INPUT_LIMIT) {
  const clean = text.trim();
  if (clean.length <= limit) return clean;
  const cut = clean.slice(0, limit);
  const end = Math.max(cut.lastIndexOf('\n'), cut.lastIndexOf('. '));
  return end > limit * 0.8 ? cut.slice(0, end + 1).trim() : cut.trim();
}

/** Streams a short plain-text summary of page text, calling `onText` with the text so far. */
export async function summarizePage({
  text,
  title,
  language,
  signal,
  onText,
}: {
  text: string;
  title: string;
  language: SummaryLanguage;
  signal?: AbortSignal;
  onText: (summary: string) => void;
}): Promise<string> {
  const summarizer = await createAi<Summarizer>('summarizer', {
    signal,
    options: {
      sharedContext: 'Pages a person saves as bookmarks to read or use later.',
      expectedInputLanguages: [...SUMMARY_LANGUAGES],
      outputLanguage: language,
    },
  });
  try {
    for (let limit = SUMMARY_INPUT_LIMIT; ; limit = Math.floor(limit / 2)) {
      try {
        return await readSummary(
          summarizer.summarizeStreaming(trimForSummary(text, limit), {
            context: `The page is titled "${title}".`,
            signal,
          }),
          onText,
        );
      } catch (cause) {
        const tooLong =
          (cause as { name?: string } | undefined)?.name ===
          'QuotaExceededError';
        if (!tooLong || limit / 2 < SMALLEST_INPUT) throw cause;
      }
    }
  } finally {
    summarizer.destroy();
  }
}

async function readSummary(
  stream: ReadableStream<string>,
  onText: (summary: string) => void,
) {
  const reader = stream.getReader();
  let summary = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return summary.trim();
    // Chrome streams each new piece, not the whole text so far.
    summary += value;
    onText(summary);
  }
}
