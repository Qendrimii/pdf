import { useState } from 'react';
import toast from 'react-hot-toast';

/** A finished file. */
export interface Result {
  name: string;
  bytes: Uint8Array;
  url: string;
  note?: string;
  /** What the file is locked with. */
  password?: string;
}

const TYPES: Record<string, string> = { pdf: 'application/pdf', zip: 'application/zip', jpg: 'image/jpeg', png: 'image/png' };
let lastUrl = '';

/** Only the newest result keeps taking up memory. */
export function resultOf(name: string, bytes: Uint8Array, more: Pick<Result, 'note' | 'password'> = {}): Result {
  URL.revokeObjectURL(lastUrl);
  lastUrl = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: TYPES[name.split('.').pop()!] }));
  return { name, bytes, url: lastUrl, ...more };
}

/** Runs a tool's work, and holds what came out of it. */
export function useResult() {
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  /** How far long work is. */
  const [progress, setProgress] = useState('');
  const make = async (work: (say: (progress: string) => void) => Promise<Result | null>) => {
    setBusy(true);
    try {
      setResult(await work(setProgress));
    } catch (error) {
      toast.error((error as Error).message, { duration: 8000 });
    } finally {
      setBusy(false);
      setProgress('');
    }
  };
  return { result, busy, progress, make, clear: () => setResult(null) };
}
