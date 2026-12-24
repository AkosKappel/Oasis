import { normalizePageText } from '@/database/page-texts';
import type {
  FolderSuggestion,
  TagSuggestion,
} from '@/database/tag-suggestions';
import { safeBookmarkMedia } from '@/database/bookmark-media';
import type { PageDetails } from '@/features/capture/read-page-details';
import { useSpaceRepositories } from '@/features/spaces/space-context';
import {
  reportStorageError,
  storageWriteSucceeded,
} from '@/database/storage-health';
import { useEffect, useMemo, useRef, useState, type SubmitEvent } from 'react';
import { type BookmarkInput } from '@/database/bookmarks';
import type { Bookmark, Folder, Tag } from '@/types/entities';
import { folderOptions } from '@/features/organization/folder-tree';
import { Button } from '@/components/ui/button';
import { IconPicker } from '@/components/icon-picker';
import { useAiStatus } from '@/features/ai/use-ai-status';
import { summarizePage, summaryLanguage } from '@/features/ai/summarize-page';
import {
  suggestOrganization,
  type OrganizationSuggestion,
} from '@/features/ai/suggest-organization';

const TAG_COLORS = [
  '#286443',
  '#2563eb',
  '#9333ea',
  '#c2410c',
  '#be123c',
  '#0f766e',
  '#a16207',
];

interface BookmarkEditorProps {
  onReadDetails?: (url: string) => Promise<PageDetails>;
  embedded?: boolean;
  initialValues?: BookmarkInput;
  onSaved?: () => void;
  bookmark?: Bookmark;
  onClose: () => void;
  folders: Folder[];
  tags: Tag[];
  defaultFolderId?: string;
}

export function BookmarkEditor({
  bookmark,
  onReadDetails,
  embedded = false,
  initialValues,
  onSaved,
  folders,
  tags,
  defaultFolderId,
  onClose,
}: BookmarkEditorProps) {
  const { personalBookmarks, pageTexts, personalOrganization } =
    useSpaceRepositories();
  // Tags created here show at once, before the parent's tag list refreshes.
  const [createdTags, setCreatedTags] = useState<Tag[]>([]);
  const [newTag, setNewTag] = useState('');
  const [tagError, setTagError] = useState<string>();
  const [creatingTag, setCreatingTag] = useState(false);
  const allTags = [
    ...tags,
    ...createdTags.filter((tag) => !tags.some((item) => item.id === tag.id)),
  ];
  /** Adds the typed tag and returns the new selection, or nothing when that failed. */
  async function createTag() {
    const name = newTag.trim();
    if (!name || creatingTag) return;
    const existing = allTags.find(
      (tag) => tag.name.toLowerCase() === name.toLowerCase(),
    );
    if (existing) {
      setSelectedTags((value) => [...new Set([...value, existing.id])]);
      setNewTag('');
      return [...new Set([...selectedTags, existing.id])];
    }
    setCreatingTag(true);
    setTagError(undefined);
    try {
      const color = TAG_COLORS[allTags.length % TAG_COLORS.length]!;
      const id = await personalOrganization.saveTag({ name, color });
      // Display-only record until the stored tag arrives through the parent's list.
      setCreatedTags((value) => [
        ...value,
        { id, name, color, spaceId: '', createdAt: 0, updatedAt: 0 },
      ]);
      setSelectedTags((value) => [...new Set([...value, id])]);
      setNewTag('');
      return [...selectedTags, id];
    } catch (cause) {
      reportStorageError(cause);
      setTagError(
        cause instanceof Error
          ? cause.message
          : 'The tag could not be created.',
      );
    } finally {
      setCreatingTag(false);
    }
  }
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState<string>();
  const formRef = useRef<HTMLFormElement>(null);
  const [suggesting, setSuggesting] = useState(false);
  const [customIcon, setCustomIcon] = useState(bookmark?.customIcon ?? '');
  const [folderId, setFolderId] = useState(
    bookmark?.folderId ?? defaultFolderId ?? '',
  );
  const [folderSuggestions, setFolderSuggestions] =
    useState<FolderSuggestion[]>();
  const [folderMessage, setFolderMessage] = useState<string>();
  async function suggestFolders() {
    if (!formRef.current || saving || reading || suggesting || summarizing)
      return;
    setSuggesting(true);
    setError(undefined);
    setFolderMessage(undefined);
    setFolderSuggestions(undefined);
    try {
      const url = String(new FormData(formRef.current).get('url') ?? '');
      const result = await personalBookmarks.suggestFolders(url, bookmark?.id);
      setFolderSuggestions(result);
      setFolderMessage(
        result.length
          ? 'Choose a folder before saving.'
          : 'No folders hold other bookmarks from this website yet.',
      );
    } catch (cause) {
      reportStorageError(cause, true);
      setError(
        cause instanceof Error
          ? cause.message
          : 'A folder could not be suggested. Try again.',
      );
    } finally {
      setSuggesting(false);
    }
  }
  const [suggestions, setSuggestions] = useState<TagSuggestion[]>();
  const [suggestionMessage, setSuggestionMessage] = useState<string>();
  const [selectedTags, setSelectedTags] = useState(
    bookmark?.tags ?? initialValues?.tags ?? [],
  );
  async function suggestTags() {
    if (!formRef.current || saving || reading || suggesting || summarizing)
      return;
    setSuggesting(true);
    setError(undefined);
    setSuggestionMessage(undefined);
    setSuggestions(undefined);
    try {
      const url = String(new FormData(formRef.current).get('url') ?? '');
      const result = await personalBookmarks.suggestTags(url, bookmark?.id);
      setSuggestions(result);
      setSuggestionMessage(
        result.length
          ? 'Choose suggestions before saving.'
          : 'No tags were found on other saved bookmarks from this website.',
      );
    } catch (cause) {
      reportStorageError(cause, true);
      setError(
        cause instanceof Error
          ? cause.message
          : 'Tags could not be suggested. Try again.',
      );
    } finally {
      setSuggesting(false);
    }
  }
  const [reading, setReading] = useState(false);
  const [detailsMessage, setDetailsMessage] = useState<string>();
  const [description, setDescription] = useState(
    bookmark?.description ?? initialValues?.description ?? '',
  );
  const [media, setMedia] = useState({
    favicon: bookmark?.favicon,
    image: bookmark?.image,
  });
  const localIcon = useMemo(
    () => safeBookmarkMedia(media.favicon, 'icon'),
    [media.favicon],
  );
  const localPreview = useMemo(
    () => safeBookmarkMedia(media.image, 'preview'),
    [media.image],
  );
  const [mediaChanged, setMediaChanged] = useState(false);
  const [pageText, setPageText] = useState('');
  const [keepText, setKeepText] = useState(false);
  const [pageLang, setPageLang] = useState<string>();
  const summarizer = useAiStatus('summarizer');
  const languageModel = useAiStatus('languageModel');
  const aiReady = summarizer === 'available' || languageModel === 'available';
  // A saved page copy lets an existing bookmark use AI without reading the page again.
  const [savedText, setSavedText] = useState('');
  useEffect(() => {
    if (!aiReady || !bookmark?.id) return;
    let active = true;
    void pageTexts
      .get(bookmark.id)
      .then((record) => {
        if (active && record) setSavedText(record.text);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [aiReady, bookmark?.id, pageTexts]);
  const summaryText = pageText || savedText;
  const [pageSuggestion, setPageSuggestion] =
    useState<OrganizationSuggestion>();
  const [pageSuggestionMessage, setPageSuggestionMessage] = useState<string>();
  async function suggestFromPage() {
    if (!formRef.current || saving || reading || suggesting || summarizing)
      return;
    const data = new FormData(formRef.current);
    setSuggesting(true);
    setPageSuggestion(undefined);
    setPageSuggestionMessage(undefined);
    try {
      const result = await suggestOrganization({
        page: {
          title: String(data.get('title') ?? ''),
          url: String(data.get('url') ?? ''),
          description,
          text: summaryText,
        },
        tags,
        folders,
      });
      setPageSuggestion(result);
      setPageSuggestionMessage(
        result.tagIds.length || result.folderId
          ? 'Choose suggestions before saving.'
          : 'None of your tags or folders fit this page.',
      );
    } catch {
      setPageSuggestionMessage(
        'Suggestions from the page could not be made. Try again.',
      );
    } finally {
      setSuggesting(false);
    }
  }
  const [summarizing, setSummarizing] = useState(false);
  const [summaryMessage, setSummaryMessage] = useState<string>();
  const stopSummary = useRef<AbortController>(undefined);
  async function summarize() {
    if (!formRef.current || !summaryText || summarizing || saving || reading)
      return;
    // Saved copies do not record the page language, so they are summarized in English.
    const language = summaryLanguage(pageText ? pageLang : undefined);
    if (!language) {
      setSummaryMessage(
        'Summaries work for English, Spanish, Japanese, German and French pages.',
      );
      return;
    }
    if (
      description.trim() &&
      !confirm('Replace the description with a summary of the page?')
    )
      return;
    const previous = description,
      controller = new AbortController();
    stopSummary.current = controller;
    setSummarizing(true);
    setSummaryMessage(undefined);
    try {
      await summarizePage({
        text: summaryText,
        title: String(new FormData(formRef.current).get('title') ?? ''),
        language,
        signal: controller.signal,
        onText: setDescription,
      });
      setSummaryMessage('Summary written. Edit it before saving if you like.');
    } catch {
      setDescription(previous);
      setSummaryMessage(
        controller.signal.aborted
          ? 'Summary stopped. The description is unchanged.'
          : 'The page could not be summarized. Try again.',
      );
    } finally {
      setSummarizing(false);
    }
  }
  const [savedId, setSavedId] = useState(bookmark?.id);
  const opened = useRef(bookmark);
  async function readDetails() {
    if (!onReadDetails || !formRef.current || reading || saving || summarizing)
      return;
    const url = String(new FormData(formRef.current).get('url') ?? '');
    setReading(true);
    setError(undefined);
    setDetailsMessage(undefined);
    try {
      const result = await onReadDetails(url);
      setDescription((value) => (value.trim() ? value : result.description));
      setMedia((value) => ({
        favicon: result.favicon ?? value.favicon,
        image: result.image ?? value.image,
      }));
      setMediaChanged(true);
      setPageText(normalizePageText(result.text ?? ''));
      setPageLang(result.lang);
      setDetailsMessage(
        result.description || result.favicon || result.image
          ? 'Page details read. Review before saving.'
          : 'No supported page details were found. You can enter a description yourself.',
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Page details could not be read. Try again.',
      );
    } finally {
      setReading(false);
    }
  }
  const [saving, setSaving] = useState(false);
  const previousFocus = useRef(document.activeElement);
  useEffect(() => {
    const previous = previousFocus.current;
    dialog.current?.showModal();
    return () => {
      if (previous instanceof HTMLElement && previous.isConnected)
        previous.focus();
    };
  }, []);

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || reading || suggesting || summarizing) return;
    const data = new FormData(event.currentTarget);
    setSaving(true);
    setError(undefined);
    // A tag typed without pressing Add tag belongs to the bookmark too.
    const chosenTags = newTag.trim() ? await createTag() : selectedTags;
    if (!chosenTags) {
      setSaving(false);
      return;
    }
    try {
      const id = await personalBookmarks.save(
        {
          ...(mediaChanged
            ? {
                ...(media.favicon !== bookmark?.favicon
                  ? { favicon: media.favicon }
                  : {}),
                ...(media.image !== bookmark?.image
                  ? { image: media.image }
                  : {}),
              }
            : {}),
          customIcon: String(data.get('customIcon') ?? ''),
          title: String(data.get('title') ?? ''),
          url: String(data.get('url') ?? ''),
          description: String(data.get('description') ?? ''),
          isFavorite: data.get('isFavorite') === 'on',
          folderId: String(data.get('folderId') ?? ''),
          // Tags deleted in another tab since the editor opened cannot be saved.
          tags: chosenTags.filter(
            (id) =>
              !selectedTags.includes(id) ||
              allTags.some((tag) => tag.id === id),
          ),
        },
        savedId,
        opened.current,
      );
      opened.current = undefined;
      // Remember the new ID so a retry after a page-text failure edits instead of duplicating.
      setSavedId(id);
      if (keepText && pageText) await pageTexts.save(id, pageText);
      storageWriteSucceeded();
      if (onSaved) onSaved();
      else onClose();
    } catch (cause) {
      reportStorageError(cause);
      setError(
        cause instanceof Error
          ? cause.message
          : 'Your bookmark could not be saved. Try again.',
      );
      setSaving(false);
    }
  }

  const form = (
    <form ref={formRef} onSubmit={handleSubmit} className="flex flex-col gap-5">
      <div>
        <p className="eyebrow">Bookmark library</p>
        <h2 id="editor-title" className="mt-2 text-2xl font-semibold">
          {bookmark ? 'Edit bookmark' : 'Save a bookmark'}
        </h2>
      </div>
      <fieldset
        disabled={saving || reading || suggesting}
        className="flex min-w-0 flex-col gap-4"
      >
        <label className="field">
          Title
          <input
            name="title"
            required
            autoFocus
            defaultValue={bookmark?.title ?? initialValues?.title}
            placeholder="A name to remember"
          />
        </label>
        <div>
          <IconPicker
            label="Icon"
            name="customIcon"
            noneLabel="Site icon"
            value={customIcon}
            onChange={setCustomIcon}
          />
          <p className="mt-1 text-xs text-muted-foreground">
            Site icon uses the website’s favicon, or the title initial when it
            has none.
          </p>
        </div>
        <div className="field">
          <label htmlFor="bookmark-url">URL</label>
          <input
            id="bookmark-url"
            onChange={() => {
              setSuggestions(undefined);
              setSuggestionMessage(undefined);
            }}
            name="url"
            type="url"
            required
            defaultValue={bookmark?.url ?? initialValues?.url}
            placeholder="https://example.com"
            aria-describedby="url-help"
          />
          <span
            id="url-help"
            className="text-xs font-normal text-muted-foreground"
          >
            Use a complete http:// or https:// address.
          </span>
        </div>
        {(!embedded || onReadDetails) && (
          <label className="field">
            Description{' '}
            <span className="text-xs font-normal text-muted-foreground">
              Optional
            </span>
            <textarea
              name="description"
              rows={3}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              readOnly={summarizing}
              placeholder="What makes this worth saving?"
            />
          </label>
        )}
        {(!embedded || onReadDetails) &&
          summarizer === 'available' &&
          !!summaryText && (
            <div className="space-y-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  summarizing ? stopSummary.current?.abort() : void summarize()
                }
              >
                {summarizing ? 'Stop summary' : 'Summarize page'}
              </Button>
              <p className="text-xs text-muted-foreground">
                Chrome’s built-in AI writes it on this device from{' '}
                {pageText ? 'the page text' : 'your saved copy of the page'}.
              </p>
              {summaryMessage && (
                <p role="status" className="text-sm text-muted-foreground">
                  {summaryMessage}
                </p>
              )}
            </div>
          )}
        {onReadDetails && (
          <div className="space-y-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => void readDetails()}
            >
              {reading ? 'Reading page details…' : 'Read page details'}
            </Button>
            <p className="text-xs text-muted-foreground">
              Optional access reads this page’s description and caches small
              images from the same website. No third-party lookup.
            </p>
            {!!pageText && (
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={keepText}
                  onChange={(event) => setKeepText(event.target.checked)}
                />
                <span>
                  Keep a text copy of this page (
                  {pageText.length.toLocaleString()} characters)
                  <span className="block text-xs text-muted-foreground">
                    Stored only in this browser. Read it, search it and add
                    highlights from Library.
                  </span>
                </span>
              </label>
            )}
          </div>
        )}
        {(localIcon || localPreview) && (
          <div className="flex flex-wrap items-start gap-3">
            {localIcon && (
              <img
                src={localIcon}
                alt="Page icon to save"
                className="size-10 rounded object-contain"
              />
            )}
            {localPreview && (
              <img
                src={localPreview}
                alt="Page preview to save"
                className="max-h-32 max-w-full rounded object-contain"
              />
            )}
          </div>
        )}
        {(media.favicon || media.image) && (
          <div className="flex flex-wrap gap-2">
            {media.favicon && (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setMedia((value) => ({ ...value, favicon: undefined }));
                  setMediaChanged(true);
                }}
              >
                Remove saved icon
              </Button>
            )}
            {media.image && (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setMedia((value) => ({ ...value, image: undefined }));
                  setMediaChanged(true);
                }}
              >
                Remove saved preview
              </Button>
            )}
          </div>
        )}
        <label className="field">
          Folder
          <select
            name="folderId"
            value={folderId}
            onChange={(event) => setFolderId(event.target.value)}
          >
            <option value="">Unorganized</option>
            {folderOptions(folders).map((folder) => (
              <option key={folder.id} value={folder.id}>
                {folder.path}
              </option>
            ))}
          </select>
        </label>
        {folders.length > 0 && (
          <div className="space-y-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void suggestFolders()}
            >
              {suggesting ? 'Finding suggestions…' : 'Suggest a folder'}
            </Button>
            {folderMessage && (
              <p role="status" className="text-sm text-muted-foreground">
                {folderMessage}
              </p>
            )}
            {!!folderSuggestions?.length && (
              <ul
                aria-label="Suggested folders"
                className="flex flex-col gap-2"
              >
                {folderSuggestions
                  .filter((item) =>
                    folders.some((folder) => folder.id === item.folder.id),
                  )
                  .map((item) => {
                    const path =
                      folderOptions(folders).find(
                        (option) => option.id === item.folder.id,
                      )?.path ?? item.folder.name;
                    return (
                      <li
                        key={item.folder.id}
                        className="flex flex-wrap items-center justify-between gap-2"
                      >
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-auto min-h-9 max-w-full text-left"
                          disabled={folderId === item.folder.id}
                          onClick={() => setFolderId(item.folder.id)}
                        >
                          <span className="min-w-0 break-words">
                            {folderId === item.folder.id ? 'Using' : 'Use'}{' '}
                            {path}
                          </span>
                        </Button>
                        <p className="text-xs text-muted-foreground">
                          {item.uses} of {item.bookmarks} from this website
                        </p>
                      </li>
                    );
                  })}
              </ul>
            )}
          </div>
        )}
        {languageModel === 'available' &&
          (tags.length > 0 || folders.length > 0) && (
            <div className="space-y-2 rounded-lg border border-border p-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void suggestFromPage()}
              >
                {suggesting ? 'Finding suggestions…' : 'Suggest from the page'}
              </Button>
              <p className="text-xs text-muted-foreground">
                Chrome’s built-in AI picks from your own tags and folders, on
                this device.
              </p>
              {pageSuggestionMessage && (
                <p role="status" className="text-sm text-muted-foreground">
                  {pageSuggestionMessage}
                </p>
              )}
              {pageSuggestion && (
                <ul
                  aria-label="Suggestions from the page"
                  className="flex flex-wrap gap-2"
                >
                  {folderOptions(folders)
                    .filter((folder) => folder.id === pageSuggestion.folderId)
                    .map((folder) => (
                      <li key={folder.id}>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-auto min-h-9 max-w-full text-left"
                          disabled={folderId === folder.id}
                          onClick={() => setFolderId(folder.id)}
                        >
                          <span className="min-w-0 break-words">
                            {folderId === folder.id ? 'Using' : 'Use'} folder{' '}
                            {folder.path}
                          </span>
                        </Button>
                      </li>
                    ))}
                  {tags
                    .filter((tag) => pageSuggestion.tagIds.includes(tag.id))
                    .map((tag) => (
                      <li key={tag.id}>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-auto min-h-9 max-w-full text-left"
                          disabled={selectedTags.includes(tag.id)}
                          onClick={() =>
                            setSelectedTags((value) => [
                              ...new Set([...value, tag.id]),
                            ])
                          }
                        >
                          <span className="min-w-0 break-words">
                            {selectedTags.includes(tag.id) ? 'Added' : 'Add'}{' '}
                            tag {tag.name}
                          </span>
                        </Button>
                      </li>
                    ))}
                </ul>
              )}
            </div>
          )}
        <fieldset className="rounded-lg border border-border p-3">
          <legend className="px-1 text-sm font-medium">Tags</legend>
          {allTags.length > 0 && (
            <div className="flex flex-wrap gap-x-4 gap-y-3">
              {allTags.map((tag) => (
                <label
                  key={tag.id}
                  className="flex min-w-0 items-center gap-2 text-sm"
                >
                  <input
                    type="checkbox"
                    name="tags"
                    value={tag.id}
                    checked={selectedTags.includes(tag.id)}
                    onChange={(event) =>
                      setSelectedTags((value) =>
                        event.target.checked
                          ? [...new Set([...value, tag.id])]
                          : value.filter((id) => id !== tag.id),
                      )
                    }
                    className="size-4 shrink-0 accent-primary"
                  />
                  <span
                    className="size-2 shrink-0 rounded-full border border-black/15"
                    style={{ backgroundColor: tag.color }}
                    aria-hidden="true"
                  />
                  <span className="break-words">{tag.name}</span>
                </label>
              ))}
            </div>
          )}
          <div className={`flex gap-2 ${allTags.length ? 'mt-3' : ''}`}>
            <label className="min-w-0 flex-1">
              <span className="sr-only">New tag</span>
              <input
                value={newTag}
                maxLength={80}
                disabled={creatingTag}
                placeholder="New tag"
                onChange={(event) => setNewTag(event.target.value)}
                onKeyDown={(event) => {
                  // Enter adds the tag instead of saving the bookmark.
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    void createTag();
                  }
                }}
                className="w-full rounded-md border border-border bg-surface px-3 py-1.5 text-sm"
              />
            </label>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!newTag.trim() || creatingTag}
              onClick={() => void createTag()}
            >
              Add tag
            </Button>
          </div>
          {tagError && (
            <p role="alert" className="mt-2 text-sm text-danger">
              {tagError}
            </p>
          )}
          {tags.length > 0 && (
            <div className="mt-4 space-y-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void suggestTags()}
              >
                {suggesting ? 'Finding suggestions…' : 'Suggest tags'}
              </Button>
              <p className="text-xs text-muted-foreground">
                Based on tags you’ve used on this website.
              </p>
              {suggestionMessage && (
                <p role="status" className="text-sm text-muted-foreground">
                  {suggestionMessage}
                </p>
              )}
              {!!suggestions?.length && (
                <ul aria-label="Suggested tags" className="flex flex-col gap-2">
                  {suggestions
                    .filter((item) =>
                      tags.some(
                        (tag) =>
                          tag.id === item.tag.id && tag.name === item.tag.name,
                      ),
                    )
                    .map((item) => (
                      <li
                        key={item.tag.id}
                        className="flex flex-wrap items-center justify-between gap-2"
                      >
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-auto min-h-9 max-w-full text-left"
                          disabled={selectedTags.includes(item.tag.id)}
                          onClick={() =>
                            setSelectedTags((value) => [
                              ...new Set([...value, item.tag.id]),
                            ])
                          }
                        >
                          <span className="min-w-0 break-words">
                            {selectedTags.includes(item.tag.id)
                              ? 'Added'
                              : 'Add'}{' '}
                            {item.tag.name}
                          </span>
                        </Button>
                        <p className="text-xs text-muted-foreground">
                          {item.uses} of {item.bookmarks}{' '}
                          {item.bookmarks === 1 ? 'bookmark' : 'bookmarks'}
                        </p>
                      </li>
                    ))}
                </ul>
              )}
            </div>
          )}
        </fieldset>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="isFavorite"
            defaultChecked={bookmark?.isFavorite ?? initialValues?.isFavorite}
            className="size-4 accent-primary"
          />{' '}
          Add to favorites
        </label>
      </fieldset>
      {detailsMessage && (
        <p role="status" className="text-sm text-muted-foreground">
          {detailsMessage}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={onClose}
          disabled={saving || reading || suggesting || summarizing}
        >
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={saving || reading || suggesting || summarizing}
        >
          {saving ? 'Saving…' : 'Save bookmark'}
        </Button>
      </div>
    </form>
  );
  if (embedded) return form;

  return (
    <dialog
      ref={dialog}
      onCancel={(event) => {
        if (saving || reading || suggesting || summarizing)
          event.preventDefault();
      }}
      onClose={onClose}
      aria-labelledby="editor-title"
      className="editor"
    >
      {form}
    </dialog>
  );
}
