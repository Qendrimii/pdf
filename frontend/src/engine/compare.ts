// Checks what an edit did to the look of a page.
import * as mupdf from 'mupdf';
import type { Rect } from './types';

export interface Picture {
  width: number;
  height: number;
  /** Pixels per point. */
  scale: number;
  /** Red, green and blue for each pixel. */
  pixels: Uint8Array;
}

const MAX_PIXELS = 8_000_000;
/** The least red + green + blue difference that counts as a change; less can't be seen. */
const VISIBLE = 30;

export function takePicture(page: mupdf.Page, scale = 2): Picture {
  const [x0, y0, x1, y1] = page.getBounds();
  const fitting = Math.min(scale, Math.sqrt(MAX_PIXELS / ((x1 - x0) * (y1 - y0))));
  const pixmap = page.toPixmap(mupdf.Matrix.scale(fitting, fitting), mupdf.ColorSpace.DeviceRGB, false, true);
  const picture = {
    width: pixmap.getWidth(),
    height: pixmap.getHeight(),
    scale: fitting,
    pixels: Uint8Array.from(pixmap.getPixels()),
  };
  pixmap.destroy();
  return picture;
}

/** How many pixels differ outside the areas that were meant to change. */
export function changedPixels(before: Picture, after: Picture, allowed: Rect[], least = VISIBLE): number {
  if (before.width !== after.width || before.height !== after.height) return Infinity;
  const [a, b] = [before.pixels, after.pixels];
  const areas = allowed.map((r) => r.map((v) => v * before.scale));
  let changed = 0;
  for (let i = 0; i < a.length; i += 3) {
    if (a[i] === b[i] && a[i + 1] === b[i + 1] && a[i + 2] === b[i + 2]) continue;
    if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) < least) continue;
    const x = (i / 3) % before.width;
    const y = Math.floor(i / 3 / before.width);
    if (!areas.some(([x0, y0, x1, y1]) => x + 1 >= x0 && x <= x1 && y + 1 >= y0 && y <= y1)) changed++;
  }
  return changed;
}
