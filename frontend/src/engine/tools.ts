// What the tools for one PDF do. Each takes an open copy and changes only that.
import * as mupdf from 'mupdf';
import type { PDFDocument } from 'mupdf';
import { bytesOf, SMALLEST } from './objects';
import { shrinkPictures } from './shrinkPictures';

export type PictureFormat = 'jpeg' | 'png';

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
  return bytesOf(doc, `${SMALLEST},compress-fonts,compress-images`);
}

export function withPassword(doc: PDFDocument, password: string): Uint8Array {
  if (!password) throw new Error("The password can't be empty.");
  const quoted = `"${password.replaceAll('"', '""')}"`;
  return bytesOf(doc, `${SMALLEST},encrypt=aes-256,user-password=${quoted},owner-password=${quoted}`);
}

export const withoutPassword = (doc: PDFDocument): Uint8Array => bytesOf(doc, `${SMALLEST},encrypt=none`);
