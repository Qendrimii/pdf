// Tagged PDFs repeat words where no one sees them, for screen readers and copy-paste: beside the
// drawing instructions, and in a separate outline of the document. Those copies must not keep
// words that were replaced on the page.
import type { PDFDocument, PDFObject } from 'mupdf';
import type { Arg } from './contentStream';
import { changedWords, plain } from './elsewhere';
import { pageContainer, walkInstructions, type Container } from './glyphs';
import { addEdit, writeEdits, type Edits } from './ownership';

const COPIES = ['ActualText', 'Alt', 'E'];
const MAX_DEPTH = 200;

export function removeHiddenCopies(doc: PDFDocument, page: number, from: string, to: string) {
  const words = plain(changedWords(from, to) || from);
  const isOld = (copy: string) => {
    const text = plain(copy);
    return text !== '' && (text.includes(words) || words.includes(text));
  };
  besideInstructions(doc, page, isOld);
  inOutline(doc, page, isOld);
}

function besideInstructions(doc: PDFDocument, page: number, isOld: (copy: string) => boolean) {
  const edits: Edits = new Map();
  const check = (box: Container, properties: Arg | undefined) => {
    if (properties?.type === 'dict') {
      const { items } = properties;
      for (let i = 0; i + 1 < items.length; i += 2) {
        const [key, value] = [items[i], items[i + 1]];
        if (
          key.type !== 'name' ||
          !COPIES.includes(key.value) ||
          value.type !== 'string' ||
          !isOld(decode(value.bytes))
        )
          continue;
        addEdit(edits, box, { start: key.start, end: value.end, text: '' });
      }
    } else if (properties?.type === 'name') {
      removeFrom(box.resources.get('Properties', properties.value), isOld);
    }
  };
  walkInstructions(
    pageContainer(doc, page),
    () => {},
    undefined,
    (box, mark) => check(box, mark.args[1]),
  );
  if (edits.size) writeEdits(doc, page, edits);
}

function inOutline(doc: PDFDocument, page: number, isOld: (copy: string) => boolean) {
  const thisPage = doc.findPage(page).asIndirect();
  const seen = new Set<number>();
  const walk = (node: PDFObject, onPage: number | null, depth: number) => {
    if (node.isArray()) return node.forEach((child) => walk(child, onPage, depth));
    if (!node.isDictionary() || depth > MAX_DEPTH) return;
    const id = node.isIndirect() ? node.asIndirect() : 0;
    if (id && seen.has(id)) return;
    seen.add(id);
    const own = node.get('Pg');
    const at = own.isIndirect() ? own.asIndirect() : onPage;
    // Words drawn on another page keep their copies.
    if (at === null || at === thisPage) removeFrom(node, isOld);
    walk(node.get('K'), at, depth + 1);
  };
  walk(doc.getTrailer().get('Root', 'StructTreeRoot', 'K'), null, 0);
}

function removeFrom(object: PDFObject, isOld: (copy: string) => boolean) {
  if (!object.isDictionary()) return;
  for (const key of COPIES) {
    const copy = object.get(key);
    if (copy.isString() && isOld(copy.asString())) object.delete(key);
  }
}

function decode(bytes: Uint8Array): string {
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return new TextDecoder().decode(bytes);
  return Array.from(bytes, (b) => String.fromCharCode(b)).join('');
}
