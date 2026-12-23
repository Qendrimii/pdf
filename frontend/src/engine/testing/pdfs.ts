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
  if (parts.length > 1)
    page.put(
      'Contents',
      parts.map((p) => doc.addStream(latin1(p), {})),
    );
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
  const label = (x: number, y: number, text: string) =>
    `q BT /C1 9 Tf 1 0 0 1 ${x} ${y} Tm [<${cut.hex(text)}>] TJ ET Q\n`;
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
      'BT /F1 12 Tf 14 TL 60 620 Td (Upper) Tj (Next line) \' 2 1 (Quoted line) " ET',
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
  doc
    .getTrailer()
    .get('Root')
    .put('OCProperties', { OCGs: [layer], D: { OFF: [layer], Order: [layer] } });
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
  doc
    .getTrailer()
    .get('Root')
    .put('OCProperties', { OCGs: [layer], D: { OFF: [layer], Order: [layer] } });
  return finish(doc);
}

export function scan(): Uint8Array {
  const doc = new mupdf.PDFDocument();
  const picture = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, 60, 80], false);
  picture.clear(230);
  addPage(doc, { XObject: { I0: doc.addImage(new mupdf.Image(picture)) } }, 'q 595 0 0 842 0 0 cm /I0 Do Q');
  return finish(doc);
}

/** Adds a switched-off layer to the first page, which the exact method can't follow. */
function withHiddenLayer(doc: Doc): Uint8Array {
  const layer = doc.addObject({ Type: 'OCG', Name: doc.newString('Draft') });
  const page = doc.findPage(0);
  const resources = doc.newDictionary();
  page.getInheritable('Resources').forEach((value, key) => void resources.put(key, value));
  const properties = doc.newDictionary();
  resources.get('Properties').forEach((value, key) => void properties.put(key, value));
  properties.put('L0', layer);
  resources.put('Properties', properties);
  page.put('Resources', resources);
  const contents = page.get('Contents');
  const parts: Obj[] = [];
  if (contents.isArray()) contents.forEach((s) => void parts.push(s));
  else parts.push(contents);
  page.put('Contents', [...parts, doc.addStream(latin1(`\n/OC /L0 BDC\n${show(60, 40, 'Draft')}EMC\n`), {})]);
  doc
    .getTrailer()
    .get('Root')
    .put('OCProperties', { OCGs: [layer], D: { OFF: [layer], Order: [layer] } });
  return finish(doc);
}

/** A table whose cells hide what doesn't fit, as many programs draw them. */
export function clippedCells(): Uint8Array {
  const doc = new mupdf.PDFDocument();
  const cell = (x: number, y: number, text: string) =>
    `q ${x} ${y - 4} 60 16 re W n\n${show(x + 2, y, text, 'F1', 10)}Q\n`;
  addPage(
    doc,
    { Font: standardFonts(doc) },
    cell(60, 700, 'Agim Berisha Prishtina') +
      cell(120, 700, 'Lipjan') +
      cell(60, 660, 'Agim') +
      `q 60 600 60 16 re W n\n${show(300, 604, 'Never seen', 'F1', 10)}Q\n`,
  );
  return finish(doc);
}

/** A scanned page with the recognised words on it as invisible text. */
export function scanWithWords(followable = true): Uint8Array {
  const doc = new mupdf.PDFDocument();
  const picture = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, 60, 80], false);
  picture.clear(230);
  addPage(
    doc,
    { Font: standardFonts(doc), XObject: { I0: doc.addImage(new mupdf.Image(picture)) } },
    'q 595 0 0 842 0 0 cm /I0 Do Q\nBT 3 Tr /F1 12 Tf 60 700 Td (Recognised words) Tj 0 Tr ET\n',
  );
  return followable ? finish(doc) : withHiddenLayer(doc);
}

/** A form that page 2 lists but doesn't draw, on a page the exact method can't follow. */
export function listedForm(): Uint8Array {
  const doc = new mupdf.PDFDocument();
  const fonts = standardFonts(doc);
  const template = form(doc, { Font: fonts }, show(60, 700, 'Secret Client Name', 'F1', 12));
  const resources = doc.addObject({ Font: fonts, XObject: { TPL1: template } });
  addPage(doc, resources, '/TPL1 Do\n' + show(60, 660, 'First page'));
  addPage(doc, resources, show(60, 660, 'Second page'));
  return withHiddenLayer(doc);
}

/** Two pages that draw the very same contents. The exact method can't follow either. */
export function sharedContents(): Uint8Array {
  const doc = new mupdf.PDFDocument();
  const layer = doc.addObject({ Type: 'OCG', Name: doc.newString('Draft') });
  const resources = doc.addObject({ Font: standardFonts(doc), Properties: { L0: layer } });
  addPage(doc, resources, `/OC /L0 BDC\n${show(60, 40, 'Draft')}EMC\n${show(60, 700, 'On both pages', 'F1', 12)}`);
  addPage(doc, resources, '');
  doc.findPage(1).put('Contents', doc.findPage(0).get('Contents'));
  doc
    .getTrailer()
    .get('Root')
    .put('OCProperties', { OCGs: [layer], D: { OFF: [layer], Order: [layer] } });
  return finish(doc);
}

/** A value printed over a few underscores. */
export function onUnderscores(): Uint8Array {
  const doc = new mupdf.PDFDocument();
  addPage(
    doc,
    { Font: standardFonts(doc) },
    show(75, 700, '____', 'F1', 12) + show(70, 700, 'Filled in value', 'F1', 12),
  );
  return withHiddenLayer(doc);
}

/** The words of a line again in every place that readers and copy-paste use, but no one sees. */
export function hiddenCopies(followable: boolean): Uint8Array {
  const doc = new mupdf.PDFDocument();
  const named = doc.addObject({ MCID: 1, ActualText: doc.newString('Secret named') });
  addPage(
    doc,
    { Font: standardFonts(doc), Properties: { MC1: named } },
    `/Span <</MCID 0 /ActualText (Secret words)>> BDC\n${show(60, 700, 'Secret words', 'F1', 12)}EMC\n` +
      `/Span /MC1 BDC\n${show(60, 660, 'Secret named', 'F1', 12)}EMC\n` +
      show(60, 620, 'Plain line', 'F1', 12),
  );
  const root = doc.addObject({ Type: 'StructTreeRoot' });
  const element = (MCID: number, more: Record<string, unknown>) =>
    doc.addObject({ Type: 'StructElem', S: 'P', P: root, Pg: doc.findPage(0), K: MCID, ...more });
  root.put('K', [
    doc.addObject({
      Type: 'StructElem',
      S: 'Document',
      P: root,
      K: [
        element(0, { ActualText: doc.newString('Secret words'), Alt: doc.newString('About Secret words, ë') }),
        element(1, { E: doc.newString('Secret named') }),
        element(2, { Alt: doc.newString('A plain line') }),
      ],
    }),
  ]);
  doc.getTrailer().get('Root').put('StructTreeRoot', root);
  return followable ? finish(doc) : withHiddenLayer(doc);
}

/** Words that are not part of the page itself: a filled-in field, a note, and the file's own description. */
export function outsideThePage(): Uint8Array {
  const doc = new mupdf.PDFDocument();
  const fonts = standardFonts(doc);
  addPage(doc, { Font: fonts }, show(60, 700, 'Sample Client', 'F1', 12) + '0 0 1 rg 300 300 80 40 re f\n');
  addPage(doc, { Font: fonts }, show(60, 700, 'Second page', 'F1', 12));
  const page = doc.findPage(1);
  const look = doc.addStream(latin1(`/Tx BMC q ${show(2, 5, 'Sample Client', 'F1', 12)}Q EMC`), {
    Type: 'XObject',
    Subtype: 'Form',
    BBox: [0, 0, 200, 20],
    Resources: { Font: fonts },
  });
  const field = doc.addObject({
    Type: 'Annot',
    Subtype: 'Widget',
    FT: 'Tx',
    T: doc.newString('client'),
    V: doc.newString('Sample Client'),
    DA: doc.newString('/F1 12 Tf 0 g'),
    Rect: [60, 600, 260, 620],
    P: page,
    F: 4,
    AP: { N: look },
  });
  page.put('Annots', [field]);
  doc
    .getTrailer()
    .get('Root')
    .put('AcroForm', { Fields: [field], DR: { Font: fonts }, DA: doc.newString('/F1 12 Tf 0 g') });
  const note = (doc.loadPage(1) as mupdf.PDFPage).createAnnotation('FreeText');
  note.setRect([60, 300, 260, 330]);
  note.setContents('A note for Other Client');
  note.update();
  doc
    .getTrailer()
    .get('Root')
    .put(
      'Metadata',
      doc.addStream(
        latin1(
          '<x:xmpmeta xmlns:x="adobe:ns:meta/"><dc:title><rdf:li>Offer for Third &amp; Client</rdf:li></dc:title></x:xmpmeta>',
        ),
        { Type: 'Metadata', Subtype: 'XML' },
      ),
    );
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
  doc
    .getTrailer()
    .get('Root')
    .put('AcroForm', { Fields: [group] });
  return finish(doc);
}

export const locked = (password: string) =>
  finish(simple(), `encrypt=aes-256,user-password=${password},owner-password=${password}`);

/** Opens without a password but only allows printing. */
export const noEditPermission = () => finish(simple(), 'encrypt=aes-256,owner-password=owner,permissions=-3900');

/** The text as it is stored in every decompressed stream and every object, for checking that old words are gone. */
export function storedText(bytes: Uint8Array): string {
  const doc = mupdf.Document.openDocument(bytes, 'application/pdf').asPDF()!;
  const all: string[] = [];
  for (let i = 1; i < doc.countObjects(); i++) {
    const obj = doc.newIndirect(i);
    collectStrings(obj.resolve(), all);
    if (!obj.isStream() || !obj.get('Length1').isNull() || obj.get('Subtype').asName() === 'Type1C') continue;
    all.push(Array.from(obj.readStream().asUint8Array(), (b) => String.fromCharCode(b)).join(''));
  }
  return all.join('\n');
}

function collectStrings(obj: Obj, all: string[]) {
  if (obj.isString()) all.push(obj.asString());
  else if (obj.isArray() || obj.isDictionary())
    obj.forEach((value) => void (value.isIndirect() || collectStrings(value, all)));
}

/** The first page links to the second twice: directly, and by a name kept in the document. A bookmark leads there too. */
export function linked(): Uint8Array {
  const doc = new mupdf.PDFDocument();
  const fonts = standardFonts(doc);
  for (const name of ['First page', 'Second page']) addPage(doc, { Font: fonts }, show(60, 700, name, 'F1', 12));
  const target = [doc.findPage(1), doc.newName('Fit')];
  const link = (y: number, dest: object) =>
    doc.addObject({ Type: 'Annot', Subtype: 'Link', Rect: [60, y, 200, y + 20], Border: [0, 0, 0], ...dest });
  doc
    .findPage(0)
    .put('Annots', [link(600, { Dest: target }), link(500, { A: { S: 'GoTo', D: doc.newString('chapter') } })]);
  const outlines = doc.addObject({ Type: 'Outlines', Count: 1 });
  const bookmark = doc.addObject({ Title: doc.newString('Second page'), Dest: target, Parent: outlines });
  outlines.put('First', bookmark);
  outlines.put('Last', bookmark);
  const root = doc.getTrailer().get('Root');
  root.put('Outlines', outlines);
  root.put('Names', { Dests: { Names: [doc.newString('chapter'), { D: target }] } });
  return finish(doc);
}

/** A picture that goes from dark to light with a little noise, like a photo. The top quarter can be see-through. */
export function photo(
  width: number,
  height: number,
  { seeThrough = false } = {},
): { data: Uint8Array; width: number; height: number } {
  const pixmap = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, width, height], seeThrough);
  const pixels = pixmap.getPixels();
  const parts = seeThrough ? 4 : 3;
  for (let i = 0, at = 0; at < pixels.length; i++, at += parts) {
    const light = 30 + (180 * (i % width)) / width + ((i * 7919) % 13);
    const alpha = seeThrough && i < (width * height) / 4 ? 0 : 1;
    [pixels[at], pixels[at + 1], pixels[at + 2]] = [light * alpha, light * alpha, (light + 20) * alpha];
    if (seeThrough) pixels[at + 3] = 255 * alpha;
  }
  return { data: pixmap.asPNG().slice(), width, height };
}

/**
 * Three pages with one list of everything that is drawn anywhere, as many invoice programs make them.
 * What page 3 draws is nested, and partly has no list of its own.
 */
export function sharedList(onEveryPage = true): Uint8Array {
  const doc = new mupdf.PDFDocument();
  const list = doc.addObject({ Font: standardFonts(doc), XObject: {}, Pattern: {}, ExtGState: {} });
  const drawing = (text: string, y: number, more = '') => form(doc, list, show(60, y, text, 'F1', 12) + more);
  const without = (text: string, y: number, more = '') => {
    const made = drawing(text, y, more);
    made.delete('Resources');
    return made;
  };
  const all = list.get('XObject');
  all.put('TPL1', drawing('Drawn on page 1', 700));
  all.put('TPL2', drawing('Drawn on page 2', 700));
  all.put('TPL3', drawing('Drawn on page 3', 700, '/Part#20two Do\n'));
  all.put(
    'Part two',
    without(
      'Nested on page 3',
      660,
      'q /Pattern cs /Dots scn 60 500 200 100 re f Q\nq /Soft gs 0 0 1 rg 60 300 200 100 re f Q\n',
    ),
  );
  const dots = doc.addStream(latin1('1 0 0 rg 0 0 5 5 re f\n/F1 6 Tf BT 0 8 Td (Pattern on page 3) Tj ET'), {
    Type: 'Pattern',
    PatternType: 1,
    PaintType: 1,
    TilingType: 1,
    BBox: [0, 0, 20, 20],
    XStep: 20,
    YStep: 20,
    Resources: list,
  });
  list.get('Pattern').put('Dots', dots);
  const mask = (text: string) => {
    const group = form(doc, list, `1 g ${show(60, 340, text, 'F2', 24)}`);
    group.put('Group', { S: 'Transparency', CS: 'DeviceGray' });
    return { Type: 'ExtGState', SMask: { S: 'Luminosity', G: group } };
  };
  list.get('ExtGState').put('Soft', mask('Mask on page 3'));
  list.get('ExtGState').put('Hard', mask('Mask on page 1'));
  for (const contents of ['/TPL1 Do q /Hard gs 0 0 100 100 re f Q', '/TPL2 Do', '/TPL3 Do'])
    addPage(doc, list, contents);
  if (!onEveryPage) {
    for (let page = 0; page < 3; page++) doc.findPage(page).delete('Resources');
    doc.getTrailer().get('Root', 'Pages').put('Resources', list);
  }
  return finish(doc);
}
