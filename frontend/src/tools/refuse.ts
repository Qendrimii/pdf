import type { Accept, FileRejection } from 'react-dropzone';
import toast from 'react-hot-toast';
import { refusal } from './accept';

/** For a drop area: no file disappears without a word. */
export const refuse = (accept: Accept) => (refused: FileRejection[]) => {
  const tooMany = refused.some(({ errors }) => errors.some(({ code }) => code === 'too-many-files'));
  toast.error(
    tooMany
      ? 'Choose one file at a time.'
      : refusal(
          refused.map(({ file }) => file.name),
          accept,
        ),
    { duration: 8000 },
  );
};
