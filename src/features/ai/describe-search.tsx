import { useState, type SubmitEvent } from 'react';
import { Button } from '@/components/ui/button';
import type { Folder, Tag } from '@/types/entities';
import { MAX_SEARCH_REQUEST, searchFromWords } from './search-from-words';

/** Turns a sentence into a Library query with on-device AI; the user reviews it before it runs. */
export function DescribeSearch({
  tags,
  folders,
  onUse,
}: {
  tags: Tag[];
  folders: Folder[];
  onUse: (query: string) => void;
}) {
  const [request, setRequest] = useState(''),
    [busy, setBusy] = useState(false),
    [query, setQuery] = useState<string>(),
    [message, setMessage] = useState('');
  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !request.trim()) return;
    setBusy(true);
    setQuery(undefined);
    setMessage('');
    try {
      const result = await searchFromWords({ request, tags, folders });
      setQuery(result);
      if (!result)
        setMessage(
          'No filters found. Name a word, website, tag or folder to look for.',
        );
    } catch {
      setMessage('The search could not be built. Try again.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="mb-4">
      <summary className="cursor-pointer text-sm">Describe a search</summary>
      <form className="mt-3 flex flex-col gap-2" onSubmit={submit}>
        <label className="field text-sm">
          What are you looking for?
          <input
            value={request}
            maxLength={MAX_SEARCH_REQUEST}
            disabled={busy}
            onChange={(event) => setRequest(event.target.value)}
            placeholder="Rust articles on GitHub"
          />
        </label>
        <Button
          type="submit"
          size="sm"
          variant="outline"
          disabled={busy || !request.trim()}
        >
          {busy ? 'Building search…' : 'Build search'}
        </Button>
        <p className="text-xs text-muted-foreground">
          Chrome’s built-in AI turns it into a search on this device. You see
          the search before it runs.
        </p>
        {query && (
          <div className="flex flex-col gap-2">
            <p role="status" className="text-sm break-words">
              Search: <code>{query}</code>
            </p>
            <Button
              type="button"
              size="sm"
              onClick={() => {
                onUse(query);
                setQuery(undefined);
                setRequest('');
              }}
            >
              Use this search
            </Button>
          </div>
        )}
        {message && (
          <p role="status" className="text-sm text-muted-foreground">
            {message}
          </p>
        )}
      </form>
    </details>
  );
}
