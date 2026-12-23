import * as mupdf from 'mupdf';
import type { PDFDocument } from 'mupdf';
import { describe, expect, test } from 'vitest';
import { changedPixels, takePicture } from './compare';
import { editText, previewEdit } from './editText';
import { readLines } from './lines';
import * as pdfs from './testing/pdfs';
import type { Keep, TextLine } from './types';

const open = (bytes: Uint8Array) => mupdf.Document.openDocument(bytes, 'application/pdf').asPDF()!;
const save = (doc: PDFDocument) => doc.saveToBuffer('garbage=4,compress').asUint8Array().slice();
const lines = (doc: PDFDocument, page = 0) => readLines(doc, page);
const texts = (doc: PDFDocument, page = 0) => lines(doc, page).map((l) => l.text);
const find = (doc: PDFDocument, text: string, page = 0): TextLine => {
  const line = lines(doc, page).find((l) => l.text === text);
  if (!line) throw new Error(`No line "${text}" in ${JSON.stringify(texts(doc, page))}`);
  return line;
};

/** Changes a line, then checks the saved file: new text there, everything else untouched. */
function change(bytes: Uint8Array, from: string, to: string, { keep = 'left' as Keep, page = 0 } = {}) {
  const doc = open(bytes);
  const line = find(doc, from, page);
  const before = takePicture(doc.loadPage(page));
  const result = editText(doc, { page, line: line.id, text: to, keep });
  if (!result.ok) throw new Error(result.reason);

  const saved = save(doc);
  const after = open(saved);
  expect(changedPixels(before, takePicture(after.loadPage(page)), [result.area])).toBe(0);
  return { after, saved, line, result };
}

describe('finding lines', () => {
  test('each piece of text on the invoice is its own line, with its look', () => {
    const doc = open(pdfs.twoLayer());
    expect(texts(doc)).toEqual([
      'Address:',
      'Enrollment:',
      'Date:',
      'Total:',
      'IMPORTANT NOTICE',
      pdfs.PLACEHOLDER,
      pdfs.PLACEHOLDER,
      '12 March 2026',
      'Reference 4145',
      '7,400.00',
      'Chassis AB123456',
    ]);
    const amount = find(doc, '7,400.00');
    expect(amount).toMatchObject({ size: 8, angle: 0, bold: false, serif: false, color: '#000000' });
    expect(amount.origin[1]).toBeCloseTo(842 - 642.2, 2);
    expect(find(doc, 'IMPORTANT NOTICE')).toMatchObject({ bold: true, color: '#ff0000' });
    expect(find(doc, 'Chassis AB123456').serif).toBe(true);
  });

  test('gaps between words read as spaces', () => {
    expect(texts(open(pdfs.gapSpaces()))).toEqual(['Total amount due', 'Another line']);
  });

  test('a turned page reports the direction of its text', () => {
    expect(find(open(pdfs.rotated(90)), 'Turned page text').angle).toBe(90);
  });
});

describe('changing a line', () => {
  test('a whole value, including Albanian letters', () => {
    const { after, saved } = change(pdfs.twoLayer(), '12 March 2026', 'Prishtinë, KOSOVË Ç ç');
    expect(texts(after)).toContain('Prishtinë, KOSOVË Ç ç');
    expect(pdfs.storedText(saved)).not.toContain('12 March');
  });

  test('one word in the middle keeps the rest', () => {
    const { after } = change(pdfs.twoLayer(), '12 March 2026', '12 December 2026');
    expect(find(after, '12 December 2026').font).toBe('Helvetica');
  });

  test('text with brackets and backslashes', () => {
    expect(texts(change(pdfs.twoLayer(), '12 March 2026', 'a (b) \\ (c').after)).toContain('a (b) \\ (c');
  });

  test('adding to the end', () => {
    expect(texts(change(pdfs.twoLayer(), 'Chassis AB123456', 'Chassis AB123456-X').after)).toContain(
      'Chassis AB123456-X',
    );
  });

  test('removing it', () => {
    const { after, saved } = change(pdfs.twoLayer(), 'Chassis AB123456', '');
    expect(texts(after)).toHaveLength(10);
    expect(pdfs.storedText(saved)).not.toContain('AB123456');
  });

  test('only the clicked one of two equal lines changes', () => {
    const { after } = change(pdfs.twoLayer(), pdfs.PLACEHOLDER, 'Main Street 1');
    expect(texts(after).filter((t) => t === pdfs.PLACEHOLDER)).toHaveLength(1);
    expect(find(after, 'Main Street 1').origin[1]).toBeCloseTo(842 - 702.2, 2);
  });

  test('the same line can be changed twice', () => {
    const first = change(pdfs.twoLayer(), '12 March 2026', '1 May 2026');
    expect(texts(change(first.saved, '1 May 2026', '31 August 2027').after)).toContain('31 August 2027');
  });

  test('new text off the page is noticed first', () => {
    const doc = open(pdfs.twoLayer());
    const line = find(doc, 'Reference 4145').id;
    expect(previewEdit(doc, { page: 0, line, text: 'Reference 4146', keep: 'left' }).offPage).toBe(false);
    expect(previewEdit(doc, { page: 0, line, text: 'x'.repeat(200), keep: 'left' }).offPage).toBe(true);
  });
});

describe('which edge stays put', () => {
  const edges = (keep: Keep) => {
    const { line, after } = change(pdfs.twoLayer(), '7,400.00', '12,345,678.00', { keep });
    const now = find(after, '12,345,678.00');
    return { left: now.bbox[0] - line.bbox[0], right: now.bbox[2] - line.bbox[2] };
  };
  test('left', () => {
    const { left, right } = edges('left');
    expect(Math.abs(left)).toBeLessThan(0.05);
    expect(right).toBeGreaterThan(10);
  });
  test('right, for amounts', () => expect(Math.abs(edges('right').right)).toBeLessThan(0.05));
  test('centre', () => {
    const { left, right } = edges('center');
    expect(left).toBeLessThan(-5);
    expect(left + right).toBeCloseTo(0, 1);
  });
});

describe('lines drawn in several pieces', () => {
  test('a change in the first piece moves the rest of the line along', () => {
    const { after } = change(pdfs.pieces(), 'Invoice number: AB-1001 paid', 'Proforma number: AB-1001 paid');
    expect(texts(after)).toContain('Proforma number: AB-1001 paid');
  });

  test('each piece keeps its own font', () => {
    const { after } = change(pdfs.pieces(), 'Invoice number: AB-1001 paid', 'Invoice number: ZZ-9 paid');
    const fonts: string[] = [];
    after
      .loadPage(0)
      .toStructuredText('')
      .walk({ onChar: (c, _o, font) => void (c === 'Z' || c === 'p' ? fonts.push(c + font.getName()) : 0) });
    expect(fonts.slice(0, 3)).toEqual(['ZHelvetica-Bold', 'ZHelvetica-Bold', 'pHelvetica']);
  });

  test('wide spacing is kept, and text further along the row stays where it was', () => {
    const { after } = change(pdfs.pieces(), 'Spaced out words', 'Spaced words');
    expect(find(after, 'same row').origin[0]).toBeCloseTo(260, 2);
  });

  test.each(['one', 'two'])('a separate text further along the row stays put (%s)', (which) => {
    const { after } = change(pdfs.sameRow(), `Left ${which}`, `A much longer left ${which}`);
    const before = find(open(pdfs.sameRow()), `Right ${which}`).origin[0];
    expect(find(after, `Right ${which}`).origin[0]).toBeCloseTo(before, 2);
  });

  test('instructions that also start a new line', () => {
    const doc = change(pdfs.pieces(), 'Next line', 'Following line').after;
    expect(find(doc, 'Following line').origin).toEqual([60, expect.closeTo(842 - 606, 2)]);
    expect(find(doc, 'Quoted line').origin[1]).toBeCloseTo(842 - 592, 2);
    expect(texts(change(pdfs.pieces(), 'Quoted line', 'Quote').after)).toContain('Quote');
  });

  test('contents split over several streams', () => {
    const { after } = change(pdfs.splitContents(), 'Second stream', 'Changed stream');
    expect(texts(after)).toEqual(['First stream', 'Changed stream']);
  });
});

describe('text in the form behind the values', () => {
  test('is changed in place when only this page draws it, so no copy of the old text stays', () => {
    const { after, saved } = change(pdfs.twoLayer(), 'IMPORTANT NOTICE', 'IMPORTANT NOTE');
    expect(texts(after)).toContain('IMPORTANT NOTE');
    expect(pdfs.storedText(saved)).not.toContain('IMPORTANT NOTICE');
  });

  test('changes on this page only when other pages draw the same form', () => {
    const { after } = change(pdfs.sharedForm(), 'Old Company Name', 'New Company Name');
    expect(texts(after, 0)).toEqual(['New Company Name', 'First page']);
    expect(texts(after, 1)).toEqual(['Old Company Name', 'Second page']);
  });
});

describe('letters the original font does not have', () => {
  test('are reported first, then the whole line uses the closest standard font', () => {
    const doc = open(pdfs.twoLayer());
    const line = find(doc, 'Enrollment:').id;
    expect(previewEdit(doc, { page: 0, line, text: 'Regjistrimi:', keep: 'left' })).toMatchObject({
      missing: ['R', 'g', 'j', 'i'],
      replacementFont: 'Times-Roman',
      impossible: [],
    });
    const { after } = change(pdfs.twoLayer(), 'Enrollment:', 'Regjistrimi:');
    expect(texts(after).slice(0, 4)).toEqual(['Address:', 'Regjistrimi:', 'Date:', 'Total:']);
  });

  test('are not needed when the change only uses letters it has', () => {
    const doc = open(pdfs.twoLayer());
    const line = find(doc, 'Enrollment:').id;
    expect(previewEdit(doc, { page: 0, line, text: 'Enrolled:', keep: 'left' })).toMatchObject({
      missing: [],
      replacementFont: null,
    });
  });

  test('that no font has are refused', () => {
    const doc = open(pdfs.twoLayer());
    const request = { page: 0, line: find(doc, '12 March 2026').id, text: '12 \u{1F697} 2026', keep: 'left' as Keep };
    expect(previewEdit(doc, request).impossible).toEqual(['\u{1F697}']);
    expect(editText(doc, request).ok).toBe(false);
    expect(texts(doc)).toContain('12 March 2026');
  });
});

describe('unusual documents', () => {
  test('a typed space becomes a gap when the font has no space', () => {
    const doc = open(pdfs.gapSpaces());
    const line = find(doc, 'Another line').id;
    expect(previewEdit(doc, { page: 0, line, text: 'An other line', keep: 'left' })).toMatchObject({ missing: [] });
    const { after } = change(pdfs.gapSpaces(), 'Another line', 'An other line');
    expect(texts(after)).toEqual(['Total amount due', 'An other line']);
  });

  test.each([90, 180, 270] as const)('a page turned by %i degrees', (angle) => {
    const { after, line } = change(pdfs.rotated(angle), 'Turned page text', 'Turned text');
    expect(find(after, 'Turned text').origin).toEqual(line.origin.map((v) => expect.closeTo(v, 2)));
  });

  test('a page whose visible part starts elsewhere', () => {
    const { after, line } = change(pdfs.offsetCropBox(), 'Cropped page text', 'Cropped text');
    expect(find(after, 'Cropped text').origin).toEqual(line.origin.map((v) => expect.closeTo(v, 2)));
  });

  test('the hidden copy of tagged text goes too', () => {
    const { after, saved } = change(pdfs.tagged(), 'Hidden old words', 'New words');
    expect(texts(after)).toEqual(['New words', 'Plain line']);
    expect(pdfs.storedText(saved)).not.toContain('old words');
  });

  test('a page that could not be matched is refused, not guessed', () => {
    const doc = open(pdfs.hiddenLayer());
    expect(editText(doc, { page: 0, line: find(doc, 'Visible text').id, text: 'x', keep: 'left' }).ok).toBe(false);
  });
});
