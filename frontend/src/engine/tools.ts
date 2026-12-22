// What the tools do to whole PDFs. Each one takes an open copy, or makes a new PDF, and changes only that.
import * as mupdf from 'mupdf';
import type { PDFDocument, PDFObject } from 'mupdf';
import { NOT_ALLOWED } from './messages';
import { bytesOf, entriesOf, partsOf, settle } from './objects';
import { shrinkPictures } from './shrinkPictures';

export type Part =
  | { kind: 'pdf'; bytes: Uint8Array; password?: string }
  | { kind: 'picture'; data: Uint8Array; width: number; height: number };

export type PictureFormat = 'jpeg' | 'png';

const SMALL = 'garbage=4,compress';

const DOTS_PER_INCH = 200;

export function pictureOf(doc: PDFDocument, page: number, format: PictureFormat): Uint8Array {
  const scale = DOTS_PER_INCH / 72;
  const pixmap = doc.loadPage(page).toPixmap(mupdf.Matrix.scale(scale, scale), mupdf.ColorSpace.DeviceRGB, false, true);
  pixmap.setResolution(DOTS_PER_INCH, DOTS_PER_INCH);
  const data = (format === 'png' ? pixmap.asPNG() : pixmap.asJPEG(90)).slice();
  pixmap.destroy();
  return data;
}

export function shrink(doc: PDFDocument): Uint8Array {
  shrinkPictures(doc);
  return bytesOf(doc, `${SMALL},compress-fonts,compress-images`);
}

export function withPassword(doc: PDFDocument, password: string): Uint8Array {
  if (!password) throw new Error("The password can't be empty.");
  const quoted = `"${password.replaceAll('"', '""')}"`;
  return bytesOf(doc, `${SMALL},encrypt=aes-256,user-password=${quoted},owner-password=${quoted}`);
}

export const withoutPassword = (doc: PDFDocument): Uint8Array => bytesOf(doc, `${SMALL},encrypt=none`);

/** Joins PDFs and pictures, in this order, into one new PDF. */
export function combine(parts: Part[]): Uint8Array {
  const out = new mupdf.PDFDocument();
  const layers = new Layers(out);
  for (const part of parts) {
    if (part.kind === 'pdf') addPdf(out, part, layers);
    else addPicture(out, part);
  }
  layers.finish();
  return bytesOf(out, SMALL);
}

const LONGEST_SIDE = 842; // As long as an A4 page, in points.

function addPicture(out: PDFDocument, { data, width, height }: Extract<Part, { kind: 'picture' }>) {
  const scale = Math.min(1, LONGEST_SIDE / Math.max(width, height));
  const [w, h] = [Math.round(width * scale), Math.round(height * scale)];
  const picture = new mupdf.Image(data);
  const image = out.addImage(picture);
  picture.destroy();
  out.insertPage(-1, out.addPage([0, 0, w, h], 0, { XObject: { P: image } }, `q ${w} 0 0 ${h} 0 0 cm /P Do Q`));
}

function addPdf(out: PDFDocument, { bytes, password }: Extract<Part, { kind: 'pdf' }>, layers: Layers) {
  const doc = mupdf.Document.openDocument(bytes, 'application/pdf').asPDF()!;
  if (password !== undefined) doc.authenticatePassword(password);
  if (!doc.hasPermission('edit')) throw new Error(NOT_ALLOWED);
  // Form fields only work inside their own document, so what they show becomes part of the page.
  doc.bake(false, true);
  const pages = Array.from({ length: doc.countPages() }, (_, i) => doc.findPage(i));
  const places = namedPlaces(doc);
  const contents = pages.map((page) => {
    settle(doc, page);
    for (const note of partsOf(page.get('Annots'))) followName(note, places);
    for (const key of ['Parent', 'StructParents', 'B']) page.delete(key);
    const entries = entriesOf(page);
    for (const [name] of entries) page.delete(name);
    return entries;
  });
  // Pages lead to other pages, which lead to others. So all pages move first, while they are empty, and
  // then what is on them: every link finds the page it leads to in its new place.
  const map = out.newGraftMap();
  const moved = pages.map((page) => map.graftObject(page));
  for (const [i, page] of moved.entries()) {
    for (const [name, value] of contents[i]) page.put(map.graftObject(name), map.graftObject(value));
    out.insertPage(-1, page);
  }
  const settings = doc.getTrailer().get('Root', 'OCProperties');
  if (settings.isDictionary()) layers.add(map.graftObject(settings));
  doc.destroy();
}

/** Places in a document that links can call by name. */
function namedPlaces(doc: PDFDocument): Map<string, PDFObject> {
  const root = doc.getTrailer().get('Root');
  // The engine can't look for names in a document without any.
  const named = root.get('Names').isDictionary() ? doc.loadNameTree('Dests') : {};
  const places = new Map<string, PDFObject>(Object.entries(named));
  root.get('Dests').forEach((place, name) => void places.set(String(name), place));
  return places;
}

/** The names stay behind when pages move to another document, so links get the place itself. */
function followName(note: PDFObject, places: Map<string, PDFObject>) {
  const action = note.get('A');
  const [holder, key] = action.isDictionary() ? [action, 'D'] : [note, 'Dest'];
  const name = holder.get(key);
  const place = name.isString() ? places.get(name.asString()) : name.isName() ? places.get(name.asName()) : undefined;
  if (place) holder.put(key, place.isDictionary() ? place.get('D') : place);
}

/** Keeps layers that are switched off in one of the PDFs switched off in the new one. */
class Layers {
  private all: PDFObject[] = [];
  private off: PDFObject[] = [];
  private out: PDFDocument;

  constructor(out: PDFDocument) {
    this.out = out;
  }

  add(settings: PDFObject) {
    const list = (from: PDFObject) => {
      const found: PDFObject[] = [];
      from.forEach((item) => void found.push(item));
      return found;
    };
    const mine = list(settings.get('OCGs'));
    const state = settings.get('D');
    const on = new Set(list(state.get('ON')).map((layer) => layer.asIndirect()));
    const startsOff = state.get('BaseState').isName() && state.get('BaseState').asName() === 'OFF';
    this.all.push(...mine);
    this.off.push(...(startsOff ? mine.filter((layer) => !on.has(layer.asIndirect())) : list(state.get('OFF'))));
  }

  finish() {
    if (!this.all.length) return;
    this.out.getTrailer().get('Root').put('OCProperties', { OCGs: this.all, D: { Order: this.all, OFF: this.off } });
  }
}
