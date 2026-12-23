import { useEffect, useRef } from 'react';
import type { Pdf } from '../engine/client';
import { drawPicture } from '../utils/pictures';
import { useNear } from '../utils/useNear';

const SIDE = 152;

/** A small picture of a page, in a square so that turning it moves nothing else. */
export function PagePicture({ pdf, page, turn = 0 }: { pdf: Pdf; page: number; turn?: number }) {
  const box = useRef<HTMLSpanElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const near = useNear(box);
  const { width, height } = pdf.info.pages[page];
  const scale = SIDE / Math.max(width, height);

  useEffect(() => {
    if (!near) return;
    let current = true;
    pdf.render(page, scale * window.devicePixelRatio).then(
      (picture) => current && canvas.current && drawPicture(canvas.current, picture),
      () => {}, // The page stays white; it can still be used.
    );
    return () => void (current = false);
  }, [pdf, page, scale, near]);

  return (
    <span ref={box} className="grid place-items-center" style={{ width: SIDE, height: SIDE }}>
      <canvas
        ref={canvas}
        className="paper motion-safe:transition-transform"
        style={{ width: width * scale, height: height * scale, transform: `rotate(${turn}deg)` }}
      />
    </span>
  );
}
