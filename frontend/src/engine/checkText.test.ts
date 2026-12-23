import { expect, test } from 'vitest';
import { checkText, type Letter } from './checkText';

const letters = (text: string, x: number, y: number, visible = true): Letter[] =>
  [...text].map((letter, i) => ({ text: letter, x: x + i * 5, y, visible }));

test('reads a line that says what was asked for', () => {
  const others = letters('above', 10, 10);
  expect(checkText(others, [...others, ...letters('new', 10, 20)], 'n e w')).toEqual({
    othersKept: true,
    reads: 'whole',
  });
});

test('letters that moved less than can be seen are the same ones, also across a whole point', () => {
  expect(checkText(letters('ab', 10.499, 10.499), letters('ab', 10.501, 10.501), '')).toEqual({
    othersKept: true,
    reads: 'whole',
  });
});

test('of two copies almost on top of each other, the other one stays the other one', () => {
  const [others, changed] = [letters('bold', 10, 10), letters('bo', 10.3, 10)];
  expect(checkText(others, [...changed, ...others], 'bo')).toEqual({ othersKept: true, reads: 'whole' });
});

test.each([
  ['a lost letter elsewhere', letters('abov', 10, 10), 'new', { othersKept: false, reads: 'whole' }],
  ['a moved letter elsewhere', letters('above', 11, 10), 'new', { othersKept: false, reads: 'wrong' }],
])('notices %s', (_name, after, wanted, result) => {
  expect(checkText(letters('above', 10, 10), [...after, ...letters('new', 10, 20)], wanted)).toEqual(result);
});

test('tells apart text that is cut off and text that is wrong', () => {
  expect(checkText([], [...letters('ne', 10, 10), ...letters('w', 20, 10, false)], 'new').reads).toBe('cut');
  expect(checkText([], letters('ne', 10, 10), 'new').reads).toBe('cut');
  expect(checkText([], letters('nex', 10, 10), 'new').reads).toBe('wrong');
});

test('is quick on a page full of small print', () => {
  const page = Array.from({ length: 200 }, (_, row) => letters('e'.repeat(100), 10, 10 + row * 4)).flat();
  const start = performance.now();
  expect(checkText(page, page, '').othersKept).toBe(true);
  expect(performance.now() - start).toBeLessThan(3000); // Comparing every letter with every other one takes half a minute.
});
