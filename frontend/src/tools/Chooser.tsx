import type { ReactNode } from 'react';
import { useDropzone, type Accept } from 'react-dropzone';
import toast from 'react-hot-toast';
import { Button } from '../components/common/Button';

interface Props {
  label: string;
  accept: Accept;
  multiple?: boolean;
  busy: boolean;
  onFiles: (files: File[]) => void;
  /** Shown on the sheet, above the button. */
  children?: ReactNode;
}

/** A sheet of paper to drop files on, or to choose them from. */
export function Chooser({ label, accept, multiple = false, busy, onFiles, children }: Props) {
  const { getRootProps, getInputProps, isDragActive, open } = useDropzone({
    accept,
    multiple,
    disabled: busy,
    noClick: true,
    noKeyboard: true,
    onDropAccepted: onFiles,
    onDropRejected: ([{ file }, ...more]) =>
      toast.error(more.length && !multiple ? 'Choose one file at a time.' : `${file.name} can't be used here. ${label} instead.`),
  });
  return (
    <div
      {...getRootProps()}
      className={`paper flex min-h-80 w-full max-w-md flex-col items-center justify-center gap-3 p-8 text-center ${isDragActive ? 'outline-4 outline-offset-4 outline-marker' : ''}`}
    >
      <input {...getInputProps()} />
      {children}
      <Button size="lg" onClick={open} isLoading={busy}>
        {busy ? 'Opening…' : label}
      </Button>
      <p className="text-brand-700">{isDragActive ? 'Let go to open' : 'or drop it here'}</p>
    </div>
  );
}
