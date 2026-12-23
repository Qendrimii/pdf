import { openPdf } from '../engine/client';
import type { Picture } from '../engine/compare';
import type { Part } from '../engine/combine';
import { NOT_ALLOWED } from '../engine/messages';
import { bytesOf, nameOf, notPdf } from '../library/files';
import { pages } from '../library/format';
import { newId } from '../utils/newId';
import { readPicture } from '../utils/pictures';
import { attached, signed } from './notes';

/** The longest side of a cover on screen. */
const COVER = 152;

/** A file that was chosen to be joined with others. */
export interface Entry {
  id: string;
  name: string;
  about: string;
  cover: Picture | string;
  part: Part;
  /** What of it won't be in the new file. */
  notes: string[];
}

/** Reads one chosen file, or returns which password it needs. */
export async function readEntry(file: File, password?: string): Promise<Entry | 'locked' | 'wrong'> {
  const entry = { id: newId(), name: nameOf(file) };
  if (file.type.startsWith('image/')) {
    const picture = await readPicture(file);
    return {
      ...entry,
      about: 'picture',
      cover: URL.createObjectURL(file),
      part: { kind: 'picture', ...picture },
      notes: [],
    };
  }
  const bytes = await bytesOf(file);
  const opened = await openPdf(bytes, password);
  if (opened.status === 'invalid') throw notPdf(file);
  if (opened.status === 'password') return opened.wrong ? 'wrong' : 'locked';
  const { pdf } = opened;
  try {
    if (!pdf.info.canEdit) throw new Error(`${file.name} can't be joined. ${NOT_ALLOWED}`);
    const [{ width, height }] = pdf.info.pages;
    const cover = await pdf.render(0, (COVER / Math.max(width, height)) * window.devicePixelRatio);
    const notes = [
      ...(pdf.info.signed ? [signed(entry.name)] : []),
      ...(pdf.info.attached ? [attached(entry.name)] : []),
    ];
    return { ...entry, about: pages(pdf.info.pages.length), cover, part: { kind: 'pdf', bytes, password }, notes };
  } finally {
    pdf.close();
  }
}
