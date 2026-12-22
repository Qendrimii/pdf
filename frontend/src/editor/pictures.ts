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
