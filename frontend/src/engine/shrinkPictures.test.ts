import { deflateSync } from 'node:zlib';
import { expect, test } from 'vitest';

test('a long scan does not fill up the memory, and no page is lost', { timeout: 60_000 }, async () => {
  // The engine tells how much memory it has if it finds this when it starts.
  const engine: { HEAPU8?: Uint8Array } = {};
  Object.assign(globalThis, { $libmupdf_wasm_Module: engine });
  const mupdf = await import('mupdf');
  const { PdfSession } = await import('./session');

  // A4 pages in colour with 300 dots per inch, each in a shade of its own.
  const [width, height, count] = [2480, 3508, 12];
  const shade = (page: number) => 60 + page * 10;
  const doc = new mupdf.PDFDocument();
  for (let page = 0; page < count; page++) {
    const picture = doc.addRawStream(deflateSync(new Uint8Array(width * height * 3).fill(shade(page)), { level: 1 }), {
      Type: 'XObject',
      Subtype: 'Image',
      Width: width,
      Height: height,
      BitsPerComponent: 8,
      ColorSpace: 'DeviceRGB',
      Filter: 'FlateDecode',
    });
    doc.insertPage(-1, doc.addPage([0, 0, 595, 842], 0, { XObject: { P: picture } }, 'q 595 0 0 842 0 0 cm /P Do Q'));
  }
  const opened = PdfSession.open(doc.saveToBuffer('garbage=2').asUint8Array().slice());
  if (opened.status !== 'open') throw new Error(opened.status);

  const megabytes = () => engine.HEAPU8!.length / 2 ** 20;
  const before = megabytes();
  const small = opened.session.shrink();
  const grown = megabytes() - before;

  const after = mupdf.Document.openDocument(small, 'application/pdf').asPDF()!;
  for (let page = 0; page < count; page++) {
    expect(after.findPage(page).get('Resources', 'XObject', 'P', 'Width').asNumber()).toBeLessThan(width);
    const pixels = after
      .loadPage(page)
      .toPixmap(mupdf.Matrix.scale(0.1, 0.1), mupdf.ColorSpace.DeviceRGB, false)
      .getPixels();
    expect(Math.abs(pixels[pixels.length / 2] - shade(page)), `page ${page + 1}`).toBeLessThan(3);
  }
  // One of these pages is 25 MB, and the engine may keep a few that it used last.
  expect(grown).toBeLessThan(200);
});
