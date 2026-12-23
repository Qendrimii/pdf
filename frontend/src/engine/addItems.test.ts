import * as mupdf from 'mupdf';
import { describe, expect, test } from 'vitest';
import { addItems, lettersNotIn } from './addItems';
import { changedPixels, takePicture } from './compare';
import { parseOperations } from './contentStream';
import { pageContainer } from './glyphs';
import { readLines } from './lines';
import * as pdfs from './testing/pdfs';
import type { AddedItem, Rect } from './types';

const open = (bytes: Uint8Array) => mupdf.Document.openDocument(bytes, 'application/pdf').asPDF()!;

/** A solid red picture; `alpha` 0 is fully see-through. */
function png(alpha = 255): Uint8Array {
  const pixmap = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, 20, 10], true);
  const pixels = pixmap.getPixels();
  for (let i = 0; i < pixels.length; i += 4) pixels.set([alpha, 0, 0, alpha], i);
  return pixmap.asPNG().slice();
}

const box = { id: 'a', page: 0, x: 220, y: 300, width: 120, height: 40 };
const items: Record<string, AddedItem> = {
  text: { ...box, kind: 'text', text: 'Shtuar: Ëç\nsecond line', size: 14, color: '#0000ff', font: 'Helvetica' },
  image: { ...box, kind: 'image', data: png() },
  highlight: { ...box, kind: 'highlight', color: '#ffee00' },
};

function add(bytes: Uint8Array, item: AddedItem) {
  const doc = open(bytes);
  const before = takePicture(doc.loadPage(item.page));
  addItems(doc, [item]);
  const saved = open(doc.saveToBuffer('garbage=4,compress').asUint8Array().slice());
  return { before, after: takePicture(saved.loadPage(item.page)), saved };
}
const edges = ({ x, y, width, height }: AddedItem): Rect => [x, y, x + width, y + height];

describe.each(Object.keys(items))('an added %s', (kind) => {
  test.each([
    ['a normal page', pdfs.twoLayer()],
    ['a page turned by 90 degrees', pdfs.rotated(90)],
    ['a page turned by 180 degrees', pdfs.rotated(180)],
    ['a page whose visible part starts elsewhere', pdfs.offsetCropBox()],
    ['contents that leave their coordinate system changed', pdfs.splitContents()],
    ['contents that close more than they opened', pdfs.strayQ()],
    ['a scan', pdfs.scan()],
  ])('lands in its box on %s, and only there', (_name, bytes) => {
    const { before, after } = add(bytes, items[kind]);
    expect(changedPixels(before, after, [])).toBeGreaterThan(kind === 'text' ? 300 : 15000);
    expect(changedPixels(before, after, [edges(items[kind])])).toBe(0);
  });
});

test('added text is real text, in its colour, one line under the other', () => {
  const { saved } = add(pdfs.rotated(90), items.text);
  const [first, second] = readLines(saved, 0).slice(-2);
  expect(first).toMatchObject({ text: 'Shtuar: Ëç', color: '#0000ff', angle: 0 });
  expect(first.origin[0]).toBeCloseTo(220, 1);
  expect(second.text).toBe('second line');
  expect(second.origin[1] - first.origin[1]).toBeCloseTo(14 * 1.2, 1);
});

/** Average colour of a small area. */
function colour(picture: ReturnType<typeof takePicture>, x: number, y: number) {
  const at = (Math.round(y * picture.scale) * picture.width + Math.round(x * picture.scale)) * 3;
  return [...picture.pixels.slice(at, at + 3)];
}

test('words under a highlight stay readable', () => {
  const line = readLines(open(pdfs.twoLayer()), 0).find((l) => l.text === 'IMPORTANT NOTICE')!;
  const [x, y, x1, y1] = line.bbox;
  const { before, after } = add(pdfs.twoLayer(), { ...items.highlight, x, y, width: x1 - x, height: y1 - y });
  const dark = (p: typeof before) => {
    let count = 0;
    for (let i = 0; i < p.pixels.length; i += 3) count += +(p.pixels[i + 1] < 60);
    return count;
  };
  expect(dark(after)).toBeGreaterThanOrEqual(dark(before));
  const [red, green, blue] = colour(after, x + 0.5, y + 0.5);
  expect([red, blue]).toEqual([255, 0]);
  expect(Math.abs(green - 238)).toBeLessThanOrEqual(1);
});

test('what is under the see-through parts of a signature stays visible', () => {
  const { before, after } = add(pdfs.twoLayer(), { ...items.image, kind: 'image', data: png(0) });
  expect(changedPixels(before, after, [])).toBe(0);
});

// MuPDF forgives a "Q" without a "q"; other PDF readers may not, so this looks at the instructions.
test.each([pdfs.strayQ(), pdfs.splitContents()])(
  'every opened coordinate system is closed, and none twice',
  (bytes) => {
    const { saved } = add(bytes, items.highlight);
    let depth = 0;
    for (const { op } of parseOperations(pageContainer(saved, 0).bytes)) {
      if (op === 'q') depth++;
      if (op === 'Q') expect(--depth).toBeGreaterThanOrEqual(0);
    }
    expect(depth).toBe(0);
  },
);

test('several items on several pages, drawn in order', () => {
  const doc = open(pdfs.twoLayer());
  addItems(doc, [items.highlight, { ...items.image, id: 'b' }, { ...items.text, id: 'c', page: 1 }]);
  expect(colour(takePicture(doc.loadPage(0)), 280, 320)).toEqual([255, 0, 0]);
  expect(readLines(doc, 1).map((l) => l.text)).toContain('second line');
});

test('letters the font does not have are reported, and never dropped silently', () => {
  expect(lettersNotIn('Helvetica', 'ok Ë \u{1F697}\n')).toEqual(['\u{1F697}']);
  const bad: AddedItem = { ...box, kind: 'text', text: '\u{1F697}', size: 14, color: '#000000', font: 'Courier' };
  expect(() => addItems(open(pdfs.twoLayer()), [bad])).toThrow('\u{1F697}');
});
