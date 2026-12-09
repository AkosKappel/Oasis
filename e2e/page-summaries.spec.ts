import { axe, test, expect } from './fixtures';

test('summarizes page text into the description on request and from a saved copy', async ({
  context,
  page,
}) => {
  test.setTimeout(60_000);
  await context.route('https://sample.example/**', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<html lang="de"><title>Plant notes</title><article><h1>Plant notes</h1><p>Leaves turn light into sugar through photosynthesis.</p></article></html>',
    }),
  );
  await page.goto('chrome://newtab/');
  const extensionUrl = page.url();
  const source = await context.newPage();
  await source.goto('https://sample.example/plants');
  await context.exposeBinding('readSampleDetails', (_source, fn: string) =>
    source.evaluate(`(${fn})()`),
  );
  // Bundled Chromium has no model, so the Summarizer API is stubbed at its boundary.
  await context.addInitScript(() => {
    const target = globalThis as unknown as Record<string, unknown>;
    const calls: { text: string; outputLanguage: string }[] = [];
    target.summaryCalls = calls;
    target.Summarizer = {
      availability: async () => 'available',
      create: async (options: { outputLanguage: string }) => ({
        destroy() {},
        summarizeStreaming: (
          text: string,
          { signal }: { signal: AbortSignal },
        ) => {
          calls.push({ text, outputLanguage: options.outputLanguage });
          // Each page's second call never finishes, so the test can stop it.
          if (calls.length === 2)
            return new ReadableStream({
              start(controller) {
                controller.enqueue('Partial');
                signal.addEventListener('abort', () =>
                  controller.error(new DOMException('Stopped', 'AbortError')),
                );
              },
            });
          return new ReadableStream({
            start(controller) {
              controller.enqueue('Leaves make ');
              controller.enqueue(
                location.pathname === '/popup.html'
                  ? 'sugar from light (page).'
                  : 'sugar from light (copy).',
              );
              controller.close();
            },
          });
        },
      }),
    };
    if (location.pathname !== '/popup.html') return;
    const api = (
      globalThis as unknown as {
        chrome: {
          tabs: {
            query: () => Promise<unknown[]>;
            get: () => Promise<unknown>;
          };
          permissions: {
            request: () => Promise<boolean>;
            contains: () => Promise<boolean>;
          };
          scripting: {
            executeScript: (options: {
              func: () => unknown;
            }) => Promise<unknown[]>;
          };
        };
      }
    ).chrome;
    api.tabs.query = async () => [
      { id: 7, title: 'Plant notes', url: 'https://sample.example/plants' },
    ];
    api.tabs.get = async () => ({
      id: 7,
      url: 'https://sample.example/plants',
    });
    api.permissions.contains = async () => false;
    api.permissions.request = async () => true;
    api.scripting = {
      executeScript: async (options) => [
        {
          result: await (
            globalThis as unknown as {
              readSampleDetails: (fn: string) => Promise<unknown>;
            }
          ).readSampleDetails(options.func.toString()),
        },
      ],
    };
    const alternate = (
      globalThis as unknown as { browser?: { scripting: typeof api.scripting } }
    ).browser;
    if (alternate) alternate.scripting = api.scripting;
  });
  const popup = await context.newPage();
  await popup.setViewportSize({ width: 400, height: 700 });
  await popup.goto(new URL('/popup.html', extensionUrl).href);
  const summarizeButton = popup.getByRole('button', {
    name: 'Summarize page',
    exact: true,
  });
  await expect(summarizeButton).toHaveCount(0);
  await popup
    .getByRole('button', { name: 'Read page details', exact: true })
    .click();
  const description = popup.getByRole('textbox', { name: 'Description' });
  await description.fill('My own note');
  popup.once('dialog', (dialog) => void dialog.accept());
  await summarizeButton.click();
  await expect(description).toHaveValue('Leaves make sugar from light (page).');
  await expect(popup.getByText('Summary written.')).toBeVisible();
  const [first] = await popup.evaluate(
    () =>
      (
        globalThis as unknown as {
          summaryCalls: { text: string; outputLanguage: string }[];
        }
      ).summaryCalls,
  );
  expect(first?.text).toContain('photosynthesis');
  expect(first?.outputLanguage).toBe('de');
  expect(
    (
      await axe(popup)
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze()
    ).violations,
  ).toEqual([]);
  await popup.getByRole('checkbox', { name: /Keep a text copy/ }).check();
  await popup
    .getByRole('button', { name: 'Save bookmark', exact: true })
    .click();
  await expect(
    popup.getByRole('heading', { name: 'Bookmark saved' }),
  ).toBeVisible();

  // The stub applies to pages loaded after it was added.
  await page.reload();
  await page.getByRole('link', { name: 'Library', exact: true }).click();
  await page.getByRole('button', { name: 'Edit Plant notes' }).click();
  const editor = page.getByRole('dialog', { name: 'Edit bookmark' });
  const saved = editor.getByRole('textbox', { name: 'Description' });
  await expect(saved).toHaveValue('Leaves make sugar from light (page).');
  await expect(editor.getByText('your saved copy of the page')).toBeVisible();
  page.once('dialog', (dialog) => void dialog.accept());
  await editor
    .getByRole('button', { name: 'Summarize page', exact: true })
    .click();
  await expect(saved).toHaveValue('Leaves make sugar from light (copy).');

  page.once('dialog', (dialog) => void dialog.accept());
  await editor
    .getByRole('button', { name: 'Summarize page', exact: true })
    .click();
  await expect(saved).toHaveValue('Partial');
  await expect(
    editor.getByRole('button', { name: 'Save bookmark', exact: true }),
  ).toBeDisabled();
  await editor
    .getByRole('button', { name: 'Stop summary', exact: true })
    .click();
  await expect(editor.getByRole('status')).toHaveText(
    'Summary stopped. The description is unchanged.',
  );
  await expect(saved).toHaveValue('Leaves make sugar from light (copy).');
  await editor
    .getByRole('button', { name: 'Save bookmark', exact: true })
    .click();
  await expect(editor).toHaveCount(0);
  await expect(
    page.getByText('Leaves make sugar from light (copy).'),
  ).toBeVisible();
});
