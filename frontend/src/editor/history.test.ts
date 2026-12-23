import { expect, test } from 'vitest';
import type { AddedItem } from '../engine/types';
import { addText, changeItems, clean, isDirty, pageOf, redone, undone, type History } from './history';

const item = (id: string): AddedItem => ({
  id,
  page: 0,
  x: 0,
  y: 0,
  width: 10,
  height: 10,
  kind: 'highlight',
  color: '#ffee00',
});
const start: History = { items: [], past: [], future: [], dropped: false };

test('text edits and added items are undone in the reverse of the order they were made', () => {
  let h = changeItems(start, [item('a')]);
  h = addText(h, 2, 1);
  h = changeItems(h, [item('a'), item('b')]);

  expect(h.past.map((e) => e.kind)).toEqual(['items', 'text', 'items']);
  h = undone(h);
  expect(h.items.map((i) => i.id)).toEqual(['a']);
  expect(h.past.at(-1)).toEqual({ kind: 'text', page: 2 });
  h = undone(undone(h));
  expect(h.items).toEqual([]);
  expect(isDirty(h)).toBe(false);

  h = redone(redone(redone(h)));
  expect(h.items.map((i) => i.id)).toEqual(['a', 'b']);
  expect(h.future).toEqual([]);
});

test('a new change clears redo', () => {
  const h = changeItems(undone(changeItems(start, [item('a')])), [item('b')]);
  expect(h.future).toEqual([]);
});

test('a change that changes nothing is not a step', () => {
  const h = changeItems(start, [item('a')]);
  expect(changeItems(h, [item('a')])).toBe(h);
});

test('saving clears the history', () => {
  expect(clean()).toEqual(start);
});

test('when the engine drops its oldest steps, so does the history, and the document still counts as changed', () => {
  let h = changeItems(start, [item('a')]);
  h = addText(h, 0, 1);
  h = changeItems(h, [item('a'), item('b')]);
  h = addText(h, 0, 1); // The engine can only undo one text edit now.
  expect(h.past.map((e) => e.kind)).toEqual(['items', 'text']);
  h = undone(undone(h));
  expect(h.past).toEqual([]);
  expect(isDirty(h)).toBe(true);
});

test('a step knows which page it changed', () => {
  const second = { ...item('b'), page: 1 };
  const added = changeItems(changeItems(start, [item('a')]), [item('a'), second]);
  expect(pageOf(added.past[1])).toBe(1);
  const moved = changeItems(added, [added.items[0], { ...second, x: 5 }]);
  expect(pageOf(moved.past[2])).toBe(1);
  expect(pageOf(changeItems(moved, [moved.items[1]]).past[3])).toBe(0);
  expect(pageOf(addText(start, 4, 1).past[0])).toBe(4);
});
