// The lines of text on a page, each letter tied to the instruction that draws it.
import type { Font, PDFDocument } from 'mupdf';
import { readGlyphs, type Glyph, type PageGlyphs } from './glyphs';
import type { Point, Rect, TextLine } from './types';

export interface LineChar {
  text: string;
  origin: Point;
  /** Corners: top left, top right, bottom left, bottom right, seen along the text. */
  quad: number[];
  /** Null for a space that is only a gap in the file, or when the page couldn't be matched. */
  glyph: Glyph | null;
  /** False for letters hidden by the edge of a box around them, such as a table cell. */
  visible: boolean;
}

export interface LineWithGlyphs extends TextLine {
  chars: LineChar[];
}

export interface ReadPage {
  lines: LineWithGlyphs[];
  drawing: PageGlyphs;
}

const cache = new WeakMap<PDFDocument, Map<number, ReadPage>>();

/** Must be called after changing a document, or the old lines are returned. */
export const forgetPages = (doc: PDFDocument) => void cache.delete(doc);

export const readLines = (doc: PDFDocument, page: number): LineWithGlyphs[] => readPage(doc, page).lines;

export function readPage(doc: PDFDocument, page: number): ReadPage {
  let pages = cache.get(doc);
  if (!pages) cache.set(doc, (pages = new Map()));
  let read = pages.get(page);
  if (!read) pages.set(page, (read = findLines(doc, page)));
  return read;
}

const near = (a: Point, x: number, y: number) => Math.abs(a[0] - x) < 0.02 && Math.abs(a[1] - y) < 0.02;
const isSpace = (text: string) => /^\s*$/.test(text);
const hex = (color: number[]) => {
  const rgb = color.length === 3 ? color : [color[0] ?? 0, color[0] ?? 0, color[0] ?? 0];
  return (
    '#' +
    rgb
      .map((v) =>
        Math.round(v * 255)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
};

const HOW = 'preserve-whitespace,preserve-ligatures,ignore-actualtext';
const placeOf = (text: string, origin: ArrayLike<number>) => `${text} ${origin[0].toFixed(2)} ${origin[1].toFixed(2)}`;

function findLines(doc: PDFDocument, page: number): ReadPage {
  const drawing = readGlyphs(doc, page);
  const { glyphs } = drawing;
  const used = new Set<number>();
  let next = 0;
  const glyphAt = (origin: Point): Glyph | null => {
    const fits = (i: number) =>
      i < glyphs.length && !used.has(i) && near(origin, glyphs[i].matrix[4], glyphs[i].matrix[5]);
    // Letters are read in the order they are drawn, so it is nearly always the next one.
    let i = next;
    if (!fits(i)) i = glyphs.findIndex((_, k) => fits(k));
    if (i < 0) return null;
    used.add(i);
    next = i + 1;
    return glyphs[i];
  };

  const lines: LineWithGlyphs[] = [];
  let chars: LineChar[] = [];
  let look: { font: Font; size: number; color: number[] } | null = null;
  let direction: Point = [1, 0];
  let skip = 0;

  const visible = new Set<string>();
  doc
    .loadPage(page)
    .toStructuredText(HOW)
    .walk({ onChar: (text, origin) => void visible.add(placeOf(text, origin)) });

  doc
    .loadPage(page)
    .toStructuredText(`${HOW},clip=no`)
    .walk({
      beginLine(_bbox, _wmode, dir) {
        chars = [];
        look = null;
        direction = dir;
        skip = 0;
      },
      onChar(text, origin, font, size, quad, color) {
        if (skip > 0) {
          skip--; // Part of the letters before it, such as the "i" of "fi".
          return;
        }
        const seen = visible.has(placeOf(text, origin));
        const glyph = glyphAt(origin);
        if (glyph && glyph.text.length > text.length && glyph.text.startsWith(text)) {
          skip = [...glyph.text].length - [...text].length;
          text = glyph.text;
        }
        if (!look && !isSpace(text)) look = { font, size, color };
        chars.push({
          text: text.replace(/\u00a0/g, ' '),
          origin: [origin[0], origin[1]],
          quad: [...quad],
          glyph,
          visible: seen,
        });
      },
      endLine() {
        while (chars.length && isSpace(chars[0].text)) chars.shift();
        while (chars.length && isSpace(chars.at(-1)!.text)) chars.pop();
        if (!look || !chars.some((c) => c.visible && !isSpace(c.text))) return;
        const { font, size, color } = look;
        const name = font.getName().replace(/^[A-Z]{6}\+/, '');
        const xs = chars.flatMap((c) => [c.quad[0], c.quad[2], c.quad[4], c.quad[6]]);
        const ys = chars.flatMap((c) => [c.quad[1], c.quad[3], c.quad[5], c.quad[7]]);
        const bbox: Rect = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
        const angle = (Math.atan2(direction[1], direction[0]) * 180) / Math.PI;
        lines.push({
          id: lines.length,
          text: chars.map((c) => c.text).join(''),
          bbox,
          origin: chars[0].origin,
          angle: (Math.round(angle * 100) / 100 + 360) % 360,
          size,
          font: name,
          bold: font.isBold() || /bold|black|heavy/i.test(name),
          italic: font.isItalic() || /italic|oblique/i.test(name),
          serif: font.isSerif() || /times|serif|roman|georgia|garamond|century|mincho/i.test(name),
          mono: font.isMono() || /courier|mono|consol/i.test(name),
          color: hex(color),
          chars,
        });
      },
    });
  return { lines, drawing };
}
