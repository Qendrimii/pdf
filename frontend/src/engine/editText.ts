// Method A: changes the words inside the instruction that draws them, and nothing else.
import type { PDFDocument, PDFObject } from 'mupdf';
import * as mupdf from 'mupdf';
import { addStandardFont, closestStandardFont, inspectFont, toHex, type FontInfo } from './fonts';
import { shownParts, type Container, type Glyph, type Show } from './glyphs';
import { forgetPages, readPage, type LineChar, type LineWithGlyphs, type ReadPage } from './lines';
import { addEdit, writeEdits, type Edits } from './ownership';
import type { EditRequest, Point, Rect } from './types';

export interface EditPreview {
  /** Typed letters the line's own font doesn't have. */
  missing: string[];
  /** The font the whole line would change to, or null if it keeps its own. */
  replacementFont: string | null;
  /** Typed letters that no available font has. The edit can't be made with these. */
  impossible: string[];
  offPage: boolean;
}

export type TextEdit = { ok: true; area: Rect } | { ok: false; reason: string };

/** Thrown when this method can't make the change. Nothing has been written by then. */
class Unsupported extends Error {}

export function previewEdit(doc: PDFDocument, request: EditRequest): EditPreview {
  const page = readPage(doc, request.page);
  const line = lineOf(page, request);
  const wanted = letters(request.text);
  try {
    const plan = makePlan(doc, page, line, request);
    return {
      missing: plan.missing,
      replacementFont: plan.standardFont,
      impossible: plan.impossible,
      offPage: runsOffPage(doc, request.page, line, plan.start, plan.end),
    };
  } catch (e) {
    if (!(e instanceof Unsupported)) throw e;
    // The line will be redrawn in a standard font instead.
    const name = closestStandardFont(line);
    const font = standardFont(name);
    const width = wanted.reduce((sum, l) => sum + font.width(font.encode(l) ?? 0), 0) * (line.size / 1000);
    const old = lineEnd(line);
    const start = request.keep === 'left' ? 0 : request.keep === 'right' ? old - width : (old - width) / 2;
    return {
      missing: [],
      replacementFont: name,
      impossible: unique(wanted.filter((l) => font.encode(l) === null)),
      offPage: runsOffPage(doc, request.page, line, start, start + width),
    };
  }
}

export function editText(doc: PDFDocument, request: EditRequest): TextEdit {
  const page = readPage(doc, request.page);
  const line = lineOf(page, request);
  try {
    const plan = makePlan(doc, page, line, request);
    if (plan.impossible.length) throw new Unsupported(`No font has ${plan.impossible.join(' ')}`);
    const edits = plan.rewrite();
    writeEdits(doc, request.page, edits);
    forgetPages(doc);
    return { ok: true, area: areaOf(line, Math.min(0, plan.start), Math.max(lineEnd(line), plan.end)) };
  } catch (e) {
    if (e instanceof Unsupported) return { ok: false, reason: e.message };
    throw e;
  }
}

function lineOf(page: ReadPage, request: EditRequest): LineWithGlyphs {
  const line = page.lines[request.line];
  if (!line) throw new Error(`There is no line ${request.line} on page ${request.page + 1}`);
  return line;
}

export const letters = (text: string) => [...text.normalize('NFC').replace(/\s/g, ' ')];
const unique = (list: string[]) => [...new Set(list)];
const TYPED_GAP = 250; // Width of a space in a font that has none, in thousandths of its size.

const standardFonts = new Map<string, FontInfo>();
/** What a standard font can do, without adding it to any document. */
export function standardFont(name: string): FontInfo {
  let info = standardFonts.get(name);
  if (!info) {
    const lab = new mupdf.PDFDocument();
    standardFonts.set(name, (info = inspectFont(lab.addFont(new mupdf.Font(name)), [])));
  }
  return info;
}

// ---- Positions along the line. 0 is where the line's first letter starts. ----

export function directionOf(line: LineWithGlyphs): Point {
  const angle = (line.angle * Math.PI) / 180;
  return [Math.cos(angle), Math.sin(angle)];
}

function along(line: LineWithGlyphs, [x, y]: Point): number {
  const [dx, dy] = directionOf(line);
  return (x - line.origin[0]) * dx + (y - line.origin[1]) * dy;
}

export const lineEnd = (line: LineWithGlyphs) => {
  const { quad } = line.chars.at(-1)!;
  return along(line, [quad[2], quad[3]]);
};

/** The box around the line if it ran from `start` to `end`, with room for overhanging letters. */
export function areaOf(line: LineWithGlyphs, start: number, end: number): Rect {
  const [dx, dy] = directionOf(line);
  const across = line.chars.flatMap(({ quad: q }) =>
    [[q[0], q[1]], [q[4], q[5]]].map(([x, y]) => (y - line.origin[1]) * dx - (x - line.origin[0]) * dy),
  );
  const room = 1 + 0.15 * line.size;
  const corners = [start - room, end + room].flatMap((a) =>
    [Math.min(...across) - room, Math.max(...across) + room].map((c) => [
      line.origin[0] + a * dx - c * dy,
      line.origin[1] + a * dy + c * dx,
    ]),
  );
  const xs = corners.map((c) => c[0]);
  const ys = corners.map((c) => c[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

function runsOffPage(doc: PDFDocument, page: number, line: LineWithGlyphs, start: number, end: number): boolean {
  const [x0, y0, x1, y1] = doc.loadPage(page).getBounds();
  const [dx, dy] = directionOf(line);
  const outside = (a: number) => {
    const [x, y] = [line.origin[0] + a * dx, line.origin[1] + a * dy];
    return x < x0 || x > x1 || y < y0 || y > y1;
  };
  return (start < -0.01 && outside(start)) || (end > lineEnd(line) + 0.01 && outside(end));
}

// ---- The plan ----

interface Plan {
  missing: string[];
  impossible: string[];
  standardFont: string | null;
  /** Where the changed line starts and ends. */
  start: number;
  end: number;
  rewrite(): Edits;
}

/** New letters: a code in the font, or a gap for a space the font doesn't have. */
type NewLetter = { code: number } | { gap: number };

function makePlan(doc: PDFDocument, page: ReadPage, line: LineWithGlyphs, { text, keep }: EditRequest): Plan {
  if (!page.drawing.matched) throw new Unsupported('The page draws its text in a way that could not be followed.');
  const { chars } = line;
  if (chars.some((c) => !c.glyph && c.text.trim())) throw new Unsupported('Part of this line could not be followed.');

  const byShow = new Map<Show, Glyph[]>();
  for (const glyph of page.drawing.glyphs) {
    const list = byShow.get(glyph.show);
    if (list) list.push(glyph);
    else byShow.set(glyph.show, [glyph]);
  }
  const fonts = new Map<PDFObject, FontInfo>();
  const fontOf = ({ font }: Show) => {
    let info = fonts.get(font);
    if (!info) {
      const seen = page.drawing.glyphs.filter((g) => g.show.font === font);
      fonts.set(font, (info = inspectFont(font, seen)));
    }
    return info;
  };

  const [dx, dy] = directionOf(line);
  const emOf = (glyph: Glyph) => {
    const [a, b] = glyph.matrix;
    const em = Math.hypot(a, b);
    if (!em || Math.abs(a / em - dx) > 0.01 || Math.abs(b / em - dy) > 0.01) throw new Unsupported('This line changes direction.');
    return em;
  };
  const positionOf = (glyph: Glyph) => along(line, [glyph.matrix[4], glyph.matrix[5]]);
  const spacing = (show: Show, code: number, twoByte: boolean) =>
    (1000 * (show.charSpace + (code === 32 && !twoByte ? show.wordSpace : 0))) / show.size;
  /** How far a letter moves the pen, on the page. */
  const advanceOf = (glyph: Glyph) => {
    const font = fontOf(glyph.show);
    return ((font.width(glyph.code) + spacing(glyph.show, glyph.code, font.twoByte)) * emOf(glyph)) / 1000;
  };

  // What stays at the start and end of the line, and what is replaced in between.
  let wanted = letters(text);
  let first = 0;
  while (first < chars.length && first < wanted.length && chars[first].text === wanted[first]) first++;
  let last = chars.length;
  let wantedEnd = wanted.length;
  while (last > first && wantedEnd > first && chars[last - 1].text === wanted[wantedEnd - 1]) {
    last--;
    wantedEnd--;
  }
  wanted = wanted.slice(first, wantedEnd);

  const glyphIn = (list: LineChar[]) => list.find((c) => c.glyph)?.glyph ?? null;
  let host = glyphIn(chars.slice(first, last)) ?? glyphIn(chars.slice(0, first).reverse()) ?? glyphIn(chars.slice(last));
  if (!host) throw new Unsupported('This line has no text of its own.');

  const encode = (font: FontInfo): (NewLetter | null)[] =>
    wanted.map((letter) => {
      const code = font.encode(letter);
      if (code !== null) return { code };
      return letter === ' ' ? { gap: TYPED_GAP } : null;
    });
  let added = encode(fontOf(host.show));
  const missing = unique(wanted.filter((_, i) => added[i] === null));
  let impossible: string[] = [];
  let replacement: string | null = null;
  if (missing.length) {
    replacement = closestStandardFont(line);
    [first, last, wanted, host] = [0, chars.length, letters(text), chars[0].glyph!];
    added = encode(standardFont(replacement));
    impossible = unique(wanted.filter((_, i) => added[i] === null));
  }
  const newLetters = added.filter((l) => l !== null);
  const newFont = replacement ? standardFont(replacement) : fontOf(host.show);
  const hostEm = emOf(host);
  const newWidth = (letter: NewLetter) =>
    'gap' in letter ? letter.gap : newFont.width(letter.code) + spacing(host.show, letter.code, newFont.twoByte);

  const kept = { before: chars.slice(0, first), after: chars.slice(last) };
  const removed = chars.slice(first, last);
  const endOf = (char: LineChar) => (char.glyph ? positionOf(char.glyph) + advanceOf(char.glyph) : along(line, char.origin));
  const nextStart = kept.after.length ? along(line, kept.after[0].origin) : null;
  const oldEnd = nextStart ?? (removed.length ? endOf(removed.at(-1)!) : endOf(kept.before.at(-1)!));
  const oldStart = removed.length ? along(line, removed[0].origin) : oldEnd;
  const width = (newLetters.reduce((sum, l) => sum + newWidth(l), 0) * hostEm) / 1000;
  const growth = oldStart + width - oldEnd;
  const shiftBefore = keep === 'left' ? 0 : keep === 'right' ? -growth : -growth / 2;
  const shiftAfter = growth + shiftBefore;
  const newStart = oldStart + shiftBefore;

  return {
    missing,
    impossible,
    standardFont: replacement,
    start: kept.before.length ? shiftBefore : newStart,
    end: kept.after.length ? lineEnd(line) + shiftAfter : newStart + width,
    rewrite() {
      const shift = new Map<Glyph, number>();
      const drop = new Set<Glyph>();
      for (const c of kept.before) if (c.glyph) shift.set(c.glyph, shiftBefore);
      for (const c of kept.after) if (c.glyph) shift.set(c.glyph, shiftAfter);
      for (const c of removed) if (c.glyph) drop.add(c.glyph);

      const touched = new Set<Show>([...drop].map((g) => g.show));
      if (newLetters.length) touched.add(host.show);
      for (const [glyph, by] of shift) if (Math.abs(by) > 0.001) touched.add(glyph.show);

      const hostChar = chars.findIndex((c) => c.glyph === host);
      const insertAt = host.index + (hostChar < first ? 1 : 0);
      const edits: Edits = new Map();
      for (const show of touched) {
        const text = rewriteShow(show, byShow.get(show)!, show === host.show ? insertAt : -1);
        addEdit(edits, show.container, { start: show.op.start, end: show.op.end, text });
        removeHiddenCopies(show, edits);
      }
      return edits;

      /** The same instruction, with every letter that stays aimed at its place on the page. */
      function rewriteShow(show: Show, glyphs: Glyph[], insertIndex: number): string {
        const font = fontOf(show);
        const em = emOf(glyphs[0]);
        const gaps = gapsIn(show, glyphs.length, font.twoByte);
        glyphs.forEach((glyph, i) => {
          if (i === 0) return;
          const expected = positionOf(glyphs[i - 1]) + advanceOf(glyphs[i - 1]) - (gaps[i] * em) / 1000;
          if (Math.abs(expected - positionOf(glyph)) > 0.005 * em + 0.002) throw new Unsupported('The spacing of this line could not be followed.');
        });
        let pen = positionOf(glyphs[0]) + (gaps[0] * em) / 1000;
        const penAfter = positionOf(glyphs.at(-1)!) + advanceOf(glyphs.at(-1)!) - (gaps[glyphs.length] * em) / 1000;

        const instructions: string[] = [];
        let items = '';
        let codes: number[] = [];
        let twoByte = font.twoByte;
        const flushCodes = () => {
          if (codes.length) items += `<${toHex(codes, twoByte)}>`;
          codes = [];
        };
        const flush = () => {
          flushCodes();
          if (items) instructions.push(`[${items}] TJ`);
          items = '';
        };
        const moveTo = (target: number) => {
          const units = ((pen - target) / em) * 1000;
          if (Math.abs(units) < 0.01) return;
          flushCodes();
          items += ` ${Number(units.toFixed(3))} `;
          pen = target;
        };

        const insert = () => {
          if (replacement) {
            if (!show.fontName) throw new Unsupported('The font of this line could not be changed.');
            flush();
            const { key } = addStandardFont(doc, show.container.resources, replacement);
            instructions.push(`/${key} ${show.size} Tf`);
            twoByte = true;
          }
          moveTo(newStart);
          for (const letter of newLetters) {
            if ('gap' in letter) {
              moveTo(pen + (letter.gap * em) / 1000);
              continue;
            }
            codes.push(letter.code);
            pen += (newWidth(letter) * em) / 1000;
          }
          if (replacement) {
            flush();
            instructions.push(`/${show.fontName} ${show.size} Tf`);
            twoByte = font.twoByte;
          }
        };

        for (let i = 0; i <= glyphs.length; i++) {
          if (i === insertIndex && newLetters.length) insert();
          const glyph = glyphs[i];
          if (!glyph || drop.has(glyph)) continue;
          moveTo(positionOf(glyph) + (shift.get(glyph) ?? 0));
          codes.push(glyph.code);
          pen += advanceOf(glyph);
        }
        moveTo(penAfter); // So that text carrying on from here stays where it was.
        flush();
        return [...lineStart(show), ...instructions].join(' ');
      }
    },
  };
}

/** The spacing adjustments before each letter of an instruction, and after the last one. */
function gapsIn(show: Show, letterCount: number, twoByte: boolean): number[] {
  const gaps = new Array<number>(letterCount + 1).fill(0);
  let at = 0;
  for (const part of shownParts(show.op)) {
    if (part.type === 'number') gaps[at] += part.value;
    if (part.type === 'string') at += twoByte ? part.bytes.length >> 1 : part.bytes.length;
  }
  return gaps;
}

/** The ' and " instructions also start a new line, and " sets the spacing. */
function lineStart({ op, wordSpace, charSpace }: Show): string[] {
  if (op.op === "'") return ['T*'];
  if (op.op === '"') return [`${wordSpace} Tw ${charSpace} Tc T*`];
  return [];
}

/** Tagged PDFs can repeat the words in a hidden copy, which must not keep the old ones. */
function removeHiddenCopies(show: Show, edits: Edits) {
  let marks = show.marks;
  for (let box: Container | null = show.container; box; marks = box.marks, box = box.parent) {
    for (const mark of marks) {
      const properties = mark.args[1];
      if (properties?.type === 'dict') {
        const { items } = properties;
        const key = items.findIndex((item, i) => i % 2 === 0 && item.type === 'name' && item.value === 'ActualText');
        if (key >= 0 && items[key + 1]) addEdit(edits, box, { start: items[key].start, end: items[key + 1].end, text: '' });
      } else if (properties?.type === 'name') {
        const named = box.resources.get('Properties', properties.value);
        if (named.isDictionary()) named.delete('ActualText');
      }
    }
  }
}
