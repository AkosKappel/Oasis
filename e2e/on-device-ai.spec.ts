import { axe, openSettingsPage, test, expect } from './fixtures';

test('On-device AI settings show device support and download the model on request', async ({
  page,
  context,
}) => {
  // Bundled Chromium has no model, so the browser APIs are stubbed at their boundary.
  await context.addInitScript(() => {
    const target = globalThis as unknown as Record<string, unknown>;
    let summarizer = 'downloadable',
      finish = () => {};
    target.Summarizer = {
      availability: async () => summarizer,
      create: (options: {
        monitor: (monitor: {
          addEventListener: (
            type: string,
            listener: (event: { loaded: number }) => void,
          ) => void;
        }) => void;
      }) =>
        new Promise((resolve) => {
          let report: (event: { loaded: number }) => void = () => {};
          options.monitor({
            addEventListener: (_type, listener) => (report = listener),
          });
          report({ loaded: 0.25 });
          finish = () => {
            report({ loaded: 1 });
            summarizer = 'available';
            resolve({ destroy() {} });
          };
        }),
    };
    target.LanguageModel = { availability: async () => 'unavailable' };
    target.finishModelDownload = () => finish();
  });
  await page.goto('chrome://newtab/');
  await openSettingsPage(page, 'On-device AI');
  const summaries = page
    .getByRole('listitem')
    .filter({ hasText: 'Page summaries' });
  const suggestions = page
    .getByRole('listitem')
    .filter({ hasText: 'Tag and folder suggestions' });
  await expect(summaries.getByRole('status')).toHaveText('Ready to download.');
  await expect(suggestions.getByRole('status')).toContainText(
    'This device cannot run it.',
  );
  await expect(suggestions.getByRole('button')).toHaveCount(0);
  expect((await axe(page).analyze()).violations).toEqual([]);

  await summaries
    .getByRole('button', { name: 'Download model', exact: true })
    .click();
  await expect(summaries.getByRole('status')).toHaveText(
    'Downloading the model: 25%',
  );
  await expect(
    page.getByRole('progressbar', { name: 'Page summaries download progress' }),
  ).toBeVisible();
  await page.evaluate(() =>
    (
      globalThis as unknown as { finishModelDownload: () => void }
    ).finishModelDownload(),
  );
  await expect(summaries.getByRole('status')).toHaveText('Ready to use.');
  await expect(summaries.getByRole('button')).toHaveCount(0);
});
