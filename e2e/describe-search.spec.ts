import { axe, openLibraryTool, test, expect } from './fixtures';

test('turns a plain-words request into a reviewed Library search with on-device AI', async ({
  page,
  context,
}) => {
  // Bundled Chromium has no model, so the Prompt API is stubbed at its boundary.
  await context.addInitScript(() => {
    const target = globalThis as unknown as Record<string, unknown>;
    target.LanguageModel = {
      availability: async () => 'available',
      create: async () => ({
        destroy() {},
        prompt: async (input: string) =>
          JSON.stringify({
            text: '',
            website: '',
            folder: 'Any folder',
            tag: input.includes('later') ? 'Read later' : 'Any tag',
            favoritesOnly: false,
          }),
      }),
    };
  });
  await page.goto('chrome://newtab/');
  await page.getByRole('link', { name: 'Library', exact: true }).click();
  await openLibraryTool(page, 'Folders and tags');
  const manager = page.getByRole('dialog', { name: 'Folders and tags' });
  await manager
    .getByRole('textbox', { name: 'New tag name', exact: true })
    .fill('Read later');
  await manager
    .getByRole('button', { name: 'Create tag', exact: true })
    .click();
  await expect(
    manager.getByRole('button', { name: 'Edit tag Read later', exact: true }),
  ).toBeVisible();
  await manager.getByRole('button', { name: 'Done', exact: true }).click();
  for (const [title, tagged] of [
    ['Long article', true],
    ['Weather service', false],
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
    if (tagged)
      await editor
        .getByRole('checkbox', { name: 'Read later', exact: true })
        .check();
    await editor
      .getByRole('button', { name: 'Save bookmark', exact: true })
      .click();
    await expect(editor).toHaveCount(0);
  }

  const filters = page.getByText('Filters and collections', { exact: true });
  if (await filters.isVisible()) await filters.click();
  await page.getByText('Describe a search', { exact: true }).click();
  const request = page.getByRole('textbox', {
    name: 'What are you looking for?',
  });
  await request.fill('something nice');
  await page.getByRole('button', { name: 'Build search', exact: true }).click();
  await expect(
    page.getByText('No filters found.', { exact: false }),
  ).toBeVisible();

  await request.fill('the things I saved to read later');
  await page.getByRole('button', { name: 'Build search', exact: true }).click();
  await expect(page.getByText('Search: tag:"Read later"')).toBeVisible();
  // Nothing runs until the search is accepted.
  await expect(
    page.getByRole('searchbox', { name: 'Search bookmarks' }),
  ).toHaveValue('');
  expect((await axe(page).analyze()).violations).toEqual([]);
  await page
    .getByRole('button', { name: 'Use this search', exact: true })
    .click();
  await expect(
    page.getByRole('searchbox', { name: 'Search bookmarks' }),
  ).toHaveValue('tag:"Read later"');
  await expect(page.getByRole('link', { name: /Long article/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Weather service/ })).toHaveCount(
    0,
  );
});
