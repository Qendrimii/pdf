import { Download } from 'lucide-react';
import { useState } from 'react';
import toast from 'react-hot-toast';
import { useNavigate } from 'react-router-dom';
import { Button } from '../components/Button';
import { CARRIED } from '../components/useLeaveQuestion';
import { addForEditing } from '../library/files';
import { fileSize } from '../library/format';
import { messageOf } from '../utils/messageOf';
import { sendTo } from './handoff';
import { TOOLS, type Tool } from './list';
import type { Result } from './result';

const NEXT: Tool[] = [
  TOOLS.split,
  TOOLS.arrange,
  TOOLS.compress,
  TOOLS.pdfToPictures,
  TOOLS.addPassword,
  TOOLS.removePassword,
];

interface Props {
  tool: Tool;
  result: Result;
  onDownload: () => void;
  /** Back to the work as it was, to change something. */
  onBack: () => void;
  onAgain: () => void;
}

const link = 'text-gray-600 underline underline-offset-4 hover:text-gray-900';

/** The finished file, and what else can be done with it. */
export function Done({ tool, result, onDownload, onBack, onAgain }: Props) {
  const navigate = useNavigate();
  const [opening, setOpening] = useState(false);
  const { name, bytes, url, note, password, downloaded } = result;
  const isPdf = name.endsWith('.pdf');
  const file = () => new File([bytes as Uint8Array<ArrayBuffer>], name, { type: 'application/pdf' });
  const next = NEXT.filter(
    (t) => t !== tool && t !== (password === undefined ? TOOLS.removePassword : TOOLS.addPassword),
  );

  const edit = async () => {
    setOpening(true);
    try {
      navigate(await addForEditing(file()), { state: { ...CARRIED, unsaved: !downloaded } });
    } catch (error) {
      toast.error(messageOf(error));
      setOpening(false);
    }
  };

  return (
    <div className="paper max-w-xl p-6 sm:p-8">
      <h2 className="text-2xl font-bold tracking-tight">{isPdf ? 'Your PDF is ready' : 'Your files are ready'}</h2>
      <p className="mt-2 break-words text-gray-700">
        {name} ({fileSize(bytes.length)})
      </p>
      {note && <p className="mt-1 text-gray-700">{note}</p>}
      <div className="mt-6 flex flex-wrap gap-3">
        <a
          href={url}
          download={name}
          onClick={onDownload}
          className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-6 py-3 font-medium text-white hover:bg-brand-700"
        >
          <Download className="h-5 w-5" /> Download
        </a>
        {isPdf && (
          <Button size="lg" variant="outline" onClick={edit} isLoading={opening}>
            Edit the text
          </Button>
        )}
      </div>
      {isPdf && (
        <div className="mt-8">
          <h3 className="font-medium">Do more with this PDF</h3>
          <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-2">
            {next.map((t) => (
              <li key={t.path}>
                <button
                  onClick={() => sendTo(navigate, t.path, { files: [file()], password, unsaved: !downloaded })}
                  className="text-brand-600 underline underline-offset-4 hover:text-brand-900"
                >
                  {t.name}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="mt-8 flex gap-6">
        <button onClick={onBack} className={link}>
          Go back
        </button>
        <button onClick={onAgain} className={link}>
          Start again
        </button>
      </div>
    </div>
  );
}
