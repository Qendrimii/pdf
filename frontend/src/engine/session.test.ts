import { describe, expect, test } from 'vitest';
import { changedPixels } from './compare';
import { PdfSession, type EditResult } from './session';
import * as pdfs from './testing/pdfs';
import type { Keep } from './types';

function open(bytes: Uint8Array, password?: string): PdfSession {
  const result = PdfSession.open(bytes, password);
  if (result.status !== 'open') throw new Error(result.status);
  return result.session;
}
const texts = (session: PdfSession, page = 0) => session.read(page).lines.map((l) => l.text);
function edit(session: PdfSession, from: string, text: string, { page = 0, accept = false } = {}): EditResult {
  const line = session.read(page).lines.find((l) => l.text === from);
  if (!line) throw new Error(`No line "${from}" in ${JSON.stringify(texts(session, page))}`);
  return session.edit({ page, line: line.id, text, keep: 'left' as Keep }, accept);
}

describe('opening', () => {
  test('a normal document', () => {
    const info = open(pdfs.twoLayer()).info();
    expect(info).toEqual({
      pages: [
        { width: 595, height: 842 },
        { width: 595, height: 842 },
      ],
      canEdit: true,
      signed: false,
      attached: false,
    });
  });
  test('a file that is not a PDF', () => {
    expect(PdfSession.open(new TextEncoder().encode('hello')).status).toBe('invalid');
    expect(PdfSession.open(new TextEncoder().encode('%PDF-1.7 but nothing else')).status).toBe('invalid');
  });
  test('a locked document asks for its password, and says when it is wrong', () => {
    const bytes = pdfs.locked('hunter2');
    expect(PdfSession.open(bytes)).toEqual({ status: 'password', wrong: false });
    expect(PdfSession.open(bytes, 'nope')).toEqual({ status: 'password', wrong: true });
    expect(texts(open(bytes, 'hunter2'))).toEqual(['Protected text']);
  });
  test('a locked document can be edited and stays locked', () => {
    const session = open(pdfs.locked('hunter2'), 'hunter2');
    expect(edit(session, 'Protected text', 'Changed text').status).toBe('done');
    const saved = session.export([]);
    expect(PdfSession.open(saved).status).toBe('password');
    expect(texts(open(saved, 'hunter2'))).toEqual(['Changed text']);
  });
  test('a document that forbids changes can only be looked at', () => {
    const session = open(pdfs.noEditPermission());
    expect(session.info().canEdit).toBe(false);
    expect(edit(session, 'Protected text', 'x').status).toBe('failed');
  });
  test('a certificate signature is noticed, an empty signature field is not', () => {
    expect(open(pdfs.signature(true)).info().signed).toBe(true);
    expect(open(pdfs.signature(false)).info().signed).toBe(false);
  });
  test('a scanned page says it is a picture; a page with text does not', () => {
    expect(open(pdfs.scan()).read(0)).toEqual({ lines: [], picture: true });
    expect(open(pdfs.twoLayer()).read(0).picture).toBe(false);
  });
});

describe('editing', () => {
  test('an exact change says so', () => {
    const session = open(pdfs.twoLayer());
    expect(edit(session, '12 March 2026', '1 May 2026')).toEqual({ status: 'done', method: 'exact', font: null });
    expect(texts(session)).toContain('1 May 2026');
  });

  test('a changed font is named', () => {
    expect(edit(open(pdfs.twoLayer()), 'Enrollment:', 'Regjistrimi:')).toEqual({
      status: 'done',
      method: 'exact',
      font: 'Times-Roman',
    });
  });

  test('when the exact way is not possible the line is redrawn', () => {
    const session = open(pdfs.hiddenLayer());
    expect(edit(session, 'Visible text', 'New text')).toEqual({ status: 'done', method: 'redrawn', font: 'Helvetica' });
    expect(texts(session)).toEqual(['New text']);
  });

  test('if redrawing would change something else, it asks first and changes nothing until told to', () => {
    const session = open(pdfs.redrawChangesMore());
    const before = session.render(0, 2);
    const asked = edit(session, 'Visible text', 'New text');
    if (asked.status !== 'confirm') throw new Error(asked.status);
    expect(changedPixels(asked.before, asked.after, [])).toBeGreaterThan(0);
    expect(changedPixels(before, session.render(0, 2), [])).toBe(0);
    expect(session.undoSteps()).toBe(0);

    expect(edit(session, 'Visible text', 'New text', { accept: true }).status).toBe('done');
    expect(texts(session)).toContain('New text');
  });

  test('letters no font has leave the line as it was', () => {
    const session = open(pdfs.twoLayer());
    const result = edit(session, '12 March 2026', '\u{1F697}');
    expect(result).toEqual({ status: 'failed', reason: expect.stringContaining('\u{1F697}') });
    expect(texts(session)).toContain('12 March 2026');
  });

  test('the bytes that were opened are never changed', () => {
    const bytes = pdfs.twoLayer();
    const copy = bytes.slice();
    const session = open(bytes);
    edit(session, '12 March 2026', 'x');
    session.export([]);
    expect(bytes).toEqual(copy);
  });
});

describe('undo and redo', () => {
  test('restore the page exactly, also after exporting in between', () => {
    const session = open(pdfs.twoLayer());
    const pictures = [session.render(0, 2)];
    for (const [from, to] of [
      ['12 March 2026', '1 May 2026'],
      ['IMPORTANT NOTICE', 'NOTE'],
      ['1 May 2026', '2 May 2026'],
    ]) {
      expect(edit(session, from, to).status).toBe('done');
      session.export([]);
      pictures.push(session.render(0, 2));
    }
    for (const i of [2, 1, 0]) {
      expect(session.undo()).toBe(0);
      expect(changedPixels(pictures[i], session.render(0, 2), [])).toBe(0);
    }
    expect(session.undo()).toBeNull();
    for (const i of [1, 2, 3]) {
      expect(session.redo()).toBe(0);
      expect(changedPixels(pictures[i], session.render(0, 2), [])).toBe(0);
    }
    expect(session.redo()).toBeNull();
  });

  test('say which page changed, and a new edit clears redo', () => {
    const session = open(pdfs.twoLayer());
    edit(session, '12 March 2026', 'one');
    edit(session, 'Terms', 'two', { page: 1 });
    expect(session.undo()).toBe(1);
    edit(session, 'Chassis AB123456', 'three');
    expect(session.redo()).toBeNull();
    expect(session.undoSteps()).toBe(2);
  });

  test('the 20th edit is undone in under a second', () => {
    const session = open(pdfs.twoLayer());
    let text = '12 March 2026';
    for (let i = 1; i <= 20; i++) edit(session, text, (text = `Edit ${i}`));
    const start = performance.now();
    session.undo();
    expect(performance.now() - start).toBeLessThan(1000);
    expect(texts(session)).toContain('Edit 19');
  }, 20_000);

  test('old steps are dropped when they would take too much memory', () => {
    const bytes = pdfs.twoLayer();
    const session = open(bytes);
    session.maxSnapshotBytes = bytes.length * 5;
    let text = '12 March 2026';
    for (let i = 1; i <= 6; i++) edit(session, text, (text = `Edit ${i}`));
    expect(session.undoSteps()).toBeGreaterThan(0);
    expect(session.undoSteps()).toBeLessThan(6);
    expect(texts(session)).toContain('Edit 6');
    session.undo();
    expect(texts(session)).toContain('Edit 5');
  });
});

describe('the exported file', () => {
  test('has the edits of every page and none of the old text', () => {
    const session = open(pdfs.twoLayer());
    edit(session, '12 March 2026', 'First page edit');
    edit(session, 'Terms', 'Second page edit', { page: 1 });
    const saved = session.export([]);
    expect(texts(open(saved), 0)).toContain('First page edit');
    expect(texts(open(saved), 1)).toContain('Second page edit');
    expect(pdfs.storedText(saved)).not.toMatch(/12 March|Terms/);
  });

  test('includes added items, which are not part of the open document', () => {
    const session = open(pdfs.twoLayer());
    const item = { id: 'a', page: 1, x: 60, y: 200, width: 200, height: 30, size: 12, color: '#000000' };
    const saved = session.export([{ ...item, kind: 'text', text: 'Added note', font: 'Helvetica' }]);
    expect(texts(open(saved), 1)).toContain('Added note');
    expect(texts(session, 1)).not.toContain('Added note');
    expect(session.lettersNotIn('Helvetica', 'a\u{1F697}')).toEqual(['\u{1F697}']);
  });

  test('has nothing left of a line that was redrawn either', () => {
    const session = open(pdfs.hiddenLayer());
    edit(session, 'Visible text', 'New text');
    expect(pdfs.storedText(session.export([]))).not.toContain('Visible');
  });

  test('is one clean file, not the old one with changes added after it', () => {
    const session = open(pdfs.twoLayer());
    edit(session, '12 March 2026', 'x');
    const text = String.fromCharCode(...session.export([]).slice(-2000));
    expect(text.match(/%%EOF/g)).toHaveLength(1);
    expect(text).not.toContain('/Prev');
  });
});
