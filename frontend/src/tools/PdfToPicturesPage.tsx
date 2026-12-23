import { useState } from 'react';
import { Button } from '../components/Button';
import type { PictureFormat } from '../engine/tools';
import { Bar } from './Frame';
import { TOOLS } from './list';
import { PagePicture } from './PagePicture';
import { resultOf } from './result';
import { SinglePdf, type Work } from './SinglePdf';
import { GRID } from './SortableGrid';
import { zipped } from './zip';

export const PdfToPicturesPage = () => (
  <SinglePdf tool={TOOLS.pdfToPictures} onlyReads>
    {(work) => <Pictures {...work} />}
  </SinglePdf>
);

const FORMATS: { format: PictureFormat; ending: string; name: string; hint: string }[] = [
  { format: 'jpeg', ending: 'jpg', name: 'JPG', hint: 'smaller files' },
  { format: 'png', ending: 'png', name: 'PNG', hint: 'sharpest text' },
];

function Pictures({ file: { name, pdf }, busy, progress, make }: Work) {
  const [chosen, setChosen] = useState(FORMATS[0]);
  const { pages } = pdf.info;
  const save = () =>
    make(async (say) => {
      const files: [string, Uint8Array][] = [];
      for (let page = 0; page < pages.length; page++) {
        say(`Page ${page + 1} of ${pages.length}`);
        files.push([`${name} - page ${page + 1}.${chosen.ending}`, await pdf.pictureOf(page, chosen.format)]);
      }
      return files.length === 1 ? resultOf(...files[0]) : resultOf(`${name} (pictures).zip`, await zipped(files));
    });
  return (
    <>
      <ul className={GRID}>
        {pages.map((_, page) => (
          <li key={page} className="flex flex-col items-center gap-2 text-white">
            <PagePicture pdf={pdf} page={page} />
            {page + 1}
          </li>
        ))}
      </ul>
      <Bar progress={progress}>
        <fieldset className="flex flex-wrap gap-5">
          <legend className="sr-only">Kind of picture</legend>
          {FORMATS.map((option) => (
            <label key={option.name} className="flex items-center gap-2">
              <input
                type="radio"
                name="format"
                aria-label={option.name}
                checked={chosen === option}
                onChange={() => setChosen(option)}
                className="h-4 w-4 accent-brand-600"
              />
              {option.name} <span className="text-gray-600">({option.hint})</span>
            </label>
          ))}
        </fieldset>
        <Button size="lg" onClick={save} isLoading={busy}>
          {pages.length === 1 ? 'Make the picture' : `Make ${pages.length} pictures`}
        </Button>
      </Bar>
    </>
  );
}
