import { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { openPdf, type Pdf } from '../engine/client';
import { bytesOf, nameOf, notPdf } from '../library/files';
import { messageOf } from '../utils/messageOf';

export interface OpenFile {
  name: string;
  bytes: Uint8Array;
  password?: string;
  pdf: Pdf;
}

/** Opens the PDF a tool works on, asking for its password if it has one. */
export function useOpenPdf() {
  const [file, setFile] = useState<OpenFile | null>(null);
  const [opening, setOpening] = useState(false);
  const [locked, setLocked] = useState<{ source: File; again: boolean } | null>(null);
  const visit = useRef(0);
  const pdf = useRef<Pdf | null>(null);

  const close = useCallback(() => {
    visit.current++;
    pdf.current?.close();
    pdf.current = null;
    setFile(null);
    setLocked(null);
    setOpening(false);
  }, []);

  const open = useCallback(
    async (source: File, password?: string) => {
      close();
      const mine = visit.current;
      setOpening(true);
      try {
        const bytes = await bytesOf(source);
        const opened = await openPdf(bytes, password);
        if (mine !== visit.current) {
          if (opened.status === 'open') opened.pdf.close();
          return;
        }
        if (opened.status === 'invalid') throw notPdf(source);
        if (opened.status === 'password') return setLocked({ source, again: opened.wrong });
        pdf.current = opened.pdf;
        setFile({ name: nameOf(source), bytes, password, pdf: opened.pdf });
      } catch (error) {
        if (mine === visit.current) toast.error(messageOf(error));
      } finally {
        if (mine === visit.current) setOpening(false);
      }
    },
    [close],
  );

  useEffect(
    () => () => {
      visit.current++;
      pdf.current?.close();
    },
    [],
  );
  return { file, opening, locked, open, close };
}
