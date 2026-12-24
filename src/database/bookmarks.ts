import { suggestBookmarkFolders, suggestBookmarkTags } from './tag-suggestions';
import {
  assertBookmarkMediaBudget,
  validateBookmarkMedia,
  deletedBookmark,
} from './bookmark-media';
import { moveBefore } from './manual-order';
import { createLibraryPreferencesRepository } from './library-preferences';
import { db, type OasisDatabase } from './schema';
import type { Bookmark } from '@/types/entities';
import { requireOwnedRecord, requireSpace, activeInSpace } from './records';

export interface BookmarkInput {
  customIcon?: string;
  favicon?: string;
  image?: string;
  title: string;
  url: string;
  description: string;
  isFavorite: boolean;
  folderId?: string;
  tags?: string[];
}

export type BulkBookmarkAction =
  | { kind: 'move'; folderId?: string }
  | { kind: 'tags'; tags: string[]; mode: 'add' | 'remove' }
  | { kind: 'delete' };

/** Emoji or short label for bookmarks, folders and spaces; blank clears it. */
export function validateIcon(value: string | undefined) {
  const icon = value?.trim() || undefined;
  if (
    icon &&
    (icon.length > 16 || /\p{Cc}|[\u202a-\u202e\u2066-\u2069]/u.test(icon))
  )
    throw new Error(
      'Use an emoji or a short icon label (up to 16 characters).',
    );
  return icon;
}
export function validateBookmark(input: BookmarkInput): BookmarkInput {
  const title = input.title.trim();
  if (!title) throw new Error('Enter a title for your bookmark.');
  let url: URL;
  try {
    url = new URL(input.url.trim());
  } catch {
    throw new Error('Enter a complete URL, such as https://example.com.');
  }
  if (!['https:', 'http:'].includes(url.protocol) || !url.hostname) {
    throw new Error('Use an http:// or https:// URL.');
  }
  if (url.username || url.password) {
    throw new Error('Remove the username and password from the URL.');
  }
  const customIcon = validateIcon(input.customIcon);
  return {
    ...('customIcon' in input ? { customIcon } : {}),
    ...('favicon' in input
      ? { favicon: validateBookmarkMedia(input.favicon, 'icon') }
      : {}),
    ...('image' in input
      ? { image: validateBookmarkMedia(input.image, 'preview') }
      : {}),
    title,
    url: url.href,
    description: input.description.trim(),
    isFavorite: input.isFavorite,
    ...(input.folderId !== undefined
      ? { folderId: input.folderId.trim() || undefined }
      : {}),
    ...(input.tags !== undefined ? { tags: [...new Set(input.tags)] } : {}),
  };
}

export function createBookmarkRepository(
  spaceId: string,
  database: OasisDatabase = db,
) {
  return {
    async list() {
      await requireSpace(database, spaceId);
      return activeInSpace(database.bookmarks, spaceId)
        .reverse()
        .sortBy('createdAt');
    },
    async suggestTags(url: string, excludeId?: string) {
      return database.transaction(
        'r',
        database.spaces,
        database.bookmarks,
        database.tags,
        async () => {
          await requireSpace(database, spaceId);
          if (excludeId)
            await requireOwnedRecord(
              database.bookmarks,
              excludeId,
              spaceId,
              'bookmark',
            );
          const [bookmarks, tags] = await Promise.all([
            activeInSpace(database.bookmarks, spaceId).toArray(),
            activeInSpace(database.tags, spaceId).toArray(),
          ]);
          return suggestBookmarkTags(bookmarks, tags, url, spaceId, excludeId);
        },
      );
    },
    async suggestFolders(url: string, excludeId?: string) {
      return database.transaction(
        'r',
        database.spaces,
        database.bookmarks,
        database.folders,
        async () => {
          await requireSpace(database, spaceId);
          if (excludeId)
            await requireOwnedRecord(
              database.bookmarks,
              excludeId,
              spaceId,
              'bookmark',
            );
          const [bookmarks, folders] = await Promise.all([
            database.bookmarks.where('spaceId').equals(spaceId).toArray(),
            database.folders.where('spaceId').equals(spaceId).toArray(),
          ]);
          return suggestBookmarkFolders(
            bookmarks,
            folders,
            url,
            spaceId,
            excludeId,
          );
        },
      );
    },
    /**
     * `opened` is the bookmark as an editor first showed it: fields that still match it are not
     * written, so changes made in another tab meanwhile are kept.
     */
    async save(input: BookmarkInput, id?: string, opened?: Bookmark) {
      const values = validateBookmark(input);
      const changes: Partial<BookmarkInput> = opened
        ? Object.fromEntries(
            Object.entries(values).filter(
              ([key, value]) =>
                JSON.stringify(value) !==
                JSON.stringify(opened[key as keyof BookmarkInput]),
            ),
          )
        : values;
      return database.transaction(
        'rw',
        database.spaces,
        database.bookmarks,
        database.folders,
        database.tags,
        async () => {
          await requireSpace(database, spaceId);
          if (changes.folderId)
            await requireOwnedRecord(
              database.folders,
              changes.folderId,
              spaceId,
              'folder',
            );
          if (changes.tags) {
            for (const tagId of changes.tags)
              await requireOwnedRecord(database.tags, tagId, spaceId, 'tag');
          }
          if ('favicon' in changes || 'image' in changes) {
            const records = await activeInSpace(
              database.bookmarks,
              spaceId,
            ).toArray();
            const existing = id
              ? await requireOwnedRecord(
                  database.bookmarks,
                  id,
                  spaceId,
                  'bookmark',
                )
              : undefined;
            assertBookmarkMediaBudget(
              [
                ...records.filter((record) => record.id !== id),
                { ...existing, ...values },
              ],
              records,
            );
          }
          const now = Date.now();
          if (id) {
            await requireOwnedRecord(
              database.bookmarks,
              id,
              spaceId,
              'bookmark',
            );
            await database.bookmarks.update(id, { ...changes, updatedAt: now });
            return id;
          }
          const bookmark: Bookmark = {
            ...values,
            id: crypto.randomUUID(),
            spaceId,
            tags: values.tags ?? [],
            isPinned: false,
            sortOrder: now,
            createdAt: now,
            updatedAt: now,
            openCount: 0,
          };
          await database.bookmarks.add(bookmark);
          return bookmark.id;
        },
      );
    },
    async bulkUpdate(ids: string[], action: BulkBookmarkAction) {
      if (
        !Array.isArray(ids) ||
        !ids.length ||
        new Set(ids).size > 1000 ||
        ids.some((id) => typeof id !== 'string' || !id)
      )
        throw new Error('Select between 1 and 1,000 bookmarks.');
      if (!action || !['move', 'tags', 'delete'].includes(action.kind))
        throw new Error('Choose a valid bulk action.');
      if (
        action.kind === 'tags' &&
        (!Array.isArray(action.tags) ||
          !action.tags.length ||
          action.tags.length > 100 ||
          !['add', 'remove'].includes(action.mode))
      )
        throw new Error('Choose up to 100 tags to add or remove.');
      return database.transaction(
        'rw',
        database.spaces,
        database.bookmarks,
        database.folders,
        database.tags,
        async () => {
          await requireSpace(database, spaceId);
          const bookmarks = await Promise.all(
            [...new Set(ids)].map((id) =>
              requireOwnedRecord(database.bookmarks, id, spaceId, 'bookmark'),
            ),
          );
          if (action.kind === 'move' && action.folderId)
            await requireOwnedRecord(
              database.folders,
              action.folderId,
              spaceId,
              'folder',
            );
          if (action.kind === 'tags')
            for (const id of action.tags)
              await requireOwnedRecord(database.tags, id, spaceId, 'tag');
          const now = Date.now();
          await database.bookmarks.bulkPut(
            bookmarks.map((bookmark) =>
              action.kind === 'delete'
                ? deletedBookmark(bookmark, now)
                : {
                    ...bookmark,
                    updatedAt: now,
                    ...(action.kind === 'move'
                      ? { folderId: action.folderId || undefined }
                      : {
                          tags:
                            action.mode === 'add'
                              ? [...new Set([...bookmark.tags, ...action.tags])]
                              : bookmark.tags.filter(
                                  (id) => !action.tags.includes(id),
                                ),
                        }),
                  },
            ),
          );
          return bookmarks.length;
        },
      );
    },
    /**
     * Adds reviewed tags to several bookmarks, each with its own tags. Every
     * bookmark must still have the revision the user reviewed.
     */
    async addReviewedTags(
      changes: { id: string; updatedAt: number; tags: string[] }[],
    ) {
      if (
        !Array.isArray(changes) ||
        !changes.length ||
        changes.length > 50 ||
        new Set(changes.map((change) => change.id)).size !== changes.length ||
        changes.some(
          (change) =>
            typeof change.id !== 'string' ||
            !change.id ||
            !Number.isFinite(change.updatedAt) ||
            !Array.isArray(change.tags) ||
            !change.tags.length ||
            change.tags.length > 10 ||
            change.tags.some((id) => typeof id !== 'string' || !id),
        )
      )
        throw new Error('Choose tags for between 1 and 50 bookmarks.');
      return database.transaction(
        'rw',
        database.spaces,
        database.bookmarks,
        database.tags,
        async () => {
          await requireSpace(database, spaceId);
          for (const id of new Set(changes.flatMap((change) => change.tags)))
            await requireOwnedRecord(database.tags, id, spaceId, 'tag');
          const records: Bookmark[] = [];
          for (const change of changes) {
            const record = await requireOwnedRecord(
              database.bookmarks,
              change.id,
              spaceId,
              'bookmark',
            );
            if (record.updatedAt !== change.updatedAt)
              throw new Error(
                'A bookmark changed while you reviewed. Suggest tags again.',
              );
            records.push(record);
          }
          const now = Date.now();
          await database.bookmarks.bulkPut(
            records.map((record, index) => ({
              ...record,
              updatedAt: now,
              tags: [...new Set([...record.tags, ...changes[index]!.tags])],
            })),
          );
          return records.length;
        },
      );
    },
    /** Moves a bookmark before another; a folder ID (or null for none) also moves it there. */
    async reorder(
      id: string,
      beforeId: string | null,
      folderId?: string | null,
    ) {
      await database.transaction(
        'rw',
        database.spaces,
        database.bookmarks,
        database.folders,
        database.libraryPreferences,
        async () => {
          await requireSpace(database, spaceId);
          if (folderId)
            await requireOwnedRecord(
              database.folders,
              folderId,
              spaceId,
              'folder',
            );
          const records = await activeInSpace(
            database.bookmarks,
            spaceId,
          ).toArray();
          const changes = moveBefore(records, id, beforeId);
          const byId = new Map(records.map((record) => [record.id, record]));
          await database.bookmarks.bulkPut(
            changes.map((change) => ({
              ...byId.get(change.id)!,
              sortOrder: change.sortOrder,
              updatedAt: Date.now(),
            })),
          );
          if (folderId !== undefined)
            await database.bookmarks.update(id, {
              folderId: folderId || undefined,
              updatedAt: Date.now(),
            });
          await createLibraryPreferencesRepository(spaceId, database).save({
            sort: 'manual',
          });
        },
      );
    },
    async remove(id: string) {
      await database.transaction(
        'rw',
        database.spaces,
        database.bookmarks,
        async () => {
          await requireSpace(database, spaceId);
          const bookmark = await requireOwnedRecord(
            database.bookmarks,
            id,
            spaceId,
            'bookmark',
          );
          await database.bookmarks.put(deletedBookmark(bookmark, Date.now()));
        },
      );
    },
  };
}
