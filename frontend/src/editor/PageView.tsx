import { useEffect, useRef, useState, type MouseEvent, type PointerEvent, type RefObject } from 'react';
import toast from 'react-hot-toast';
import type { AddedItem, Point, TextLine } from '../engine/types';
import type { NotText } from '../engine/whatIsAt';
import { drawPicture } from '../utils/pictures';
import { useNear } from '../utils/useNear';
import { ItemView, TextTyping } from './Items';
import { LineEditor } from './LineEditor';
import { newId } from '../utils/newId';
import type { AddedText } from './look';
import { useEditor } from './store';

export type Tool = 'edit' | 'text' | 'highlight';
const HIGHLIGHT = '#ffee00';

const REASONS: Record<NotText, string> = {
  field: "This is a form field. It can't be filled in here, but you can add text on top.",
  note: "This is a note or stamp on top of the page, so its words can't be changed here.",
  drawing: "This is part of a picture or drawing, not text, so it can't be changed. You can add text on top.",
};

interface Props {
  page: number;
  size: { width: number; height: number };
  zoom: number;
  tool: Tool;
  onToolUsed: () => void;
  selected: string | null;
  onSelect: (id: string | null) => void;
}

type Area = Pick<AddedItem, 'x' | 'y' | 'width' | 'height'>;

const between = ([x0, y0]: Point, [x1, y1]: Point): Area => ({
  x: Math.min(x0, x1),
  y: Math.min(y0, y1),
  width: Math.abs(x1 - x0),
  height: Math.abs(y1 - y0),
});

/** Draws a page, again whenever it changes. */
function usePicture(canvas: RefObject<HTMLCanvasElement | null>, page: number, scale: number, near: boolean) {
  const pdf = useEditor((s) => s.pdf);
  const changes = useEditor((s) => s.changes[page] ?? 0);
  const [problem, setProblem] = useState(false);
  useEffect(() => {
    if (!pdf || !near) return;
    let current = true;
    pdf.render(page, scale).then(
      (picture) => {
        if (!current || !canvas.current) return;
        drawPicture(canvas.current, picture);
        setProblem(false);
      },
      () => current && setProblem(true),
    );
    return () => void (current = false);
  }, [canvas, pdf, page, scale, near, changes]);
  return problem;
}

export function PageView({ page, size, zoom, tool, onToolUsed, selected, onSelect }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const asking = useRef(false);
  const near = useNear(box);
  const pdf = useEditor((s) => s.pdf);
  const changes = useEditor((s) => s.changes[page] ?? 0);
  const items = useEditor((s) => s.history.items);
  const [content, setContent] = useState<{ lines: TextLine[]; picture: boolean }>({ lines: [], picture: false });
  const [editing, setEditing] = useState<TextLine | null>(null);
  const [newText, setNewText] = useState<AddedText | null>(null);
  /** Where the highlight that is being drawn began. */
  const corner = useRef<Point | null>(null);
  const [area, setArea] = useState<Area | null>(null);
  const problem = usePicture(canvas, page, zoom * window.devicePixelRatio, near);
  const canEdit = pdf?.info.canEdit ?? false;

  useEffect(() => {
    if (!pdf || !near) return;
    let current = true;
    pdf.read(page).then(
      (read) => current && setContent(read),
      () => {}, // The drawing reports pages that can't be read.
    );
    return () => void (current = false);
  }, [pdf, page, near, changes]);

  const pointOf = (event: MouseEvent): Point => {
    const { left, top } = box.current!.getBoundingClientRect();
    return [(event.clientX - left) / zoom, (event.clientY - top) / zoom];
  };
  const place = (kind: 'text' | 'highlight', x: number, y: number) => ({
    id: newId(),
    page,
    x,
    y,
    width: 0,
    height: 0,
    kind,
  });

  const onPointerDown = (event: PointerEvent) => {
    // A click that only finishes something else asks for nothing.
    asking.current = tool === 'edit' && canEdit && !editing && !newText && !selected;
    onSelect(null);
    if (event.button !== 0 || !canEdit) return;
    const [x, y] = pointOf(event);
    if (tool === 'text') {
      event.preventDefault(); // Or the new box would lose the cursor straight away.
      setNewText({ ...place('text', x, y - 7), kind: 'text', text: '', size: 12, color: '#000000', font: 'Helvetica' });
      onToolUsed();
    }
    if (tool === 'highlight') {
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      corner.current = [x, y];
    }
  };
  /** There is no line here, or it would have been clicked instead of the page. */
  const onClick = (event: MouseEvent) => {
    if (!asking.current || event.target !== canvas.current) return;
    pdf?.whatIsAt(page, pointOf(event)).then(
      (what) => what && toast(REASONS[what], { id: 'reason' }),
      () => {},
    );
  };
  const onPointerMove = (event: PointerEvent) => {
    if (corner.current) setArea(between(corner.current, pointOf(event)));
  };
  const stopMarking = () => {
    corner.current = null;
    setArea(null);
  };
  const onPointerUp = (event: PointerEvent) => {
    if (!corner.current) return;
    const drawn = between(corner.current, pointOf(event));
    stopMarking();
    if (drawn.width < 3 || drawn.height < 3) return;
    const item: AddedItem = { ...place('highlight', 0, 0), ...drawn, kind: 'highlight', color: HIGHLIGHT };
    useEditor.getState().changeItems((all) => [...all, item]);
  };

  return (
    <section aria-label={`Page ${page + 1}`} data-page={page} className="mx-auto w-fit py-3">
      {near && content.picture && (
        <p className="mb-2 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800">
          This page is a picture, so there is no text to edit.
        </p>
      )}
      <div
        ref={box}
        data-paper={page}
        className={`relative bg-white shadow-md ${tool === 'edit' ? '' : 'cursor-crosshair touch-none select-none'}`}
        style={{ width: size.width * zoom, height: size.height * zoom }}
        onPointerDown={onPointerDown}
        onClick={onClick}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={stopMarking}
      >
        {near && <canvas ref={canvas} className="absolute inset-0 h-full w-full" />}
        {problem && (
          <p className="absolute inset-0 grid place-items-center text-sm text-red-700">This page could not be drawn.</p>
        )}
        {near &&
          canEdit &&
          tool === 'edit' &&
          content.lines.map((line) => (
            <button
              key={`${line.id} ${line.origin}`}
              aria-label={`Edit: ${line.text}`}
              onClick={() => setEditing(line)}
              className="absolute cursor-text rounded-xs hover:bg-brand-500/10 hover:outline-1 hover:outline-brand-500"
              style={{
                left: line.bbox[0] * zoom,
                top: line.bbox[1] * zoom,
                width: (line.bbox[2] - line.bbox[0]) * zoom,
                height: (line.bbox[3] - line.bbox[1]) * zoom,
              }}
            />
          ))}
        {items
          .filter((item) => item.page === page)
          .map((item) => (
            <ItemView
              key={item.id}
              item={item}
              zoom={zoom}
              selected={selected === item.id}
              onSelect={() => onSelect(item.id)}
            />
          ))}
        {area && (
          <div
            className="absolute mix-blend-multiply"
            style={{
              left: area.x * zoom,
              top: area.y * zoom,
              width: area.width * zoom,
              height: area.height * zoom,
              backgroundColor: HIGHLIGHT,
            }}
          />
        )}
        {newText && <TextTyping key={newText.id} item={newText} zoom={zoom} onDone={() => setNewText(null)} />}
        {editing && (
          <LineEditor
            key={`${editing.origin} ${editing.text}`}
            page={page}
            line={editing}
            zoom={zoom}
            onClose={() => setEditing((now) => (now === editing ? null : now))}
          />
        )}
      </div>
    </section>
  );
}

export function Thumbnail({
  page,
  size,
  current,
  onChoose,
}: {
  page: number;
  size: Props['size'];
  current: boolean;
  onChoose: () => void;
}) {
  const box = useRef<HTMLButtonElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const width = 88;
  usePicture(canvas, page, (width / size.width) * window.devicePixelRatio, useNear(box));
  return (
    <button
      ref={box}
      aria-label={`Go to page ${page + 1}`}
      aria-current={current}
      onClick={onChoose}
      className="block text-center text-xs text-gray-500"
    >
      <canvas
        ref={canvas}
        className={`bg-white shadow-sm ${current ? 'outline-2 outline-brand-500' : ''}`}
        style={{ width, height: (width * size.height) / size.width }}
      />
      <span className="mt-1 block">{page + 1}</span>
    </button>
  );
}
