import { Check, Trash2 } from 'lucide-react';
import { useRef, useState, type PointerEvent } from 'react';
import { Button } from '../components/Button';
import { Modal } from '../components/Modal';
import type { Point } from '../engine/types';

/** Drawn larger than it is shown, so the signature stays sharp in print. */
const WIDTH = 1200;
const HEIGHT = 600;

interface Props {
  onClose: () => void;
  onSave: (signature: Blob) => void;
}

export function SignaturePad({ onClose, onSave }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [isEmpty, setEmpty] = useState(true);
  const pen = () => canvas.current!.getContext('2d')!;

  const lineTo = (event: PointerEvent) => {
    pen().lineTo(...pointOf(event, canvas.current!));
    pen().stroke();
  };
  const start = (event: PointerEvent) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    Object.assign(pen(), { lineWidth: 6, lineCap: 'round', lineJoin: 'round' });
    pen().beginPath();
    pen().moveTo(...pointOf(event, canvas.current!));
    lineTo(event); // A click alone leaves a dot.
    setEmpty(false);
  };
  const move = (event: PointerEvent) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) lineTo(event);
  };
  const clear = () => {
    pen().clearRect(0, 0, WIDTH, HEIGHT);
    setEmpty(true);
  };
  const save = () =>
    trimmed(canvas.current!).toBlob((signature) => {
      onSave(signature!);
      onClose();
    });

  return (
    <Modal size="medium" title="Draw your signature" onClose={onClose}>
      <canvas
        ref={canvas}
        width={WIDTH}
        height={HEIGHT}
        className="w-full cursor-crosshair touch-none rounded-lg border-2 border-dashed border-gray-300"
        onPointerDown={start}
        onPointerMove={move}
      />
      <div className="mt-4 flex justify-between">
        <Button variant="outline" onClick={clear} leftIcon={<Trash2 className="h-4 w-4" />}>
          Clear
        </Button>
        <Button onClick={save} disabled={isEmpty} leftIcon={<Check className="h-4 w-4" />}>
          Use signature
        </Button>
      </div>
    </Modal>
  );
}

function pointOf({ clientX, clientY }: PointerEvent, canvas: HTMLCanvasElement): Point {
  const { left, top, width, height } = canvas.getBoundingClientRect();
  return [((clientX - left) * WIDTH) / width, ((clientY - top) * HEIGHT) / height];
}

/** The drawing without the empty space around it. */
function trimmed(canvas: HTMLCanvasElement): HTMLCanvasElement {
  const { data } = canvas.getContext('2d')!.getImageData(0, 0, WIDTH, HEIGHT);
  let [x0, y0, x1, y1] = [WIDTH, HEIGHT, 0, 0];
  for (let i = 0; i < WIDTH * HEIGHT; i++) {
    if (!data[4 * i + 3]) continue;
    const [x, y] = [i % WIDTH, Math.floor(i / WIDTH)];
    [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x + 1), Math.max(y1, y + 1)];
  }
  const result = document.createElement('canvas');
  [result.width, result.height] = [x1 - x0, y1 - y0];
  result.getContext('2d')!.drawImage(canvas, -x0, -y0);
  return result;
}
