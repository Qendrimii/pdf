import { useEffect, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { PasswordDialog } from '../components/common/PasswordDialog';
import { NOT_ALLOWED } from '../engine/messages';
import { PDFS } from './accept';
import { Chooser } from './Chooser';
import { Done } from './Done';
import { Frame, Note } from './Frame';
import { received } from './handoff';
import type { Tool } from './list';
import { signed } from './notes';
import { useResult, type Work as Job } from './result';
import { useOpenPdf, type OpenFile } from './useOpenPdf';

export interface Work {
  file: OpenFile;
  busy: boolean;
  progress: string;
  make: (work: Job) => void;
  /** To call when something was changed that would be a pity to lose. */
  touch: () => void;
}

interface Props {
  tool: Tool;
  /** The tool only looks at the PDF, so it also works on one that doesn't allow changes. */
  onlyReads?: boolean;
  children: (work: Work) => ReactNode;
}

/** The steps every tool for one PDF has: choose it, do the work, download the result. */
export function SinglePdf({ tool, onlyReads = false, children }: Props) {
  const { file, opening, locked, open, close } = useOpenPdf();
  const { result, busy, progress, make, touch, onDownload, back, clear, ask, question } = useResult();
  const { state } = useLocation();

  useEffect(() => {
    const handoff = received(state);
    if (!handoff) return;
    void open(handoff.files[0], handoff.password);
    if (handoff.unsaved) touch();
  }, [state, open, touch]);

  const again = () =>
    ask(() => {
      clear();
      close();
    });
  const refused = file && !onlyReads && !file.pdf.info.canEdit;

  return (
    <Frame tool={tool}>
      {result && <Done tool={tool} result={result} onDownload={onDownload} onBack={back} onAgain={again} />}
      {file && !refused ? (
        // Still there behind the result, so that going back finds everything as it was.
        <div hidden={!!result}>
          {file.pdf.info.signed && !onlyReads && <Note>{signed()}</Note>}
          <div className="mb-6 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-white">
            <span className="font-medium break-all">{file.name}.pdf</span>
            <button onClick={again} className="text-brand-100 underline underline-offset-4 hover:text-white">
              Choose another
            </button>
          </div>
          {children({ file, busy, progress, make, touch })}
        </div>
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
      {question}
    </Frame>
  );
}
