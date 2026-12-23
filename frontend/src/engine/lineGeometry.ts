// Positions along a line of text, in points. 0 is where the line's first letter starts.
import type { PDFDocument } from 'mupdf';
import type { LineWithGlyphs } from './lines';
import type { Point, Rect } from './types';

export function directionOf(line: LineWithGlyphs): Point {
  const angle = (line.angle * Math.PI) / 180;
  return [Math.cos(angle), Math.sin(angle)];
}

export function along(line: LineWithGlyphs, [x, y]: Point): number {
  const [dx, dy] = directionOf(line);
  return (x - line.origin[0]) * dx + (y - line.origin[1]) * dy;
}

export const lineEnd = (line: LineWithGlyphs) => {
  const { quad } = line.chars.at(-1)!;
  return along(line, [quad[2], quad[3]]);
};

/** The box around the line if it ran from `start` to `end`, with room for overhanging letters. */
export function areaOf(line: LineWithGlyphs, start: number, end: number): Rect {
  const [dx, dy] = directionOf(line);
  const across = line.chars.flatMap(({ quad: q }) =>
    [
      [q[0], q[1]],
      [q[4], q[5]],
    ].map(([x, y]) => (y - line.origin[1]) * dx - (x - line.origin[0]) * dy),
  );
  const room = 1 + 0.15 * line.size;
  const corners = [start - room, end + room].flatMap((a) =>
    [Math.min(...across) - room, Math.max(...across) + room].map((c) => [
      line.origin[0] + a * dx - c * dy,
      line.origin[1] + a * dy + c * dx,
    ]),
  );
  const xs = corners.map((c) => c[0]);
  const ys = corners.map((c) => c[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

/** Whether a line that changes to run from `start` to `end` sticks out where it did not before. */
export function runsOffPage(doc: PDFDocument, page: number, line: LineWithGlyphs, start: number, end: number): boolean {
  const [x0, y0, x1, y1] = doc.loadPage(page).getBounds();
  const [dx, dy] = directionOf(line);
  const outside = (a: number) => {
    const [x, y] = [line.origin[0] + a * dx, line.origin[1] + a * dy];
    return x < x0 || x > x1 || y < y0 || y > y1;
  };
  return (start < -0.01 && outside(start)) || (end > lineEnd(line) + 0.01 && outside(end));
}
