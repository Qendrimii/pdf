import type { Picture } from '../engine/compare';

/** Shows a picture that the PDF engine made. */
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

/** Reads a picture the way the screen shows it, so photos taken sideways come out the right way up. */
export async function readPicture(file: Blob): Promise<{ data: Uint8Array; width: number; height: number }> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('This file is not a picture that can be used. Choose a PNG or JPEG.');
  });
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [bitmap.width, bitmap.height];
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0);
  const type = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png';
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, type, 0.95));
  if (!blob) throw new Error('This picture is too large for the browser to read.');
  return { data: new Uint8Array(await blob.arrayBuffer()), width: bitmap.width, height: bitmap.height };
}
