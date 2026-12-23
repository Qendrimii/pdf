import type { PDFDocument, PDFObject } from 'mupdf';
import { bytesOf, partsOf, settle, SMALLEST } from './objects';
import { giveOwnLists } from './ownLists';

/** A page to keep, and how far to turn it clockwise. */
export interface PagePlan {
  page: number;
  turn: number;
}

/** Keeps these pages, in this order. */
export function arrange(doc: PDFDocument, plan: PagePlan[]): Uint8Array {
  const all = Array.from({ length: doc.countPages() }, (_, i) => doc.findPage(i));
  const kept = plan.map(({ page }) => all[page]);
  for (const [i, { turn }] of plan.entries()) {
    if (!turn) continue;
    const now = kept[i].getInheritable('Rotate');
    kept[i].put('Rotate', ((((now.isNumber() ? now.asNumber() : 0) + turn) % 360) + 360) % 360);
  }
  if (kept.length < all.length) takeOut(doc, all, plan);
  else if (plan.some(({ page }, i) => page !== i)) putInOrder(doc, kept);
  return bytesOf(doc, SMALLEST);
}

/** Everything else about the PDF stays, except for page numbers that count the pages in their old order. */
function putInOrder(doc: PDFDocument, pages: PDFObject[]) {
  const root = doc.getTrailer().get('Root');
  const group = root.get('Pages');
  for (const page of pages) {
    settle(doc, page);
    page.put('Parent', group);
  }
  group.put('Kids', pages);
  group.put('Count', pages.length);
  root.delete('PageLabels');
}

/**
 * Leaves nothing behind of the pages that go. Many things on a page can lead to other pages, so what
 * belongs to those is deleted itself: then it doesn't matter what still leads there.
 */
function takeOut(doc: PDFDocument, all: PDFObject[], plan: PagePlan[]) {
  const root = doc.getTrailer().get('Root');
  const [form, tags] = [root.get('AcroForm'), root.get('StructTreeRoot')];
  const kept = plan.map(({ page }) => all[page]);
  for (const page of kept) {
    settle(doc, page);
    page.delete('B'); // Articles that go on over several pages.
    page.delete('PieceInfo'); // The original of some drawing programs, with all pages.
  }
  giveOwnLists(doc, kept);
  // This keeps bookmarks, links and layers that still work, and drops the rest of what belongs to the whole document.
  doc.rearrangePages(plan.map(({ page }) => page));
  root.get('Pages').delete('Resources');

  // Notes that stay, and the groups that fields of a form are in.
  const stays = new Map(kept.map((page) => [page.asIndirect(), page]));
  for (const page of kept) {
    for (let item of partsOf(page.get('Annots'))) {
      for (; item.isDictionary() && !stays.has(item.asIndirect()); item = item.get('Parent'))
        stays.set(item.asIndirect(), item);
    }
  }
  const remove = (item: PDFObject) => void (item.isIndirect() && doc.deleteObject(item));
  for (const page of all.filter((page) => !stays.has(page.asIndirect()))) {
    for (let item of partsOf(page.get('Annots'))) {
      while (item.isDictionary() && !stays.has(item.asIndirect())) {
        const group = item.get('Parent');
        remove(item);
        item = group;
      }
    }
    remove(page);
  }

  const staying = (list: PDFObject) => partsOf(list).filter((item) => stays.has(item.asIndirect()));
  for (const item of stays.values()) if (item.get('Kids').isArray()) item.put('Kids', staying(item.get('Kids')));
  const fields = form.isDictionary() ? staying(form.get('Fields')) : [];
  if (fields.length) {
    form.put('Fields', fields);
    form.put('CO', staying(form.get('CO'))); // The order for calculating them.
    form.delete('XFA'); // Another copy of the whole form.
    root.put('AcroForm', form);
  }

  // What a screen reader reads has its own copy of the words, in one tree for all pages.
  for (const waiting = [tags]; waiting.length;) {
    const item = waiting.pop()!;
    if (!item.isDictionary()) continue;
    waiting.push(...partsOf(item.get('K')));
    remove(item);
  }
}
