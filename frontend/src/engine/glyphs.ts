// Ties every letter MuPDF draws to the instruction, and the place in it, that draws it.
//
// MuPDF draws letters in the same order as their codes appear in the file. So the codes are read
// from the instructions, the letters are recorded while MuPDF draws the page, and the two lists
// are laid side by side. If they don't line up exactly, nothing on the page is treated as matched.
import * as mupdf from 'mupdf';
import type { Matrix, PDFDocument, PDFObject } from 'mupdf';
import { parseOperations, type Arg, type Operation } from './contentStream';

/** Something with drawing instructions: the page itself, or a drawing nested inside it. */
export interface Container {
  /** A page may keep its instructions in several streams. A nested drawing has one. */
  streams: PDFObject[];
  /** Where each stream starts in `bytes`. */
  starts: number[];
  bytes: Uint8Array;
  resources: PDFObject;
  parent: Container | null;
  /** The instruction in `parent` that draws this one. */
  via: Operation | null;
  /** The marked-content instructions around `via`. */
  marks: Operation[];
}

/** One instruction that shows text, with the text settings in force at that point. */
export interface Show {
  container: Container;
  op: Operation;
  font: PDFObject;
  fontName: string;
  size: number;
  charSpace: number;
  wordSpace: number;
  /** The marked-content instructions around it. */
  marks: Operation[];
}

export interface Glyph {
  show: Show;
  /** Position among the codes of its instruction. */
  index: number;
  code: number;
  gid: number;
  text: string;
  /** Turns the letter's own space, where 1 is the font size, into the displayed page. */
  matrix: Matrix;
}

export interface PageGlyphs {
  page: Container;
  glyphs: Glyph[];
  matched: boolean;
}

interface TextState {
  font: PDFObject | null;
  fontName: string;
  size: number;
  charSpace: number;
  wordSpace: number;
}

const MAX_NESTING = 16;

export const isTwoByte = (font: PDFObject) => font.get('Subtype').asName() === 'Type0';

export function codesIn(bytes: Uint8Array, twoByte: boolean): number[] {
  if (!twoByte) return Array.from(bytes);
  return Array.from({ length: bytes.length >> 1 }, (_, i) => bytes[2 * i] * 256 + bytes[2 * i + 1]);
}

/** The pieces of text and spacing in a text-showing instruction. */
export function shownParts(op: Operation): Arg[] {
  const last = op.args.at(-1);
  if (!last) return [];
  return last.type === 'array' ? last.items : [last];
}

export function pageContainer(doc: PDFDocument, page: number): Container {
  const object = doc.findPage(page);
  const contents = object.get('Contents');
  const streams: PDFObject[] = [];
  if (contents.isArray()) contents.forEach((s) => void (s.isStream() && streams.push(s)));
  else if (contents.isStream()) streams.push(contents);
  return container(streams, object.getInheritable('Resources'), null, null, []);
}

function container(
  streams: PDFObject[],
  resources: PDFObject,
  parent: Container | null,
  via: Operation | null,
  marks: Operation[],
): Container {
  const parts = streams.map((s) => s.readStream().asUint8Array().slice());
  const starts: number[] = [];
  let length = 0;
  for (const part of parts) {
    starts.push(length);
    length += part.length + 1;
  }
  const bytes = new Uint8Array(length).fill(10);
  parts.forEach((part, i) => bytes.set(part, starts[i]));
  return { streams, starts, bytes, resources, parent, via, marks };
}

/** Walks the instructions of a page and everything nested in it, in drawing order. */
export function walkInstructions(
  root: Container,
  onShow: (show: Show, codes: number[]) => void,
  onForm?: (form: Container) => void,
  onMark?: (container: Container, mark: Operation) => void,
) {
  const walk = (box: Container, inherited: TextState, depth: number) => {
    const saved: TextState[] = [];
    const marks: Operation[] = [];
    let state = { ...inherited };
    const number = (arg: Arg | undefined) => (arg?.type === 'number' ? arg.value : 0);
    const name = (arg: Arg | undefined) => (arg?.type === 'name' ? arg.value : '');

    for (const op of parseOperations(box.bytes)) {
      switch (op.op) {
        case 'q':
          saved.push({ ...state });
          break;
        case 'Q':
          state = saved.pop() ?? state;
          break;
        case 'Tf':
          state.fontName = name(op.args[0]);
          state.font = box.resources.get('Font', state.fontName);
          state.size = number(op.args[1]);
          break;
        case 'gs': {
          const font = box.resources.get('ExtGState', name(op.args[0]), 'Font');
          if (font.isArray()) Object.assign(state, { fontName: '', font: font.get(0), size: font.get(1).asNumber() });
          break;
        }
        case 'Tc':
          state.charSpace = number(op.args[0]);
          break;
        case 'Tw':
          state.wordSpace = number(op.args[0]);
          break;
        case 'BMC':
        case 'BDC':
          marks.push(op);
          onMark?.(box, op);
          break;
        case 'EMC':
          marks.pop();
          break;
        case '"':
        case 'Tj':
        case "'":
        case 'TJ': {
          if (op.op === '"') {
            state.wordSpace = number(op.args[0]);
            state.charSpace = number(op.args[1]);
          }
          if (!state.font || state.font.isNull()) break;
          const { font, fontName, size, charSpace, wordSpace } = state;
          const twoByte = isTwoByte(font);
          const codes = shownParts(op).flatMap((part) => (part.type === 'string' ? codesIn(part.bytes, twoByte) : []));
          onShow({ container: box, op, font, fontName, size, charSpace, wordSpace, marks: [...marks] }, codes);
          break;
        }
        case 'Do': {
          const drawing = box.resources.get('XObject', name(op.args[0]));
          if (depth >= MAX_NESTING || !drawing.isStream() || drawing.get('Subtype').asName() !== 'Form') break;
          const own = drawing.get('Resources');
          const nested = container([drawing], own.isNull() ? box.resources : own, box, op, [...marks]);
          onForm?.(nested);
          walk(nested, state, depth + 1);
        }
      }
    }
  };
  walk(root, { font: null, fontName: '', size: 0, charSpace: 0, wordSpace: 0 }, 0);
}

type Drawn = Pick<Glyph, 'gid' | 'text' | 'matrix'>;

/** Records each letter once, in the order MuPDF draws them. */
export function drawnGlyphs(page: mupdf.Page): Drawn[] {
  const all: Drawn[] = [];
  // Filled, outlined and clipped text arrives once for each; only the first one counts.
  const order = { fill: 0, stroke: 1, clip: 2, ignore: 3 };
  let last = { rank: 4, key: '' };
  let elsewhere = 0; // Inside a pattern or mask, which the instructions above don't follow.

  const record = (kind: keyof typeof order, text: mupdf.Text, ctm: Matrix) => {
    if (elsewhere) return;
    const glyphs: Drawn[] = [];
    text.walk({
      showGlyph(_font, trm, gid, unicode) {
        const letter = unicode > 0 ? String.fromCodePoint(unicode) : '';
        // One code can stand for several letters, such as "fi"; the extra ones have no glyph.
        if (gid < 0) glyphs.at(-1)!.text += letter;
        else glyphs.push({ gid, text: letter, matrix: mupdf.Matrix.concat(trm, ctm) });
      },
    });
    const key = glyphs.map((g) => `${g.gid},${g.matrix}`).join(';');
    const again = key === last.key && order[kind] > last.rank;
    last = { rank: order[kind], key };
    if (!again) all.push(...glyphs);
  };

  const device = new mupdf.Device({
    fillText: (text, ctm) => record('fill', text, ctm),
    strokeText: (text, _stroke, ctm) => record('stroke', text, ctm),
    clipText: (text, ctm) => record('clip', text, ctm),
    clipStrokeText: (text, _stroke, ctm) => record('clip', text, ctm),
    ignoreText: (text, ctm) => record('ignore', text, ctm),
    beginMask: () => void elsewhere++,
    endMask: () => void elsewhere--,
    beginTile: () => (elsewhere++, 0),
    endTile: () => void elsewhere--,
  });
  page.runPageContents(device, mupdf.Matrix.identity);
  device.close();
  return all;
}

export function readGlyphs(doc: PDFDocument, pageNumber: number): PageGlyphs {
  const page = pageContainer(doc, pageNumber);
  const shown: Pick<Glyph, 'show' | 'index' | 'code'>[] = [];
  walkInstructions(page, (show, codes) => codes.forEach((code, index) => shown.push({ show, index, code })));
  const drawn = drawnGlyphs(doc.loadPage(pageNumber));

  if (shown.length !== drawn.length) return { page, glyphs: [], matched: false };
  return { page, glyphs: shown.map((s, i) => ({ ...s, ...drawn[i] })), matched: true };
}
