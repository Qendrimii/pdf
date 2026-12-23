import type { Page } from '@playwright/test';
import { twoLayer } from '../src/engine/testing/pdfs';
import { addPdf, expect, pdfFile, test, uniqueName } from './local';

const row = (page: Page, name: string) => page.getByRole('listitem').filter({ hasText: name });
const choose = async (page: Page, name: string, action: string) => {
  await row(page, name).getByRole('button', { name: 'More' }).click();
  await page.getByRole('menuitem', { name: action }).click();
};

test('a PDF dropped on the page is added and opened, and listed afterwards', async ({ page }) => {
  const name = uniqueName('Dropped');
  await page.goto('/');
  const files = await page.evaluateHandle(
    ([data, file]) => {
      const transfer = new DataTransfer();
      transfer.items.add(
        new File([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], file, { type: 'application/pdf' }),
      );
      return transfer;
    },
    [Buffer.from(twoLayer()).toString('base64'), `${name}.pdf`],
  );
  await page.getByText('Drop a PDF anywhere on this page').dispatchEvent('drop', { dataTransfer: files });
  await expect(page).toHaveURL(/\/documents\/\w+/);

  await page.goto('/');
  await expect(row(page, name)).toContainText('2 pages');
  await expect(row(page, name)).toContainText('v1');
  await expect(row(page, name)).toContainText('today');
  await row(page, name).getByRole('link', { name }).click();
  await expect(page).toHaveURL(/\/documents\/\w+/);
});

test('rename, versions, download and delete', async ({ page }) => {
  const [name, renamed] = [uniqueName('Before'), uniqueName('After')];
  const original = twoLayer();
  await addPdf(page, name, original);
  await page.goto('/');

  await choose(page, name, 'Rename');
  await page.getByRole('textbox', { name: 'Name' }).fill(renamed);
  await page.getByRole('textbox', { name: 'Name' }).press('Enter');
  await expect(row(page, renamed)).toBeVisible();
  await expect(row(page, name)).toHaveCount(0);

  await choose(page, renamed, 'Versions');
  const link = page.getByRole('dialog').getByRole('link', { name: 'Download version 1' });
  const downloading = page.waitForEvent('download');
  await link.click();
  expect((await downloading).suggestedFilename()).toBe(`${renamed} (version 1).pdf`);
  // Read from the same address: security software can hold a downloaded file back for a while.
  const bytes = await link.evaluate(async (a: HTMLAnchorElement) => [
    ...new Uint8Array(await (await fetch(a.href)).arrayBuffer()),
  ]);
  expect(Buffer.from(bytes).equals(Buffer.from(original))).toBe(true);
  await page.keyboard.press('Escape');

  await choose(page, renamed, 'Delete');
  await expect(page.getByRole('dialog')).toContainText('every version');
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
  await expect(row(page, renamed)).toBeVisible();
  await choose(page, renamed, 'Delete');
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(row(page, renamed)).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Library' })).toBeVisible();
  await expect(row(page, renamed)).toHaveCount(0);
});

test('a file that is not a PDF adds nothing and says so', async ({ page }) => {
  const name = uniqueName('Fake');
  await page.goto('/');
  await page.locator('input[type=file]').setInputFiles(pdfFile(name, new TextEncoder().encode('just text')));
  await expect(page.getByText('is not a PDF, or it is damaged')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Library' })).toBeVisible();
  await expect(row(page, name)).toHaveCount(0);
});

test('says when the library is not running, and recovers', async ({ page }) => {
  // What the web server answers when it can't reach the API.
  await page.route('**/api/documents', (route) => route.fulfill({ status: 500, body: '' }));
  await page.goto('/');
  await expect(page.getByText('The library is not running')).toBeVisible();
  await page.unroute('**/api/documents');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByText('The library is not running')).toHaveCount(0);
});

test('the tools are listed, and what they make can go into the library', async ({ page }) => {
  const name = uniqueName('Pages');
  await page.goto('/');
  await page.getByRole('link', { name: /^Arrange pages/ }).click();
  await page.locator('input[type=file]').setInputFiles(pdfFile(name, twoLayer()));
  await page.getByRole('button', { name: 'Remove page 1' }).click();
  await page.getByRole('button', { name: 'Make the new PDF' }).click();
  await page.getByRole('button', { name: 'Edit the text' }).click();
  await expect(page).toHaveURL(/\/documents\/\w+/);
  await page.goto('/');
  await expect(row(page, `${name} (arranged)`)).toContainText('1 page');
});

test('several PDFs dropped at once are not ignored without a word', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Open a PDF' })).toBeVisible();
  const dropped = await page.evaluateHandle(() => {
    const files = new DataTransfer();
    for (const name of ['One.pdf', 'Two.pdf']) files.items.add(new File(['x'], name, { type: 'application/pdf' }));
    return files;
  });
  await page.getByRole('heading', { name: 'Library' }).dispatchEvent('drop', { dataTransfer: dropped });
  await expect(page.getByText('Choose one file at a time.')).toBeVisible();
});
