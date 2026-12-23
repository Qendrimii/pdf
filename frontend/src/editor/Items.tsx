// Text, pictures and highlights that have been added but not saved into the page yet.
import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { LINE_HEIGHT, type AddedItem, type Point, type StandardFont } from '../engine/types';
import { isSave, withCtrl } from './keys';
import { measureText, SCREEN_FONTS, withSize, type AddedText } from './look';
import { useEditor } from './store';

const textStyle = (item: { size: number; font: StandardFont; color: string }, zoom: number): CSSProperties => ({
  fontFamily: SCREEN_FONTS[item.font],
  fontSize: item.size * zoom,
  lineHeight: LINE_HEIGHT,
  color: item.color,
  whiteSpace: 'pre',
});

const names = { text: 'Added text', image: 'Added picture', highlight: 'Highlight' };
const SMALLEST = 6;

export function ItemView({
  item,
  zoom,
  selected,
  onSelect,
}: {
  item: AddedItem;
  zoom: number;
  selected: boolean;
  onSelect: () => void;
}) {
  const [draft, setDraft] = useState<AddedItem | null>(null);
  const [typing, setTyping] = useState(false);
  /** The result is kept here too: a quick release comes before the last move has been drawn. */
  const gesture = useRef<{ from: Point; resize: boolean; result: AddedItem | null } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const shown = draft ?? item;

  /** Measured from the page, which can scroll while something is dragged. */
  const pointOf = (event: PointerEvent): Point => {
    const { left, top } = box.current!.offsetParent!.getBoundingClientRect();
    return [(event.clientX - left) / zoom, (event.clientY - top) / zoom];
  };

  const start = (resize: boolean) => (event: PointerEvent) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    gesture.current = { from: pointOf(event), resize, result: null };
    onSelect();
  };
  const move = (event: PointerEvent) => {
    if (!gesture.current) return;
    const { from, resize } = gesture.current;
    const [x, y] = pointOf(event);
    const [dx, dy] = [x - from[0], y - from[1]];
    gesture.current.result = resize ? resized(item, dx, dy) : { ...item, x: item.x + dx, y: item.y + dy };
    setDraft(gesture.current.result);
  };
  const end = () => {
    const { resize, result } = gesture.current ?? {};
    gesture.current = null;
    if (result) {
      const placed = resize ? result : dropped(result, box.current!.offsetParent!, zoom);
      useEditor.getState().changeItems((items) => items.map((i) => (i.id === item.id ? placed : i)));
    }
    setDraft(null);
  };
  const drag = (resize: boolean) => ({
    onPointerDown: start(resize),
    onPointerMove: move,
    onPointerUp: end,
    onPointerCancel: end,
  });

  if (typing && item.kind === 'text') return <TextTyping item={item} zoom={zoom} onDone={() => setTyping(false)} />;
  return (
    <div
      ref={box}
      role="button"
      tabIndex={0}
      aria-label={names[item.kind]}
      aria-pressed={selected}
      onFocus={onSelect}
      onDoubleClick={() => setTyping(true)}
      {...drag(false)}
      className={`absolute z-10 cursor-move touch-none select-none ${selected ? 'outline-2 outline-brand-500' : 'hover:outline-1 hover:outline-brand-200'}`}
      style={{
        left: shown.x * zoom,
        top: shown.y * zoom,
        width: shown.width * zoom,
        height: shown.height * zoom,
        ...(shown.kind === 'highlight' && { backgroundColor: shown.color, mixBlendMode: 'multiply' }),
        ...(shown.kind === 'text' && textStyle(shown, zoom)),
      }}
    >
      {shown.kind === 'text' && shown.text}
      {shown.kind === 'image' && <Picture data={shown.data} />}
      {selected && (
        <div
          aria-label="Resize"
          {...drag(true)}
          className="absolute -right-1.5 -bottom-1.5 h-3 w-3 cursor-nwse-resize touch-none rounded-full border-2 border-white bg-brand-600"
        />
      )}
    </div>
  );
}

function Picture({ data }: { data: Uint8Array }) {
  const url = useMemo(() => URL.createObjectURL(new Blob([data as Uint8Array<ArrayBuffer>])), [data]);
  return <img src={url} alt="" draggable={false} className="h-full w-full max-w-none" />;
}

/** Moves a dragged item to the page its middle was dropped on. */
function dropped(item: AddedItem, from: Element, zoom: number): AddedItem {
  const start = from.getBoundingClientRect();
  const x = start.left + (item.x + item.width / 2) * zoom;
  const y = start.top + (item.y + item.height / 2) * zoom;
  for (const paper of document.querySelectorAll<HTMLElement>('[data-paper]')) {
    const { left, top, right, bottom } = paper.getBoundingClientRect();
    if (x < left || x > right || y < top || y > bottom) continue;
    return {
      ...item,
      page: Number(paper.dataset.paper),
      x: item.x + (start.left - left) / zoom,
      y: item.y + (start.top - top) / zoom,
    };
  }
  return item;
}

/** Highlights stretch freely; pictures and text keep their proportions. */
function resized(item: AddedItem, dx: number, dy: number): AddedItem {
  if (item.kind === 'highlight') {
    return { ...item, width: Math.max(SMALLEST, item.width + dx), height: Math.max(SMALLEST, item.height + dy) };
  }
  const by = Math.max(SMALLEST / Math.min(item.width, item.height), 1 + Math.max(dx / item.width, dy / item.height));
  if (item.kind === 'image') return { ...item, width: item.width * by, height: item.height * by };
  return withSize(item, Math.round(item.size * by * 2) / 2);
}

/** Typing new added text, or changing it. Empty text removes the item. */
export function TextTyping({ item, zoom, onDone }: { item: AddedText; zoom: number; onDone: () => void }) {
  const [text, setText] = useState(item.text);
  const finished = useRef(false);
  const box = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    box.current?.focus();
    return () => useEditor.setState({ typing: false });
  }, []);
  useEffect(() => useEditor.setState({ typing: text !== item.text }), [text, item.text]);

  const close = () => {
    finished.current = true;
    onDone();
  };
  const apply = async () => {
    if (finished.current || !document.hasFocus()) return;
    if (text === item.text) return close();
    const changed: AddedText = { ...item, text, ...measureText(text, item.size, item.font) };
    if (await useEditor.getState().writeText(changed)) close();
    else box.current?.focus();
  };

  return (
    <textarea
      ref={box}
      aria-label="New text"
      value={text}
      rows={text.split('\n').length}
      spellCheck={false}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => void apply()}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (!isSave(e)) e.stopPropagation();
        if (e.key === 'Escape') close();
        if (e.key === 'Enter' && withCtrl(e)) void apply();
      }}
      className="absolute z-20 field-sizing-content resize-none overflow-hidden border-0 bg-white/70 p-0 outline-2 outline-brand-500"
      style={{ ...textStyle(item, zoom), left: item.x * zoom, top: item.y * zoom, minWidth: 40 }}
    />
  );
}
