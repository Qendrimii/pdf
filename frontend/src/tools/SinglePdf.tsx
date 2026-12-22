import { useEffect, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { PasswordDialog } from '../components/common/PasswordDialog';
import { NOT_ALLOWED } from '../engine/messages';
import { PDFS } from './accept';
import { Chooser } from './Chooser';
import { Done } from './Done';
import { Frame } from './Frame';
import { received } from './handoff';
import type { Tool } from './list';
import { useResult, type Result } from './result';
import { useOpenPdf, type OpenFile } from './useOpenPdf';

export interface Work {
  file: OpenFile;
  busy: boolean;
  progress: string;
  make: (work: (say: (progress: string) => void) => Promise<Result | null>) => void;
}

interface Props {
  tool: Tool;
  /** The tool only looks at the PDF, so it also works on one that doesn't allow changes. */
  onlyReads?: boolean;
  children: (work: Work) => ReactNode;
}

const Note = ({ children }: { children: ReactNode }) => (
  <p role="status" className="paper mb-8 max-w-xl px-4 py-3">
    {children}
  </p>
);

/** The steps every tool for one PDF has: choose it, do the work, download the result. */
export function SinglePdf({ tool, onlyReads = false, children }: Props) {
  const { file, opening, locked, open, close } = useOpenPdf();
  const { result, busy, progress, make, clear } = useResult();
  const { state } = useLocation();

  useEffect(() => {
    const handoff = received(state);
    if (handoff) void open(handoff.files[0], handoff.password);
  }, [state, open]);

  const again = () => {
    clear();
    close();
  };
  const refused = file && !onlyReads && !file.pdf.info.canEdit;

  return (
    <Frame tool={tool}>
      {result ? (
        <Done tool={tool} result={result} onAgain={again} />
      ) : file && !refused ? (
        <>
          {file.pdf.info.signed && !onlyReads && <Note>This PDF has a digital signature. It won't be valid in the new file.</Note>}
          <div className="mb-6 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-white">
            <span className="font-medium break-all">{file.name}.pdf</span>
            <button onClick={again} className="text-brand-100 underline underline-offset-4 hover:text-white">
              Choose another
            </button>
          </div>
          {children({ file, busy, progress, make })}
        </>
      ) : (
        <>
          {refused && <Note>{NOT_ALLOWED}</Note>}
          <Chooser label="Choose a PDF" accept={PDFS} busy={opening} onFiles={([source]) => void open(source)} />
        </>
      )}
      {locked && (
        <PasswordDialog
          title={`${locked.source.name} needs a password`}
          again={locked.again}
          note="The password is only used on this device and is not kept."
          onPassword={(password) => void open(locked.source, password)}
          onClose={close}
        />
      )}
    </Frame>
  );
}
