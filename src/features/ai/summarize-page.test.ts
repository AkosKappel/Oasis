import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  SUMMARY_INPUT_LIMIT,
  summarizePage,
  summaryLanguage,
  trimForSummary,
} from './summarize-page';

const globals = globalThis as Record<string, unknown>;

afterEach(() => {
  delete globals.Summarizer;
});

function streamOf(...pieces: string[]) {
  return new ReadableStream<string>({
    start(controller) {
      for (const piece of pieces) controller.enqueue(piece);
      controller.close();
    },
  });
}

describe('summaryLanguage', () => {
  it('uses the page language when the model supports it', () => {
    expect(summaryLanguage('de-AT')).toBe('de');
    expect(summaryLanguage(' FR ')).toBe('fr');
    expect(summaryLanguage('ja_JP')).toBe('ja');
  });

  it('falls back to English when the page does not say', () => {
    expect(summaryLanguage(undefined)).toBe('en');
    expect(summaryLanguage('')).toBe('en');
  });

  it('rejects languages the model cannot handle', () => {
    expect(summaryLanguage('sk')).toBeUndefined();
    expect(summaryLanguage('hu-HU')).toBeUndefined();
  });
});

describe('trimForSummary', () => {
  it('keeps short text whole', () => {
    expect(trimForSummary('  A short page.  ')).toBe('A short page.');
  });

  it('cuts long text at a sentence end near the limit', () => {
    const sentence = 'Plants turn light into sugar. ';
    const text = sentence.repeat(1000);
    const trimmed = trimForSummary(text);
    expect(trimmed.length).toBeLessThanOrEqual(SUMMARY_INPUT_LIMIT);
    expect(trimmed.length).toBeGreaterThan(SUMMARY_INPUT_LIMIT * 0.8);
    expect(trimmed.endsWith('sugar.')).toBe(true);
  });

  it('cuts at the limit when no sentence end is near', () => {
    expect(trimForSummary('x'.repeat(20), 10)).toBe('x'.repeat(10));
  });
});

describe('summarizePage', () => {
  it('streams the summary, passes language and title, and releases the session', async () => {
    const destroy = vi.fn();
    const create = vi.fn(async () => ({
      destroy,
      summarizeStreaming: (_text: string, options: { context: string }) => {
        expect(options.context).toContain('Plant notes');
        return streamOf('Plants make ', 'sugar from light.');
      },
    }));
    globals.Summarizer = { availability: async () => 'available', create };
    const seen: string[] = [];
    const summary = await summarizePage({
      text: 'Leaves turn light into sugar.',
      title: 'Plant notes',
      language: 'de',
      onText: (value) => seen.push(value),
    });
    expect(summary).toBe('Plants make sugar from light.');
    expect(seen).toEqual(['Plants make ', 'Plants make sugar from light.']);
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'tldr',
        outputLanguage: 'de',
        expectedInputLanguages: ['en', 'es', 'ja', 'de', 'fr'],
      }),
    );
    expect(destroy).toHaveBeenCalledOnce();
  });

  it('retries with less text when the input is too long', async () => {
    const lengths: number[] = [];
    globals.Summarizer = {
      availability: async () => 'available',
      create: async () => ({
        destroy() {},
        summarizeStreaming: (text: string) => {
          lengths.push(text.length);
          if (lengths.length === 1)
            throw new DOMException('Too long', 'QuotaExceededError');
          return streamOf('Short summary.');
        },
      }),
    };
    const summary = await summarizePage({
      text: 'word '.repeat(5000),
      title: 'Long page',
      language: 'en',
      onText: () => {},
    });
    expect(summary).toBe('Short summary.');
    expect(lengths[1]).toBeLessThan(lengths[0]!);
  });

  it('passes other errors on and still releases the session', async () => {
    const destroy = vi.fn();
    globals.Summarizer = {
      availability: async () => 'available',
      create: async () => ({
        destroy,
        summarizeStreaming: () => {
          throw new DOMException('Stopped', 'AbortError');
        },
      }),
    };
    await expect(
      summarizePage({
        text: 'Some text.',
        title: 'Page',
        language: 'en',
        onText: () => {},
      }),
    ).rejects.toThrow('Stopped');
    expect(destroy).toHaveBeenCalledOnce();
  });
});
