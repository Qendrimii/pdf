import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { useNavigate } from 'react-router-dom';
import { addForEditing } from '../library/files';
import { SOURCE_CODE } from '../mode';
import { messageOf } from '../utils/messageOf';
import { PDFS, PICTURES } from './accept';
import { Chooser } from './Chooser';
import { sendTo } from './handoff';
import { TOOLS } from './list';
import { ToolList } from './ToolList';

/** The public version's first page. */
export function HomePage() {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const open = async (files: File[]) => {
    const [first] = files;
    if (files.every((file) => file.type.startsWith('image/')))
      return sendTo(navigate, TOOLS.picturesToPdf.path, { files });
    if (files.length > 1) return sendTo(navigate, TOOLS.merge.path, { files });
    setBusy(true);
    try {
      navigate(await addForEditing(first));
    } catch (error) {
      toast.error(messageOf(error));
      setBusy(false);
    }
  };

  return (
    <>
      <title>Kendrix PDF – Change the words in a PDF</title>
      <section className="mat overflow-hidden">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[1fr_26rem] lg:gap-16 lg:py-20">
          <div>
            <h1 className="max-w-[12ch] text-5xl leading-[1.05] font-bold tracking-tight text-white sm:text-6xl">
              Change the words in a PDF
            </h1>
            <p className="mt-6 max-w-md text-xl text-brand-100">
              Open a PDF, click a line and type. The old words are replaced, not covered up. Your file never leaves this
              device.
            </p>
          </div>
          <Chooser
            label="Choose a PDF"
            accept={{ ...PDFS, ...PICTURES }}
            multiple
            busy={busy}
            onFiles={(files) => void open(files)}
          >
            <SampleLine />
          </Chooser>
        </div>
      </section>
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <h2 className="mb-4 text-2xl font-bold tracking-tight">Other things you can do</h2>
        <ToolList />
      </section>
      <footer className="border-t border-brand-100">
        <p className="mx-auto max-w-6xl px-4 py-8 text-gray-600 sm:px-6">
          Free, with no account. Your own browser does all the work, so files are never uploaded or kept. The{' '}
          <a href={SOURCE_CODE} className="text-brand-600 underline underline-offset-4">
            source code
          </a>{' '}
          is open to everyone under the AGPL licence. It uses the MuPDF engine and{' '}
          <a href="/licences.txt" className="text-brand-600 underline underline-offset-4">
            other open-source parts
          </a>
          .
        </p>
      </footer>
    </>
  );
}

const [OLD, NEW] = ['12 March', '15 April'];
const STEPS = [
  ...Array.from(OLD, (_, i) => OLD.slice(0, OLD.length - i)),
  '',
  ...Array.from(NEW, (_, i) => NEW.slice(0, i + 1)),
];

/** Shows once, on the sheet itself, what the editor does. */
function SampleLine() {
  const [step, setStep] = useState(() =>
    window.matchMedia('(prefers-reduced-motion: reduce)').matches ? STEPS.length - 1 : 0,
  );
  useEffect(() => {
    if (step === STEPS.length - 1) return;
    const next = setTimeout(() => setStep(step + 1), step === 0 ? 1200 : 80);
    return () => clearTimeout(next);
  }, [step]);
  return (
    <p aria-hidden className="mb-6 flex w-full items-center gap-3 border-b border-gray-200 pb-6 text-lg">
      Delivery date:
      <span className="flex h-8 w-28 items-center rounded-xs bg-marker/40 px-1.5 outline-2 outline-brand-500">
        {STEPS[step]}
        <span className="ml-px h-5 w-0.5 bg-brand-900" />
      </span>
    </p>
  );
}
