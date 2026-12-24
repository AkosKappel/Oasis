import type { Page } from '@playwright/test';
import {
  expect,
  openLibraryTool,
  openSettingsPage,
  settleTransitions,
  axe,
  test,
} from './fixtures';

async function openLibrary(page: Page) {
  await page.goto('chrome://newtab/');
  await page.getByRole('link', { name: 'Library', exact: true }).click();
}
async function importLinks(page: Page, links: string) {
  await openLibraryTool(page, 'Import links');
  const dialog = page.getByRole('dialog', { name: 'Import links' });
  await dialog.getByLabel('Links', { exact: true }).fill(links);
  await dialog.getByRole('button', { name: 'Import links' }).click();
  await expect(dialog.getByText(/^Added \d+ links?\./)).toBeVisible();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
}

test('Enter in a nested search field does not submit the surrounding form', async ({
  page,
}) => {
  await openLibrary(page);
  await openLibraryTool(page, 'Folders and tags');
  const manager = page.getByRole('dialog', { name: 'Folders and tags' });
  const name = manager.getByRole('textbox', { name: 'New folder name' });
  await name.fill('Reading');
  await manager.getByRole('button', { name: /^Folder icon/ }).click();
  await expect(
    page.getByRole('searchbox', { name: 'Search icons' }),
  ).toBeFocused();
  await page.keyboard.type('books');
  await page.keyboard.press('Enter');
  await expect(
    manager.getByRole('button', { name: /^Folder icon/ }),
  ).toHaveAccessibleName('Folder icon Books');
  await expect(name).toHaveValue('Reading');
  await manager.getByRole('button', { name: 'Create folder' }).click();
  await expect(name).toBeFocused();
  await manager.getByRole('button', { name: 'Edit folder Reading' }).click();
  await expect(
    manager.getByRole('textbox', { name: 'Rename folder' }),
  ).toBeFocused();
  await manager.getByRole('button', { name: 'Done' }).click();

  await page
    .getByRole('button', { name: 'Saved searches', exact: true })
    .click();
  const searches = page.getByRole('dialog', { name: 'Saved searches' });
  await searches.getByRole('textbox', { name: 'Search name' }).fill('Guides');
  await searches.getByText('Build with filters', { exact: true }).click();
  await searches.getByRole('textbox', { name: 'Contains text' }).fill('guide');
  await page.keyboard.press('Enter');
  await expect(
    searches.getByRole('textbox', { name: 'Search name' }),
  ).toHaveValue('Guides');
  await expect(searches.getByRole('textbox', { name: /query/i })).toHaveValue(
    /guide/,
  );
});

test('a running session keeps its controls when the Focus section is hidden', async ({
  page,
}) => {
  await page.goto('chrome://newtab/');
  await openSettingsPage(page, 'Home layout');
  const layout = page.getByRole('dialog', { name: 'Home layout' });
  await layout.getByRole('checkbox', { name: /^Show .*focus/i }).uncheck();
  await layout.getByRole('button', { name: 'Save layout' }).click();
  await expect(layout).toHaveCount(0);
  await page.getByRole('button', { name: 'Focus mode', exact: true }).click();
  await page.getByRole('button', { name: 'Start focus', exact: true }).click();
  await page.getByRole('button', { name: 'Pause focus', exact: true }).click();
  await expect(
    page.getByRole('searchbox', { name: 'Search bookmarks' }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Resume focus', exact: true }),
  ).toBeVisible();
});

test('the same address can be saved from search twice, and a typed tag is kept', async ({
  page,
}) => {
  await openLibrary(page);
  const editor = page.getByRole('dialog', { name: 'Save a bookmark' });
  const openFromSearch = async () => {
    await page.keyboard.press('Control+k');
    await page
      .getByRole('combobox', { name: 'Search bookmarks and actions' })
      .fill('https://docs.example/page');
    await page.getByRole('option', { name: /^Save/ }).click();
    await expect(editor).toBeVisible();
  };
  await openFromSearch();
  await editor.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(editor).toHaveCount(0);
  await openFromSearch();
  await editor.getByRole('textbox', { name: 'New tag' }).fill('manuals');
  await editor
    .getByRole('button', { name: 'Save bookmark', exact: true })
    .click();
  await expect(editor).toHaveCount(0);
  await expect(
    page.getByRole('list', { name: 'Bookmarks', exact: true }),
  ).toContainText('manuals');

  // The only bookmark has nothing related: that is not an empty library.
  await page.getByRole('button', { name: /^Related to/ }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'No related bookmarks' }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Save your first bookmark' }),
  ).toHaveCount(0);
});

test('moving a bookmark by button keeps the focus and the loaded results', async ({
  page,
}) => {
  await openLibrary(page);
  await importLinks(
    page,
    Array.from(
      { length: 65 },
      (_, index) =>
        `https://example.com/${index} | Link ${String(index).padStart(2, '0')}`,
    ).join('\n'),
  );
  await page
    .getByRole('button', { name: 'Organize by dragging', exact: true })
    .click();
  await page
    .getByRole('combobox', { name: 'Sort by', exact: true })
    .selectOption('manual');
  const cards = page
    .getByRole('list', { name: 'Bookmarks', exact: true })
    .locator(':scope > li');
  await expect(cards).toHaveCount(60);
  await page.getByRole('button', { name: /^Show more/ }).click();
  await expect(cards).toHaveCount(65);
  const second = await cards.nth(1).locator('a span').first().textContent();
  const up = page.getByRole('button', {
    name: `Move up: ${second}`,
    exact: true,
  });
  await up.click();
  await expect(cards.first()).toContainText(second!);
  await expect(up).toBeDisabled();
  await expect(up).toBeFocused();
  await expect(cards).toHaveCount(65);
});

test('the link menu works with arrow keys', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openLibrary(page);
  await importLinks(page, 'https://one.example/ | One');
  await page.getByRole('link', { name: 'Oasis home', exact: true }).click();
  await page.getByRole('button', { name: 'Links', exact: true }).click();
  const panel = page.locator('#home-links');
  await panel.getByRole('link', { name: /One/ }).first().hover();
  await panel
    .getByRole('button', { name: 'More actions for One' })
    .first()
    .click();
  const items = page
    .getByRole('menu', { name: 'Actions for One' })
    .getByRole('menuitem');
  await expect(items.first()).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(items.nth(1)).toBeFocused();
  await page.keyboard.press('End');
  await expect(items.last()).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(items.first()).toBeFocused();
  await settleTransitions(page);
  expect((await axe(page).include('#home-links').analyze()).violations).toEqual(
    [],
  );
  await page.keyboard.press('Escape');
  await expect(
    panel.getByRole('button', { name: 'More actions for One' }).first(),
  ).toBeFocused();
});
