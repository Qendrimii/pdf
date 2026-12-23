// One open PDF. After every edit it keeps a snapshot of the whole document and carries on from
// that snapshot, so what is shown, undone and exported is always the same thing.
import * as mupdf from 'mupdf';
import type { PDFDocument, PDFObject } from 'mupdf';
import { addItems, lettersNotIn } from './addItems';
import { arrange, type PagePlan } from './arrange';
import { checkText, lettersOf } from './checkText';
import { changedPixels, takePicture, type Picture } from './compare';
import { editText, previewEdit, type EditPreview } from './editText';
import { changedWords, findElsewhere, type Place } from './elsewhere';
import { removeHiddenCopies } from './hiddenCopies';
import { forgetPages, readLines, readPage } from './lines';
import { redrawText } from './redrawText';
import { NOT_ALLOWED } from './messages';
import { bytesOf, SMALLEST } from './objects';
import { pictureOf, shrink, withoutPassword, withPassword, type PictureFormat } from './tools';
import type { AddedItem, EditRequest, Point, StandardFont, TextLine } from './types';
import { whatIsAt, type NotText } from './whatIsAt';

export type OpenResult =
  { status: 'open'; session: PdfSession } | { status: 'password'; wrong: boolean } | { status: 'invalid' };

export interface PdfInfo {
  pages: { width: number; height: number }[];
  /** False when the document's own permissions forbid changes. */
  canEdit: boolean;
  /** Has a certificate signature, which any change makes invalid. */
  signed: boolean;
  /** Carries other files along. */
  attached: boolean;
}

export type EditResult =
  /** `cut`: part of the new text can't be seen, because of the edge of the page or of a box around it. */
  | { status: 'done'; method: 'exact' | 'redrawn'; font: string | null; cut?: true }
  /** Other parts of the page would change too. Nothing has been changed yet. */
  | { status: 'confirm'; before: Picture; after: Picture }
  | { status: 'failed'; reason: string };

const INVISIBLE =
  'These words are invisible: a hidden text layer, usually over a scanned picture. What you see is the picture, so changing them would change nothing.';

interface Snapshot {
  bytes: Uint8Array;
  /** The page whose edit led to this snapshot. */
  page: number;
}

export class PdfSession {
  maxSnapshotBytes = 400 * 1024 * 1024;
  private doc: PDFDocument;
  private snapshots: Snapshot[];
  private current = 0;
  private password: string | undefined;

  private constructor(doc: PDFDocument, bytes: Uint8Array, password: string | undefined) {
    this.doc = doc;
    this.snapshots = [{ bytes, page: 0 }];
    this.password = password;
  }

  static open(bytes: Uint8Array, password?: string): OpenResult {
    let doc: PDFDocument | null = null;
    try {
      doc = mupdf.Document.openDocument(bytes, 'application/pdf').asPDF();
      if (doc?.needsPassword()) {
        if (password === undefined) return { status: 'password', wrong: false };
        if (!doc.authenticatePassword(password)) return { status: 'password', wrong: true };
      }
      if (!doc || doc.countPages() === 0) return { status: 'invalid' };
      doc.loadPage(0);
    } catch {
      return { status: 'invalid' };
    }
    return { status: 'open', session: new PdfSession(doc, bytes, password) };
  }

  info(): PdfInfo {
    const pages = Array.from({ length: this.doc.countPages() }, (_, i) => {
      const [x0, y0, x1, y1] = this.doc.loadPage(i).getBounds();
      return { width: x1 - x0, height: y1 - y0 };
    });
    return { pages, canEdit: this.doc.hasPermission('edit'), signed: isSigned(this.doc), attached: hasFiles(this.doc) };
  }

  render(page: number, scale: number): Picture {
    return takePicture(this.doc.loadPage(page), scale);
  }

  read(page: number): { lines: TextLine[]; picture: boolean } {
    const { lines, drawing } = readPage(this.doc, page);
    const picture = lines.length === 0 && drawing.glyphs.length === 0 && showsImage(this.doc.loadPage(page));
    return { lines: lines.map(({ chars, ...line }) => line), picture };
  }

  preview(request: EditRequest): EditPreview {
    return previewEdit(this.doc, request);
  }

  edit(request: EditRequest, acceptOtherChanges = false): EditResult {
    if (!this.doc.hasPermission('edit')) return { status: 'failed', reason: 'This PDF does not allow changes.' };
    const { impossible, replacementFont } = previewEdit(this.doc, request);
    if (impossible.length) return { status: 'failed', reason: `No available font has ${impossible.join(' ')}` };
    const before = this.render(request.page, 2);
    const lines = readLines(this.doc, request.page);
    const old = lines[request.line].text;
    const others = lettersOf(lines.filter((line) => line.id !== request.line));
    const look = () => {
      removeHiddenCopies(this.doc, request.page, old, request.text);
      forgetPages(this.doc);
      const after = this.render(request.page, 2);
      return { after, ...checkText(others, lettersOf(readLines(this.doc, request.page)), request.text) };
    };
    const invisible = (after: Picture) => changedPixels(before, after, [], 1) === 0;

    const exact = this.attempt(() => {
      const result = editText(this.doc, request);
      if (!result.ok) return null;
      const now = look();
      return now.othersKept && now.reads !== 'wrong' && changedPixels(before, now.after, [result.area]) === 0
        ? now
        : null;
    });
    if (exact) {
      if (invisible(exact.after) && old !== request.text) {
        this.reopen();
        return { status: 'failed', reason: INVISIBLE };
      }
      this.keep(request.page);
      return { status: 'done', method: 'exact', font: replacementFont, ...(exact.reads === 'cut' && { cut: true }) };
    }
    this.reopen();

    // Redrawing would make invisible words visible, so see first whether taking them out changes anything.
    const removed = this.attempt(
      () => redrawText(this.doc, { ...request, text: '' }).ok && this.render(request.page, 2),
    );
    this.reopen();
    if (removed && invisible(removed)) return { status: 'failed', reason: INVISIBLE };

    const redrawn = this.attempt(() => {
      const result = redrawText(this.doc, request);
      return result.ok ? { ...result, ...look() } : result;
    });
    if (!redrawn?.ok || redrawn.reads === 'wrong') {
      this.reopen();
      return { status: 'failed', reason: redrawn && !redrawn.ok ? redrawn.reason : "This line can't be changed." };
    }
    const { after, area, font, othersKept, reads } = redrawn;
    if (!acceptOtherChanges && (!othersKept || changedPixels(before, after, [area]) > 0)) {
      this.reopen();
      return { status: 'confirm', before, after };
    }
    this.keep(request.page);
    return { status: 'done', method: 'redrawn', font, ...(reads === 'cut' && { cut: true }) };
  }

  /** PDFs come in endless variations: an unexpected error counts as not being able to make the change. */
  private attempt<T>(change: () => T): T | undefined {
    try {
      return change();
    } catch (error) {
      console.error(error);
      return undefined;
    }
  }

  /** What is at a spot without a line of text, or null for empty paper. */
  whatIsAt(page: number, point: Point): NotText | null {
    return whatIsAt(this.doc, page, point);
  }

  /** Where the words an edit replaced still appear. */
  elsewhere(page: number, from: string, to: string): Place[] {
    return findElsewhere(this.doc, changedWords(from, to), { page, text: to });
  }

  lettersNotIn(font: StandardFont, text: string): string[] {
    return lettersNotIn(font, text);
  }

  /** How many edits can be undone. */
  undoSteps(): number {
    return this.current;
  }

  /** Both return the page that changed, or null if there was nothing to do. */
  undo(): number | null {
    if (this.current === 0) return null;
    const { page } = this.snapshots[this.current--];
    this.reopen();
    return page;
  }

  redo(): number | null {
    if (this.current === this.snapshots.length - 1) return null;
    const { page } = this.snapshots[++this.current];
    this.reopen();
    return page;
  }

  /** The finished file. Written from scratch, so nothing that was replaced is left inside. */
  export(items: AddedItem[]): Uint8Array {
    const doc = this.openCurrent();
    if (items.length) addItems(doc, items);
    const bytes = bytesOf(doc, SMALLEST);
    doc.destroy();
    return bytes;
  }

  /** A new PDF with only these pages, in this order. */
  arrange(pages: PagePlan[]): Uint8Array {
    return this.changedCopy((doc) => arrange(doc, pages));
  }

  /** The same PDF with its pictures made smaller. */
  shrink(): Uint8Array {
    return this.changedCopy(shrink);
  }

  withPassword(password: string): Uint8Array {
    return this.changedCopy((doc) => withPassword(doc, password));
  }

  /** Whoever could open the PDF may have it without its password. */
  withoutPassword(): Uint8Array {
    return this.copy(withoutPassword);
  }

  pictureOf(page: number, format: PictureFormat): Uint8Array {
    return pictureOf(this.doc, page, format);
  }

  close() {
    this.doc.destroy();
    this.snapshots = [];
  }

  private keep(page: number) {
    const bytes = bytesOf(this.doc, '');
    this.snapshots = [...this.snapshots.slice(0, this.current + 1), { bytes, page }];
    let total = this.snapshots.reduce((sum, s) => sum + s.bytes.length, 0);
    while (total > this.maxSnapshotBytes && this.snapshots.length > 2) total -= this.snapshots.shift()!.bytes.length;
    this.current = this.snapshots.length - 1;
    this.reopen();
  }

  private changedCopy(make: (doc: PDFDocument) => Uint8Array): Uint8Array {
    if (!this.doc.hasPermission('edit')) throw new Error(NOT_ALLOWED);
    return this.copy(make);
  }

  private copy(make: (doc: PDFDocument) => Uint8Array): Uint8Array {
    const doc = this.openCurrent();
    try {
      return make(doc);
    } finally {
      doc.destroy();
    }
  }

  private openCurrent(): PDFDocument {
    const doc = mupdf.Document.openDocument(this.snapshots[this.current].bytes, 'application/pdf').asPDF()!;
    if (this.password !== undefined) doc.authenticatePassword(this.password);
    return doc;
  }

  private reopen() {
    this.doc.destroy();
    this.doc = this.openCurrent();
  }
}

function showsImage(page: mupdf.Page): boolean {
  let found = false;
  const see = () => void (found = true);
  const device = new mupdf.Device({ fillImage: see, fillImageMask: see });
  page.runPageContents(device, mupdf.Matrix.identity);
  device.close();
  return found;
}

function hasFiles(doc: PDFDocument): boolean {
  // The engine can't look for names in a document without any.
  const names = doc.getTrailer().get('Root', 'Names');
  return names.isDictionary() && Object.keys(doc.loadNameTree('EmbeddedFiles')).length > 0;
}

function isSigned(doc: PDFDocument): boolean {
  const check = (fields: PDFObject, depth: number): boolean => {
    let signed = false;
    fields.forEach((field) => {
      const type = field.getInheritable('FT');
      if (type.isName() && type.asName() === 'Sig' && !field.get('V').isNull()) signed = true;
      else if (depth < 10 && field.get('Kids').isArray()) signed ||= check(field.get('Kids'), depth + 1);
    });
    return signed;
  };
  return check(doc.getTrailer().get('Root', 'AcroForm', 'Fields'), 0);
}
