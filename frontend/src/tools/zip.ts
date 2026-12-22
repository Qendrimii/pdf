import JSZip from 'jszip';

export function zipped(files: [name: string, bytes: Uint8Array][]): Promise<Uint8Array> {
  const zip = new JSZip();
  for (const [name, bytes] of files) zip.file(name, bytes);
  return zip.generateAsync({ type: 'uint8array' });
}
