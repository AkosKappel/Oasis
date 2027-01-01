import { describe, expect, it } from 'vitest';
import { parseLinkText } from './parse-link-text';

const links = (text: string, folder?: string) =>
  parseLinkText(text, folder).bookmarks.map(({ input, folder }) => [
    input.url,
    input.title,
    folder,
  ]);

describe('parseLinkText', () => {
  it('reads plain URLs, Markdown, CSV, TSV and "url | title" lines', () => {
    expect(
      links(
        [
          'https://a.example/',
          '- [Docs](https://b.example/docs)',
          'title,url',
          '"Hello, world",https://c.example/',
          'https://d.example/\tTabbed',
          'https://e.example/ | OneTab title',
          'See https://f.example/page.',
        ].join('\n'),
      ),
    ).toEqual([
      ['https://a.example/', 'a.example', undefined],
      ['https://b.example/docs', 'Docs', undefined],
      ['https://c.example/', 'Hello, world', undefined],
      ['https://d.example/', 'Tabbed', undefined],
      ['https://e.example/', 'OneTab title', undefined],
      ['https://f.example/page', 'See', undefined],
    ]);
  });

  it('keeps parentheses that belong to an address', () => {
    const url = 'https://en.wikipedia.org/wiki/Mercury_(planet)';
    for (const text of [url, `(see ${url}).`, `[Mercury](${url})`])
      expect(links(text)[0]![0]).toBe(url);
    expect(links('(https://a.example/x).')[0]![0]).toBe('https://a.example/x');
  });

  it('reads CSV addresses from any column', () => {
    const expected = [
      ['https://a.example/', 'Hello, world', undefined],
      ['https://b.example/@48.1,17.1', 'Map', undefined],
    ];
    for (const text of [
      'url,title,tags\nhttps://a.example/,"Hello, world",one\n"https://b.example/@48.1,17.1",Map,two',
      'id;Title;URL;note\r\n1;Hello, world;https://a.example/;"two\nlines"\r\n2;Map;https://b.example/@48.1,17.1;x',
      'https://a.example/,"Hello, world"\n"https://b.example/@48.1,17.1",Map',
      '"Hello, world",https://a.example/,one\nMap,"https://b.example/@48.1,17.1",two',
    ])
      expect(links(text)).toEqual(expected);
  });

  it('keeps commas in addresses that are not in a CSV', () => {
    const map = 'https://maps.example/@48.1,17.1,15z';
    for (const text of [map, `${map}\n${map}?b`, `${map} | My map`])
      expect(links(text)[0]![0]).toBe(map);
  });

  it('keeps a CSV row whose title has unquoted commas', () => {
    expect(links('title,url\nHello, world,https://a.example/')).toEqual([
      ['https://a.example/', 'Hello, world', undefined],
    ]);
  });

  it('reads nested JSON exports and skips duplicates', () => {
    const json = JSON.stringify({
      children: [
        { title: 'One', uri: 'https://one.example/' },
        { name: 'Two', url: 'https://two.example/' },
        'https://one.example/',
      ],
    });
    expect(links(json)).toEqual([
      ['https://one.example/', 'One', undefined],
      ['https://two.example/', 'Two', undefined],
    ]);
  });

  it('puts links in the chosen folder and counts unsafe ones', () => {
    const plan = parseLinkText(
      'https://ok.example/\n[x](javascript:alert(1))\nhttp://[bad/',
      ' Reading ',
    );
    expect(plan.folders).toEqual([
      { name: 'Reading', parent: undefined, createdAt: undefined },
    ]);
    expect(plan.bookmarks).toHaveLength(1);
    expect(plan.bookmarks[0]!.folder).toBe(0);
    expect(plan.skipped).toBe(1);
  });

  it('explains when nothing can be imported', () => {
    expect(() => parseLinkText('just words')).toThrow('No links found');
  });
});
