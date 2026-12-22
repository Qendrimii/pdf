// Adds new content on top of a page, placed by where it should appear on the displayed page.
import * as mupdf from 'mupdf';
import type { PDFDocument, PDFObject } from 'mupdf';
import { pageContainer } from './glyphs';
import { parseOperations } from './contentStream';
import { addEdit, unusedName, writeEdits, type Edits } from './ownership';

const n = (value: number) => Number(value.toFixed(5)).toString();
export const numbers = (...values: number[]) => values.map(n).join(' ');

/** "#rrggbb" as a fill colour instruction. */
export const fillColor = (color: string) =>
  `${numbers(...[1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255))} rg`;

/**
 * `content` uses points from the page's top-left corner, with y going down, whatever the
 * page's rotation, visible area, or the state its own instructions leave behind.
 */
export function drawOnPage(doc: PDFDocument, pageNumber: number, content: string, resources: Record<string, unknown>) {
  isolateContents(doc, pageNumber);

  const page = doc.loadPage(pageNumber);
  const object = page.getObject();
  const bounds = page.getBounds();
  const drawing = doc.addStream(content, {
    Type: 'XObject',
    Subtype: 'Form',
    BBox: bounds,
    Resources: resources,
  });

  let pageResources = object.getInheritable('Resources');
  if (!pageResources.isDictionary()) pageResources = object.put('Resources', doc.newDictionary());
  let drawings = pageResources.get('XObject');
  if (!drawings.isDictionary()) drawings = pageResources.put('XObject', doc.newDictionary());
  const name = unusedName(drawings);
  drawings.put(name, drawing);

  const toPage = mupdf.Matrix.invert(page.getTransform());
  object.get('Contents').push(doc.addStream(`q ${numbers(...toPage)} cm /${name} Do Q\n`, {}));
}

/** Wraps the page's own instructions so nothing they leave switched on affects what comes after. */
function isolateContents(doc: PDFDocument, pageNumber: number) {
  const container = pageContainer(doc, pageNumber);
  const edits: Edits = new Map();
  let open = 0;
  for (const { op, start, end } of parseOperations(container.bytes)) {
    if (op === 'q') open++;
    if (op !== 'Q') continue;
    if (open > 0) open--;
    else addEdit(edits, container, { start, end, text: '' }); // Has no effect now, but would undo the wrapping.
  }
  if (edits.size) writeEdits(doc, pageNumber, edits);

  const page = doc.findPage(pageNumber);
  const contents = page.get('Contents');
  const parts: PDFObject[] = [];
  if (contents.isArray()) contents.forEach((s) => void parts.push(s));
  else if (contents.isStream()) parts.push(contents);
  page.put('Contents', [doc.addStream('q\n', {}), ...parts, doc.addStream(`\n${'Q '.repeat(open + 1)}\n`, {})]);
}
