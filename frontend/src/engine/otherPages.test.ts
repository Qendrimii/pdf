import * as mupdf from 'mupdf';
import { describe, expect, test } from 'vitest';
import { changedPixels } from './compare';
import { PdfSession } from './session';
import { storedText } from './testing/pdfs';
import { everything, filledForm, leadingToPage2, linkedPages, listsWrittenOut } from './testing/raw';

const open = (bytes: Uint8Array) => {
  const result = PdfSession.open(bytes);
  if (result.status !== 'open') throw new Error(result.status);
  return result.session;
};
const keep = (bytes: Uint8Array, ...pages: number[]) => open(bytes).arrange(pages.map((page) => ({ page, turn: 0 })));
const catalog = (bytes: Uint8Array) =>
  mupdf.Document.openDocument(bytes, 'application/pdf').asPDF()!.getTrailer().get('Root');
const keysOf = (object: mupdf.PDFObject) => {
  const keys: string[] = [];
  object.forEach((_, key) => void keys.push(String(key)));
  return keys.sort();
};

describe('taking pages out', () => {
  test.each(Object.entries(leadingToPage2))('leaves nothing of them behind with %s', (_, make) => {
    const source = make();
    expect(storedText(source)).toContain('SECRET');
    const kept = keep(source, 0);
    expect(storedText(kept)).not.toContain('SECRET');
    expect(storedText(kept)).toContain('First page');
    expect(changedPixels(open(source).render(0, 1), open(kept).render(0, 1), [], 0)).toBe(0);
  });

  test('leaves a form that still works', () => {
    const form = catalog(keep(filledForm(), 0, 2)).get('AcroForm');
    expect(form.get('Fields').length).toBe(1);
    const group = form.get('Fields', 0);
    expect(group.get('T').asString()).toBe('client');
    expect(group.get('Kids').length).toBe(1);
    expect(group.get('Kids', 0, 'V').asString()).toBe('Anna');
    expect(form.get('DA').asString()).toBe('/Helv 12 Tf 0 g');
    expect(form.get('DR', 'Font', 'Helv', 'BaseFont').asName()).toBe('Helvetica');
    expect(catalog(keep(filledForm(), 2)).get('AcroForm').isNull()).toBe(true);
  });

  test('says when files are attached to the PDF, because they are taken out too', () => {
    expect(open(everything()).info().attached).toBe(true);
    expect(open(filledForm()).info().attached).toBe(false);
    expect(open(keep(everything(), 0)).info().attached).toBe(false);
  });

  test('works on a long document in which every page links to others', () => {
    const count = 400;
    const source = linkedPages(count, (page) => [(page + 1) % count, (page * 7) % count, 0]);
    const kept = mupdf.Document.openDocument(
      keep(source, ...Array.from({ length: count - 1 }, (_, i) => i)),
      'application/pdf',
    );
    expect(kept.countPages()).toBe(count - 1);
    expect(kept.resolveLink(kept.loadPage(5).getLinks()[1])).toBe(35);
  });
});

describe('pages keep their looks', () => {
  const plans: Record<string, [page: number, turn: number][]> = {
    'one page is turned': [
      [0, 0],
      [1, 90],
      [2, 0],
    ],
    'pages are moved': [
      [2, 0],
      [0, 0],
      [1, 0],
    ],
    'a page is taken out': [
      [0, 0],
      [2, 0],
    ],
    'one page is left': [[1, 0]],
  };
  describe.each(Object.entries(listsWrittenOut))('with %s', (_, make) => {
    test.each(Object.entries(plans))('when %s', (_, plan) => {
      const before = open(make());
      const after = open(before.arrange(plan.map(([page, turn]) => ({ page, turn }))));
      plan.forEach(([page, turn], i) => {
        if (!turn) expect(changedPixels(before.render(page, 1), after.render(i, 1), [], 0), `page ${page + 1}`).toBe(0);
        else
          expect(after.read(i).lines.map(({ text }) => text)).toEqual(before.read(page).lines.map(({ text }) => text));
      });
    });
  });
});

describe('when no page is taken out, everything else about the PDF stays', () => {
  test('when a page is turned', () => {
    const source = everything();
    const turned = open(source).arrange([
      { page: 0, turn: 0 },
      { page: 1, turn: 90 },
      { page: 2, turn: 0 },
    ]);
    expect(keysOf(catalog(turned))).toEqual(keysOf(catalog(source)));
    expect(open(turned).info()).toMatchObject({
      attached: true,
      pages: [{ width: 595 }, { width: 842 }, { width: 595 }],
    });
  });

  test('when pages are moved, except for the page numbers that counted them', () => {
    const source = everything();
    const moved = keep(source, 2, 0, 1);
    expect(keysOf(catalog(moved))).toEqual(keysOf(catalog(source)).filter((key) => key !== 'PageLabels'));
    expect(catalog(moved).get('AcroForm', 'Fields').length).toBe(2);
    const doc = mupdf.Document.openDocument(moved, 'application/pdf');
    expect(doc.loadOutline()!.map(({ title, page }) => [title, page])).toEqual([
      ['First', 1],
      ['Third', 0],
    ]);
  });
});
