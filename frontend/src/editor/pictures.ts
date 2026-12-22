/** Reads a picture the way the screen shows it, so photos taken sideways come out the right way up. */
export async function readPicture(file: Blob): Promise<{ data: Uint8Array; width: number; height: number }> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('This file is not a picture that can be used. Choose a PNG or JPEG.');
  });
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0);
  const type = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png';
  const blob = await canvas.convertToBlob({ type, quality: 0.95 });
  return { data: new Uint8Array(await blob.arrayBuffer()), width: bitmap.width, height: bitmap.height };
}
