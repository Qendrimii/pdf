import type * as Client from '../src/engine/client';
import { PLACEHOLDER, twoLayer } from '../src/engine/testing/pdfs';
import { expect, test } from './local';

const CLIENT = '/src/engine/client.ts';

// Only the engine, without the app around it.
test.beforeEach(({ page }) => page.route('**/blank', (route) => route.fulfill({ contentType: 'text/html', body: '' })));

test('the PDF engine edits a value and a form label in the browser', async ({ page }) => {
  await page.goto('/blank');
  const result = await page.evaluate(
    async ([client, data, placeholder]) => {
      const { openPdf } = (await import(client)) as typeof Client;
      const open = async (bytes: Uint8Array) => {
        const opened = await openPdf(bytes);
        if (opened.status !== 'open') throw new Error(opened.status);
        return opened.pdf;
      };
      const pdf = await open(Uint8Array.from(atob(data), (c) => c.charCodeAt(0)));
      const change = async (from: string, text: string) => {
        const { lines } = await pdf.read(0);
        return pdf.edit({ page: 0, line: lines.find((l) => l.text === from)!.id, text, keep: 'left' });
      };
      const edits = [await change(placeholder, 'Rruga Ëndrra 5'), await change('Date:', 'Dated:')];
      const places = await pdf.elsewhere(0, placeholder, 'Rruga Ëndrra 5');
      const picture = await pdf.render(0, 1);
      const failure = await pdf.read(99).catch((e: Error) => e.message);
      const again = await open(await pdf.export([]));
      const texts = (await again.read(0)).lines.map((l) => l.text);
      pdf.close();
      const closed = await pdf.read(0).catch((e: Error) => e.message);
      return {
        edits,
        places,
        texts,
        size: [picture.width, picture.height, picture.pixels.length],
        failure: typeof failure,
        closed,
      };
    },
    [CLIENT, Buffer.from(twoLayer()).toString('base64'), PLACEHOLDER] as const,
  );

  expect(result.edits).toEqual([
    { status: 'done', method: 'exact', font: null },
    { status: 'done', method: 'exact', font: null },
  ]);
  expect(result.places).toEqual([
    { where: 'page', page: 0 },
    { where: 'page', page: 1 },
  ]);
  expect(result.texts).toEqual(expect.arrayContaining(['Rruga Ëndrra 5', 'Dated:']));
  expect(result.size).toEqual([595, 842, 595 * 842 * 3]);
  expect(result.failure).toBe('string');
  expect(result.closed).toBe('This PDF was closed.');
});

test('a file that is not a PDF is reported', async ({ page }) => {
  await page.goto('/blank');
  const status = await page.evaluate(async (client) => {
    const { openPdf } = (await import(client)) as typeof Client;
    return (await openPdf(new TextEncoder().encode('not a pdf'))).status;
  }, CLIENT);
  expect(status).toBe('invalid');
});
