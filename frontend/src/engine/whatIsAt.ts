// Says what a spot on the page is when there is no line of text to edit there, so the owner is told why.
import type { PDFDocument } from 'mupdf';
import { takePicture } from './compare';
import type { Point, Rect } from './types';

export type NotText = 'field' | 'note' | 'drawing';

/** Marks on top of text: the text under them can still be edited. */
const MARKS = ['Highlight', 'Underline', 'Squiggly', 'StrikeOut', 'Popup', 'Link'];
const REACH = 1.5;
const VISIBLE = 30;

export function whatIsAt(doc: PDFDocument, pageNumber: number, [x, y]: Point): NotText | null {
  const page = doc.loadPage(pageNumber);
  const holds = ([x0, y0, x1, y1]: Rect) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
  if (page.getWidgets().some((field) => holds(field.getBounds()))) return 'field';
  if (page.getAnnotations().some((note) => !MARKS.includes(note.getType()) && holds(note.getBounds()))) return 'note';

  // Anything that can be seen here is part of a picture or drawing.
  const { width, height, scale, pixels } = takePicture(page, 2);
  const range = (at: number, end: number) => [
    Math.max(0, Math.floor((at - REACH) * scale)),
    Math.min(end - 1, Math.ceil((at + REACH) * scale)),
  ];
  const [[left, right], [top, bottom]] = [range(x, width), range(y, height)];
  const first = 3 * (top * width + left);
  for (let row = top; row <= bottom; row++) {
    for (let column = left; column <= right; column++) {
      const i = 3 * (row * width + column);
      const difference = [0, 1, 2].reduce((sum, c) => sum + Math.abs(pixels[i + c] - pixels[first + c]), 0);
      if (difference >= VISIBLE) return 'drawing';
    }
  }
  return null;
}
