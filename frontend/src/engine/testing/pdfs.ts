// Made-up documents for the tests. The two-layer one is built like a real supplier invoice:
// filled-in values drawn on the page, over a fixed form held in a nested "TPL1" drawing that
// every page lists but only page 1 draws.
import * as mupdf from 'mupdf';

export const PLACEHOLDER = 'SAMPLE TOWN (NEED TO UPDATE LATER)';

const latin1 = (text: string) => Uint8Array.from(text, (c) => c.charCodeAt(0));
const escaped = (text: string) => text.replace(/[\\()]/g, '\\$&');
const show = (x: number, y: number, text: string, font = 'F1', size = 8) =>
  `BT /${font} ${size} Tf ${x} ${y} Td [(${escaped(text)})] TJ ET\n`;

type Doc = mupdf.PDFDocument;
type Obj = mupdf.PDFObject;

function standardFonts(doc: Doc) {
  const font = (name: string) =>
    doc.addObject({ Type: 'Font', Subtype: 'Type1', BaseFont: doc.newName(name), Encoding: 'WinAnsiEncoding' });
  return { F1: font('Helvetica'), F2: font('Helvetica-Bold'), F3: font('Times-Roman') };
}

/** An embedded font that only keeps the letters it is used with, once `finish` has cut it down. */
function embedded(doc: Doc, name = 'Times-Roman') {
  const font = new mupdf.Font(name);
  const ref = doc.addFont(font);
  const hex = (text: string) =>
    [...text].map((c) => font.encodeCharacter(c.codePointAt(0)!).toString(16).padStart(4, '0')).join('');
  return { ref, hex };
}

function addPage(doc: Doc, resources: Obj | object, contents: string | string[], more: Record<string, unknown> = {}) {
  const parts = Array.isArray(contents) ? contents : [contents];
  const page = doc.addPage([0, 0, 595, 842], 0, resources, latin1(parts[0]));
  if (parts.length > 1) page.put('Contents', parts.map((p) => doc.addStream(latin1(p), {})));
  for (const [key, value] of Object.entries(more)) page.put(key, value);
  doc.insertPage(-1, page);
}

const form = (doc: Doc, resources: object, content: string) =>
  doc.addStream(latin1(content), { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 595, 842], Resources: resources });

function finish(doc: Doc, options = 'garbage=2,compress'): Uint8Array {
  return Uint8Array.from(doc.saveToBuffer(options).asUint8Array());
}

export function twoLayer(): Uint8Array {
  const doc = new mupdf.PDFDocument();
  const fonts = standardFonts(doc);
  const cut = embedded(doc);
  const label = (x: number, y: number, text: string) => `q BT /C1 9 Tf 1 0 0 1 ${x} ${y} Tm [<${cut.hex(text)}>] TJ ET Q\n`;
  const template = form(
    doc,
    { Font: { C1: cut.ref, F2: fonts.F2 } },
    label(40, 700, 'Address:') +
      label(40, 680, 'Enrollment:') +
      label(40, 660, 'Date:') +
      label(40, 640, 'Total:') +
      'q 1 0 0 RG 0.8 w 40 560 300 40 re S Q\n' +
      'q 1 0 0 rg 1 0 0 RG 0.35 w BT 2 Tr /F2 10 Tf 50 575 Td (IMPORTANT NOTICE) Tj ET Q\n',
  );
  const resources = doc.addObject({ Font: fonts, XObject: { TPL1: template } });
  addPage(
    doc,
    resources,
    'q 1 0 0 1 0 0 cm /TPL1 Do Q\n' +
      show(99.2, 702.2, PLACEHOLDER) +
      show(99.2, 690.2, PLACEHOLDER) +
      show(99.2, 662.2, '12 March 2026') +
      show(199.2, 662.2, 'Reference 4145') +
      show(500 - 31.12, 642.2, '7,400.00') +
      show(99.2, 622.2, 'Chassis AB123456', 'F3'),
  );
  addPage(doc, resources, show(60, 800, `Buyer: Sample  Town (need to update later)`) + show(60, 780, 'Terms'));
  doc.subsetFonts();
  return finish(doc);
}

/** The same form drawn on both pages. */
export function sharedForm(): Uint8Array {
  const doc = new mupdf.PDFDocument();
  const fonts = standardFonts(doc);
  const letterhead = form(doc, { Font: fonts }, show(60, 780, 'Old Company Name', 'F2', 12));
  const resources = doc.addObject({ Font: fonts, XObject: { LH: letterhead } });
  addPage(doc, resources, '/LH Do\n' + show(60, 700, 'First page'));
  addPage(doc, resources, '/LH Do\n' + show(60, 700, 'Second page'));
  return finish(doc);
}

/** Contents in three streams, the last instruction cut in two, and a half-size coordinate system left on. */
export function splitContents(): Uint8Array {
  const doc = new mupdf.PDFDocument();
  addPage(doc, { Font: standardFonts(doc) }, [
    '0.5 0 0 0.5 0 0 cm q\nBT /F1 24 Tf 100 1400 Td',
    '(First stream) Tj 0 -60 Td (Second stream)',
    'Tj ET',
  ]);
  return finish(doc);
}

/** Closes a coordinate system it never opened, then changes the outer one. */
export function strayQ(): Uint8Array {
  const doc = new mupdf.PDFDocument();
  addPage(doc, { Font: standardFonts(doc) }, 'Q 0.5 0 0 0.5 0 0 cm\n' + show(120, 1400, 'Half size', 'F1', 24));
  return finish(doc);
}

export function rotated(angle: 90 | 180 | 270): Uint8Array {
  const doc = new mupdf.PDFDocument();
  addPage(doc, { Font: standardFonts(doc) }, show(100, 700, 'Turned page text', 'F1', 12), { Rotate: angle });
  return finish(doc);
}

export function offsetCropBox(): Uint8Array {
  const doc = new mupdf.PDFDocument();
  addPage(doc, { Font: standardFonts(doc) }, show(150, 600, 'Cropped page text', 'F1', 12), {
    CropBox: [100, 100, 500, 700],
  });
  return finish(doc);
}

/** Words set apart by moving the pen; the cut-down font has no space character at all. */
export function gapSpaces(): Uint8Array {
  const doc = new mupdf.PDFDocument();
  const cut = embedded(doc);
  addPage(
    doc,
    { Font: { C1: cut.ref } },
    `BT /C1 12 Tf 60 700 Td [<${cut.hex('Total')}> -280 <${cut.hex('amount')}> -280 <${cut.hex('due')}>] TJ ET\n` +
      `BT /C1 12 Tf 60 660 Td [<${cut.hex('Another')}> -280 <${cut.hex('line')}>] TJ ET`,
  );
  doc.subsetFonts();
  return finish(doc);
}

/** Tagged text that repeats its words in a hidden copy for screen readers and copy-paste. */
export function tagged(): Uint8Array {
  const doc = new mupdf.PDFDocument();
  addPage(
    doc,
    { Font: standardFonts(doc) },
    `/Span <</MCID 0 /ActualText (Hidden old words)>> BDC\n${show(60, 700, 'Hidden old words', 'F1', 12)}EMC\n` +
      show(60, 660, 'Plain line', 'F1', 12),
  );
  return finish(doc);
}

/** One line drawn in several pieces, text that carries on after it, and wide letter spacing. */
export function pieces(): Uint8Array {
  const doc = new mupdf.PDFDocument();
  addPage(
    doc,
    { Font: standardFonts(doc) },
    'BT /F1 12 Tf 60 700 Td (Invoice ) Tj [(num) 20 (ber: )] TJ /F2 12 Tf (AB-1001) Tj /F1 12 Tf ( paid) Tj ET\n' +
      'BT /F1 12 Tf 1.5 Tc 3 Tw 60 660 Td (Spaced out words) Tj 200 0 Td (same row) Tj ET\n' +
      "BT /F1 12 Tf 14 TL 60 620 Td (Upper) Tj (Next line) ' 2 1 (Quoted line) \" ET",
  );
  return finish(doc);
}

/** Two texts far apart on one row: first in one instruction, then in two that follow each other. */
export function sameRow(): Uint8Array {
  const doc = new mupdf.PDFDocument();
  addPage(
    doc,
    { Font: standardFonts(doc) },
    'BT /F1 12 Tf 60 700 Td [(Left one) -20000 (Right one)] TJ ET\n' +
      'BT /F1 12 Tf 60 660 Td (Left two) Tj [-20000 (Right two)] TJ ET',
  );
  return finish(doc);
}

/** Text inside a layer that is switched off, so it is in the file but never drawn. */
export function hiddenLayer(): Uint8Array {
  const doc = new mupdf.PDFDocument();
  const layer = doc.addObject({ Type: 'OCG', Name: doc.newString('Draft') });
  addPage(
    doc,
    { Font: standardFonts(doc), Properties: { L0: layer } },
    `/OC /L0 BDC\n${show(60, 700, 'Hidden')}EMC\n${show(60, 660, 'Visible text')}`,
  );
  doc.getTrailer().get('Root').put('OCProperties', { OCGs: [layer], D: { OFF: [layer], Order: [layer] } });
  return finish(doc);
}

/** Like `hiddenLayer`, with outlined bold text nearby that gets thicker when MuPDF rewrites the page. */
export function redrawChangesMore(): Uint8Array {
  const doc = new mupdf.PDFDocument();
  const layer = doc.addObject({ Type: 'OCG', Name: doc.newString('Draft') });
  addPage(
    doc,
    { Font: standardFonts(doc), Properties: { L0: layer } },
    `/OC /L0 BDC\n${show(60, 700, 'Hidden')}EMC\n${show(60, 660, 'Visible text')}` +
      'q 1 0 0 rg 1 0 0 RG 0.35 w BT 2 Tr /F2 10 Tf 60 575 Td (IMPORTANT NOTICE) Tj ET Q\n',
  );
  doc.getTrailer().get('Root').put('OCProperties', { OCGs: [layer], D: { OFF: [layer], Order: [layer] } });
  return finish(doc);
}

export function scan(): Uint8Array {
  const doc = new mupdf.PDFDocument();
  const picture = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, 60, 80], false);
  picture.clear(230);
  addPage(doc, { XObject: { I0: doc.addImage(new mupdf.Image(picture)) } }, 'q 595 0 0 842 0 0 cm /I0 Do Q');
  return finish(doc);
}

function simple(): Doc {
  const doc = new mupdf.PDFDocument();
  addPage(doc, { Font: standardFonts(doc) }, show(60, 700, 'Protected text', 'F1', 12));
  return doc;
}

/** Has a signature field, signed or still empty. */
export function signature(signed: boolean): Uint8Array {
  const doc = simple();
  const value = signed ? { V: { Type: 'Sig', Filter: 'Adobe.PPKLite', ByteRange: [0, 1, 2, 3] } } : {};
  const field = doc.addObject({ FT: 'Sig', T: doc.newString('Signature1'), ...value });
  const group = doc.addObject({ T: doc.newString('Group'), Kids: [field] });
  field.put('Parent', group);
  doc.getTrailer().get('Root').put('AcroForm', { Fields: [group] });
  return finish(doc);
}

export const locked = (password: string) =>
  finish(simple(), `encrypt=aes-256,user-password=${password},owner-password=${password}`);

/** Opens without a password but only allows printing. */
export const noEditPermission = () => finish(simple(), 'encrypt=aes-256,owner-password=owner,permissions=-3900');

/** The text as it is stored in every decompressed stream, for checking that old words are gone. */
export function storedText(bytes: Uint8Array): string {
  const doc = mupdf.Document.openDocument(bytes, 'application/pdf').asPDF()!;
  const all: string[] = [];
  for (let i = 1; i < doc.countObjects(); i++) {
    const obj = doc.newIndirect(i);
    if (!obj.isStream()) continue;
    all.push(Array.from(obj.readStream().asUint8Array(), (b) => String.fromCharCode(b)).join(''));
  }
  return all.join('\n');
}
