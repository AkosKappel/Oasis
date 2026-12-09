import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Folder, Tag } from '@/types/entities';
import {
  queryFromAnswer,
  searchFromWords,
  searchSchema,
} from './search-from-words';

const globals = globalThis as Record<string, unknown>;

afterEach(() => {
  delete globals.LanguageModel;
});

const tags = [
  {
    id: 't1',
    name: 'Read later',
    color: '#286443',
    spaceId: 's',
    createdAt: 1,
    updatedAt: 1,
  },
  {
    id: 't2',
    name: 'Old',
    color: '#286443',
    spaceId: 's',
    createdAt: 1,
    updatedAt: 1,
    deletedAt: 2,
  },
] satisfies Tag[];
const folders = [
  {
    id: 'f1',
    name: 'Work',
    spaceId: 's',
    sortOrder: 0,
    createdAt: 1,
    updatedAt: 1,
  },
  {
    id: 'f2',
    name: 'Rust',
    parentId: 'f1',
    spaceId: 's',
    sortOrder: 0,
    createdAt: 1,
    updatedAt: 1,
  },
] satisfies Folder[];

const answer = (value: object) =>
  JSON.stringify({
    text: '',
    website: '',
    folder: 'Any folder',
    tag: 'Any tag',
    favoritesOnly: false,
    ...value,
  });

describe('searchSchema', () => {
  it('limits folders and tags to the given names plus "any"', () => {
    const schema = searchSchema(['Read later'], ['Work']);
    expect(schema.properties.tag.enum).toEqual(['Read later', 'Any tag']);
    expect(schema.properties.folder.enum).toEqual(['Work', 'Any folder']);
    expect(schema.required).toHaveLength(5);
  });
});

describe('queryFromAnswer', () => {
  it('builds the same query grammar as the saved-search builder', () => {
    expect(
      queryFromAnswer(
        answer({
          text: 'async',
          website: 'www.github.com',
          folder: 'Work / Rust',
          tag: 'Read later',
          favoritesOnly: true,
        }),
        tags,
        folders,
      ),
    ).toBe(
      '"async" domain:github.com folder:"Work / Rust" tag:"Read later" is:favorite',
    );
  });

  it('drops an invalid website, quotes and unknown or deleted names', () => {
    expect(
      queryFromAnswer(
        answer({
          text: 'say "hello"',
          website: 'github.com/rust-lang',
          tag: 'Old',
          folder: 'Missing',
        }),
        tags,
        folders,
      ),
    ).toBe('"say hello"');
  });

  it('returns undefined when the answer has no filters or is malformed', () => {
    expect(queryFromAnswer(answer({}), tags, folders)).toBeUndefined();
    expect(queryFromAnswer('not json', tags, folders)).toBeUndefined();
  });
});

describe('searchFromWords', () => {
  it('sends the request with the constraint and releases the session', async () => {
    const destroy = vi.fn();
    const prompt = vi.fn(async () => answer({ tag: 'Read later' }));
    globals.LanguageModel = {
      availability: async () => 'available',
      create: async () => ({ destroy, prompt }),
    };
    expect(
      await searchFromWords({
        request: '  things I marked to read later  ',
        tags,
        folders,
      }),
    ).toBe('tag:"Read later"');
    expect(prompt).toHaveBeenCalledWith(
      'things I marked to read later',
      expect.objectContaining({
        responseConstraint: expect.objectContaining({ type: 'object' }),
      }),
    );
    expect(destroy).toHaveBeenCalledOnce();
  });

  it('does not call the model for an empty request', async () => {
    const create = vi.fn();
    globals.LanguageModel = { availability: async () => 'available', create };
    expect(
      await searchFromWords({ request: '   ', tags, folders }),
    ).toBeUndefined();
    expect(create).not.toHaveBeenCalled();
  });
});
