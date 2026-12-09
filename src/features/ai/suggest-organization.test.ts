import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Bookmark, Folder, Tag } from '@/types/entities';
import {
  MAX_PROMPT_TAGS,
  organizationPrompt,
  organizationSchema,
  parseOrganizationAnswer,
  suggestOrganization,
  untaggedBookmarks,
} from './suggest-organization';

const globals = globalThis as Record<string, unknown>;

afterEach(() => {
  delete globals.LanguageModel;
});

function tag(id: string, name: string, deletedAt?: number): Tag {
  return {
    id,
    name,
    color: '#286443',
    spaceId: 's',
    createdAt: 1,
    updatedAt: 1,
    deletedAt,
  };
}
function folder(id: string, name: string, parentId?: string): Folder {
  return {
    id,
    name,
    parentId,
    spaceId: 's',
    sortOrder: 0,
    createdAt: 1,
    updatedAt: 1,
  };
}

const tags = [tag('t1', 'Botany'), tag('t2', 'Recipes'), tag('t3', 'Old', 5)];
const folders = [folder('f1', 'Reading'), folder('f2', 'Science', 'f1')];

describe('organizationSchema', () => {
  it('only allows the given names and caps the tag count', () => {
    expect(organizationSchema(['Botany'], ['Reading'])).toEqual({
      type: 'object',
      properties: {
        tags: {
          type: 'array',
          items: { type: 'string', enum: ['Botany'] },
          maxItems: 3,
        },
        folder: { type: 'string', enum: ['Reading', 'No folder'] },
      },
      required: ['tags', 'folder'],
      additionalProperties: false,
    });
  });

  it('leaves out a property with nothing to choose from', () => {
    const schema = organizationSchema([], ['Reading']);
    expect(Object.keys(schema.properties)).toEqual(['folder']);
    expect(schema.required).toEqual(['folder']);
  });
});

describe('organizationPrompt', () => {
  it('describes the page by title, site, description and trimmed text', () => {
    const prompt = organizationPrompt(
      {
        title: 'Plant notes',
        url: 'https://sample.example/plants',
        description: ' How leaves work ',
        text: 'Leaves turn light into sugar. '.repeat(500),
      },
      100,
    );
    expect(prompt).toContain('Title: Plant notes');
    expect(prompt).toContain('Website: sample.example');
    expect(prompt).toContain('Description: How leaves work');
    expect(prompt.split('Page text:\n')[1]!.length).toBeLessThanOrEqual(100);
  });

  it('leaves out empty parts and the text when the budget is zero', () => {
    const prompt = organizationPrompt(
      { title: 'Plant notes', url: 'not a url', text: 'Some text.' },
      0,
    );
    expect(prompt).toBe('Title: Plant notes\nWebsite: not a url');
  });
});

describe('parseOrganizationAnswer', () => {
  it('maps names to current IDs, ignoring case and duplicates', () => {
    expect(
      parseOrganizationAnswer(
        '{"tags":["botany","Botany","Recipes"],"folder":"Reading / Science"}',
        tags,
        folders,
      ),
    ).toEqual({ tagIds: ['t1', 't2'], folderId: 'f2' });
  });

  it('drops unknown, deleted and malformed values', () => {
    expect(
      parseOrganizationAnswer(
        '{"tags":["Old","Gardening",7],"folder":"No folder"}',
        tags,
        folders,
      ),
    ).toEqual({ tagIds: [] });
    expect(parseOrganizationAnswer('not json', tags, folders)).toEqual({
      tagIds: [],
    });
    expect(parseOrganizationAnswer('null', tags, folders)).toEqual({
      tagIds: [],
    });
  });
});

describe('suggestOrganization', () => {
  it('constrains the answer to existing names and releases the session', async () => {
    const destroy = vi.fn();
    const prompt = vi.fn(async () => '{"tags":["Botany"],"folder":"Reading"}');
    const create = vi.fn(async () => ({ destroy, prompt }));
    globals.LanguageModel = { availability: async () => 'available', create };
    const result = await suggestOrganization({
      page: { title: 'Plant notes', url: 'https://sample.example/plants' },
      tags,
      folders,
    });
    expect(result).toEqual({ tagIds: ['t1'], folderId: 'f1' });
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        initialPrompts: [expect.objectContaining({ role: 'system' })],
      }),
    );
    const [, options] = prompt.mock.calls[0] as unknown as [
      string,
      {
        responseConstraint: {
          properties: { tags: { items: { enum: string[] } } };
        };
      },
    ];
    expect(options.responseConstraint.properties.tags.items.enum).toEqual([
      'Botany',
      'Recipes',
    ]);
    expect(destroy).toHaveBeenCalledOnce();
  });

  it('caps the tag list offered to the model', async () => {
    const many = Array.from({ length: MAX_PROMPT_TAGS + 20 }, (_, index) =>
      tag(`t${index}`, `Tag ${String(index).padStart(3, '0')}`),
    );
    let offered: string[] = [];
    globals.LanguageModel = {
      availability: async () => 'available',
      create: async () => ({
        destroy() {},
        prompt: async (
          _input: string,
          options: {
            responseConstraint: {
              properties: { tags: { items: { enum: string[] } } };
            };
          },
        ) => {
          offered = options.responseConstraint.properties.tags.items.enum;
          return '{"tags":[]}';
        },
      }),
    };
    await suggestOrganization({
      page: { title: 'Page', url: 'https://example.com' },
      tags: many,
      folders: [],
    });
    expect(offered).toHaveLength(MAX_PROMPT_TAGS);
  });

  it('retries with less page text when the context overflows', async () => {
    const inputs: string[] = [];
    globals.LanguageModel = {
      availability: async () => 'available',
      create: async () => ({
        destroy() {},
        prompt: async (input: string) => {
          inputs.push(input);
          if (inputs.length === 1)
            throw new DOMException('Too long', 'QuotaExceededError');
          return '{"tags":["Recipes"]}';
        },
      }),
    };
    const result = await suggestOrganization({
      page: {
        title: 'Soup',
        url: 'https://example.com',
        text: 'Simmer the onions slowly. '.repeat(400),
      },
      tags,
      folders: [],
    });
    expect(result).toEqual({ tagIds: ['t2'] });
    expect(inputs[1]!.length).toBeLessThan(inputs[0]!.length);
  });

  it('does not call the model when there is nothing to choose from', async () => {
    const create = vi.fn();
    globals.LanguageModel = { availability: async () => 'available', create };
    expect(
      await suggestOrganization({
        page: { title: 'Page', url: 'https://example.com' },
        tags: [],
        folders: [],
      }),
    ).toEqual({ tagIds: [] });
    expect(create).not.toHaveBeenCalled();
  });
});

describe('untaggedBookmarks', () => {
  it('keeps untagged active bookmarks in order and caps the run', () => {
    const make = (id: string, tagIds: string[], deletedAt?: number) =>
      ({ id, tags: tagIds, deletedAt }) as unknown as Bookmark;
    const list = [
      make('a', []),
      make('b', ['t1']),
      make('c', [], 9),
      make('d', []),
      make('e', []),
    ];
    expect(untaggedBookmarks(list, 2)).toEqual({
      rows: [list[0], list[3]],
      total: 3,
    });
  });
});
