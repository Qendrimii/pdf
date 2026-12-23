// Finds other places where the replaced words still appear, so the owner can decide about them.
import type { PDFDocument } from 'mupdf';

export type Place = { where: 'page'; page: number } | { where: 'properties' } | { where: 'bookmarks' };

const TOO_SHORT = 4;
const PROPERTIES = ['Title', 'Author', 'Subject', 'Keywords'];
/** Capitals and spacing are ignored: the same words are often typed or laid out differently. */
export const plain = (text: string) => text.normalize('NFKC').toLowerCase().replace(/\s+/g, '');

/** The words of the old line that were changed, or the whole line if those are too short to look for. */
export function changedWords(from: string, to: string): string {
  let start = 0;
  while (start < from.length && from[start] === to[start]) start++;
  let end = from.length;
  for (let i = to.length; end > start && i > start && from[end - 1] === to[i - 1]; i--) end--;
  while (start > 0 && !/\s/.test(from[start - 1])) start--;
  while (end < from.length && !/\s/.test(from[end])) end++;
  return [from.slice(start, end).trim(), from.trim()].find((words) => plain(words).length >= TOO_SHORT) ?? '';
}

function count(text: string, words: string): number {
  return plain(text).split(words).length - 1;
}

/** `changed` is the line that was just edited; the words may still be part of its new text. */
export function findElsewhere(doc: PDFDocument, words: string, changed: { page: number; text: string }): Place[] {
  const wanted = plain(words);
  if (!wanted) return [];
  const places: Place[] = [];

  for (let page = 0; page < doc.countPages(); page++) {
    const own = page === changed.page ? count(changed.text, wanted) : 0;
    if (countOnPage(doc, page, wanted) > own) places.push({ where: 'page', page });
  }
  const properties = [...PROPERTIES.map((key) => doc.getMetaData(`info:${key}`) ?? ''), description(doc)];
  if (properties.some((text) => count(text, wanted))) places.push({ where: 'properties' });

  type Bookmark = NonNullable<ReturnType<PDFDocument['loadOutline']>>[number];
  const inBookmarks = (items: Bookmark[] | null | undefined): boolean =>
    (items ?? []).some((item) => count(item.title ?? '', wanted) > 0 || inBookmarks(item.down));
  if (inBookmarks(doc.loadOutline())) places.push({ where: 'bookmarks' });
  return places;
}

/** On the page itself, also where a box hides it, and in form fields and notes on top of it. */
function countOnPage(doc: PDFDocument, number: number, wanted: string): number {
  const page = doc.loadPage(number);
  const drawn = ['', 'ignore-actualtext,clip=no'].map((how) => count(page.toStructuredText(how).asText(), wanted));
  const onTop = [
    ...page.getWidgets().map((field) => field.getValue()),
    ...page.getAnnotations().map((note) => note.getContents()),
  ];
  return Math.max(...drawn) + onTop.reduce((sum, text) => sum + count(text ?? '', wanted), 0);
}

/** The file's own description, a second copy of its title and author that many programs write. */
function description(doc: PDFDocument): string {
  const metadata = doc.getTrailer().get('Root', 'Metadata');
  if (!metadata.isStream()) return '';
  const signs: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
  return new TextDecoder()
    .decode(metadata.readStream().asUint8Array().slice())
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(amp|lt|gt|quot|apos);/g, (_, sign) => signs[sign]);
}
