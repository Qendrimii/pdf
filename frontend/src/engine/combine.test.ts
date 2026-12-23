import * as mupdf from 'mupdf';
import { describe, expect, test } from 'vitest';
import { combine, type Part } from './combine';
import { changedPixels } from './compare';
import { PdfSession } from './session';
import {
  hiddenLayer,
  linked,
  locked,
  noEditPermission,
  offsetCropBox,
  outsideThePage,
  photo,
  rotated,
  scan,
  twoLayer,
} from './testing/pdfs';
import { linkedPages } from './testing/raw';

const open = (bytes: Uint8Array, password?: string) => {
  const result = PdfSession.open(bytes, password);
  if (result.status !== 'open') throw new Error(result.status);
  return result.session;
};
const pdf = (bytes: Uint8Array, password?: string): Part => ({ kind: 'pdf', bytes, password });

describe('merging', () => {
  test('every page looks the same as before and stays in order', () => {
    const sources = [twoLayer(), rotated(90), offsetCropBox(), hiddenLayer(), outsideThePage(), scan()];
    const merged = open(combine(sources.map((bytes) => pdf(bytes))));
    let at = 0;
    for (const source of sources.map((bytes) => open(bytes))) {
      for (let page = 0; page < source.info().pages.length; page++) {
        expect(changedPixels(source.render(page, 1), merged.render(at++, 1), [], 1)).toBe(0);
      }
    }
    expect(merged.info().pages).toHaveLength(at);
  });

  test('links between pages lead to the same page in the new file', () => {
    const merged = mupdf.Document.openDocument(combine([pdf(twoLayer()), pdf(linked())]), 'application/pdf');
    const targets = merged
      .loadPage(2)
      .getLinks()
      .map((link) => merged.resolveLink(link));
    expect(targets).toEqual([3, 3]);
  });

  test.each([
    ['links to the next one', (page: number, count: number) => [(page + 1) % count]],
    ['links to a few others', (page: number, count: number) => [0, (page * 7) % count, (page * 13 + 5) % count]],
  ])('a long document in which every page %s', (_, to) => {
    const count = 200;
    const merged = mupdf.Document.openDocument(
      combine([pdf(twoLayer()), pdf(linkedPages(count, (page) => to(page, count)))]),
      'application/pdf',
    );
    expect(merged.countPages()).toBe(count + 2);
    for (let page = 0; page < count; page++) {
      const copy = merged.loadPage(page + 2);
      expect(copy.toStructuredText('').asText().trim()).toBe(`Page ${page + 1}`);
      expect(copy.getLinks().map((link) => merged.resolveLink(link) - 2)).toEqual(to(page, count));
    }
  });

  test('a locked PDF can be merged with its password, and the result is not locked', () => {
    const merged = open(combine([pdf(locked('secret'), 'secret'), pdf(twoLayer())]));
    expect(merged.info().pages).toHaveLength(3);
  });

  test('a PDF that does not allow changes is refused', () => {
    expect(() => combine([pdf(twoLayer()), pdf(noEditPermission())])).toThrow("don't allow changes");
  });

  test('a picture becomes a page of the same shape', () => {
    const { data, width, height } = photo(1200, 600);
    const merged = open(combine([{ kind: 'picture', data, width, height }, pdf(twoLayer())]));
    expect(merged.info().pages[0]).toEqual({ width: 842, height: 421 });
    const small = photo(100, 50);
    expect(open(combine([{ kind: 'picture', ...small }])).info().pages).toEqual([{ width: 100, height: 50 }]);
    // Dark at the left, light at the right, and it fills the page.
    const { pixels, width: across } = merged.render(0, 0.5);
    expect(pixels[across * 3 * 10]).toBeLessThan(60);
    expect(pixels[across * 3 * 10 + (across - 2) * 3]).toBeGreaterThan(190);
  });
});
