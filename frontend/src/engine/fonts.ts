// Answers what a font in the PDF can do: which code stands for a letter, whether the letter is
// really in there (documents often embed only the letters they use), and how wide it is.
// All of it is asked of MuPDF by drawing with the font, so it can't disagree with the page.
import * as mupdf from 'mupdf';
import type { PDFDocument, PDFObject } from 'mupdf';
import { parseOperations } from './contentStream';
import { codesIn, drawnGlyphs, isTwoByte, type Glyph } from './glyphs';

export interface FontInfo {
  twoByte: boolean;
  /** The code for a letter, or null if the font can't draw it. */
  encode(letter: string): number | null;
  /** How far a letter moves the pen, in thousandths of the font size. */
  width(code: number): number;
}

/** The letters to write, one by one. */
export const letters = (text: string) => [...text.normalize('NFC').replace(/\s/g, ' ')];
const isBlank = (letter: string) => /^\s$/.test(letter);
export const toHex = (codes: number[], twoByte: boolean) =>
  codes.map((c) => c.toString(16).padStart(twoByte ? 4 : 2, '0')).join('');

/** `seen` are letters already drawn with this font, which proves it has them. */
export function inspectFont(font: PDFObject, seen: Glyph[]): FontInfo {
  const twoByte = isTwoByte(font);
  const lab = new mupdf.PDFDocument();
  const ref = lab.addObject(lab.graftObject(font));
  let pages = 0;

  const draw = (content: string) => {
    const page = lab.addPage([0, 0, 100, 100], 0, { Font: { F: ref } }, content);
    lab.insertPage(-1, page);
    return lab.loadPage(pages++);
  };

  const measured = new Map<number, { gid: number; text: string; width: number }>();
  const measure = (codes: number[]) => {
    // Each code is drawn twice; the second one shows how far the first moved the pen.
    const content = codes.map((c) => `1 0 0 1 0 0 Tm <${toHex([c, c], twoByte)}> Tj`).join('\n');
    const drawn = drawnGlyphs(draw(`BT /F 1000 Tf ${content} ET`));
    codes.forEach((code, i) => {
      const [first, second] = [drawn[2 * i], drawn[2 * i + 1]];
      if (first && second)
        measured.set(code, { gid: first.gid, text: first.text, width: second.matrix[4] - first.matrix[4] });
    });
  };

  const letters = new Map<string, number>();
  const drawnBefore = new Set<number>();
  for (const glyph of seen) {
    if (glyph.gid > 0 && !letters.has(glyph.text)) letters.set(glyph.text, glyph.code);
    drawnBefore.add(glyph.code);
  }
  if (twoByte) {
    for (const [code, text] of readToUnicode(font.get('ToUnicode'))) if (!letters.has(text)) letters.set(text, code);
  } else {
    measure(Array.from({ length: 256 }, (_, code) => code));
    for (const [code, { gid, text }] of measured) if (gid > 0 && !letters.has(text)) letters.set(text, code);
  }

  const lookUp = (code: number) => {
    if (!measured.has(code)) measure([code]);
    return measured.get(code);
  };
  const shapes = new Map<number, boolean>();
  const hasShape = (code: number) => {
    if (!shapes.has(code)) {
      const page = draw(`BT /F 50 Tf 25 30 Td <${toHex([code], twoByte)}> Tj ET`);
      const pixels = page.toPixmap(mupdf.Matrix.identity, mupdf.ColorSpace.DeviceGray, false, true).getPixels();
      shapes.set(
        code,
        pixels.some((p) => p < 200),
      );
    }
    return shapes.get(code)!;
  };

  return {
    twoByte,
    encode(letter) {
      const code = letters.get(letter);
      if (code === undefined) return null;
      if (drawnBefore.has(code)) return code;
      if (!lookUp(code)?.gid) return null;
      return isBlank(letter) || hasShape(code) ? code : null;
    },
    width: (code) => lookUp(code)?.width ?? 0,
  };
}

/** Reads the table that says which letter each code stands for. */
function readToUnicode(table: PDFObject): [code: number, letter: string][] {
  if (!table.isStream()) return [];
  const found: [number, string][] = [];
  const letter = (bytes: Uint8Array) => String.fromCharCode(...codesIn(bytes, true));
  const next = (text: string, by: number) =>
    text.slice(0, -1) + String.fromCharCode(text.charCodeAt(text.length - 1) + by);

  for (const { op, args } of parseOperations(table.readStream().asUint8Array().slice())) {
    if (op === 'endbfchar') {
      for (let i = 0; i + 1 < args.length; i += 2) {
        const [from, to] = [args[i], args[i + 1]];
        if (from.type === 'string' && to.type === 'string')
          found.push([codesIn(from.bytes, true)[0], letter(to.bytes)]);
      }
    } else if (op === 'endbfrange') {
      for (let i = 0; i + 2 < args.length; i += 3) {
        const [from, until, to] = [args[i], args[i + 1], args[i + 2]];
        if (from.type !== 'string' || until.type !== 'string') continue;
        const first = codesIn(from.bytes, true)[0];
        const last = codesIn(until.bytes, true)[0];
        for (let code = first; code <= last; code++) {
          if (to.type === 'string') found.push([code, next(letter(to.bytes), code - first)]);
          const item = to.type === 'array' ? to.items[code - first] : undefined;
          if (item?.type === 'string') found.push([code, letter(item.bytes)]);
        }
      }
    }
  }
  return found;
}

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

/** The standard font that looks most like the one in use. */
export function closestStandardFont(look: { bold: boolean; italic: boolean; serif: boolean; mono: boolean }): string {
  const { bold, italic } = look;
  if (look.serif && !look.mono)
    return bold ? (italic ? 'Times-BoldItalic' : 'Times-Bold') : italic ? 'Times-Italic' : 'Times-Roman';
  const slant = bold ? (italic ? '-BoldOblique' : '-Bold') : italic ? '-Oblique' : '';
  return (look.mono ? 'Courier' : 'Helvetica') + slant;
}

/** Embeds a standard font and gives it a name in these resources, reusing the one from an earlier edit. */
export function addStandardFont(
  doc: PDFDocument,
  resources: PDFObject,
  name: string,
): { key: string; font: PDFObject } {
  let fonts = resources.get('Font');
  if (!fonts.isDictionary()) fonts = resources.put('Font', doc.newDictionary());
  for (let i = 0; ; i++) {
    const key = `Kx${name}${i || ''}`;
    const existing = fonts.get(key);
    if (existing.isNull()) {
      const font = doc.addFont(new mupdf.Font(name));
      fonts.put(key, font);
      return { key, font };
    }
    if (isTwoByte(existing)) return { key, font: existing };
  }
}
