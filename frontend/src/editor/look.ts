import type { Picture } from '../engine/compare';
import { LINE_HEIGHT, type AddedItem, type StandardFont, type TextLine } from '../engine/types';

export type AddedText = Extract<AddedItem, { kind: 'text' }>;

export function drawPicture(canvas: HTMLCanvasElement, { width, height, pixels }: Picture) {
  canvas.width = width;
  canvas.height = height;
  const image = new ImageData(width, height);
  for (let from = 0, to = 0; from < pixels.length; from += 3, to += 4) {
    image.data[to] = pixels[from];
    image.data[to + 1] = pixels[from + 1];
    image.data[to + 2] = pixels[from + 2];
    image.data[to + 3] = 255;
  }
  canvas.getContext('2d')!.putImageData(image, 0, 0);
}

/** Fonts on this PC whose letters are as wide as those of the PDF's standard fonts. */
export const SCREEN_FONTS: Record<StandardFont, string> = {
  Helvetica: 'Arial, Helvetica, sans-serif',
  'Times-Roman': '"Times New Roman", Times, serif',
  Courier: '"Courier New", Courier, monospace',
};
export const FONT_NAMES: Record<StandardFont, string> = { Helvetica: 'Helvetica', 'Times-Roman': 'Times', Courier: 'Courier' };

export const screenFont = (line: TextLine) => SCREEN_FONTS[line.mono ? 'Courier' : line.serif ? 'Times-Roman' : 'Helvetica'];

let ruler: CanvasRenderingContext2D | null = null;
/** The size of added text, in points. */
export function measureText(text: string, size: number, font: StandardFont): { width: number; height: number } {
  ruler ??= document.createElement('canvas').getContext('2d')!;
  ruler.font = `100px ${SCREEN_FONTS[font]}`;
  const lines = text.split('\n');
  const width = Math.max(...lines.map((line) => ruler!.measureText(line).width));
  return { width: (width * size) / 100, height: lines.length * LINE_HEIGHT * size };
}

export function withSize(item: AddedText, size: number): AddedText {
  const allowed = Math.min(200, Math.max(4, size));
  return { ...item, size: allowed, ...measureText(item.text, allowed, item.font) };
}

/** Whatever sticks out of the page would be missing from the file, so items are kept inside it. Only text can still be too wide. */
export function fitOnPage(item: AddedItem, page: { width: number; height: number }): AddedItem {
  let { width, height } = item;
  if (item.kind === 'highlight') [width, height] = [Math.min(width, page.width), Math.min(height, page.height)];
  if (item.kind === 'image') {
    const by = Math.min(1, page.width / width, page.height / height);
    [width, height] = [width * by, height * by];
  }
  const x = Math.max(0, Math.min(item.x, page.width - width));
  const y = Math.max(0, Math.min(item.y, page.height - height));
  const fits = x === item.x && y === item.y && width === item.width && height === item.height;
  return fits ? item : { ...item, x, y, width, height };
}
