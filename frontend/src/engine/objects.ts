// Small helpers for the objects that a PDF is made of.
import * as mupdf from 'mupdf';
import type { PDFDocument, PDFObject } from 'mupdf';

/** For `bytesOf`: written from scratch, so nothing that is no longer used stays inside. */
export const SMALLEST = 'garbage=4,compress';

/** The document as a file. The engine's memory is limited, so its own copy goes at once. */
export function bytesOf(doc: PDFDocument, options: string): Uint8Array {
  const buffer = doc.saveToBuffer(options);
  const bytes = buffer.asUint8Array().slice();
  buffer.destroy();
  return bytes;
}

/** The items of a list, or the one thing that is there instead of a list. */
export function partsOf(value: PDFObject): PDFObject[] {
  if (!value.isArray()) return value.isNull() ? [] : [value];
  return Array.from({ length: value.length }, (_, i) => value.get(i));
}

/** What is in a dictionary, with every name exactly as the file has it. */
export function entriesOf(dictionary: PDFObject): [name: PDFObject, value: PDFObject][] {
  const found: [PDFObject, PDFObject][] = [];
  if (!dictionary.isDictionary()) return found;
  // The engine hands over names as text, and letters outside English can get lost on the way.
  const { asName } = mupdf.PDFObject.prototype;
  mupdf.PDFObject.prototype.asName = function (this: PDFObject) {
    return this as unknown as string;
  };
  try {
    dictionary.forEach((value, name) => void found.push([name as unknown as PDFObject, value]));
  } finally {
    mupdf.PDFObject.prototype.asName = asName;
  }
  return found;
}

/**
 * For using something in a second place. What is written out in place can't be in two places at once:
 * when saving, the engine would renumber what it leads to twice.
 */
export function copyOf(doc: PDFDocument, item: PDFObject): PDFObject {
  if (item.isIndirect()) return item;
  if (item.isArray()) {
    const copy = doc.newArray();
    for (const part of partsOf(item)) copy.push(copyOf(doc, part));
    return copy;
  }
  if (item.isDictionary()) {
    const copy = doc.newDictionary();
    for (const [name, value] of entriesOf(item)) copy.put(name, copyOf(doc, value));
    return copy;
  }
  return item;
}

/** Settings that a page can take over from the groups of pages it is in. */
const INHERITED = ['Resources', 'MediaBox', 'CropBox', 'Rotate'];

/** Gives a page its own copy of what it takes over, so that it can leave its groups. */
export function settle(doc: PDFDocument, page: PDFObject) {
  for (const key of INHERITED) {
    if (!page.get(key).isNull()) continue;
    const value = page.getInheritable(key);
    if (!value.isNull()) page.put(key, copyOf(doc, value));
  }
}
