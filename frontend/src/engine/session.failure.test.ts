import { expect, test, vi } from 'vitest';
import { changedPixels } from './compare';
import type * as EditText from './editText';
import type * as RedrawText from './redrawText';
import { PdfSession } from './session';
import { twoLayer } from './testing/pdfs';
import type { PDFDocument } from 'mupdf';

const broken = vi.hoisted(() => ({ exact: false, redraw: false }));

/** Stops halfway, with the page already damaged. */
function stopHalfway(doc: PDFDocument): never {
  doc.findPage(0).delete('Contents');
  throw new Error('unexpected');
}
vi.mock('./editText', async (original) => {
  const real = await original<typeof EditText>();
  return {
    ...real,
    editText: (...args: Parameters<typeof real.editText>) =>
      broken.exact ? stopHalfway(args[0]) : real.editText(...args),
  };
});
vi.mock('./redrawText', async (original) => {
  const real = await original<typeof RedrawText>();
  return {
    ...real,
    redrawText: (...args: Parameters<typeof real.redrawText>) =>
      broken.redraw ? stopHalfway(args[0]) : real.redrawText(...args),
  };
});

function attempt() {
  const opened = PdfSession.open(twoLayer());
  if (opened.status !== 'open') throw new Error(opened.status);
  const { session } = opened;
  const before = session.render(0, 2);
  const line = session.read(0).lines.find((l) => l.text === '12 March 2026')!;
  const result = session.edit({ page: 0, line: line.id, text: 'x', keep: 'left' }, true);
  return { session, before, result };
}

test('an unexpected error in the exact method leads to the other one', () => {
  Object.assign(broken, { exact: true, redraw: false });
  const { session, result } = attempt();
  expect(result).toMatchObject({ status: 'done', method: 'redrawn' });
  expect(session.read(0).lines).toHaveLength(11);
});

test('when both stop halfway, the page is as it was', () => {
  Object.assign(broken, { exact: true, redraw: true });
  const { session, before, result } = attempt();
  expect(result.status).toBe('failed');
  expect(changedPixels(before, session.render(0, 2), [])).toBe(0);
  expect(session.undoSteps()).toBe(0);
});
