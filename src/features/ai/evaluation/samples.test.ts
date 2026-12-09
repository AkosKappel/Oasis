import { describe, expect, it } from 'vitest';
import { folderPaths } from '@/features/organization/folder-tree';
import {
  SAMPLE_FOLDERS,
  SAMPLE_PAGES,
  SAMPLE_TAGS,
  sampleLibrary,
  scoreRun,
} from './samples';

describe('sample set', () => {
  it('only expects tags and folders from the sample library', () => {
    for (const sample of SAMPLE_PAGES) {
      for (const tag of sample.tags) expect(SAMPLE_TAGS).toContain(tag);
      if (sample.folder) expect(SAMPLE_FOLDERS).toContain(sample.folder);
      expect(sample.tags.length).toBeLessThanOrEqual(3);
    }
  });

  it('builds records whose folder paths match the listed paths', () => {
    const { tags, folders } = sampleLibrary();
    expect(tags.map((tag) => tag.name)).toEqual(SAMPLE_TAGS);
    expect([...folderPaths(folders).values()]).toEqual(SAMPLE_FOLDERS);
  });
});

describe('scoreRun', () => {
  it('reports precision, recall, folder accuracy and average time', () => {
    const [first, second] = SAMPLE_PAGES;
    expect(
      scoreRun([
        // Rust right, Databases wrong, Tutorial missed, folder right.
        {
          sample: first!,
          tags: ['Rust', 'Databases'],
          folder: first!.folder,
          milliseconds: 1000,
        },
        // Nothing suggested, folder wrong, failed call.
        { sample: second!, tags: [], milliseconds: 3000, error: 'Timed out' },
      ]),
    ).toEqual({
      samples: 2,
      errors: 1,
      tagPrecision: 50,
      tagRecall: 25,
      folderAccuracy: 50,
      averageMilliseconds: 2000,
    });
  });

  it('counts an empty run as perfect rather than dividing by zero', () => {
    expect(scoreRun([])).toMatchObject({
      tagPrecision: 100,
      tagRecall: 100,
      averageMilliseconds: 0,
    });
  });
});
