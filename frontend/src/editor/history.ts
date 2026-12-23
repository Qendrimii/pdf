// One list of steps for both kinds of change. Edits to existing text live in the PDF engine, which
// can step back by itself; added items live here until they are saved into the page.
import type { AddedItem } from '../engine/types';

export type Step = { kind: 'text'; page: number } | { kind: 'items'; before: AddedItem[]; after: AddedItem[] };

export interface History {
  items: AddedItem[];
  past: Step[];
  future: Step[];
  /** Steps too old to undo were dropped, so an empty `past` doesn't mean nothing changed. */
  dropped: boolean;
}

export const clean = (): History => ({ items: [], past: [], future: [], dropped: false });

export const isDirty = (history: History) => history.dropped || history.past.length > 0;

/** `undoable` is how many text edits the engine can still undo, this one included. */
export function addText(history: History, page: number, undoable: number): History {
  const past: Step[] = [...history.past, { kind: 'text', page }];
  let extra = past.filter((s) => s.kind === 'text').length - undoable;
  const from = extra > 0 ? past.findIndex((s) => s.kind === 'text' && --extra === 0) + 1 : 0;
  return { ...history, past: past.slice(from), future: [], dropped: history.dropped || from > 0 };
}

const same = (a: AddedItem, b: AddedItem) =>
  a === b || Object.entries(a).every(([key, value]) => value === b[key as keyof AddedItem]);

export function changeItems(history: History, items: AddedItem[]): History {
  if (items.length === history.items.length && items.every((item, i) => same(item, history.items[i]))) return history;
  return {
    ...history,
    items,
    past: [...history.past, { kind: 'items', before: history.items, after: items }],
    future: [],
  };
}

/** For a text step the engine must be told as well. */
export function undone(history: History): History {
  const step = history.past.at(-1);
  if (!step) return history;
  const items = step.kind === 'items' ? step.before : history.items;
  return { ...history, items, past: history.past.slice(0, -1), future: [step, ...history.future] };
}

export function redone(history: History): History {
  const [step, ...future] = history.future;
  if (!step) return history;
  const items = step.kind === 'items' ? step.after : history.items;
  return { ...history, items, past: [...history.past, step], future };
}

/** The page a step changed, so it can be shown when the step is undone or redone. */
export function pageOf(step: Step): number {
  if (step.kind === 'text') return step.page;
  const other = step.before.length > step.after.length ? step.after : step.before;
  const longer = other === step.after ? step.before : step.after;
  return (longer.find((item) => !other.some((o) => same(item, o))) ?? longer[0]).page;
}
