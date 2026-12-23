import { expect, test } from 'vitest';
import { fitOnPage } from './look';
import type { AddedItem } from '../engine/types';

const page = { width: 600, height: 800 };
const picture = (x: number, y: number, width: number, height: number): AddedItem => ({
  id: 'a',
  page: 0,
  kind: 'image',
  data: new Uint8Array(),
  x,
  y,
  width,
  height,
});

test('an item that fits is left exactly as it is', () => {
  const item = picture(500, 700, 100, 100);
  expect(fitOnPage(item, page)).toBe(item);
});

test.each([
  ['past the right and bottom edge', [550, 750, 100, 100], [500, 700, 100, 100]],
  ['past the left and top edge', [-20, -5, 100, 100], [0, 0, 100, 100]],
  ['larger than the page, keeping its proportions', [100, 0, 1200, 400], [0, 0, 600, 200]],
])('an item %s is brought back', (_name, [x, y, w, h], [x2, y2, w2, h2]) => {
  expect(fitOnPage(picture(x, y, w, h), page)).toMatchObject({ x: x2, y: y2, width: w2, height: h2 });
});

test('a highlight is trimmed to the page, and long text starts at its left edge', () => {
  const highlight: AddedItem = {
    id: 'h',
    page: 0,
    kind: 'highlight',
    color: '#ffee00',
    x: 0,
    y: 10,
    width: 700,
    height: 20,
  };
  expect(fitOnPage(highlight, page)).toMatchObject({ width: 600, height: 20 });
  const text: AddedItem = {
    id: 't',
    page: 0,
    kind: 'text',
    text: 'x',
    size: 12,
    color: '#000000',
    font: 'Helvetica',
    x: 300,
    y: 10,
    width: 700,
    height: 15,
  };
  expect(fitOnPage(text, page)).toMatchObject({ x: 0, width: 700, size: 12 });
});
