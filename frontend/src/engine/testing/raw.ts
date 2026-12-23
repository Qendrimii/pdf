// Made-up documents written out object by object, for structures that the engine wouldn't make itself.

/** An object as it stands in a PDF, or a dictionary with a stream. */
type Source = string | [dictionary: string, stream: string];

/** Writes a PDF with these objects. Number 1 is the catalog. Every character is one byte. */
export function raw(objects: Record<number, Source>): Uint8Array {
  let file = '%PDF-1.7\n';
  const table = ['0000000000 65535 f '];
  for (const [number, source] of Object.entries(objects)) {
    table[Number(number)] = `${String(file.length).padStart(10, '0')} 00000 n `;
    const body =
      typeof source === 'string'
        ? source
        : `${source[0].replace(/>>$/, '')} /Length ${source[1].length} >>\nstream\n${source[1]}\nendstream`;
    file += `${number} 0 obj\n${body}\nendobj\n`;
  }
  const lines = Array.from(table, (line) => line ?? '0000000000 00000 f ').join('\n');
  file += `xref\n0 ${table.length}\n${lines}\ntrailer\n<< /Size ${table.length} /Root 1 0 R >>\nstartxref\n${file.length}\n%%EOF\n`;
  return Uint8Array.from(file, (c) => c.charCodeAt(0));
}

const FONT = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
const words = (text: string, y = 700) => `BT /F1 12 Tf 60 ${y} Td (${text}) Tj ET\n`;
const drawing = (contents: string, more = ''): Source => [
  `<< /Type /XObject /Subtype /Form /BBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> ${more} >>`,
  contents,
];

interface Parts {
  more?: Record<number, Source>;
  /** Added to the catalog. */
  root?: string;
  /** Added to the first, second or third page. */
  page?: Record<number, string>;
  /** Drawn on the first, second or third page, below its name. */
  draw?: Record<number, string>;
  /** What every page has. */
  list?: string;
  /** What the group of pages has. */
  group?: string;
}

/** Three pages, objects 10, 20 and 30. The second one is SECRET. Unused numbers make the engine renumber everything. */
function threePages({
  more = {},
  root = '',
  page = {},
  draw = {},
  list = '/Resources << /Font << /F1 3 0 R >> >>',
  group = '',
}: Parts): Uint8Array {
  const objects: Record<number, Source> = {
    1: `<< /Type /Catalog /Pages 2 0 R ${root} >>`,
    2: `<< /Type /Pages /Count 3 /Kids [10 0 R 20 0 R 30 0 R] /MediaBox [0 0 595 842] ${group} >>`,
    3: FONT,
  };
  for (const [n, name] of [
    [1, 'First page'],
    [2, 'SECRET page'],
    [3, 'Third page'],
  ] as const) {
    objects[n * 10] = `<< /Type /Page /Parent 2 0 R /Contents ${n * 10 + 1} 0 R ${list} ${page[n] ?? ''} >>`;
    objects[n * 10 + 1] = ['<< >>', words(name) + (draw[n] ?? '')];
  }
  return raw({ ...objects, ...more });
}

const TO_PAGE_2 = '<< /S /GoTo /D [20 0 R /Fit] >>';
const link = (action: string) =>
  `<< /Type /Annot /Subtype /Link /Rect [60 600 260 620] /Border [0 0 0] /A ${action} >>`;
const look = (text: string): Source => [
  '<< /Type /XObject /Subtype /Form /BBox [0 0 200 20] /Resources << /Font << /F1 3 0 R >> >> >>',
  `BT /F1 12 Tf 2 5 Td (${text}) Tj ET`,
];
const field = (about: string, more = '') =>
  `<< /Type /Annot /Subtype /Widget /FT /Tx ${about} /Rect [60 500 260 520] /F 4 ${more} >>`;

/** The order in which a screen reader reads the document, with its own copy of the words. */
const TAGS: Record<number, Source> = {
  60: '<< /Type /StructTreeRoot /K 61 0 R >>',
  61: '<< /Type /StructElem /S /Document /P 60 0 R /K [62 0 R 63 0 R] >>',
  62: '<< /S /P /P 61 0 R /Pg 10 0 R /K 0 /ActualText (First page) >>',
  63: '<< /S /P /P 61 0 R /Pg 20 0 R /K 0 /ActualText (SECRET words) >>',
};

/** A form with two fields in one group, on the first two pages, and another field on the second. */
const FORM: Parts = {
  root: '/AcroForm << /Fields [40 0 R 45 0 R] /DR << /Font << /Helv 3 0 R >> >> /DA (/Helv 12 Tf 0 g) /XFA (SECRET copy of the form) >>',
  page: { 1: '/Annots [41 0 R]', 2: '/Annots [43 0 R 45 0 R]' },
  more: {
    40: '<< /T (client) /Kids [41 0 R 42 0 R] >>',
    41: field('/T (name) /V (Anna)', '/Parent 40 0 R /P 10 0 R /AP << /N 44 0 R >>'),
    42: '<< /FT /Tx /T (iban) /V (SECRET number) /Parent 40 0 R /Kids [43 0 R] >>',
    43: field('', '/Parent 42 0 R /P 20 0 R /AP << /N 46 0 R >>'),
    44: look('Anna'),
    45: field('/T (other) /V (SECRET answer)', '/P 20 0 R /AP << /N 47 0 R >>'),
    46: look('SECRET number'),
    47: look('SECRET answer'),
  },
};
export const filledForm = () => threePages(FORM);

/** Every way we know in which the first page can lead to something of the second. */
export const leadingToPage2: Record<string, () => Uint8Array> = {
  'a link with a second action': () =>
    threePages({
      more: { 40: link(`<< /S /URI /URI (https://example.com) /Next ${TO_PAGE_2} >>`) },
      page: { 1: '/Annots [40 0 R]' },
    }),
  'a button that reacts to the mouse': () =>
    threePages({
      more: { 40: field('/FT /Btn /Ff 65536 /T (next)', `/AA << /U ${TO_PAGE_2} >>`) },
      page: { 1: '/Annots [40 0 R]' },
      root: '/AcroForm << /Fields [40 0 R] >>',
    }),
  'an action when the page opens': () => threePages({ page: { 1: `/AA << /O ${TO_PAGE_2} >>` } }),
  'a link into the reading order': () =>
    threePages({
      more: { ...TAGS, 40: link('<< /S /GoTo /D [10 0 R /Fit] /SD [62 0 R /Fit] >>') },
      page: { 1: '/Annots [40 0 R]' },
      root: '/StructTreeRoot 60 0 R',
    }),
  'a bookmark tied to the reading order': () =>
    threePages({
      more: {
        ...TAGS,
        80: '<< /Type /Outlines /First 81 0 R /Last 81 0 R /Count 1 >>',
        81: '<< /Title (First) /Parent 80 0 R /Dest [10 0 R /Fit] /SE 62 0 R >>',
      },
      root: '/StructTreeRoot 60 0 R /Outlines 80 0 R',
    }),
  'an article that goes on': () =>
    threePages({
      more: {
        50: '<< /F 51 0 R /I << /Title (Story) >> >>',
        51: '<< /T 50 0 R /N 52 0 R /V 52 0 R /P 10 0 R /R [0 0 500 800] >>',
        52: '<< /T 50 0 R /N 51 0 R /V 51 0 R /P 20 0 R /R [0 0 500 800] >>',
      },
      page: { 1: '/B [51 0 R]', 2: '/B [52 0 R]' },
      root: '/Threads [50 0 R]',
    }),
  'an answer to a note': () =>
    threePages({
      more: {
        40: '<< /Type /Annot /Subtype /Text /Rect [60 600 80 620] /F 2 /IRT 41 0 R /Contents (Yes) >>',
        41: '<< /Type /Annot /Subtype /Text /Rect [60 600 80 620] /F 2 /Contents (SECRET question) >>',
      },
      page: { 1: '/Annots [40 0 R]', 2: '/Annots [41 0 R]' },
    }),
  'fields in one group': filledForm,
  'a drawing with a letter outside English in its name': () =>
    threePages({
      more: {
        4: '<< /Font << /F1 3 0 R >> /XObject << /Bild#FC1 50 0 R /Bild#FC2 51 0 R >> >>',
        50: drawing(words('First drawing', 600)),
        51: drawing(words('SECRET drawing', 600)),
      },
      list: '/Resources 4 0 R',
      draw: { 1: '/Bild\xfc1 Do', 2: '/Bild#fc2 Do' },
    }),
  'a drawing with the name of a font': () =>
    threePages({
      more: {
        4: '<< /Font << /F1 3 0 R >> /XObject << /X1 50 0 R /F1 51 0 R >> >>',
        50: drawing(words('First drawing', 600)),
        51: drawing(words('SECRET drawing', 600)),
      },
      list: '/Resources 4 0 R',
      draw: { 1: '/X1 Do', 2: '/F1 Do' },
    }),
};

const FADE = '<< /FunctionType 2 /Domain [0 1] /C0 [1 1 1] /C1 [0.8 0.1 0.1] /N 1 >>';
/** A list that has everything written out in place: a soft edge, a brand colour, a fading colour, and what plain red, green and blue mean. */
const WRITTEN_OUT = `/Resources <<
  /Font << /F1 3 0 R >>
  /XObject << /X1 53 0 R >>
  /ExtGState << /Soft << /Type /ExtGState /SMask << /Type /Mask /S /Luminosity /G 52 0 R >> >> >>
  /ColorSpace << /Brand [/Separation /Brand /DeviceRGB 51 0 R] /DefaultRGB [/CalRGB << /WhitePoint [0.9505 1 1.089] /Gamma [3 1 1] >>] >>
  /Shading << /Fade << /ShadingType 2 /ColorSpace /DeviceRGB /Coords [60 0 500 0] /Function 51 0 R /Extend [true true] >> >>
>>`;
const writtenOut = (where: Parts) =>
  threePages({
    ...where,
    more: {
      ...where.more,
      51: FADE,
      52: drawing('1 g 60 520 100 40 re f', '/Group << /S /Transparency /CS /DeviceGray >>'),
      53: drawing(words('On every page', 650)),
    },
    draw: Object.fromEntries(
      [1, 2, 3].map((n) => [
        n,
        `/X1 Do /Brand cs 1 scn 60 600 200 20 re f\n0.6 0.4 0.4 rg 300 600 200 20 re f\nq 60 450 400 40 re W n /Fade sh Q\nq /Soft gs 0 0 1 rg 60 500 300 80 re f Q\n`,
      ]),
    ),
  });
export const listsWrittenOut: Record<string, () => Uint8Array> = {
  'one list for all pages': () =>
    writtenOut({ list: '/Resources 4 0 R', more: { 4: WRITTEN_OUT.replace('/Resources', '') } }),
  'a list on every page': () => writtenOut({ list: WRITTEN_OUT }),
  'a list on the group of pages': () => writtenOut({ list: '', group: WRITTEN_OUT }),
};

/** Has everything a PDF can have besides its pages: a form, an attached file, bookmarks, page numbers, tags and a language. */
export const everything = () =>
  threePages({
    ...FORM,
    root: `${FORM.root} /Outlines 80 0 R /StructTreeRoot 60 0 R /MarkInfo << /Marked true >> /Lang (en) /PageLabels << /Nums [0 << /S /r >>] >>
      /Names << /EmbeddedFiles << /Names [(invoice.xml) 70 0 R] >> >>`,
    more: {
      ...FORM.more,
      ...TAGS,
      70: '<< /Type /Filespec /F (invoice.xml) /EF << /F 71 0 R >> >>',
      71: ['<< /Type /EmbeddedFile >>', '<Invoice/>'],
      80: '<< /Type /Outlines /First 81 0 R /Last 82 0 R /Count 2 >>',
      81: '<< /Title (First) /Parent 80 0 R /Next 82 0 R /Dest [10 0 R /Fit] >>',
      82: '<< /Title (Third) /Parent 80 0 R /Prev 81 0 R /Dest [30 0 R /Fit] >>',
    },
  });

/** Pages that link to each other: `to` gives the pages that a page links to. */
export function linkedPages(count: number, to: (page: number) => number[]): Uint8Array {
  const at = (page: number) => 10 + page * 10;
  const objects: Record<number, Source> = {
    1: '<< /Type /Catalog /Pages 2 0 R >>',
    2: `<< /Type /Pages /Count ${count} /Kids [${Array.from({ length: count }, (_, i) => `${at(i)} 0 R`).join(' ')}] /MediaBox [0 0 300 300] >>`,
    3: FONT,
  };
  for (let page = 0; page < count; page++) {
    const links = to(page);
    objects[at(page)] =
      `<< /Type /Page /Parent 2 0 R /Contents ${at(page) + 1} 0 R /Resources << /Font << /F1 3 0 R >> >> /Annots [${links.map((_, i) => `${at(page) + 2 + i} 0 R`).join(' ')}] >>`;
    objects[at(page) + 1] = ['<< >>', `BT /F1 12 Tf 20 200 Td (Page ${page + 1}) Tj ET`];
    links.forEach((target, i) => (objects[at(page) + 2 + i] = link(`<< /S /GoTo /D [${at(target)} 0 R /Fit] >>`)));
  }
  return raw(objects);
}
