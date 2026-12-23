import * as mupdf from 'mupdf';
import { describe, expect, test } from 'vitest';
import { readGlyphs } from './glyphs';
import * as pdfs from './testing/pdfs';

const open = (bytes: Uint8Array) => mupdf.Document.openDocument(bytes, 'application/pdf').asPDF()!;
const read = (bytes: Uint8Array, page = 0) => {
  const { glyphs, matched } = readGlyphs(open(bytes), page);
  return { matched, text: glyphs.map((g) => g.text).join('') };
};

describe('every drawn letter is matched to the instruction that draws it', () => {
  test.each([
    [
      'two layers',
      pdfs.twoLayer(),
      'Address:Enrollment:Date:Total:IMPORTANT NOTICE' +
        pdfs.PLACEHOLDER.repeat(2) +
        '12 March 2026Reference 41457,400.00Chassis AB123456',
    ],
    ['a shared form', pdfs.sharedForm(), 'Old Company NameFirst page'],
    ['contents in several streams', pdfs.splitContents(), 'First streamSecond stream'],
    ['a turned page', pdfs.rotated(90), 'Turned page text'],
    ['a cropped page', pdfs.offsetCropBox(), 'Cropped page text'],
    ['spaces stored as gaps', pdfs.gapSpaces(), 'TotalamountdueAnotherline'],
    ['tagged text', pdfs.tagged(), 'Hidden old wordsPlain line'],
    ['lines in pieces', pdfs.pieces(), 'Invoice number: AB-1001 paidSpaced out wordssame rowUpperNext lineQuoted line'],
    ['a scan', pdfs.scan(), ''],
  ])('%s', (_name, bytes, text) => {
    expect(read(bytes)).toEqual({ matched: true, text });
  });
});

test('a letter knows its instruction, its place in it, and where it is drawn', () => {
  const { glyphs } = readGlyphs(open(pdfs.pieces()), 0);
  const i = glyphs
    .map((g) => g.text)
    .join('')
    .indexOf('ber: ');
  const { show, index, code, matrix } = glyphs[i];
  expect([show.op.op, index, code, show.size]).toEqual(['TJ', 3, 'b'.charCodeAt(0), 12]);
  expect(matrix[5]).toBeCloseTo(842 - 700, 3);
});

test('text state carries over instructions and into nested forms', () => {
  const { glyphs } = readGlyphs(open(pdfs.pieces()), 0);
  const spaced = glyphs.find((g) => g.text === 'S')!.show;
  expect([spaced.charSpace, spaced.wordSpace]).toEqual([1.5, 3]);
  const quoted = glyphs.find((g) => g.text === 'Q')!.show;
  expect([quoted.charSpace, quoted.wordSpace]).toEqual([1, 2]);
});

test('nested forms are followed, and know which instruction drew them', () => {
  const { glyphs } = readGlyphs(open(pdfs.twoLayer()), 0);
  const { container } = glyphs[0].show;
  expect(container.via?.op).toBe('Do');
  expect(container.parent?.via).toBeNull();
  expect(glyphs.at(-1)!.show.container.parent).toBeNull();
});

test('when the file and the drawing disagree, it says so instead of guessing', () => {
  expect(read(pdfs.hiddenLayer()).matched).toBe(false);
});
