import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '../components/Button';
import { Modal } from '../components/Modal';
import type { Picture } from '../engine/compare';
import { drawPicture } from '../utils/pictures';
import { useEditor, type OtherChanges } from './store';

/** Asked when a line can only be changed by also changing how other things on the page look. */
export function OtherChangesDialog({ change, before, after }: OtherChanges) {
  const [problem, setProblem] = useState('');
  const cancel = useCallback(() => useEditor.setState({ question: null }), []);
  const accept = async () => {
    const failure = await useEditor.getState().editLine(change, true);
    if (failure) setProblem(failure);
  };
  return (
    <Modal size="wide" title="This also changes other parts of the page" onClose={cancel}>
      <p className="mb-3 text-sm text-gray-600">
        “{change.line.text}” could only be changed by drawing the page again, and something else on it now looks
        different. Compare the two before you decide.
      </p>
      <div className="grid grid-cols-2 gap-4">
        <PictureView title="Before" picture={before} />
        <PictureView title="After" picture={after} />
      </div>
      {problem && <p className="mt-3 text-sm text-red-700">{problem}</p>}
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="outline" onClick={cancel}>
          Leave it as it was
        </Button>
        <Button onClick={accept}>Use the new page</Button>
      </div>
    </Modal>
  );
}

function PictureView({ title, picture }: { title: string; picture: Picture }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => drawPicture(canvas.current!, picture), [picture]);
  return (
    <figure className="text-center text-sm text-gray-500">
      <figcaption className="mb-1">{title}</figcaption>
      <canvas ref={canvas} className="w-full border border-gray-200" />
    </figure>
  );
}
