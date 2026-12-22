import * as mupdf from 'mupdf';
import type { PDFDocument, PDFObject } from 'mupdf';

const DOTS_PER_INCH = 150;
const QUALITY = 75;
/** A picture is only replaced if that saves at least this much: every new JPEG loses a little. */
const WORTH_IT = 0.85;

/** Makes large pictures as sharp as a screen or normal printer needs, and no sharper. */
export function shrinkPictures(doc: PDFDocument) {
  const longest = Math.max(
    ...Array.from({ length: doc.countPages() }, (_, i) => {
      const [x0, y0, x1, y1] = doc.loadPage(i).getBounds();
      return Math.max(x1 - x0, y1 - y0);
    }),
  );
  const most = (longest / 72) * DOTS_PER_INCH;
  for (let i = 1; i < doc.countObjects(); i++) {
    const object = doc.newIndirect(i);
    if (!isPhoto(object)) continue;
    try {
      shrinkOne(doc, object, most);
    } catch (error) {
      console.error(error); // An unusual picture stays as it is.
    }
  }
}

function isPhoto(object: PDFObject): boolean {
  if (!object.isStream()) return false;
  const subtype = object.get('Subtype');
  if (!subtype.isName() || subtype.asName() !== 'Image') return false;
  // Masks and black-and-white scans are already small, and would only get blurred.
  if (object.get('ImageMask').isBoolean() && object.get('ImageMask').asBoolean()) return false;
  const depth = object.get('BitsPerComponent');
  if (depth.isNumber() && depth.asNumber() < 8) return false;
  return object.get('Mask').isNull() && object.get('SMask', 'Matte').isNull() && object.get('SMaskInData').isNull();
}

function shrinkOne(doc: PDFDocument, object: PDFObject, most: number) {
  const size = object.readRawStream().getLength();
  const full = doc.loadImage(object).toPixmap();
  if (full.getAlpha()) return;
  const gray = full.getNumberOfComponents() === 1;
  const colors = gray ? mupdf.ColorSpace.DeviceGray : mupdf.ColorSpace.DeviceRGB;
  const plain = full.convertToColorSpace(colors);
  const scale = Math.min(1, most / Math.max(plain.getWidth(), plain.getHeight()));
  const small = scale < 1 ? scaled(plain, scale, colors) : plain;
  const jpeg = small.asJPEG(QUALITY).slice();
  if (jpeg.length < size * WORTH_IT) {
    for (const key of ['DecodeParms', 'Decode', 'Filter']) object.delete(key);
    object.writeRawStream(jpeg);
    object.put('Filter', doc.newName('DCTDecode'));
    object.put('ColorSpace', doc.newName(gray ? 'DeviceGray' : 'DeviceRGB'));
    object.put('BitsPerComponent', 8);
    object.put('Width', small.getWidth());
    object.put('Height', small.getHeight());
  }
  for (const pixmap of new Set([full, plain, small])) pixmap.destroy();
}

function scaled(pixmap: mupdf.Pixmap, scale: number, colors: mupdf.ColorSpace): mupdf.Pixmap {
  const [width, height] = [Math.max(1, Math.round(pixmap.getWidth() * scale)), Math.max(1, Math.round(pixmap.getHeight() * scale))];
  const small = new mupdf.Pixmap(colors, [0, 0, width, height], false);
  small.clear(255);
  const device = new mupdf.DrawDevice(mupdf.Matrix.identity, small);
  device.fillImage(new mupdf.Image(pixmap), [width, 0, 0, height, 0, 0], 1);
  device.close();
  return small;
}
