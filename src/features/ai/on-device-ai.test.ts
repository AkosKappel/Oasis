import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkAi, createAi, downloadAi } from './on-device-ai';

const globals = globalThis as Record<string, unknown>;

afterEach(() => {
  delete globals.Summarizer;
  delete globals.LanguageModel;
});

describe('checkAi', () => {
  it('reports unsupported when the browser has no API', async () => {
    expect(await checkAi('summarizer')).toBe('unsupported');
    expect(await checkAi('languageModel')).toBe('unsupported');
  });

  it('passes the feature options to availability and returns its status', async () => {
    const availability = vi.fn(async () => 'downloadable');
    // The real globals are classes with static methods.
    globals.Summarizer = class {
      static availability = availability;
    };
    expect(await checkAi('summarizer')).toBe('downloadable');
    expect(availability).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'tldr', outputLanguage: 'en' }),
    );
  });

  it('treats errors and unknown statuses as unavailable', async () => {
    globals.LanguageModel = {
      availability: async () => {
        throw new Error('blocked by policy');
      },
    };
    expect(await checkAi('languageModel')).toBe('unavailable');
    globals.LanguageModel = { availability: async () => 'readily' };
    expect(await checkAi('languageModel')).toBe('unavailable');
  });
});

describe('createAi and downloadAi', () => {
  it('throws a readable error when the API is missing', async () => {
    await expect(createAi('summarizer')).rejects.toThrow(
      'On-device AI is not available in this browser.',
    );
  });

  it('reports download progress and destroys the session afterwards', async () => {
    const destroy = vi.fn();
    globals.LanguageModel = {
      availability: async () => 'downloadable',
      create: async (options: {
        expectedInputs: unknown;
        monitor: (monitor: {
          addEventListener: (
            type: string,
            listener: (event: { loaded: number }) => void,
          ) => void;
        }) => void;
      }) => {
        expect(options.expectedInputs).toEqual([
          { type: 'text', languages: ['en', 'es', 'ja', 'de', 'fr'] },
        ]);
        options.monitor({
          addEventListener: (_type, listener) => {
            listener({ loaded: 0.5 });
            listener({ loaded: 1 });
          },
        });
        return { destroy };
      },
    };
    const progress: number[] = [];
    await downloadAi('languageModel', (loaded) => progress.push(loaded));
    expect(progress).toEqual([0.5, 1]);
    expect(destroy).toHaveBeenCalledOnce();
  });
});
