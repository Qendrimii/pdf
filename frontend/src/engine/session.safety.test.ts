// What the owner must never get: a file that differs from the screen, old words left behind, or no reason why.
import { describe, expect, test } from 'vitest';
import { changedPixels } from './compare';
import { PdfSession, type EditResult } from './session';
import * as pdfs from './testing/pdfs';

function open(bytes: Uint8Array): PdfSession {
  const result = PdfSession.open(bytes);
  if (result.status !== 'open') throw new Error(result.status);
  return result.session;
}
const texts = (session: PdfSession, page = 0) => session.read(page).lines.map((l) => l.text);
function edit(session: PdfSession, from: string, text: string, accept = false): EditResult {
  const line = session.read(0).lines.find((l) => l.text === from);
  if (!line) throw new Error(`No line "${from}" in ${JSON.stringify(texts(session))}`);
  return session.edit({ page: 0, line: line.id, text, keep: 'left' }, accept);
}

describe('no old words stay in the file', () => {
  test('of a form that another page still lists', () => {
    const session = open(pdfs.listedForm());
    expect(edit(session, 'Secret Client Name', 'Someone else')).toMatchObject({ status: 'done', method: 'redrawn' });
    expect(pdfs.storedText(session.export([]))).not.toContain('Secret');
    expect(texts(session, 1)).toEqual(['Second page']);
  });

  test.each([
    ['changed exactly', true, 'exact'],
    ['redrawn', false, 'redrawn'],
  ])('in hidden copies of a line that was %s', (_name, followable, method) => {
    const session = open(pdfs.hiddenCopies(followable));
    expect(pdfs.storedText(session.export([]))).toContain('Secret');
    expect(edit(session, 'Secret words', 'Other')).toMatchObject({ status: 'done', method });
    expect(pdfs.storedText(session.export([]))).not.toContain('Secret words');
    expect(edit(session, 'Secret named', 'Other name').status).toBe('done');
    const stored = pdfs.storedText(session.export([]));
    expect(stored).not.toContain('Secret');
    expect(stored).toContain('A plain line');
    expect(session.elsewhere(0, 'Secret words', 'Other')).toEqual([]);
  });

  test('where a cell hides the end of its text', () => {
    const session = open(pdfs.clippedCells());
    expect(texts(session)).toEqual(['Agim Berisha Prishtina', 'Lipjan', 'Agim']);
    expect(edit(session, 'Agim Berisha Prishtina', 'Arta')).toEqual({ status: 'done', method: 'exact', font: null });
    expect(texts(session)).toEqual(['Arta', 'Lipjan', 'Agim']);
    expect(pdfs.storedText(session.export([]))).not.toContain('Prishtina');
  });
});

describe('nothing changes without the owner knowing', () => {
  test('new text that its cell cuts off is reported', () => {
    expect(edit(open(pdfs.clippedCells()), 'Agim', 'Agim Berisha Prishtina')).toMatchObject({
      status: 'done',
      cut: true,
    });
  });

  test('new text that runs off the page is reported', () => {
    expect(edit(open(pdfs.twoLayer()), 'Reference 4145', 'Long '.repeat(40))).toMatchObject({
      status: 'done',
      cut: true,
    });
  });

  test.each([true, false])(
    'invisible words over a scan are refused (instructions can be followed: %s)',
    (followable) => {
      const session = open(pdfs.scanWithWords(followable));
      for (const text of ['Other words', '']) {
        expect(edit(session, 'Recognised words', text)).toEqual({
          status: 'failed',
          reason: expect.stringContaining('invisible'),
        });
      }
      expect(texts(session)).toEqual(['Recognised words']);
      expect(session.undoSteps()).toBe(0);
    },
  );

  test('losing letters right behind the line asks first', () => {
    const session = open(pdfs.onUnderscores());
    expect(edit(session, 'Filled in value', 'Another value').status).toBe('confirm');
    expect(texts(session)).toContain('____');
  });

  test('redrawing leaves another page with the same contents alone', () => {
    const session = open(pdfs.sharedContents());
    const before = session.render(1, 2);
    expect(edit(session, 'On both pages', 'Only here')).toMatchObject({ status: 'done', method: 'redrawn' });
    expect(texts(session)).toEqual(['Only here']);
    expect(texts(session, 1)).toEqual(['On both pages']);
    expect(changedPixels(before, session.render(1, 2), [])).toBe(0);
  });
});

describe('words that are not text on the page', () => {
  test('are found when looking for where else they appear', () => {
    const session = open(pdfs.outsideThePage());
    expect(session.elsewhere(0, 'Sample Client', 'x')).toEqual([
      { where: 'page', page: 0 },
      { where: 'page', page: 1 },
    ]);
    expect(session.elsewhere(0, 'Other Client', 'x')).toEqual([{ where: 'page', page: 1 }]);
    expect(session.elsewhere(0, 'Third & Client', 'x')).toEqual([{ where: 'properties' }]);
  });

  test('give a reason when they are clicked', () => {
    const session = open(pdfs.outsideThePage());
    expect(session.whatIsAt(1, [100, 232])).toBe('field');
    expect(session.whatIsAt(1, [100, 315])).toBe('note');
    expect(session.whatIsAt(0, [301, 510])).toBe('drawing');
    expect(session.whatIsAt(0, [500, 100])).toBeNull();
    expect(session.whatIsAt(1, [500, 100])).toBeNull();
  });
});
