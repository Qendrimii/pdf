import { useState } from 'react';
import { Button } from '../components/Button';
import { fileSize } from '../library/format';
import { TOOLS } from './list';
import { PagePicture } from './PagePicture';
import { resultOf } from './result';
import { SinglePdf, type Work } from './SinglePdf';

export const CompressPage = () => <SinglePdf tool={TOOLS.compress}>{(work) => <Compress {...work} />}</SinglePdf>;

/** Saving less than this makes no difference to anyone. */
const worthIt = (before: number, after: number) => before - after > Math.max(5 * 1024, before * 0.03);

function Compress({ file: { name, bytes, password, pdf }, busy, make }: Work) {
  const [smallest, setSmallest] = useState(false);
  const compress = () =>
    make(async () => {
      const small = await pdf.shrink();
      if (!worthIt(bytes.length, small.length)) {
        setSmallest(true);
        return null;
      }
      const saved = Math.round((1 - small.length / bytes.length) * 100);
      return resultOf(`${name} (compressed).pdf`, small, {
        password,
        note: `It was ${fileSize(bytes.length)}, so it is ${saved}% smaller.`,
      });
    });
  return (
    <div className="flex flex-wrap items-center gap-8">
      <PagePicture pdf={pdf} page={0} />
      <div className="max-w-sm text-white">
        {smallest ? (
          <p role="status" className="text-lg">
            This PDF is already as small as this tool can make it.
          </p>
        ) : (
          <>
            <p className="text-lg">
              It is {fileSize(bytes.length)} now. Large pictures in it get smaller, and still look good on screen and in
              normal prints.
            </p>
            <Button size="lg" variant="light" onClick={compress} isLoading={busy} className="mt-5">
              Compress
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
