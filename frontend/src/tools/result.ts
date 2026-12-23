import { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { useLeaveQuestion } from '../components/useLeaveQuestion';
import { messageOf } from '../utils/messageOf';

/** What a tool made. */
interface Made {
  name: string;
  bytes: Uint8Array;
  note?: string;
  /** What the file is locked with. */
  password?: string;
}

/** A finished file, ready to download. */
export interface Result extends Made {
  url: string;
  downloaded: boolean;
}

const TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  zip: 'application/zip',
  jpg: 'image/jpeg',
  png: 'image/png',
};
let lastUrl = '';

/** Only the newest result keeps taking up memory. */
function urlOf({ name, bytes }: Made): string {
  URL.revokeObjectURL(lastUrl);
  return (lastUrl = URL.createObjectURL(
    new Blob([bytes as Uint8Array<ArrayBuffer>], { type: TYPES[name.split('.').pop()!] }),
  ));
}

export const resultOf = (name: string, bytes: Uint8Array, more: Pick<Made, 'note' | 'password'> = {}): Made => ({
  name,
  bytes,
  ...more,
});

export type Work = (say: (progress: string) => void) => Promise<Made | null>;

/** Runs a tool's work, holds what came out of it, and asks before any of that is lost. Changes only count if they are `worthKeeping`. */
export function useResult(worthKeeping = true) {
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  /** How far long work is. */
  const [progress, setProgress] = useState('');
  const [changed, setChanged] = useState(false);
  const run = useRef(0);
  useEffect(() => () => void run.current++, []);

  const { ask, question } = useLeaveQuestion(() => (changed && worthKeeping) || (!!result && !result.downloaded), {
    title: 'This is not downloaded yet',
    text: 'If you go on, what you did here will be lost.',
    leave: 'Go on without it',
  });

  const make = async (work: Work) => {
    const mine = ++run.current;
    /** False once something else was started, or the file was put away: then nobody waits for this any more. */
    const wanted = () => mine === run.current;
    setBusy(true);
    try {
      const made = await work((progress) => wanted() && setProgress(progress));
      if (!wanted()) return;
      setResult(made && { ...made, url: urlOf(made), downloaded: false });
    } catch (error) {
      if (wanted()) toast.error(messageOf(error), { duration: 8000 });
    } finally {
      if (wanted()) {
        setBusy(false);
        setProgress('');
      }
    }
  };
  return {
    result,
    busy,
    progress,
    make,
    /** Tells that something was changed. */
    touch: useCallback(() => setChanged(true), []),
    onDownload: () => {
      setChanged(false);
      setResult((now) => now && { ...now, downloaded: true });
    },
    back: () => setResult(null),
    clear: () => {
      run.current++;
      setBusy(false);
      setProgress('');
      setChanged(false);
      setResult(null);
    },
    ask,
    question,
  };
}
