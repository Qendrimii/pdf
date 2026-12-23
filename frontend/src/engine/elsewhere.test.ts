import * as mupdf from 'mupdf';
import { describe, expect, test } from 'vitest';
import { changedWords, findElsewhere } from './elsewhere';
import { twoLayer } from './testing/pdfs';

const open = () => mupdf.Document.openDocument(twoLayer(), 'application/pdf').asPDF()!;

describe('the words that were replaced', () => {
  test.each([
    ['only the words that changed', 'Invoice 4145 paid', 'Invoice 4146 paid', '4145'],
    [
      'whole words, also when one letter changed',
      'SAMPLE TOWN (NEED TO UPDATE LATER)',
      'Main Street',
      'SAMPLE TOWN (NEED TO UPDATE LATER)',
    ],
    ['the whole line when the change is too short to search for', 'Item no 7', 'Item no 8', 'Item no 7'],
    ['nothing when even the line is too short', 'EUR', 'USD', ''],
  ])('%s', (_name, from, to, words) => expect(changedWords(from, to)).toBe(words));
});

describe('where else they appear', () => {
  test('on other pages, whatever the capitals and spacing', () => {
    expect(findElsewhere(open(), 'SAMPLE TOWN (NEED TO UPDATE LATER)', { page: 0, text: 'x' })).toEqual([
      { where: 'page', page: 0 },
      { where: 'page', page: 1 },
    ]);
  });

  test('the changed line itself does not count', () => {
    const places = (text: string) => findElsewhere(open(), 'AB123456', { page: 0, text });
    expect(places('Chassis AB123456')).toEqual([]);
    expect(places('something else')).toEqual([{ where: 'page', page: 0 }]);
  });

  test('in the document properties and bookmarks', () => {
    const doc = open();
    doc.setMetaData('info:Title', 'Contract for Sample Client');
    doc.outlineIterator().insert({ title: 'About SAMPLE  CLIENT', uri: '#page=1', open: false });
    expect(findElsewhere(doc, 'sample client', { page: 0, text: '' })).toEqual([
      { where: 'properties' },
      { where: 'bookmarks' },
    ]);
  });
});
