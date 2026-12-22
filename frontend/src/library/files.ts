import { openPdf } from '../engine/client';
import { IS_PUBLIC } from '../mode';
import { library } from './api';
import { memory } from './memory';

/** Where the editor gets its files from. */
export const files: typeof memory = IS_PUBLIC ? memory : library;

const LARGEST = 100 * 1024 * 1024;
export const nameOf = (file: File) => file.name.replace(/\.[^.]+$/, '');

/** Reads a chosen file, or says why it can't be used. */
export async function bytesOf(file: File): Promise<Uint8Array> {
  if (file.size > LARGEST) throw new Error(`${file.name} is larger than 100 MB.`);
  return new Uint8Array(await file.arrayBuffer());
}

export const notPdf = (file: File) => new Error(`${file.name} is not a PDF, or it is damaged.`);

/** Adds a PDF and returns the address where it can be edited. */
export async function addForEditing(file: File): Promise<string> {
  const bytes = await bytesOf(file);
  const opened = await openPdf(bytes);
  if (opened.status === 'invalid') throw notPdf(file);
  const pageCount = opened.status === 'open' ? opened.pdf.info.pages.length : null;
  if (opened.status === 'open') opened.pdf.close();
  return `/documents/${(await files.add(nameOf(file), bytes, pageCount)).id}`;
}
