import { Plus, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useDropzone, type Accept } from 'react-dropzone';
import toast from 'react-hot-toast';
import { useLocation } from 'react-router-dom';
import { Button } from '../components/Button';
import { PasswordDialog } from '../components/PasswordDialog';
import { combine } from '../engine/client';
import type { Picture } from '../engine/compare';
import { messageOf } from '../utils/messageOf';
import { drawPicture } from '../utils/pictures';
import { Chooser } from './Chooser';
import { Done } from './Done';
import { Bar, Frame, Note } from './Frame';
import { received } from './handoff';
import type { Tool } from './list';
import { readEntry, type Entry } from './readEntry';
import { refuse } from './refuse';
import { resultOf, useResult } from './result';
import { SortableGrid } from './SortableGrid';

interface Props {
  tool: Tool;
  accept: Accept;
  choose: string;
  least: number;
  button: (count: number) => string;
  result: (first: string) => string;
}

/** Joins the chosen files, in the order they are put in, into one PDF. */
export function Joiner({ tool, accept, choose, least, button, result: resultName }: Props) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [reading, setReading] = useState(false);
  const [question, setQuestion] = useState<{
    file: File;
    again: boolean;
    answer: (password: string | null) => void;
  } | null>(null);
  // One chosen file is no work yet.
  const { result, busy, make, touch, onDownload, back, clear, ask, question: leaving } = useResult(entries.length > 1);
  const { state } = useLocation();
  const visit = useRef(0);

  const add = useCallback(
    async (files: File[]) => {
      const mine = visit.current;
      setReading(true);
      for (const file of files) {
        try {
          let entry = await readEntry(file);
          while (typeof entry === 'string') {
            const again = entry === 'wrong';
            const password = await new Promise<string | null>((answer) => setQuestion({ file, again, answer }));
            setQuestion(null);
            if (password === null) break;
            entry = await readEntry(file, password);
          }
          if (mine !== visit.current) return;
          if (typeof entry !== 'string') {
            const done = entry;
            setEntries((all) => [...all, done]);
            touch();
          }
        } catch (error) {
          toast.error(messageOf(error));
        }
      }
      setReading(false);
    },
    [touch],
  );

  useEffect(() => {
    const handoff = received(state);
    const soon = setTimeout(() => handoff && void add(handoff.files));
    return () => clearTimeout(soon);
  }, [state, add]);
  useEffect(() => () => void visit.current++, []);

  const { getRootProps, getInputProps, isDragActive, open } = useDropzone({
    accept,
    disabled: reading || busy,
    noClick: true,
    noKeyboard: true,
    onDropAccepted: add,
    onDropRejected: refuse(accept),
  });
  const again = () =>
    ask(() => {
      clear();
      setEntries([]);
    });
  const update = (to: Entry[]) => {
    setEntries(to);
    touch();
  };
  const join = () =>
    make(async () => resultOf(resultName(entries[0].name), await combine(entries.map(({ part }) => part))));

  return (
    <Frame tool={tool}>
      {result && <Done tool={tool} result={result} onDownload={onDownload} onBack={back} onAgain={again} />}
      {!entries.length ? (
        <Chooser label={choose} accept={accept} multiple busy={reading} onFiles={add} />
      ) : (
        <div
          {...getRootProps()}
          hidden={!!result}
          className={isDragActive ? 'outline-4 outline-offset-8 outline-marker' : ''}
        >
          <input {...getInputProps()} />
          {entries.flatMap(({ id, notes }) => notes.map((note) => <Note key={id + note}>{note}</Note>))}
          <p className="mb-6 text-brand-100">
            {entries.length < 2 ? 'Add the other files.' : 'Drag to change the order.'}
          </p>
          <SortableGrid
            items={entries}
            locked={busy}
            onOrder={update}
            nameOf={(entry) => entry.name}
            picture={(entry) => <Cover picture={entry.cover} />}
            below={(entry) => (
              <div className="flex w-full items-start gap-1 text-white">
                <p className="min-w-0 flex-1 text-center">
                  <span className="line-clamp-2 break-words">{entry.name}</span>
                  <span className="text-sm text-brand-100">{entry.about}</span>
                </p>
                <button
                  aria-label={`Remove ${entry.name}`}
                  title="Remove"
                  onClick={() => update(entries.filter((e) => e !== entry))}
                  className="rounded-md p-1 hover:bg-white/15"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            )}
          />
          <Bar>
            <Button
              variant="outline"
              size="lg"
              onClick={open}
              isLoading={reading}
              leftIcon={<Plus className="h-5 w-5" />}
            >
              Add more
            </Button>
            <Button size="lg" onClick={join} isLoading={busy} disabled={reading || entries.length < least}>
              {button(entries.length)}
            </Button>
          </Bar>
        </div>
      )}
      {question && (
        <PasswordDialog
          title={`${question.file.name} needs a password`}
          again={question.again}
          note="The password is only used on this device and is not kept. The new PDF won't have one."
          onPassword={question.answer}
          onClose={() => question.answer(null)}
        />
      )}
      {leaving}
    </Frame>
  );
}

function Cover({ picture }: { picture: Picture | string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (typeof picture !== 'string') drawPicture(canvas.current!, picture);
  }, [picture]);
  const look = 'paper max-h-full max-w-full';
  return (
    <span className="grid h-38 w-38 place-items-center">
      {typeof picture === 'string' ? (
        <img src={picture} alt="" draggable={false} className={look} />
      ) : (
        <canvas ref={canvas} className={look} />
      )}
    </span>
  );
}
