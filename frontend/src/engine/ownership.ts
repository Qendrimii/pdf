// Writes changed instructions back. A nested drawing can be used on several pages, and a page's
// contents can be shared, so anything used more than once is copied first and only this use of it
// changes. Something used once is changed in place: a copy would leave the old text in the file.
import type { PDFDocument, PDFObject } from 'mupdf';
import { pageContainer, walkInstructions, type Container } from './glyphs';

export interface ByteEdit {
  start: number;
  end: number;
  text: string;
}
export type Edits = Map<Container, ByteEdit[]>;

export function addEdit(edits: Edits, container: Container, edit: ByteEdit) {
  const list = edits.get(container) ?? [];
  if (!list.some((e) => e.start === edit.start && e.end === edit.end)) list.push(edit);
  edits.set(container, list);
}

const depth = (container: Container): number => (container.parent ? depth(container.parent) + 1 : 0);

export function writeEdits(doc: PDFDocument, page: number, edits: Edits) {
  for (;;) {
    // Innermost first: copying a drawing changes the name its parent draws it by.
    const [container] = [...edits.keys()].sort((a, b) => depth(b) - depth(a));
    if (!container) return;
    const streams = editedStreams(container, edits.get(container)!);
    edits.delete(container);

    if (container.parent) {
      const [drawing] = container.streams;
      if (countUses(doc, drawing) > 1) {
        const drawings = container.parent.resources.get('XObject');
        const name = unusedName(drawings);
        drawings.put(name, copyStream(doc, drawing, streams[0]));
        const { start, end } = container.via!.args[0];
        addEdit(edits, container.parent, { start, end, text: `/${name}` });
      } else {
        drawing.writeStream(streams[0]);
      }
    } else if (container.streams.some((s) => pagesUsing(doc, s) > 1)) {
      const copies = doc.newArray();
      container.streams.forEach((s, i) => copies.push(copyStream(doc, s, streams[i])));
      doc.findPage(page).put('Contents', copies);
    } else {
      container.streams.forEach((s, i) => s.writeStream(streams[i]));
    }
  }
}

/** The container's streams with the edits made. An edit across two streams is written into the first. */
function editedStreams(container: Container, edits: ByteEdit[]): Uint8Array[] {
  const { bytes, starts } = container;
  return starts.map((start, i) => {
    const end = (starts[i + 1] ?? bytes.length) - 1;
    const parts: Uint8Array[] = [];
    let at = start;
    for (const edit of [...edits].sort((a, b) => a.start - b.start)) {
      if (edit.end <= start || edit.start >= end) continue;
      if (edit.start >= start) {
        parts.push(
          bytes.subarray(at, edit.start),
          Uint8Array.from(edit.text, (c) => c.charCodeAt(0)),
        );
      }
      at = Math.min(edit.end, end);
    }
    parts.push(bytes.subarray(at, end));
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let offset = 0;
    for (const part of parts) {
      out.set(part, offset);
      offset += part.length;
    }
    return out;
  });
}

function copyStream(doc: PDFDocument, stream: PDFObject, bytes: Uint8Array): PDFObject {
  const dictionary = doc.newDictionary();
  stream.forEach((value, key) => {
    if (!['Length', 'Filter', 'DecodeParms'].includes(String(key))) dictionary.put(key, value);
  });
  return doc.addStream(bytes, dictionary);
}

export function unusedName(names: PDFObject): string {
  for (let i = 1; ; i++) if (names.get(`Kx${i}`).isNull()) return `Kx${i}`;
}

function pagesUsing(doc: PDFDocument, stream: PDFObject): number {
  const id = stream.asIndirect();
  let count = 0;
  for (let page = 0; page < doc.countPages(); page++) {
    const contents = doc.findPage(page).get('Contents');
    if (contents.isStream()) count += +(contents.asIndirect() === id);
    else contents.forEach((s) => void (count += +(s.asIndirect() === id)));
  }
  return count;
}

/** Every nested drawing a page draws. */
export function drawingsOn(doc: PDFDocument, page: number): PDFObject[] {
  const drawings: PDFObject[] = [];
  walkInstructions(
    pageContainer(doc, page),
    () => {},
    (form) => void drawings.push(form.streams[0]),
  );
  return drawings;
}

/**
 * Pages can list drawings they don't draw. When a page got a changed copy of one, the old one
 * would stay in the file because of those lists, so it is taken out if nothing draws it.
 */
export function forgetUndrawn(doc: PDFDocument, drawings: PDFObject[]) {
  const undrawn = new Set(drawings.filter((d) => d.isIndirect() && countUses(doc, d) === 0).map((d) => d.asIndirect()));
  if (!undrawn.size) return;
  const checked = new Set<number>();
  const clean = (resources: PDFObject) => {
    const unwanted: string[] = [];
    resources.get('XObject').forEach((drawing, name) => {
      const id = drawing.asIndirect();
      if (undrawn.has(id)) unwanted.push(String(name));
      else if (!checked.has(id)) {
        checked.add(id);
        if (drawing.get('Subtype').asName() === 'Form') clean(drawing.get('Resources'));
      }
    });
    for (const name of unwanted) resources.get('XObject').delete(name);
  };
  for (let page = 0; page < doc.countPages(); page++) clean(doc.findPage(page).getInheritable('Resources'));
}

/** How often a drawing is really drawn in the document, stopping at 2. Being listed is not enough. */
function countUses(doc: PDFDocument, drawing: PDFObject): number {
  const id = drawing.asIndirect();
  let count = 0;
  for (let page = 0; page < doc.countPages() && count < 2; page++) {
    if (!lists(doc.findPage(page).getInheritable('Resources'), id, new Set())) continue;
    walkInstructions(
      pageContainer(doc, page),
      () => {},
      (form) => void (count += +(form.streams[0].asIndirect() === id)),
    );
  }
  return count;
}

function lists(resources: PDFObject, id: number, checked: Set<number>): boolean {
  let found = false;
  resources.get('XObject').forEach((drawing) => {
    const number = drawing.asIndirect();
    if (number === id) found = true;
    if (found || checked.has(number)) return;
    checked.add(number);
    if (drawing.get('Subtype').asName() === 'Form') found = lists(drawing.get('Resources'), id, checked);
  });
  return found;
}
