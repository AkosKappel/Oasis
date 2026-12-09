import { axe, openLibraryTool, test, expect } from './fixtures';

test('suggests existing tags and a folder from the page with on-device AI', async ({
  page,
  context,
}) => {
  // Bundled Chromium has no model, so the Prompt API is stubbed at its boundary.
  await context.addInitScript(() => {
    const target = globalThis as unknown as Record<string, unknown>;
    const prompts: { input: string; constraint: unknown }[] = [];
    target.prompts = prompts;
    target.LanguageModel = {
      availability: async () => 'available',
      create: async () => ({
        destroy() {},
        prompt: async (
          input: string,
          options: { responseConstraint: unknown },
        ) => {
          prompts.push({ input, constraint: options.responseConstraint });
          // An invented tag shows that answers are checked against the library.
          return prompts.length === 1
            ? '{"tags":["Botany","Gardening"],"folder":"Reading / Science"}'
            : '{"tags":[],"folder":"No folder"}';
        },
      }),
    };
  });
  await page.goto('chrome://newtab/');
  await page.getByRole('link', { name: 'Library', exact: true }).click();
  await openLibraryTool(page, 'Folders and tags');
  const manager = page.getByRole('dialog', { name: 'Folders and tags' });
  for (const [name, parent] of [
    ['Reading', undefined],
    ['Science', 'Reading'],
  ] as const) {
    await manager
      .getByRole('textbox', { name: 'New folder name', exact: true })
      .fill(name);
    if (parent)
      await manager
        .getByRole('combobox', { name: 'Parent folder', exact: true })
        .selectOption({ label: parent });
    await manager
      .getByRole('button', { name: 'Create folder', exact: true })
      .click();
    await expect(
      manager.getByRole('button', {
        name: `Edit folder ${parent ? `${parent} / ` : ''}${name}`,
        exact: true,
      }),
    ).toBeVisible();
  }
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

  await page.getByRole('button', { name: 'Add bookmark', exact: true }).click();
  const editor = page.getByRole('dialog', { name: 'Save a bookmark' });
  await editor
    .getByRole('textbox', { name: 'Title', exact: true })
    .fill('How leaves make sugar');
  await editor
    .getByRole('textbox', { name: 'URL', exact: true })
    .fill('https://sample.example/photosynthesis');
  await editor
    .getByRole('textbox', { name: 'Description' })
    .fill('Photosynthesis explained for gardeners.');
  await editor
    .getByRole('button', { name: 'Suggest from the page', exact: true })
    .click();
  await expect(
    editor.getByText('Choose suggestions before saving.', { exact: true }),
  ).toBeVisible();
  const suggestions = editor.getByRole('list', {
    name: 'Suggestions from the page',
  });
  await expect(suggestions.getByRole('button')).toHaveText([
    'Use folder Reading / Science',
    'Add tag Botany',
  ]);
  const [request] = await page.evaluate(
    () =>
      (
        globalThis as unknown as {
          prompts: {
            input: string;
            constraint: { properties: { tags: { items: { enum: string[] } } } };
          }[];
        }
      ).prompts,
  );
  expect(request?.input).toContain('Description: Photosynthesis explained');
  expect(request?.constraint.properties.tags.items.enum).toEqual([
    'Botany',
    'Recipes',
  ]);
  expect((await axe(page).analyze()).violations).toEqual([]);

  await suggestions
    .getByRole('button', { name: 'Use folder Reading / Science' })
    .click();
  await suggestions.getByRole('button', { name: 'Add tag Botany' }).click();
  await expect(
    editor.getByRole('combobox', { name: 'Folder', exact: true }),
  ).toHaveValue(/.+/);
  await expect(
    editor.getByRole('checkbox', { name: 'Botany', exact: true }),
  ).toBeChecked();
  await expect(
    editor.getByRole('checkbox', { name: 'Recipes', exact: true }),
  ).not.toBeChecked();

  await editor
    .getByRole('button', { name: 'Suggest from the page', exact: true })
    .click();
  await expect(
    editor.getByText('None of your tags or folders fit this page.', {
      exact: true,
    }),
  ).toBeVisible();
  await editor
    .getByRole('button', { name: 'Save bookmark', exact: true })
    .click();
  await expect(editor).toHaveCount(0);
  const card = page
    .getByRole('listitem')
    .filter({ has: page.getByRole('link', { name: /How leaves make sugar/ }) });
  await expect(card).toContainText('Botany');
  await expect(card).toContainText('Science');
});
