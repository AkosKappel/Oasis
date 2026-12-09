import { checkAi } from '@/features/ai/on-device-ai';
import { suggestOrganization } from '@/features/ai/suggest-organization';
import {
  SAMPLE_PAGES,
  sampleLibrary,
  scoreRun,
  type SampleResult,
} from '@/features/ai/evaluation/samples';
import { folderPaths } from '@/features/organization/folder-tree';

const run = document.querySelector<HTMLButtonElement>('#run')!;
const copy = document.querySelector<HTMLButtonElement>('#copy')!;
const status = document.querySelector<HTMLElement>('#status')!;
const summary = document.querySelector<HTMLElement>('#summary')!;
const rows = document.querySelector<HTMLElement>('#rows')!;
let results: SampleResult[] = [];

function cell(row: HTMLElement, text: string, className?: string) {
  const td = document.createElement('td');
  td.textContent = text;
  if (className) td.className = className;
  row.append(td);
}

function addRow(result: SampleResult) {
  const row = document.createElement('tr');
  cell(row, result.sample.title);
  cell(row, result.sample.tags.join(', ') || '(none)');
  cell(
    row,
    result.error ??
      (result.tags
        .map((tag) => (result.sample.tags.includes(tag) ? tag : `✗ ${tag}`))
        .join(', ') ||
        '(none)'),
    result.error ? 'miss' : undefined,
  );
  cell(row, result.sample.folder ?? '(none)');
  cell(
    row,
    result.folder ?? '(none)',
    result.folder === result.sample.folder ? 'hit' : 'miss',
  );
  cell(row, `${(result.milliseconds / 1000).toFixed(1)} s`);
  rows.append(row);
}

run.addEventListener('click', async () => {
  const state = await checkAi('languageModel');
  if (state !== 'available') {
    status.textContent = `The Prompt API is not ready in this browser (status: ${state}).`;
    return;
  }
  run.disabled = true;
  copy.disabled = true;
  rows.replaceChildren();
  summary.replaceChildren();
  results = [];
  const { tags, folders } = sampleLibrary();
  const tagNames = new Map(tags.map((tag) => [tag.id, tag.name]));
  const paths = folderPaths(folders);
  for (const [index, sample] of SAMPLE_PAGES.entries()) {
    status.textContent = `Running ${index + 1} of ${SAMPLE_PAGES.length}…`;
    const started = performance.now();
    let result: SampleResult;
    try {
      const suggestion = await suggestOrganization({
        page: sample,
        tags,
        folders,
      });
      result = {
        sample,
        tags: suggestion.tagIds.map((id) => tagNames.get(id)!),
        folder: suggestion.folderId
          ? paths.get(suggestion.folderId)
          : undefined,
        milliseconds: performance.now() - started,
      };
    } catch (cause) {
      result = {
        sample,
        tags: [],
        milliseconds: performance.now() - started,
        error: cause instanceof Error ? cause.message : String(cause),
      };
    }
    results.push(result);
    addRow(result);
  }
  const score = scoreRun(results);
  status.textContent = 'Done.';
  summary.textContent = `Tag precision ${score.tagPrecision}% · tag recall ${score.tagRecall}% · folder accuracy ${score.folderAccuracy}% · ${score.averageMilliseconds} ms per page · ${score.errors} errors`;
  run.disabled = false;
  copy.disabled = false;
});

copy.addEventListener('click', async () => {
  const report = {
    date: new Date().toISOString(),
    userAgent: navigator.userAgent,
    score: scoreRun(results),
    results: results.map(({ sample, ...rest }) => ({
      title: sample.title,
      expectedTags: sample.tags,
      expectedFolder: sample.folder,
      ...rest,
      milliseconds: Math.round(rest.milliseconds),
    })),
  };
  await navigator.clipboard.writeText(JSON.stringify(report, null, 2));
  status.textContent = 'Results copied.';
});
