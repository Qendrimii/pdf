// Draws the owner's added text, pictures and highlights into the page.
import * as mupdf from 'mupdf';
import type { PDFDocument } from 'mupdf';
import { drawOnPage, fillColor, numbers } from './drawOnPage';
import { letters, standardFont } from './editText';
import { toHex } from './fonts';
import { forgetPages } from './lines';
import { BASELINE, LINE_HEIGHT, type AddedItem, type StandardFont } from './types';

/** The letters in `text` that this font can't write. */
export function lettersNotIn(font: StandardFont, text: string): string[] {
  const info = standardFont(font);
  return [...new Set(letters(text).filter((l) => info.encode(l) === null))];
}

export function addItems(doc: PDFDocument, items: AddedItem[]) {
  for (const page of new Set(items.map((i) => i.page))) {
    const resources = { Font: {}, XObject: {}, ExtGState: { Marker: { BM: 'Multiply' } } };
    const content = items.filter((i) => i.page === page).map((item, i) => `q ${draw(doc, item, i, resources)} Q`);
    drawOnPage(doc, page, content.join('\n'), resources);
  }
  forgetPages(doc);
}

type Resources = { Font: Record<string, unknown>; XObject: Record<string, unknown> };

function draw(doc: PDFDocument, item: AddedItem, index: number, resources: Resources): string {
  const { x, y, width, height } = item;
  const name = `K${index}`;
  switch (item.kind) {
    case 'highlight':
      return `/Marker gs ${fillColor(item.color)} ${numbers(x, y, width, height)} re f`;
    case 'image':
      resources.XObject[name] = doc.addImage(new mupdf.Image(item.data));
      return `${numbers(width, 0, 0, -height, x, y + height)} cm /${name} Do`;
    case 'text': {
      const missing = lettersNotIn(item.font, item.text);
      if (missing.length) throw new Error(`No available font has ${missing.join(' ')}.`);
      const font = standardFont(item.font);
      resources.Font[name] = doc.addFont(new mupdf.Font(item.font));
      const lines = item.text.split('\n').map((line, i) => {
        const baseline = y + (BASELINE[item.font] + i * LINE_HEIGHT) * item.size;
        const codes = line ? letters(line).map((l) => font.encode(l)!) : [];
        return `${numbers(1, 0, 0, -1, x, baseline)} Tm <${toHex(codes, true)}> Tj`;
      });
      return `${fillColor(item.color)} BT /${name} ${numbers(item.size)} Tf ${lines.join(' ')} ET`;
    }
  }
}
