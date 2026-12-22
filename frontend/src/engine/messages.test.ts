import { expect, test } from 'vitest';
import { explain, NOT_ALLOWED } from './messages';

test.each([
  ['malloc (123456 bytes) failed', 'too big'],
  ['realloc (123456 bytes) failed', 'too big'],
  ['Array buffer allocation failed', 'too big'],
  ['Maximum call stack size exceeded', "can't handle"],
  ['too much recursion', "can't handle"],
  ['not a dict (null)', "can't handle"],
])('"%s" becomes something a person can use', (words, expected) => {
  const said = explain(new Error(words));
  expect(said).toContain(expected);
  expect(said).not.toContain(words);
});

test('our own messages stay as they are', () => {
  expect(explain(new Error(NOT_ALLOWED))).toBe(NOT_ALLOWED);
});
