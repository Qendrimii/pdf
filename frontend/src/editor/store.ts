// The open document and everything that can be done to it.
import { saveAs } from 'file-saver';
import toast from 'react-hot-toast';
import { create } from 'zustand';
import { openPdf, type Pdf } from '../engine/client';
import type { Picture } from '../engine/compare';
import type { EditPreview } from '../engine/editText';
import type { Place } from '../engine/elsewhere';
import type { AddedItem, EditRequest, Keep, StandardFont, TextLine } from '../engine/types';
import { library, type LibraryDocument } from '../library/api';
import { files } from '../library/files';
import { IS_PUBLIC } from '../mode';
import { messageOf } from '../utils/messageOf';
import { fitOnPage, type AddedText } from './look';
import { addText, changeItems, clean, isDirty, pageOf, redone, undone, type History } from './history';

/** A change to a line of text, as asked for on screen. */
export interface LineChange {
  page: number;
  line: TextLine;
  text: string;
  keep: Keep;
  /** Applied before the owner could be told about a change of font. */
  unseen?: boolean;
}

/** An edit that would also change other things on the page, waiting for a yes or no. */
export interface OtherChanges {
  change: LineChange;
  before: Picture;
  after: Picture;
}

interface EditorState {
  document: LibraryDocument | null;
  pdf: Pdf | null;
  /** Why nothing can be shown. */
  problem: string;
  passwordNeeded: 'first' | 'again' | null;
  history: History;
  /** The changes as they were when the file was last downloaded. Only counts in the public version, which can't save. */
  downloaded: History | null;
  /** Counts the changes to each page, so it is drawn again after each one. */
  changes: Record<number, number>;
  /** Text typed on screen, or on its way to the engine, that isn't in the history yet. */
  typing: boolean;
  pending: number;
  question: OtherChanges | null;
  also: { page: number; places: Place[] } | null;
  goTo: { page: number; onlyIfHidden: boolean } | null;
  working: 'Saving…' | 'Preparing the file…' | null;

  load(id: string): Promise<void>;
  unlock(password?: string): Promise<void>;
  close(): void;
  preview(change: LineChange): Promise<EditPreview | null>;
  /** Resolves to what went wrong, or null. */
  editLine(change: LineChange, acceptOtherChanges?: boolean): Promise<string | null>;
  changeItems(change: (items: AddedItem[]) => AddedItem[]): void;
  /** Adds or changes added text. False if its font can't write it. */
  writeText(item: AddedText): Promise<boolean>;
  undo(): Promise<void>;
  redo(): Promise<void>;
  save(): Promise<void>;
  download(): Promise<void>;
}

export const isUnsaved = (s: EditorState) =>
  (isDirty(s.history) && s.history !== s.downloaded) || s.typing || s.pending > 0;

const empty = () => ({
  document: null,
  pdf: null,
  problem: '',
  passwordNeeded: null,
  history: clean(),
  downloaded: null,
  changes: {},
  typing: false,
  pending: 0,
  question: null,
  also: null,
  goTo: null,
  working: null,
});

export const useEditor = create<EditorState>()((set, get) => {
  let file: Uint8Array = new Uint8Array();
  /** Kept only while the document is open, to read back what was saved. */
  let password: string | undefined;
  let visit = 0;

  // Changes, undo and saving wait for each other, so none of them can miss the one before it.
  let queue: Promise<unknown> = Promise.resolve();
  const inOrder = <T>(work: () => Promise<T>): Promise<T> => {
    const result = queue.then(work);
    queue = result.catch(() => {});
    return result;
  };

  /** The line as it is now: an earlier change may have given it another number. */
  const locate = async (pdf: Pdf, { page, line, text, keep }: LineChange): Promise<EditRequest | null> => {
    const { lines } = await pdf.read(page);
    const now = lines.find(
      (l) => l.text === line.text && Math.hypot(l.origin[0] - line.origin[0], l.origin[1] - line.origin[1]) < 0.5,
    );
    return now ? { page, line: now.id, text, keep } : null;
  };

  const step = (direction: 'undo' | 'redo') =>
    inOrder(async () => {
      const { pdf, history } = get();
      const next = direction === 'undo' ? history.past.at(-1) : history.future[0];
      if (!pdf || !next) return;
      try {
        if (next.kind === 'text') await pdf[direction]();
      } catch (error) {
        return void toast.error(messageOf(error));
      }
      const page = pageOf(next);
      set((s) => ({
        history: direction === 'undo' ? undone(s.history) : redone(s.history),
        changes: next.kind === 'text' ? { ...s.changes, [page]: (s.changes[page] ?? 0) + 1 } : s.changes,
        goTo: { page, onlyIfHidden: true },
        also: null,
      }));
    });

  return {
    ...empty(),

    async load(id) {
      get().close();
      const mine = visit;
      try {
        const document = (await files.list()).find((d) => d.id === id);
        if (!document) {
          throw new Error(
            IS_PUBLIC
              ? 'This PDF is not open any more, because files are never kept. Choose it again.'
              : 'This document is not in the library any more.',
          );
        }
        const bytes = await files.file(id, document.latest.number);
        if (mine !== visit) return;
        file = bytes;
        set({ document });
        await get().unlock();
      } catch (error) {
        if (mine === visit) set({ problem: messageOf(error) });
      }
    },

    async unlock(typed) {
      const mine = visit;
      const opened = await openPdf(file, typed);
      if (mine !== visit) {
        if (opened.status === 'open') opened.pdf.close();
      } else if (opened.status === 'open') {
        password = typed;
        set({ pdf: opened.pdf, passwordNeeded: null });
      } else if (opened.status === 'password') {
        set({ passwordNeeded: opened.wrong ? 'again' : 'first' });
      } else {
        set({ problem: 'This PDF is damaged and could not be opened.' });
      }
    },

    close() {
      visit++;
      get().pdf?.close();
      file = new Uint8Array();
      password = undefined;
      set(empty());
    },

    async preview(change) {
      const { pdf } = get();
      const request = pdf && (await locate(pdf, change));
      return request ? pdf.preview(request) : null;
    },

    editLine(change, acceptOtherChanges = false) {
      set((s) => ({ pending: s.pending + 1 }));
      return inOrder(async () => {
        const { pdf } = get();
        if (!pdf) return 'The document was closed.';
        try {
          const request = await locate(pdf, change);
          if (!request) return 'This line has changed. Click it again.';
          const result = await pdf.edit(request, acceptOtherChanges);
          if (result.status === 'failed') return `${result.reason} The line was left as it was.`;
          if (result.status === 'confirm') {
            set({ question: { change, before: result.before, after: result.after } });
            return null;
          }
          if (change.unseen && result.font)
            toast(`Its own font can't write the new text, so that line now uses ${result.font}.`);
          if (result.cut) {
            toast("Part of the new text can't be seen: it runs past the edge of the page, or of the box it is in.", {
              duration: 8000,
            });
          }
          const steps = await pdf.undoSteps();
          const { page } = change;
          set((s) => ({
            history: addText(s.history, page, steps),
            changes: { ...s.changes, [page]: (s.changes[page] ?? 0) + 1 },
            question: null,
            also: null,
          }));
          void inOrder(async () => {
            const places = await pdf.elsewhere(page, change.line.text, change.text);
            if (places.length && get().pdf === pdf) set({ also: { page, places } });
          }).catch(() => {});
          return null;
        } catch (error) {
          return messageOf(error);
        }
      }).finally(() => set((s) => ({ pending: Math.max(0, s.pending - 1) })));
    },

    changeItems(change) {
      const { working, pdf, history } = get();
      if (working || !pdf) return;
      const pages = pdf.info.pages;
      const items = change(history.items).map((item) =>
        history.items.includes(item) ? item : fitOnPage(item, pages[item.page]),
      );
      if (items.some((item) => !history.items.includes(item) && item.width > pages[item.page].width)) {
        toast('This text is wider than the page. What sticks out will not be in the file, so put it on more lines.', {
          duration: 8000,
        });
      }
      set({ history: changeItems(history, items) });
    },

    writeText: (item) =>
      inOrder(async () => {
        if (!(await canWrite(item.font, item.text))) return false;
        get().changeItems((items) => {
          if (!item.text.trim()) return items.filter((i) => i.id !== item.id);
          return items.some((i) => i.id === item.id)
            ? items.map((i) => (i.id === item.id ? item : i))
            : [...items, item];
        });
        return true;
      }),

    undo: () => step('undo'),
    redo: () => step('redo'),

    save: () =>
      inOrder(async () => {
        const { pdf, document, history, question } = get();
        if (!pdf || !document || question || !isDirty(history)) return;
        const mine = visit;
        set({ working: 'Saving…' });
        try {
          const bytes = await pdf.export(history.items);
          // Reading it back first means a file that can't be opened is never saved.
          const opened = await openPdf(bytes, password);
          if (opened.status !== 'open') throw new Error('The new file could not be read back.');
          let latest;
          try {
            latest = await library.addVersion(document.id, bytes, opened.pdf.info.pages.length);
          } catch (error) {
            opened.pdf.close();
            throw error;
          }
          toast.success(`Saved as version ${latest.number}`);
          if (mine !== visit) return opened.pdf.close();
          pdf.close();
          set({ pdf: opened.pdf, document: { ...document, latest }, history: clean(), also: null });
        } catch (error) {
          toast.error(`Not saved. ${messageOf(error)} Your changes are still here.`, { duration: 8000 });
        } finally {
          set({ working: null });
        }
      }),

    download: () =>
      inOrder(async () => {
        const { pdf, document, history, question } = get();
        if (!pdf || !document || question) return;
        set({ working: 'Preparing the file…' });
        try {
          const bytes = await pdf.export(history.items);
          saveAs(
            new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'application/pdf' }),
            `${document.name} (edited).pdf`,
          );
          if (IS_PUBLIC) set({ downloaded: history });
        } catch (error) {
          toast.error(`The file could not be made. ${messageOf(error)}`);
        } finally {
          set({ working: null });
        }
      }),
  };
});

/** Says which letters can't be used, so that saving never fails because of them. */
export async function canWrite(font: StandardFont, text: string): Promise<boolean> {
  const missing = (await useEditor.getState().pdf?.lettersNotIn(font, text)) ?? [];
  if (missing.length) toast.error(`No available font has ${missing.join(' ')}. Take it out to use this text.`);
  return missing.length === 0;
}
