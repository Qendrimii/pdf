import { useState } from 'react';
import { Button } from '../components/Button';
import { Bar, Note } from './Frame';
import { TOOLS } from './list';
import { attached } from './notes';
import { PagePicture } from './PagePicture';
import { pagesIn, rangesOf } from './pageRanges';
import { resultOf } from './result';
import { SinglePdf, type Work } from './SinglePdf';
import { GRID } from './SortableGrid';
import { zipped } from './zip';

export const SplitPage = () => <SinglePdf tool={TOOLS.split}>{(work) => <Split {...work} />}</SinglePdf>;

function Split({ file: { name, password, pdf }, busy, progress, make }: Work) {
  const count = pdf.info.pages.length;
  const [typed, setTyped] = useState('');
  const picked = pagesIn(typed, count);
  const toggle = (page: number) => {
    const now = picked ?? [];
    setTyped(rangesOf(now.includes(page) ? now.filter((p) => p !== page) : [...now, page]));
  };
  const only = (pages: number[]) => pdf.arrange(pages.map((page) => ({ page, turn: 0 })));

  const savePicked = () =>
    make(async () => resultOf(`${name} (pages ${rangesOf(picked!)}).pdf`, await only(picked!), { password }));
  const saveEach = () =>
    make(async (say) => {
      const files: [string, Uint8Array][] = [];
      for (let page = 0; page < count; page++) {
        say(`Page ${page + 1} of ${count}`);
        files.push([`${name} - page ${page + 1}.pdf`, await only([page])]);
      }
      return resultOf(`${name} (pages).zip`, await zipped(files));
    });

  return (
    <>
      {pdf.info.attached && <Note>{attached()}</Note>}
      <p className="mb-6 text-brand-100">Click the pages you want to take out.</p>
      <ul className={GRID}>
        {pdf.info.pages.map((_, page) => {
          const on = picked?.includes(page) ?? false;
          return (
            <li key={page}>
              <button
                aria-label={`Page ${page + 1}`}
                aria-pressed={on}
                onClick={() => toggle(page)}
                className="flex flex-col items-center gap-2 text-white"
              >
                <PagePicture pdf={pdf} page={page} />
                <span className={`min-w-10 rounded-full px-3 py-0.5 ${on ? 'bg-marker font-bold text-brand-900' : ''}`}>
                  {page + 1}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <Bar progress={progress}>
        <label className="flex items-center gap-2">
          Pages
          <input
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            placeholder="1-3, 7"
            aria-invalid={!picked}
            className={`w-32 rounded-lg border px-3 py-2 ${picked ? 'border-gray-300' : 'border-red-600'}`}
          />
        </label>
        {!picked && <span className="text-red-700">This PDF has pages 1 to {count}. Type them like 1-3, 7.</span>}
        <Button size="lg" onClick={savePicked} isLoading={busy} disabled={!picked?.length}>
          {picked?.length === 1
            ? 'Save 1 page as a PDF'
            : `Save ${picked?.length || ''} pages as one PDF`.replace('  ', ' ')}
        </Button>
        {count > 1 && (
          <Button variant="ghost" onClick={saveEach} disabled={busy}>
            Save every page on its own
          </Button>
        )}
      </Bar>
    </>
  );
}
