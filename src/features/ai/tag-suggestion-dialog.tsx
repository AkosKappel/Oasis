import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { reportStorageError } from '@/database/storage-health';
import { useSpaceRepositories } from '@/features/spaces/space-context';
import type { Bookmark, Tag } from '@/types/entities';
import {
  MAX_BULK_SUGGESTIONS,
  suggestOrganization,
  untaggedBookmarks,
} from './suggest-organization';
import { counted } from '@/lib/utils';

interface Suggestion {
  bookmark: Bookmark;
  tagIds: string[];
}

export function TagSuggestionDialog({
  bookmarks,
  tags,
  onClose,
}: {
  bookmarks: Bookmark[];
  tags: Tag[];
  onClose: () => void;
}) {
  const { personalBookmarks, pageTexts } = useSpaceRepositories();
  const dialog = useRef<HTMLDialogElement>(null),
    previous = useRef(document.activeElement),
    controller = useRef<AbortController | undefined>(undefined);
  const { rows, total } = useMemo(
    () => untaggedBookmarks(bookmarks),
    [bookmarks],
  );
  const [running, setRunning] = useState(false),
    [saving, setSaving] = useState(false),
    [done, setDone] = useState(0),
    [results, setResults] = useState<Suggestion[]>(),
    [chosen, setChosen] = useState<Record<string, string[]>>({}),
    [error, setError] = useState(''),
    [message, setMessage] = useState('');
  const busy = running || saving;
  useEffect(() => {
    const focused = previous.current;
    dialog.current?.showModal();
    return () => {
      controller.current?.abort();
      if (focused instanceof HTMLElement && focused.isConnected)
        focused.focus();
    };
  }, []);
  async function suggest() {
    if (busy || !rows.length) return;
    const stop = new AbortController();
    controller.current = stop;
    setRunning(true);
    setDone(0);
    setResults(undefined);
    setError('');
    setMessage('');
    const found: Suggestion[] = [];
    let failed = 0;
    // One bookmark at a time: the on-device model handles one prompt well, and Stop takes effect between them.
    for (const bookmark of rows) {
      if (stop.signal.aborted) break;
      try {
        const copy = await pageTexts.get(bookmark.id).catch(() => undefined);
        const { tagIds } = await suggestOrganization({
          page: {
            title: bookmark.title,
            url: bookmark.url,
            description: bookmark.description,
            text: copy?.text,
          },
          tags,
          folders: [],
          signal: stop.signal,
        });
        found.push({ bookmark, tagIds });
      } catch {
        if (stop.signal.aborted) break;
        failed++;
      }
      setDone(found.length + failed);
    }
    setResults(found);
    setChosen(
      Object.fromEntries(
        found.map((item) => [item.bookmark.id, item.tagIds] as const),
      ),
    );
    const checked = found.length + failed;
    setMessage(
      [
        stop.signal.aborted
          ? `Stopped after ${checked} of ${counted(rows.length, 'bookmark')}.`
          : `Checked ${counted(checked, 'bookmark')}.`,
        failed ? `${failed} could not be checked.` : '',
        'Review the suggestions, then add the tags you want.',
      ]
        .filter(Boolean)
        .join(' '),
    );
    setRunning(false);
  }
  const changes = (results ?? [])
    .map((item) => ({
      id: item.bookmark.id,
      updatedAt: item.bookmark.updatedAt,
      tags: chosen[item.bookmark.id] ?? [],
    }))
    .filter((change) => change.tags.length);
  async function apply() {
    if (busy || !changes.length) return;
    setSaving(true);
    setError('');
    try {
      const count = await personalBookmarks.addReviewedTags(changes);
      setResults(undefined);
      setMessage(
        `Tags added to ${count} ${count === 1 ? 'bookmark' : 'bookmarks'}.`,
      );
    } catch (cause) {
      reportStorageError(cause);
      setError(
        cause instanceof Error
          ? cause.message
          : 'The tags could not be added. Try again.',
      );
    } finally {
      setSaving(false);
    }
  }
  const withTags = results?.filter((item) => item.tagIds.length) ?? [];
  const tagName = new Map(tags.map((tag) => [tag.id, tag.name]));
  return (
    <dialog
      ref={dialog}
      className="editor !max-w-3xl"
      aria-labelledby="tag-suggestion-title"
      aria-busy={busy}
      onClose={onClose}
      onCancel={(event) => {
        if (busy) {
          event.preventDefault();
          controller.current?.abort();
        }
      }}
    >
      <div className="flex items-start justify-between gap-3">
        <h2 id="tag-suggestion-title" className="text-2xl font-semibold">
          Suggest tags
        </h2>
        <Button variant="outline" disabled={busy} onClick={onClose}>
          Done
        </Button>
      </div>
      <p className="mt-3 text-sm text-muted-foreground">
        Chrome’s built-in AI picks up to three of your tags for each untagged
        bookmark in your current results, on this device. It reads the title,
        website, description and any saved page copy. Nothing changes until you
        add the tags you choose.
      </p>
      <p className="mt-3 text-sm">
        {total === 0
          ? 'No untagged bookmarks in the current results.'
          : `${rows.length} untagged ${rows.length === 1 ? 'bookmark' : 'bookmarks'} to check.`}
        {total > rows.length &&
          ` Each run checks the first ${MAX_BULK_SUGGESTIONS}; filter Library to choose others.`}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {running ? (
          <Button variant="outline" onClick={() => controller.current?.abort()}>
            Stop
          </Button>
        ) : (
          <Button
            disabled={saving || !rows.length}
            onClick={() => void suggest()}
          >
            {results ? 'Suggest again' : 'Suggest tags'}
          </Button>
        )}
      </div>
      {running && (
        <div className="mt-3">
          <p role="status" className="text-sm">
            Checking {Math.min(done + 1, rows.length)} of {rows.length}…
          </p>
          <progress
            className="mt-2 w-full"
            aria-label="Tag suggestion progress"
            max={rows.length}
            value={done}
          />
        </div>
      )}
      {!running && message && (
        <p role="status" className="mt-3 text-sm">
          {message}
        </p>
      )}
      {!running && results && (
        <>
          {withTags.length ? (
            <ul
              aria-label="Suggested tags"
              className="mt-4 flex flex-col gap-3"
            >
              {withTags.map(({ bookmark, tagIds }) => (
                <li key={bookmark.id}>
                  <fieldset className="rounded-lg border border-border p-3">
                    <legend className="px-1 text-sm font-medium break-words">
                      {bookmark.title}
                    </legend>
                    <div className="flex flex-wrap gap-x-4 gap-y-2">
                      {tagIds.map((id) => (
                        <label
                          key={id}
                          className="flex items-center gap-2 text-sm"
                        >
                          <input
                            type="checkbox"
                            className="size-4 accent-primary"
                            disabled={saving}
                            checked={chosen[bookmark.id]?.includes(id) ?? false}
                            onChange={(event) =>
                              setChosen((value) => {
                                const current = value[bookmark.id] ?? [];
                                return {
                                  ...value,
                                  [bookmark.id]: event.target.checked
                                    ? [...new Set([...current, id])]
                                    : current.filter((item) => item !== id),
                                };
                              })
                            }
                          />
                          {tagName.get(id)}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-sm text-muted-foreground">
              None of your tags fit these bookmarks.
            </p>
          )}
          {results.length > withTags.length && withTags.length > 0 && (
            <p className="mt-3 text-xs text-muted-foreground">
              {results.length - withTags.length} other{' '}
              {results.length - withTags.length === 1
                ? 'bookmark has'
                : 'bookmarks have'}{' '}
              no fitting tags.
            </p>
          )}
          {withTags.length > 0 && (
            <Button
              className="mt-4"
              disabled={saving || !changes.length}
              onClick={() => void apply()}
            >
              {saving
                ? 'Adding tags…'
                : `Add tags to ${changes.length} ${changes.length === 1 ? 'bookmark' : 'bookmarks'}`}
            </Button>
          )}
        </>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {error}
        </p>
      )}
    </dialog>
  );
}
