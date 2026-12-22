import { test as base, expect, type Page } from '@playwright/test';
import { PdfSession } from '../src/engine/session';

/** Every test fails if the page asks anything of another computer. */
export const test = base.extend<{ onlyThisPc: void }>({
  onlyThisPc: [
    async ({ context }, use) => {
      const outside: string[] = [];
      await context.route(
        (url) => /^https?:$/.test(url.protocol) && url.hostname !== 'localhost',
        (route) => {
          outside.push(route.request().url());
          return route.abort();
        },
      );
      await use();
      expect(outside).toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };

/** Clicks Download in the editor and returns the file's name and what is in it. */
export async function download(page: Page): Promise<{ name: string; pdf: PdfSession }> {
  await page.evaluate(() => {
    const create = URL.createObjectURL;
    URL.createObjectURL = (blob: Blob) => {
      Object.assign(window, { lastFile: blob });
      return create(blob);
    };
  });
  const started = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download', exact: true }).click();
  const name = (await started).suggestedFilename();
  const bytes = await page.evaluate(async () => [
    ...new Uint8Array(await (window as unknown as { lastFile: Blob }).lastFile.arrayBuffer()),
  ]);
  const opened = PdfSession.open(Uint8Array.from(bytes));
  if (opened.status !== 'open') throw new Error(opened.status);
  return { name, pdf: opened.session };
}

/** Tests share one library, so each uses names of its own. */
export const uniqueName = (name: string) => `${name} ${Math.random().toString(36).slice(2, 8)}`;

export const pdfFile = (name: string, bytes: Uint8Array) => ({
  name: `${name}.pdf`,
  mimeType: 'application/pdf',
  buffer: Buffer.from(bytes),
});

/** Adds a PDF through the library screen and waits for the editor. */
export async function addPdf(page: Page, name: string, bytes: Uint8Array) {
  await page.goto('/');
  await page.locator('input[type=file]').setInputFiles(pdfFile(name, bytes));
  await expect(page).toHaveURL(/\/documents\/\w+/);
}
