import * as mupdf from 'mupdf';
import type { PDFDocument } from 'mupdf';
import { expect, test } from 'vitest';
import { changedPixels, takePicture } from './compare';
import { readLines } from './lines';
import { redrawText } from './redrawText';
import * as pdfs from './testing/pdfs';
import type { Keep } from './types';

const open = (bytes: Uint8Array) => mupdf.Document.openDocument(bytes, 'application/pdf').asPDF()!;
const texts = (doc: PDFDocument) => readLines(doc, 0).map((l) => l.text);

function redraw(bytes: Uint8Array, from: string, to: string, keep: Keep = 'left') {
  const doc = open(bytes);
  const line = readLines(doc, 0).find((l) => l.text === from)!;
  const before = takePicture(doc.loadPage(0));
  const result = redrawText(doc, { page: 0, line: line.id, text: to, keep });
  if (!result.ok) throw new Error(result.reason);
  const saved = doc.saveToBuffer('garbage=4,compress').asUint8Array().slice();
  const after = open(saved);
  return { line, saved, after, elsewhere: changedPixels(before, takePicture(after.loadPage(0)), [result.area]) };
}

test('works where the instructions could not be followed, and really removes the old text', () => {
  const { after, saved, elsewhere, line } = redraw(pdfs.hiddenLayer(), 'Visible text', 'Ndryshuar këtu');
  expect(texts(after)).toEqual(['Ndryshuar këtu']);
  expect(pdfs.storedText(saved)).not.toContain('Visible');
  expect(elsewhere).toBe(0);
  const now = readLines(after, 0)[0];
  expect(now.origin).toEqual(line.origin.map((v) => expect.closeTo(v, 1)));
  expect(now.size).toBeCloseTo(line.size, 1);
});

test('keeps the colour and the chosen edge', () => {
  const { after, line } = redraw(pdfs.twoLayer(), 'IMPORTANT NOTICE', 'NOTE', 'right');
  const now = readLines(after, 0).find((l) => l.text === 'NOTE')!;
  expect(now).toMatchObject({ color: '#ff0000', bold: true });
  expect(now.bbox[2]).toBeCloseTo(line.bbox[2], 0);
});

test('does not remove lines close above and below', () => {
  const { after } = redraw(pdfs.twoLayer(), pdfs.PLACEHOLDER, 'x'); // The same words are 12 points below.
  expect(texts(after)).toHaveLength(11);
  expect(texts(after)).toContain(pdfs.PLACEHOLDER);
});

test.each([90, 180, 270] as const)('follows text on a page turned by %i degrees', (angle) => {
  const { after, line, elsewhere } = redraw(pdfs.rotated(angle), 'Turned page text', 'Other');
  const [now] = readLines(after, 0);
  expect(now).toMatchObject({ text: 'Other', angle: line.angle });
  expect(now.origin).toEqual(line.origin.map((v) => expect.closeTo(v, 1)));
  expect(elsewhere).toBe(0);
});

test('lands in the right place after contents that leave their coordinate system changed', () => {
  const { after, line } = redraw(pdfs.splitContents(), 'Second stream', 'Other');
  const now = readLines(after, 0).find((l) => l.text === 'Other')!;
  expect(now.origin).toEqual(line.origin.map((v) => expect.closeTo(v, 1)));
  expect(now.size).toBeCloseTo(12, 1);
});

test('removing a line draws nothing in its place', () => {
  expect(texts(redraw(pdfs.hiddenLayer(), 'Visible text', '').after)).toEqual([]);
});
