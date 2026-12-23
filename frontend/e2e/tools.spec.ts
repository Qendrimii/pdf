import type { Page } from '@playwright/test';
import JSZip from 'jszip';
import * as mupdf from 'mupdf';
import { PdfSession } from '../src/engine/session';
import { linked, locked, photo, twoLayer } from '../src/engine/testing/pdfs';
import { everything } from '../src/engine/testing/raw';
import { combine } from '../src/engine/combine';
import { download, expect, pdfFile, test } from './local';

const png = (name: string, width: number, height: number) => ({
  name,
  mimeType: 'image/png',
  buffer: Buffer.from(photo(width, height).data),
});
const choose = (page: Page, ...files: { name: string; mimeType: string; buffer: Buffer }[]) =>
  page.locator('input[type=file]').setInputFiles(files);

/** What the Download link gives, read in the page: security software can hold a downloaded file back. */
async function result(page: Page): Promise<{ name: string; bytes: Uint8Array }> {
  const link = page.getByRole('link', { name: 'Download' });
  await expect(link).toBeVisible({ timeout: 30_000 });
  const data = await link.evaluate(async (a: HTMLAnchorElement) => [
    ...new Uint8Array(await (await fetch(a.href)).arrayBuffer()),
  ]);
  return { name: (await link.getAttribute('download'))!, bytes: Uint8Array.from(data) };
}
const open = (bytes: Uint8Array, password?: string) => {
  const opened = PdfSession.open(bytes, password);
  if (opened.status !== 'open') throw new Error(opened.status);
  return opened.session;
};
const words = (bytes: Uint8Array, page = 0) =>
  open(bytes)
    .read(page)
    .lines.map((line) => line.text)
    .join('\n');

test('the home page opens a PDF for editing, and Download gives the changed file', async ({ page }) => {
  await page.goto('/');
  await choose(page, pdfFile('Offer', linked()));
  await page.getByRole('button', { name: 'Edit: First page' }).click();
  await page.getByRole('textbox', { name: 'Text of this line' }).fill('Changed page');
  await page.getByRole('textbox', { name: 'Text of this line' }).press('Enter');
  await expect(page.getByRole('button', { name: 'Edit: Changed page' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save' })).toHaveCount(0);

  // Leaving is only questioned while there are changes that weren't downloaded.
  await page.getByRole('link', { name: 'All tools' }).click();
  await expect(page.getByRole('dialog')).toContainText('not downloaded');
  await page.getByRole('button', { name: 'Stay' }).click();
  const started = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download', exact: true }).click();
  expect((await started).suggestedFilename()).toBe('Offer (edited).pdf');
  await page.getByRole('link', { name: 'All tools' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Change the words in a PDF');
});

test('after a reload the editor says the file has to be chosen again', async ({ page }) => {
  await page.goto('/');
  await choose(page, pdfFile('Offer', linked()));
  await expect(page.getByRole('button', { name: 'Edit: First page' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('alert')).toContainText('Choose it again');
});

test('several files dropped on the home page are ready to merge', async ({ page }) => {
  await page.goto('/');
  await choose(page, pdfFile('One', linked()), pdfFile('Two', twoLayer()));
  await expect(page).toHaveURL(/\/merge$/);
  await expect(page.getByRole('listitem')).toHaveCount(2);
});

test('merge: order can be changed, a locked PDF asks for its password', async ({ page }) => {
  await page.goto('/merge');
  await choose(page, pdfFile('First', linked()), pdfFile('Locked', locked('secret')), png('photo.png', 400, 200));
  await page.getByLabel('Password', { exact: true }).fill('wrong');
  await page.getByRole('button', { name: 'Open' }).click();
  await expect(page.getByRole('alert')).toContainText('not right');
  await page.getByLabel('Password', { exact: true }).fill('secret');
  await page.getByRole('button', { name: 'Open' }).click();
  await expect(page.getByRole('listitem')).toHaveCount(3);
  // Moved with the keyboard: pick up, go left, put down.
  await page.getByRole('listitem').nth(1).getByRole('button', { name: /^Move/ }).focus();
  await page.keyboard.press('Space');
  await page.waitForTimeout(300);
  await page.keyboard.press('ArrowLeft');
  await page.waitForTimeout(300);
  await page.keyboard.press('Space');
  await expect(page.getByRole('listitem').first()).toContainText('Locked');
  await page.getByRole('button', { name: 'Merge 3 files' }).click();
  const { name, bytes } = await result(page);
  expect(name).toBe('Locked (merged).pdf');
  expect(open(bytes).info().pages).toHaveLength(4);
  expect(words(bytes)).toBe('Protected text');
});

test('split: pages are picked by clicking or typing', async ({ page }) => {
  await page.goto('/split');
  await choose(page, pdfFile('Report', combine([1, 2].map(() => ({ kind: 'pdf', bytes: linked() })))));
  await page.getByRole('button', { name: 'Page 2', exact: true }).click();
  await page.getByRole('button', { name: 'Page 3', exact: true }).click();
  await expect(page.getByLabel('Pages')).toHaveValue('2-3');
  await page.getByLabel('Pages').fill('2, 4');
  await expect(page.getByRole('button', { name: 'Page 3', exact: true })).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('button', { name: 'Save 2 pages as one PDF' }).click();
  const { name, bytes } = await result(page);
  expect(name).toBe('Report (pages 2, 4).pdf');
  expect([words(bytes, 0), words(bytes, 1)]).toEqual(['Second page', 'Second page']);
});

test('split: every page on its own', async ({ page }) => {
  await page.goto('/split');
  await choose(page, pdfFile('Report', linked()));
  await page.getByRole('button', { name: 'Save every page on its own' }).click();
  const { name, bytes } = await result(page);
  expect(name).toBe('Report (pages).zip');
  const zip = await JSZip.loadAsync(bytes);
  expect(Object.keys(zip.files)).toEqual(['Report - page 1.pdf', 'Report - page 2.pdf']);
  expect(words(await zip.file('Report - page 2.pdf')!.async('uint8array'))).toBe('Second page');
});

test('arrange: move, turn and remove pages', async ({ page }) => {
  await page.goto('/arrange');
  await choose(
    page,
    pdfFile(
      'Report',
      combine([
        { kind: 'pdf', bytes: linked() },
        { kind: 'pdf', bytes: locked('x'), password: 'x' },
      ]),
    ),
  );
  const cards = page.getByRole('listitem');
  await expect(cards).toHaveCount(3);
  await cards.nth(1).getByRole('button', { name: 'Remove page 2' }).click();
  await cards.nth(0).getByRole('button', { name: 'Turn page 1' }).click();
  // Dragged with the mouse, past the last page.
  const [from, to] = [await cards.nth(0).boundingBox(), await cards.nth(2).boundingBox()];
  await page.mouse.move(from!.x + 60, from!.y + 60);
  await page.mouse.down();
  await page.mouse.move(to!.x + 40, to!.y + 60, { steps: 12 });
  await page.mouse.move(to!.x + 80, to!.y + 60, { steps: 4 });
  await page.waitForTimeout(100); // No hand lets go in the same instant as it moves.
  await page.mouse.up();
  await expect(cards.nth(2).getByRole('button', { name: 'Turn page 1' })).toBeVisible();
  await page.waitForTimeout(100); // Right after a drop, a click is taken for the end of the drag.
  await page.getByRole('button', { name: 'Make the new PDF' }).click();
  const { name, bytes } = await result(page);
  expect(name).toBe('Report (arranged).pdf');
  expect(
    open(bytes)
      .info()
      .pages.map(({ width, height }) => [width, height]),
  ).toEqual([
    [595, 842],
    [842, 595],
  ]);
  expect([words(bytes, 0), words(bytes, 1)]).toEqual(['Protected text', 'First page']);
});

test('compress: shows how much was saved, and says when there is nothing to gain', async ({ page }) => {
  await page.goto('/compress');
  const big = combine([{ kind: 'picture', ...photo(2400, 1600) }]);
  await choose(page, pdfFile('Photos', big));
  await page.getByRole('button', { name: 'Compress' }).click();
  const { name, bytes } = await result(page);
  expect(name).toBe('Photos (compressed).pdf');
  expect(bytes.length).toBeLessThan(big.length / 3);
  await expect(page.getByText(/% smaller/)).toBeVisible();
  await page.getByRole('button', { name: 'Start again' }).click();
  await page.getByRole('button', { name: 'Go on without it' }).click();
  await choose(page, pdfFile('Text', linked()));
  await page.getByRole('button', { name: 'Compress' }).click();
  await expect(page.getByText('already as small')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Download' })).toHaveCount(0);
});

test('pictures to PDF, and PDF to pictures', async ({ page }) => {
  await page.goto('/pictures-to-pdf');
  await choose(page, png('a.png', 400, 200), png('b.png', 200, 400));
  await page.getByRole('button', { name: 'Make one PDF' }).click();
  const made = await result(page);
  expect(made.name).toBe('a.pdf');
  expect(open(made.bytes).info().pages).toEqual([
    { width: 400, height: 200 },
    { width: 200, height: 400 },
  ]);

  await page.goto('/pdf-to-pictures');
  await choose(page, pdfFile('Slides', made.bytes));
  await page.getByRole('radio', { name: 'PNG' }).check();
  await page.getByRole('button', { name: 'Make 2 pictures' }).click();
  const { name, bytes } = await result(page);
  expect(name).toBe('Slides (pictures).zip');
  const zip = await JSZip.loadAsync(bytes);
  expect(Object.keys(zip.files)).toEqual(['Slides - page 1.png', 'Slides - page 2.png']);
  expect(new mupdf.Image(await zip.file('Slides - page 1.png')!.async('uint8array')).getWidth()).toBe(1112);
});

test('a password is added, then removed, without choosing the file again', async ({ page }) => {
  await page.goto('/add-password');
  await choose(page, pdfFile('Contract', linked()));
  await page.getByLabel('New password').fill('My "secret", 1');
  await page.getByRole('button', { name: 'Add the password' }).click();
  const added = await result(page);
  expect(added.name).toBe('Contract (locked).pdf');
  expect(PdfSession.open(added.bytes)).toEqual({ status: 'password', wrong: false });
  expect(open(added.bytes, 'My "secret", 1').info().pages).toHaveLength(2);

  await page.getByRole('button', { name: 'Remove a password' }).click();
  await expect(page).toHaveURL(/remove-password$/);
  await page.getByRole('button', { name: 'Remove the password' }).click();
  await expect(page.getByRole('link', { name: 'Download' })).toHaveAttribute(
    'download',
    'Contract (locked) (unlocked).pdf',
  );
  expect(words((await result(page)).bytes)).toBe('First page');
});

test('a PDF without a password has nothing to remove, and other files are refused', async ({ page }) => {
  await page.goto('/remove-password');
  await choose(page, pdfFile('Open', linked()));
  await expect(page.getByRole('status')).toContainText("doesn't ask for a password");
  await page.goto('/compress');
  await choose(page, pdfFile('Fake', new TextEncoder().encode('just text')));
  await expect(page.getByText('is not a PDF, or it is damaged')).toBeVisible();
});

const other = (name: string) => ({ name, mimeType: 'application/octet-stream', buffer: Buffer.from('x') });

test("files that a tool can't use are all named", async ({ page }) => {
  await page.goto('/merge');
  await choose(page, pdfFile('One', linked()), other('notes.docx'), other('photo.heic'));
  await expect(page.getByText("notes.docx and photo.heic can't be used here")).toBeVisible();
  await expect(page.getByRole('listitem')).toHaveCount(1);
  // The same goes for files that are added to the list.
  await choose(page, pdfFile('Two', linked()), other('table.xlsx'));
  await expect(page.getByText("table.xlsx can't be used here")).toBeVisible();
  await expect(page.getByRole('listitem')).toHaveCount(2);
});

test('work on the pages is still there after a look at the result, and is not lost without a question', async ({
  page,
}) => {
  await page.goto('/arrange');
  await choose(page, pdfFile('Report', linked()));
  const question = page.getByRole('dialog');
  // Nothing has been done yet, so there is nothing to ask.
  await page.getByRole('button', { name: 'Choose another' }).click();
  await expect(question).toHaveCount(0);

  await choose(page, pdfFile('Report', linked()));
  await page.getByRole('button', { name: 'Remove page 1' }).click();
  await page.getByRole('button', { name: 'Choose another' }).click();
  await expect(question).toContainText('will be lost');
  await page.getByRole('button', { name: 'Stay' }).click();
  await page.getByRole('button', { name: 'Make the new PDF' }).click();
  await expect(page.getByRole('link', { name: 'Download' })).toBeVisible();
  await page.getByRole('button', { name: 'Go back' }).click();
  await expect(page.getByRole('button', { name: 'Put back page 1' })).toBeVisible();

  await page.getByRole('button', { name: 'Make the new PDF' }).click();
  await page.getByRole('button', { name: 'Start again' }).click();
  await expect(question).toBeVisible();
  await page.getByRole('button', { name: 'Stay' }).click();
  await page.getByRole('link', { name: 'All tools' }).click();
  await expect(question).toBeVisible();
  await page.getByRole('button', { name: 'Stay' }).click();
  // Some hosts add a slash to the address.
  await expect(page).toHaveURL(/arrange\/?$/);
  // Once it is downloaded, nobody has to be asked.
  const started = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download' }).click();
  await started;
  await page.getByRole('link', { name: 'All tools' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Change the words in a PDF');
});

test('files chosen for merging are not lost without a question', async ({ page }) => {
  await page.goto('/merge');
  await choose(page, pdfFile('One', linked()), pdfFile('Two', twoLayer()));
  await expect(page.getByRole('listitem')).toHaveCount(2);
  await page.getByRole('link', { name: 'All tools' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Stay' }).click();
  await page.getByRole('button', { name: 'Merge 2 files' }).click();
  await page.getByRole('button', { name: 'Go back' }).click();
  await expect(page.getByRole('listitem')).toHaveCount(2);
  await page.getByRole('link', { name: 'All tools' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Go on without it' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Change the words in a PDF');
});

test('a finished file that goes on to another tool or the editor is not lost there without a question', async ({
  page,
}) => {
  const question = page.getByRole('dialog');
  await page.goto('/merge');
  await choose(page, pdfFile('One', linked()), pdfFile('Two', twoLayer()));
  await page.getByRole('button', { name: 'Merge 2 files' }).click();
  await page.getByRole('button', { name: 'Split' }).click();
  await expect(page.getByRole('listitem')).toHaveCount(4);
  await page.getByRole('button', { name: 'Choose another' }).click();
  await expect(question).toBeVisible();
  await page.getByRole('button', { name: 'Stay' }).click();

  await page.getByRole('button', { name: 'Page 1', exact: true }).click();
  await page.getByRole('button', { name: 'Save 1 page as a PDF' }).click();
  await page.getByRole('button', { name: 'Edit the text' }).click();
  await page.getByRole('button', { name: 'Edit: First page' }).waitFor();
  await page.goBack();
  await expect(question).toContainText('not downloaded yet');
  await page.getByRole('button', { name: 'Stay' }).click();
  await download(page);
  await page.goBack();
  await expect(page).toHaveURL(/split$/);
  await expect(question).toHaveCount(0);
});

test('work on a PDF that was put away does not turn up later', async ({ page }) => {
  await page.goto('/split');
  await choose(
    page,
    pdfFile('Long', combine(Array.from({ length: 60 }, () => ({ kind: 'pdf' as const, bytes: linked() })))),
  );
  await page.getByRole('button', { name: 'Save every page on its own' }).click();
  await expect(page.getByRole('status').filter({ hasText: /Page \d+ of 120/ })).toBeVisible();
  // Clicked from inside the page, before a fast computer is done.
  await page.getByRole('button', { name: 'Choose another' }).evaluate((button: HTMLElement) => button.click());
  await page.waitForTimeout(1000);
  await expect(page.getByText('was closed')).toHaveCount(0);
  await choose(page, pdfFile('Short', linked()));
  await expect(page.getByRole('listitem')).toHaveCount(2);
  await expect(page.getByRole('button', { name: 'Save every page on its own' })).toBeEnabled();
  await expect(page.getByRole('link', { name: 'Download' })).toHaveCount(0);
});

test('says when attached files are left out', async ({ page }) => {
  await page.goto('/arrange');
  await choose(page, pdfFile('Invoice', everything()));
  const note = page.getByText('attached');
  await expect(page.getByRole('listitem')).toHaveCount(3);
  await page.getByRole('button', { name: 'Turn page 1' }).click();
  await expect(note).toHaveCount(0);
  await page.getByRole('button', { name: 'Remove page 2' }).click();
  await expect(note).toBeVisible();
  await page.goto('/split');
  await choose(page, pdfFile('Invoice', everything()));
  await expect(note).toBeVisible();
  await page.goto('/merge');
  await choose(page, pdfFile('Invoice', everything()));
  await expect(note).toBeVisible();
});

test('works on a plain http address, where browsers offer less', async ({ page }) => {
  await page.addInitScript(() => Reflect.deleteProperty(Crypto.prototype, 'randomUUID'));
  await page.goto('/merge');
  await choose(page, pdfFile('One', linked()), pdfFile('Two', twoLayer()));
  await expect(page.getByRole('listitem')).toHaveCount(2);
  await page.goto('/');
  await choose(page, pdfFile('Offer', linked()));
  await page.getByRole('button', { name: 'Edit: First page' }).waitFor();
  await page.getByRole('button', { name: 'Highlight' }).click();
  const paper = (await page.locator('[data-paper="0"]').boundingBox())!;
  await page.mouse.move(paper.x + 100, paper.y + 300);
  await page.mouse.down();
  await page.mouse.move(paper.x + 200, paper.y + 330, { steps: 4 });
  await page.mouse.up();
  await expect(page.getByRole('button', { name: 'Undo' })).toBeEnabled();
});

test('a finished file can go straight to the editor', async ({ page }) => {
  await page.goto('/arrange');
  await choose(page, pdfFile('Report', linked()));
  await page.getByRole('button', { name: 'Remove page 1' }).click();
  await page.getByRole('button', { name: 'Make the new PDF' }).click();
  await page.getByRole('button', { name: 'Edit the text' }).click();
  await expect(page.getByRole('button', { name: 'Edit: Second page' })).toBeVisible();
});

test('nothing sticks out sideways on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  for (const path of ['/', '/merge', '/split']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await fits(), path).toBe(true);
  }
  await choose(page, pdfFile('Report', linked()));
  await expect(page.getByRole('button', { name: 'Page 1', exact: true })).toBeVisible();
  expect(await fits(), 'split').toBe(true);
  await page.goto('/');
  await choose(page, pdfFile('Report', linked()));
  await expect(page.getByRole('button', { name: 'Edit: First page' })).toBeInViewport();
  await expect(page.getByRole('button', { name: 'Download' })).toBeInViewport();
  expect(await fits(), 'editor').toBe(true);
});

test('on a phone the page fills the screen and the line editor stays on it', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await choose(page, pdfFile('Offer', twoLayer()));
  await expect(page.getByText('Click a line to change it')).toBeVisible();
  const paper = await page.locator('[data-paper="0"]').boundingBox();
  expect(paper!.width).toBeGreaterThan(360);
  await page.getByRole('button', { name: 'Edit: 7,400.00', exact: true }).click();
  const ok = await page.getByRole('button', { name: 'OK' }).boundingBox();
  expect(ok!.x + ok!.width).toBeLessThanOrEqual(390);
  await page.getByRole('textbox', { name: 'Text of this line' }).fill('8,100.00');
  await page.getByRole('button', { name: 'OK' }).click();
  await expect(page.getByRole('button', { name: 'Edit: 8,100.00', exact: true })).toBeVisible();
  await expect(page.getByText('Click a line to change it')).toHaveCount(0);
});

test('the tab says which tool is open', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle('Kendrix PDF – Change the words in a PDF');
  await page.getByRole('link', { name: /^Merge/ }).click();
  await expect(page).toHaveTitle('Merge – Kendrix PDF');
  await page.getByRole('link', { name: 'All tools' }).click();
  await expect(page).toHaveTitle('Kendrix PDF – Change the words in a PDF');
});

test('splitting a long document shows how far it is', async ({ page }) => {
  await page.goto('/split');
  await choose(
    page,
    pdfFile('Long', combine(Array.from({ length: 150 }, () => ({ kind: 'pdf' as const, bytes: linked() })))),
  );
  await expect(page.getByRole('listitem')).toHaveCount(300);
  await page.getByRole('button', { name: 'Save every page on its own' }).click();
  await expect(page.getByRole('status').filter({ hasText: /Page \d+ of 300/ })).toBeVisible();
  const { bytes } = await result(page);
  expect(Object.keys((await JSZip.loadAsync(bytes)).files)).toHaveLength(300);
});

test('on a phone a message does not cover the button', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/merge');
  await choose(page, pdfFile('One', linked()), pdfFile('Two', twoLayer()), other('notes.docx'));
  await expect(page.getByRole('listitem')).toHaveCount(2);
  const message = await page.getByText("notes.docx can't be used here").boundingBox();
  const button = await page.getByRole('button', { name: 'Merge 2 files' }).boundingBox();
  expect(message!.y + message!.height).toBeLessThan(button!.y);
});
