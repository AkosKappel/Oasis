/**
 * Chrome's built-in AI (Summarizer and Prompt APIs). The model runs on the
 * device, so page text never leaves the browser. Only the calls Oasis uses are
 * typed here, instead of adding a types package for the whole API surface.
 */
export type AiFeature = 'summarizer' | 'languageModel';

/** `unsupported` means the browser has no such API; the rest come from `availability()`. */
export type AiStatus =
  'unsupported' | 'unavailable' | 'downloadable' | 'downloading' | 'available';

interface AiDownloadMonitor {
  addEventListener(
    type: 'downloadprogress',
    listener: (event: { loaded: number }) => void,
  ): void;
}

interface AiCreateOptions {
  signal?: AbortSignal;
  monitor?: (monitor: AiDownloadMonitor) => void;
}

export interface AiSession {
  destroy(): void;
}

interface AiApi {
  availability(options: object): Promise<string>;
  create(options: object): Promise<AiSession>;
}

// Gemini Nano reads en, es, ja, de and fr. Summaries default to English output; suggestions only return names from Oasis.
const featureOptions: Record<AiFeature, object> = {
  summarizer: {
    type: 'tldr',
    format: 'plain-text',
    length: 'short',
    expectedInputLanguages: ['en'],
    outputLanguage: 'en',
  },
  languageModel: {
    expectedInputs: [
      { type: 'text', languages: ['en', 'es', 'ja', 'de', 'fr'] },
    ],
    expectedOutputs: [{ type: 'text', languages: ['en'] }],
  },
};

const globalNames: Record<AiFeature, string> = {
  summarizer: 'Summarizer',
  languageModel: 'LanguageModel',
};

function api(feature: AiFeature): AiApi | undefined {
  const value = (globalThis as Record<string, unknown>)[globalNames[feature]];
  // The real globals are classes, so check for the static method on any object.
  return value && 'availability' in Object(value)
    ? (value as AiApi)
    : undefined;
}

const statuses: readonly string[] = [
  'unavailable',
  'downloadable',
  'downloading',
  'available',
];

export async function checkAi(feature: AiFeature): Promise<AiStatus> {
  const target = api(feature);
  if (!target) return 'unsupported';
  try {
    const status = await target.availability(featureOptions[feature]);
    return statuses.includes(status) ? (status as AiStatus) : 'unavailable';
  } catch {
    return 'unavailable';
  }
}

/**
 * Creates a session; when the model is missing this starts its download, so
 * call it from a user action. `options` override the feature defaults.
 */
export async function createAi<T extends AiSession = AiSession>(
  feature: AiFeature,
  {
    onProgress,
    signal,
    options,
  }: {
    onProgress?: (loaded: number) => void;
    signal?: AbortSignal;
    options?: object;
  } = {},
): Promise<T> {
  const target = api(feature);
  if (!target)
    throw new Error('On-device AI is not available in this browser.');
  const runtime: AiCreateOptions = {
    signal,
    monitor: (monitor) =>
      monitor.addEventListener('downloadprogress', (event) =>
        onProgress?.(event.loaded),
      ),
  };
  return target.create({
    ...featureOptions[feature],
    ...options,
    ...runtime,
  }) as Promise<T>;
}

/** Downloads the model for a feature and releases the session it needed for that. */
export async function downloadAi(
  feature: AiFeature,
  onProgress: (loaded: number) => void,
) {
  (await createAi(feature, { onProgress })).destroy();
}
