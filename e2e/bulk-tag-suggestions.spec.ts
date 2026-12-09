import { axe, openLibraryTool, test, expect } from './fixtures';

test('suggests tags for untagged bookmarks, stops on request and adds only reviewed tags', async ({
  page,
  context,
}) => {
  test.setTimeout(90_000);
  // Bundled Chromium has no model, so the Prompt API is stubbed at its boundary.
  await context.addInitScript(() => {
    const target = globalThis as unknown as Record<string, unknown>;
    const prompts: string[] = [];
    target.prompts = prompts;
    target.hangPrompts = false;
    target.LanguageModel = {
      availability: async () => 'available',
      create: async () => ({
        destroy() {},
        prompt: (input: string, { signal }: { signal: AbortSignal }) => {
          prompts.push(input);
          if (target.hangPrompts)
            return new Promise((_resolve, reject) =>
              signal.addEventListener('abort', () =>
                reject(new DOMException('Stopped', 'AbortError')),
              ),
            );
          if (input.includes('Leaf science'))
            return Promise.resolve('{"tags":["Botany"]}');
          if (input.includes('Tomato soup'))
            return Promise.resolve('{"tags":["Recipes","Botany"]}');
          return Promise.resolve('{"tags":[]}');
        },
      }),
    };
  });
  await page.goto('chrome://newtab/');
  await page.getByRole('link', { name: 'Library', exact: true }).click();
  await openLibraryTool(page, 'Folders and tags');
  const manager = page.getByRole('dialog', { name: 'Folders and tags' });
  for (const name of ['Botany', 'Recipes']) {
    await manager
      .getByRole('textbox', { name: 'New tag name', exact: true })
      .fill(name);
    await manager
      .getByRole('button', { name: 'Create tag', exact: true })
      .click();
    await expect(
      manager.getByRole('button', { name: `Edit tag ${name}`, exact: true }),
    ).toBeVisible();
  }
  await manager.getByRole('button', { name: 'Done', exact: true }).click();
  for (const [title, tag] of [
    ['Already tagged', 'Recipes'],
    ['Leaf science', undefined],
    ['Tomato soup', undefined],
  ] as const) {
    await page
      .getByRole('button', { name: 'Add bookmark', exact: true })
      .click();
    const editor = page.getByRole('dialog', { name: 'Save a bookmark' });
    await editor
      .getByRole('textbox', { name: 'Title', exact: true })
      .fill(title);
    await editor
      .getByRole('textbox', { name: 'URL', exact: true })
      .fill(`https://example.com/${title.replaceAll(' ', '-')}`);
    if (tag)
      await editor.getByRole('checkbox', { name: tag, exact: true }).check();
    await editor
      .getByRole('button', { name: 'Save bookmark', exact: true })
      .click();
    await expect(editor).toHaveCount(0);
  }

  await openLibraryTool(page, 'Suggest tags');
  const dialog = page.getByRole('dialog', { name: 'Suggest tags' });
  await expect(
    dialog.getByText('2 untagged bookmarks to check.'),
  ).toBeVisible();
  await page.evaluate(() => {
    (globalThis as unknown as { hangPrompts: boolean }).hangPrompts = true;
  });
  await dialog
    .getByRole('button', { name: 'Suggest tags', exact: true })
    .click();
  await expect(dialog.getByRole('status')).toHaveText('Checking 1 of 2…');
  await dialog.getByRole('button', { name: 'Stop', exact: true }).click();
  await expect(dialog.getByRole('status')).toContainText(
    'Stopped after 0 of 2 bookmarks.',
  );
  await page.evaluate(() => {
    (globalThis as unknown as { hangPrompts: boolean }).hangPrompts = false;
  });

  await dialog
    .getByRole('button', { name: 'Suggest again', exact: true })
    .click();
  await expect(dialog.getByRole('status')).toContainText(
    'Checked 2 bookmarks.',
  );
  const leaf = dialog.getByRole('group', { name: 'Leaf science' });
  const soup = dialog.getByRole('group', { name: 'Tomato soup' });
  await expect(leaf.getByRole('checkbox', { name: 'Botany' })).toBeChecked();
  await expect(soup.getByRole('checkbox', { name: 'Recipes' })).toBeChecked();
  await soup.getByRole('checkbox', { name: 'Botany' }).uncheck();
  expect(
    await page.evaluate(
      () => (globalThis as unknown as { prompts: string[] }).prompts,
    ),
  ).not.toContainEqual(expect.stringContaining('Already tagged'));
  expect((await axe(page).analyze()).violations).toEqual([]);

  await dialog
    .getByRole('button', { name: 'Add tags to 2 bookmarks', exact: true })
    .click();
  await expect(dialog.getByRole('status')).toHaveText(
    'Tags added to 2 bookmarks.',
  );
  await dialog.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  const card = (title: string) =>
    page
      .getByRole('listitem')
      .filter({ has: page.getByRole('link', { name: new RegExp(title) }) });
  await expect(card('Leaf science')).toContainText('Botany');
  await expect(card('Tomato soup')).toContainText('Recipes');
  await expect(card('Tomato soup')).not.toContainText('Botany');
});
