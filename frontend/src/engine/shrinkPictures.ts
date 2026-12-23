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
    let small: SmallPicture | null = null;
    try {
      small = smallCopy(doc, object, most);
    } catch (error) {
      console.error(error); // An unusual picture stays as it is.
    }
    // If this fails, the work has to stop: the picture could be half changed.
    if (small) replace(doc, object, small);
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

interface SmallPicture {
  jpeg: Uint8Array;
  width: number;
  height: number;
  gray: boolean;
}

/** Returns null if a smaller copy wouldn't save enough. */
function smallCopy(doc: PDFDocument, object: PDFObject, most: number): SmallPicture | null {
  return tidily((use) => {
    const size = use(object.readRawStream()).getLength();
    const full = use(use(doc.loadImage(object)).toPixmap());
    if (full.getAlpha()) return null;
    const gray = full.getNumberOfComponents() === 1;
    const colors = gray ? mupdf.ColorSpace.DeviceGray : mupdf.ColorSpace.DeviceRGB;
    const plain = use(full.convertToColorSpace(colors));
    const scale = Math.min(1, most / Math.max(plain.getWidth(), plain.getHeight()));
    const small = scale < 1 ? use(scaled(plain, scale, colors)) : plain;
    const jpeg = small.asJPEG(QUALITY).slice();
    return jpeg.length < size * WORTH_IT ? { jpeg, width: small.getWidth(), height: small.getHeight(), gray } : null;
  });
}

function replace(doc: PDFDocument, object: PDFObject, { jpeg, width, height, gray }: SmallPicture) {
  tidily((use) => object.writeRawStream(use(new mupdf.Buffer(jpeg))));
  for (const key of ['DecodeParms', 'Decode']) object.delete(key);
  object.put('Filter', doc.newName('DCTDecode'));
  object.put('ColorSpace', doc.newName(gray ? 'DeviceGray' : 'DeviceRGB'));
  object.put('BitsPerComponent', 8);
  object.put('Width', width);
  object.put('Height', height);
}

function scaled(pixmap: mupdf.Pixmap, scale: number, colors: mupdf.ColorSpace): mupdf.Pixmap {
  const [width, height] = [
    Math.max(1, Math.round(pixmap.getWidth() * scale)),
    Math.max(1, Math.round(pixmap.getHeight() * scale)),
  ];
  const small = new mupdf.Pixmap(colors, [0, 0, width, height], false);
  small.clear(255);
  tidily((use) => {
    const device = use(new mupdf.DrawDevice(mupdf.Matrix.identity, small));
    device.fillImage(use(new mupdf.Image(pixmap)), [width, 0, 0, height, 0, 0], 1);
    device.close();
  });
  return small;
}

/**
 * Lets go of everything that was used. The browser only does that when the work is over, and by then
 * the pages of a long scan have filled up the engine's memory.
 */
function tidily<T>(work: (use: <U extends { destroy(): void }>(thing: U) => U) => T): T {
  const used: { destroy(): void }[] = [];
  try {
    return work((thing) => {
      used.push(thing);
      return thing;
    });
  } finally {
    for (const thing of used.reverse()) thing.destroy();
  }
}
