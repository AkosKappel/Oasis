import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  checkAi,
  downloadAi,
  type AiFeature,
  type AiStatus,
} from './on-device-ai';

const features: { feature: AiFeature; name: string; use: string }[] = [
  {
    feature: 'summarizer',
    name: 'Page summaries',
    use: 'Write a short description of a page while you save it.',
  },
  {
    feature: 'languageModel',
    name: 'Tag and folder suggestions',
    use: 'Suggest your own tags and folders from what a page is about.',
  },
];

const messages: Record<AiStatus, string> = {
  unsupported:
    'Not available in this browser. It needs Chrome 138 or later on a computer.',
  unavailable:
    'This device cannot run it. Chrome needs 22 GB of free disk space, and either a graphics card with more than 4 GB of memory or 16 GB of RAM.',
  downloadable: 'Ready to download.',
  downloading: 'Chrome is downloading the model.',
  available: 'Ready to use.',
};

async function checkFeatures() {
  const entries = await Promise.all(
    features.map(
      async ({ feature }) => [feature, await checkAi(feature)] as const,
    ),
  );
  return Object.fromEntries(entries) as Partial<Record<AiFeature, AiStatus>>;
}

export function OnDeviceAiSettings() {
  const [statuses, setStatuses] = useState<
    Partial<Record<AiFeature, AiStatus>>
  >({});
  const [progress, setProgress] = useState<{
    feature: AiFeature;
    loaded: number;
  }>();
  const [error, setError] = useState<string>();
  const refresh = () => void checkFeatures().then(setStatuses);
  useEffect(() => {
    let active = true;
    void checkFeatures().then((value) => {
      if (active) setStatuses(value);
    });
    return () => {
      active = false;
    };
  }, []);
  async function download(feature: AiFeature) {
    setError(undefined);
    setProgress({ feature, loaded: 0 });
    try {
      await downloadAi(feature, (loaded) => setProgress({ feature, loaded }));
    } catch {
      setError(
        'The model could not be downloaded. Check your connection and free disk space, then try again.',
      );
    } finally {
      setProgress(undefined);
      setStatuses(await checkFeatures());
    }
  }
  return (
    <section>
      <h2 className="text-2xl font-semibold">On-device AI</h2>
      <p className="my-4 text-sm">
        Oasis can use the AI model built into Chrome. It runs on this device, so
        page text is never sent to Oasis or any other server. Nothing runs until
        you choose an AI action.
      </p>
      <ul className="flex flex-col gap-4">
        {features.map(({ feature, name, use }) => {
          const status = statuses[feature];
          const active = progress?.feature === feature;
          return (
            <li key={feature} className="rounded-lg border border-border p-4">
              <h3 className="text-lg font-medium">{name}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{use}</p>
              <p role="status" className="mt-3 text-sm">
                {active
                  ? `Downloading the model: ${Math.round(progress.loaded * 100)}%`
                  : status
                    ? messages[status]
                    : 'Checking this device…'}
              </p>
              {active && (
                <progress
                  className="mt-2 w-full"
                  aria-label={`${name} download progress`}
                  value={progress.loaded}
                />
              )}
              {status === 'downloadable' && !active && (
                <Button
                  className="mt-3"
                  disabled={progress !== undefined}
                  onClick={() => void download(feature)}
                >
                  Download model
                </Button>
              )}
              {status === 'downloading' && !active && (
                <Button className="mt-3" variant="outline" onClick={refresh}>
                  Check again
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      <p className="mt-4 text-xs text-muted-foreground">
        The model is a one-time download of several gigabytes, shared with other
        sites and extensions that use it. Chrome removes it if free disk space
        runs low. Summaries and suggestions work for English pages.
      </p>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
