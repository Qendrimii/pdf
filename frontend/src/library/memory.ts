import { newId } from '../utils/newId';
import type { library, LibraryDocument } from './api';

let open: { document: LibraryDocument; bytes: Uint8Array } | null = null;

/** Stands in for the library in the public version: the file being edited, in this tab's memory and nowhere else. */
export const memory: Pick<typeof library, 'list' | 'add' | 'file'> = {
  list: async () => (open ? [open.document] : []),

  add: async (name, bytes, pageCount) => {
    const now = new Date().toISOString();
    const latest = { number: 1, pageCount, size: bytes.length, sha256: '', createdAt: now };
    const document = { id: newId(), name, createdAt: now, updatedAt: now, latest };
    open = { document, bytes };
    return document;
  },

  file: async () => open!.bytes,
};
