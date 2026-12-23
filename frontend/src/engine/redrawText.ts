// Method B, for lines the exact method can't follow: MuPDF removes the old letters and the new
// ones are drawn in a standard font at the same place. MuPDF rewrites the whole page to do this,
// which can alter other things on it, so the result always has to be checked.
import * as mupdf from 'mupdf';
import type { PDFDocument, Quad } from 'mupdf';
import { drawOnPage, fillColor, numbers } from './drawOnPage';
import { closestStandardFont, letters, standardFont, toHex } from './fonts';
import { areaOf, directionOf, lineEnd } from './lineGeometry';
import { forgetPages, readPage } from './lines';
import { drawingsOn, forgetUndrawn } from './ownership';
import type { EditRequest, Rect } from './types';

export type Redrawn = { ok: true; area: Rect; font: string } | { ok: false; reason: string };

export function redrawText(doc: PDFDocument, { page: pageNumber, line: id, text, keep }: EditRequest): Redrawn {
  const line = readPage(doc, pageNumber).lines[id];
  const fontName = closestStandardFont(line);
  const font = standardFont(fontName);
  const codes = letters(text).map((l) => font.encode(l));
  if (codes.includes(null)) return { ok: false, reason: 'No font has some of these letters.' };

  const width = (codes.reduce<number>((sum, c) => sum + font.width(c!), 0) * line.size) / 1000;
  const oldEnd = lineEnd(line);
  const start = keep === 'left' ? 0 : keep === 'right' ? oldEnd - width : (oldEnd - width) / 2;

  const drawings = drawingsOn(doc, pageNumber);
  const page = doc.loadPage(pageNumber);
  const removal = page.createAnnotation('Redact');
  removal.setQuadPoints(line.chars.filter((c) => c.text.trim()).map((c) => centreOf(c.quad)));
  const { REDACT_IMAGE_NONE, REDACT_LINE_ART_NONE, REDACT_TEXT_REMOVE } = mupdf.PDFPage;
  removal.applyRedaction(0, REDACT_IMAGE_NONE, REDACT_LINE_ART_NONE, REDACT_TEXT_REMOVE);
  forgetUndrawn(doc, drawings);

  if (codes.length) {
    const [dx, dy] = directionOf(line);
    const [x, y] = [line.origin[0] + start * dx, line.origin[1] + start * dy];
    drawOnPage(
      doc,
      pageNumber,
      `${fillColor(line.color)} BT /F ${numbers(line.size)} Tf ${numbers(dx, dy, dy, -dx, x, y)} Tm <${toHex(codes as number[], true)}> Tj ET`,
      { Font: { F: doc.addFont(new mupdf.Font(fontName)) } },
    );
  }
  forgetPages(doc);
  return { ok: true, font: fontName, area: areaOf(line, Math.min(0, start), Math.max(oldEnd, start + width)) };
}

/** The middle of a letter, small enough not to touch its neighbours or the lines above and below. */
function centreOf(quad: number[]): Quad {
  const cx = (quad[0] + quad[2] + quad[4] + quad[6]) / 4;
  const cy = (quad[1] + quad[3] + quad[5] + quad[7]) / 4;
  return quad.map((v, i) => (i % 2 ? cy : cx) + (v - (i % 2 ? cy : cx)) * 0.3) as Quad;
}
