import type { Folder, Tag } from '@/types/entities';
import {
  buildSearchQuery,
  emptyQueryFilters,
} from '@/features/saved-searches/build-search-query';
import { createAi, type AiSession } from './on-device-ai';
import { promptChoices } from './suggest-organization';

const ANY_FOLDER = 'Any folder';
const ANY_TAG = 'Any tag';
export const MAX_SEARCH_REQUEST = 300;

const SYSTEM_PROMPT = `You turn a request for saved bookmarks into search filters.
- text: one or two key words that must appear in the bookmark, or "" when the request names no topic.
- website: a domain such as github.com only when the request names a website, otherwise "".
- folder and tag: choose one only when the request clearly refers to it, otherwise "${ANY_FOLDER}" and "${ANY_TAG}".
- favoritesOnly: true only when the request asks for favorites.`;

interface LanguageModel extends AiSession {
  prompt(
    input: string,
    options?: { responseConstraint?: object; signal?: AbortSignal },
  ): Promise<string>;
}

/** A JSON Schema for the saved-search builder's filters, with the space's own folder and tag names. */
export function searchSchema(tagNames: string[], folderNames: string[]) {
  return {
    type: 'object',
    properties: {
      text: { type: 'string', maxLength: 40 },
      website: { type: 'string', maxLength: 100 },
      folder: { type: 'string', enum: [...folderNames, ANY_FOLDER] },
      tag: { type: 'string', enum: [...tagNames, ANY_TAG] },
      favoritesOnly: { type: 'boolean' },
    },
    required: ['text', 'website', 'folder', 'tag', 'favoritesOnly'],
    additionalProperties: false,
  };
}

/**
 * Builds a Library query from the model's answer with the saved-search
 * builder, so the result uses the same validated grammar. Unknown names are
 * ignored and an invalid website is dropped rather than failing the search.
 */
export function queryFromAnswer(
  answer: string,
  tags: Tag[],
  folders: Folder[],
) {
  let value: unknown;
  try {
    value = JSON.parse(answer);
  } catch {
    value = {};
  }
  const record = (value ?? {}) as Record<string, unknown>;
  const text = typeof record.text === 'string' ? record.text : '';
  const website = typeof record.website === 'string' ? record.website : '';
  const { paths } = promptChoices([], folders);
  const folderId =
    [...paths].find(([, path]) => path === record.folder)?.[0] ?? '';
  const tagId =
    tags.find((tag) => tag.deletedAt === undefined && tag.name === record.tag)
      ?.id ?? '';
  const filters = {
    ...emptyQueryFilters,
    // The query grammar has no escaping, so quotes inside words are dropped.
    text: text.replaceAll('"', '').trim(),
    domain: website.trim().replace(/^www\./i, ''),
    folderId,
    tagId,
    favoritesOnly: record.favoritesOnly === true,
  };
  const build = (input: typeof filters) => {
    try {
      return buildSearchQuery(input, folders, tags);
    } catch {
      return undefined;
    }
  };
  return build(filters) ?? build({ ...filters, domain: '' });
}

/** Asks Chrome's on-device model to turn a sentence into a Library query, or undefined when it finds no filters. */
export async function searchFromWords({
  request,
  tags,
  folders,
  signal,
}: {
  request: string;
  tags: Tag[];
  folders: Folder[];
  signal?: AbortSignal;
}) {
  const words = request.trim().slice(0, MAX_SEARCH_REQUEST);
  if (!words) return undefined;
  const { tagNames, folderNames } = promptChoices(tags, folders);
  const model = await createAi<LanguageModel>('languageModel', {
    signal,
    options: { initialPrompts: [{ role: 'system', content: SYSTEM_PROMPT }] },
  });
  try {
    const answer = await model.prompt(words, {
      responseConstraint: searchSchema(tagNames, folderNames),
      signal,
    });
    return queryFromAnswer(answer, tags, folders);
  } finally {
    model.destroy();
  }
}
