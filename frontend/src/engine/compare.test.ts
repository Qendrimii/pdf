import * as mupdf from 'mupdf';
import { expect, test } from 'vitest';
import { changedPixels, takePicture } from './compare';

const page = (content: string) => {
  const doc = new mupdf.PDFDocument();
  doc.insertPage(-1, doc.addPage([0, 0, 200, 100], 0, {}, content));
  return takePicture(doc.loadPage(0));
};

test('a change inside the allowed area is not reported, one outside is', () => {
  const before = page('0 0 1 rg 10 10 20 20 re f');
  const after = page('0 0 1 rg 10 10 20 20 re f 1 0 0 rg 100 50 10 10 re f');
  expect(changedPixels(before, before, [])).toBe(0);
  expect(changedPixels(before, after, [[99, 39, 111, 51]])).toBe(0);
  expect(changedPixels(before, after, [[0, 0, 50, 50]])).toBeGreaterThan(300);
});

test('a barely visible difference is ignored', () => {
  expect(changedPixels(page('0.5 g 0 0 50 50 re f'), page('0.51 g 0 0 50 50 re f'), [])).toBe(0);
});
