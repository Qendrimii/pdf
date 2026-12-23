import { expect, test } from 'vitest';
import { pagesIn, rangesOf } from './pageRanges';

test.each([
  ['1-3, 7', [0, 1, 2, 6]],
  ['7,1-3', [0, 1, 2, 6]],
  ['3-1', [0, 1, 2]],
  ['2, 2, 1-2', [0, 1]],
  [' 4 ', [3]],
  ['8-', [7, 8, 9]],
  ['1–2', [0, 1]],
  ['', []],
])('"%s" means those pages', (typed, pages) => expect(pagesIn(typed, 10)).toEqual(pages));

test.each(['0', '11', '1-11', 'two', '1-2-3', '1 2'])('"%s" is not understood', (typed) =>
  expect(pagesIn(typed, 10)).toBeNull(),
);

test('writes pages the way they are typed', () => {
  expect(rangesOf([0, 1, 2, 6])).toBe('1-3, 7');
  expect(rangesOf([4, 3])).toBe('4-5');
  expect(rangesOf([])).toBe('');
});
