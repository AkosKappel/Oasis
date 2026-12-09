import type { Bookmark, Folder, Tag } from '@/types/entities';
import { folderPaths } from '@/features/organization/folder-tree';
import { createAi, type AiSession } from './on-device-ai';
import { trimForSummary } from './summarize-page';

/**
 * Tag names offered to the model. A long enum fills Gemini Nano's small
 * context, so very large tag sets keep only the first names alphabetically.
 * Upgrade path: rank tags by use or by X-03b similarity before capping.
 */
export const MAX_PROMPT_TAGS = 200;
export const MAX_SUGGESTED_TAGS = 3;
/** Page text budgets, tried in order when the context overflows. */
const TEXT_BUDGETS = [3_000, 1_000, 0];
// A folder path could equal this, in which case that folder wins; the model can still say "none" by choosing it.
const NO_FOLDER = 'No folder';

const SYSTEM_PROMPT =
  'You organize bookmarks. Given a web page, choose the tags and the folder from the lists you are given that best describe what the page is about. Choose fewer tags rather than loosely related ones, and no tags or no folder when nothing fits.';

export interface PageForSuggestions {
  title: string;
  url: string;
  description?: string;
  text?: string;
}

export interface OrganizationSuggestion {
  tagIds: string[];
  folderId?: string;
}

interface LanguageModel extends AiSession {
  prompt(
    input: string,
    options?: { responseConstraint?: object; signal?: AbortSignal },
  ): Promise<string>;
}

/** Active tag names (capped) and folder paths the model may choose from. */
export function promptChoices(tags: Tag[], folders: Folder[]) {
  const tagNames = tags
    .filter((tag) => tag.deletedAt === undefined)
    .map((tag) => tag.name)
    .sort((a, b) => a.localeCompare(b))
    .slice(0, MAX_PROMPT_TAGS);
  const active = folders.filter((folder) => folder.deletedAt === undefined);
  const paths = folderPaths(active);
  const folderNames = active
    .map((folder) => paths.get(folder.id)!)
    .sort((a, b) => a.localeCompare(b));
  return { tagNames, folderNames, paths };
}

/** A JSON Schema that only allows the given tag names and folder paths. */
export function organizationSchema(tagNames: string[], folderNames: string[]) {
  const properties: Record<string, object> = {};
  if (tagNames.length)
    properties.tags = {
      type: 'array',
      items: { type: 'string', enum: tagNames },
      maxItems: MAX_SUGGESTED_TAGS,
    };
  if (folderNames.length)
    properties.folder = {
      type: 'string',
      enum: [...folderNames, NO_FOLDER],
    };
  return {
    type: 'object',
    properties,
    required: Object.keys(properties),
    additionalProperties: false,
  };
}

export function organizationPrompt(
  page: PageForSuggestions,
  textBudget: number,
) {
  let host = page.url;
  try {
    host = new URL(page.url).hostname;
  } catch {
    // Keep the raw value; the editor validates URLs on save.
  }
  const text = textBudget ? trimForSummary(page.text ?? '', textBudget) : '';
  return [
    `Title: ${page.title}`,
    `Website: ${host}`,
    page.description?.trim() && `Description: ${page.description.trim()}`,
    text && `Page text:\n${text}`,
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * Maps the model's answer back to current tag and folder IDs. Anything that
 * is malformed, unknown or deleted is dropped, so the result is always safe
 * to offer.
 */
export function parseOrganizationAnswer(
  answer: string,
  tags: Tag[],
  folders: Folder[],
): OrganizationSuggestion {
  let value: unknown;
  try {
    value = JSON.parse(answer);
  } catch {
    return { tagIds: [] };
  }
  const record = (value ?? {}) as { tags?: unknown; folder?: unknown };
  const byName = new Map(
    tags
      .filter((tag) => tag.deletedAt === undefined)
      .map((tag) => [tag.name.toLowerCase(), tag.id]),
  );
  const tagIds = [
    ...new Set(
      (Array.isArray(record.tags) ? record.tags : [])
        .map((name) =>
          typeof name === 'string' ? byName.get(name.toLowerCase()) : undefined,
        )
        .filter((id): id is string => id !== undefined),
    ),
  ].slice(0, MAX_SUGGESTED_TAGS);
  const { paths } = promptChoices([], folders);
  const folderId =
    typeof record.folder === 'string'
      ? [...paths].find(([, path]) => path === record.folder)?.[0]
      : undefined;
  return folderId ? { tagIds, folderId } : { tagIds };
}

/** Asks Chrome's on-device model to pick existing tags and a folder for a page. */
export async function suggestOrganization({
  page,
  tags,
  folders,
  signal,
}: {
  page: PageForSuggestions;
  tags: Tag[];
  folders: Folder[];
  signal?: AbortSignal;
}): Promise<OrganizationSuggestion> {
  const { tagNames, folderNames } = promptChoices(tags, folders);
  if (!tagNames.length && !folderNames.length) return { tagIds: [] };
  const responseConstraint = organizationSchema(tagNames, folderNames);
  const model = await createAi<LanguageModel>('languageModel', {
    signal,
    options: { initialPrompts: [{ role: 'system', content: SYSTEM_PROMPT }] },
  });
  try {
    for (const [index, budget] of TEXT_BUDGETS.entries()) {
      try {
        const answer = await model.prompt(organizationPrompt(page, budget), {
          responseConstraint,
          signal,
        });
        return parseOrganizationAnswer(answer, tags, folders);
      } catch (cause) {
        const tooLong =
          (cause as { name?: string } | undefined)?.name ===
          'QuotaExceededError';
        if (!tooLong || index === TEXT_BUDGETS.length - 1) throw cause;
      }
    }
    return { tagIds: [] };
  } finally {
    model.destroy();
  }
}

/** Bookmarks the bulk tool handles in one run; each one is a model call. */
export const MAX_BULK_SUGGESTIONS = 50;

/** Untagged active bookmarks from the given results, in their order, capped for one run. */
export function untaggedBookmarks<T extends Bookmark>(
  bookmarks: T[],
  limit = MAX_BULK_SUGGESTIONS,
) {
  const untagged = bookmarks.filter(
    (bookmark) => bookmark.deletedAt === undefined && !bookmark.tags.length,
  );
  return { rows: untagged.slice(0, limit), total: untagged.length };
}
