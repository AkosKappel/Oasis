import { useLiveData } from '@/features/storage/use-live-data';
import { useEffect, useState } from 'react';
import { browser } from 'wxt/browser';
import {
  parsePicture,
  parseQuote,
  PICTURE_FEED,
  QUOTE_FEED,
  QUOTE_ORIGIN,
} from '@/database/content-providers';
import { useSpaceRepositories } from '@/features/spaces/space-context';

async function getJson(url: string, headers: Record<string, string> = {}) {
  const response = await fetch(url, {
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    headers,
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`Provider answered ${response.status}.`);
  return response.json() as Promise<unknown>;
}

const RETRY_MS = 5 * 60_000;

/** Today's provider items for Home. Fetches once per source and day, and tries again while that fails. */
export function useContentProviders(day: string) {
  const { contentProviders } = useSpaceRepositories();
  const { data: settings } = useLiveData(
    () => contentProviders.get(),
    [contentProviders],
    'Content settings could not be loaded. Use Retry storage.',
  );
  const wantPicture = !!settings?.picture && settings.dailyPicture?.day !== day;
  const wantQuote = !!settings?.quote && settings.dailyQuote?.day !== day;
  const [attempt, setAttempt] = useState(0);
  const waiting = wantPicture || wantQuote;
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setInterval(
      () => setAttempt((count) => count + 1),
      RETRY_MS,
    );
    return () => window.clearInterval(timer);
  }, [waiting]);
  useEffect(() => {
    if (!wantPicture) return;
    void (async () => {
      if (!(await contentProviders.claim('picture', day))) return;
      const [year, month, date] = day.split('-');
      const feed = await getJson(`${PICTURE_FEED}/${year}/${month}/${date}`, {
        'Api-User-Agent': 'Oasis browser extension',
      });
      await contentProviders.storePicture(parsePicture(feed, day));
    })().catch(() => {
      // Offline or unavailable: Home keeps the album background until the next attempt.
    });
  }, [wantPicture, day, contentProviders, attempt]);
  useEffect(() => {
    if (!wantQuote) return;
    void (async () => {
      if (!(await browser.permissions.contains({ origins: [QUOTE_ORIGIN] })))
        return;
      if (!(await contentProviders.claim('quote', day))) return;
      await contentProviders.storeQuote(
        parseQuote(await getJson(QUOTE_FEED), day),
      );
    })().catch(() => {
      // Offline or unavailable: Home keeps the local quote collection until the next attempt.
    });
  }, [wantQuote, day, contentProviders, attempt]);
  return {
    settings,
    picture:
      settings?.picture && settings.dailyPicture?.day === day
        ? settings.dailyPicture
        : undefined,
    quote:
      settings?.quote && settings.dailyQuote?.day === day
        ? settings.dailyQuote
        : undefined,
  };
}
