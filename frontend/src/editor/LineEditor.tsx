// Typing over a line of text that is already in the PDF.
import { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { AlignCenter, AlignLeft, AlignRight, Check, Trash2, X } from 'lucide-react';
import type { EditPreview } from '../engine/editText';
import type { Keep, TextLine } from '../engine/types';
import { isSave } from './keys';
import { screenFont } from './look';
import { useEditor } from './store';

const KEEPS: { keep: Keep; label: string; Icon: typeof AlignLeft }[] = [
  { keep: 'left', label: 'Keep left edge', Icon: AlignLeft },
  { keep: 'center', label: 'Keep centre', Icon: AlignCenter },
  { keep: 'right', label: 'Keep right edge', Icon: AlignRight },
];
const button = 'flex items-center gap-1 rounded-md px-2 py-1 text-gray-700 hover:bg-gray-100';

/** What to know before applying, if anything. */
function notesOf(preview: EditPreview | null): string[] {
  if (!preview) return [];
  const { missing, impossible, replacementFont, offPage } = preview;
  if (impossible.length) return [`No available font has ${impossible.join(' ')}, so this can't be applied.`];
  const notes: string[] = [];
  if (missing.length)
    notes.push(
      `The font of this line doesn't have ${missing.join(' ')}, so the whole line will change to ${replacementFont}.`,
    );
  else if (replacementFont) notes.push(`This line has to be drawn again, in ${replacementFont}.`);
  if (offPage) notes.push('The new text runs off the page.');
  return notes;
}

export function LineEditor({
  page,
  line,
  zoom,
  onClose,
}: {
  page: number;
  line: TextLine;
  zoom: number;
  onClose: () => void;
}) {
  const { preview, editLine } = useEditor.getState();
  const [text, setText] = useState(line.text);
  const [keep, setKeep] = useState<Keep>('left');
  const [notes, setNotes] = useState<string[]>([]);
  /** What the notes on screen are about. */
  const [noted, setNoted] = useState('');
  const [problem, setProblem] = useState('');
  const mounted = useRef(false);
  const applying = useRef(false);
  const finished = useRef(false);
  const close = () => {
    finished.current = true;
    onClose();
  };

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      useEditor.setState({ typing: false });
    };
  }, []);
  useEffect(() => useEditor.setState({ typing: text !== line.text }), [text, line.text]);

  const lookUp = useCallback(
    async (value: string) => (value === line.text ? [] : notesOf(await preview({ page, line, text: value, keep }))),
    [keep, line, page, preview],
  );
  useEffect(() => {
    let current = true;
    const timer = setTimeout(() => {
      lookUp(text).then(
        (found) => {
          if (!current) return;
          setNotes(found);
          setNoted(text);
        },
        () => {}, // Applying will say what is wrong.
      );
    }, 100);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [lookUp, text]);

  /** `leaving`: the owner clicked something else, such as Save, so this has to come before whatever that does. */
  const apply = async (value: string, leaving = false) => {
    if (applying.current) return;
    if (value === line.text) return close();
    applying.current = true;
    try {
      if (value !== noted && !leaving) {
        const found = await lookUp(value).catch(() => []);
        if (mounted.current && found.length) {
          setNotes(found); // Shown first; applying again goes ahead.
          return setNoted(value);
        }
      }
      const failure = await editLine({ page, line, text: value, keep, unseen: value !== noted });
      if (!failure) close();
      else if (mounted.current) setProblem(failure);
      else toast.error(`“${line.text}”: ${failure}`, { duration: 8000 });
    } finally {
      applying.current = false;
    }
  };

  const [x, y] = line.origin.map((v) => v * zoom);
  const [x0, y0, x1, y1] = line.bbox;
  const upright = line.angle % 180 !== 90;
  const length = (upright ? x1 - x0 : y1 - y0) * zoom;
  const size = line.size * zoom;
  const across = {
    left: { left: 0 },
    center: { left: length / 2, transform: 'translateX(-50%)' },
    right: { right: -length },
  }[keep];

  return (
    <div
      className="absolute inset-0 z-20"
      style={{ pointerEvents: 'none' }}
      onBlur={() => {
        // Switching to another window to copy something is not the end of typing.
        if (document.hasFocus() && !finished.current) void apply(text, true);
      }}
    >
      <div
        className="absolute h-0 w-0"
        style={{ left: x, top: y, transform: `rotate(${line.angle}deg)`, pointerEvents: 'auto' }}
      >
        <input
          aria-label="Text of this line"
          autoFocus
          value={text}
          spellCheck={false}
          onChange={(e) => {
            setText(e.target.value);
            setProblem('');
          }}
          onKeyDown={(e) => {
            if (!isSave(e)) e.stopPropagation();
            if (e.key === 'Enter') void apply(text);
            if (e.key === 'Escape') close();
          }}
          className="absolute field-sizing-content max-w-none bg-white p-0 whitespace-pre outline-2 outline-offset-2 outline-brand-500"
          style={{
            ...across,
            top: -size,
            height: size * 1.3,
            minWidth: Math.max(length, 24),
            fontSize: size,
            lineHeight: `${size * 1.3}px`,
            fontFamily: screenFont(line),
            fontWeight: line.bold ? 700 : 400,
            fontStyle: line.italic ? 'italic' : 'normal',
            color: line.color === '#ffffff' ? '#1e293b' : line.color,
          }}
        />
      </div>
      <div
        className="absolute w-max max-w-[min(28rem,100%)] rounded-lg border border-gray-200 bg-white p-1 text-sm shadow-lg"
        style={{
          left: `clamp(0px, ${x0 * zoom}px, max(0px, 100% - 25rem))`,
          top: y1 * zoom + 8,
          pointerEvents: 'auto',
        }}
        onMouseDown={(e) => e.preventDefault()} // Keeps the cursor in the text.
      >
        <div className="flex flex-wrap items-center gap-1">
          <span className="pl-1 text-gray-500">Keep</span>
          {KEEPS.map(({ keep: value, label, Icon }) => (
            <button
              key={value}
              aria-label={label}
              title={label}
              aria-pressed={keep === value}
              onClick={() => setKeep(value)}
              className={`${button} ${keep === value ? 'bg-brand-50 text-brand-600' : ''}`}
            >
              <Icon className="h-4 w-4" />
            </button>
          ))}
          <span className="mx-1 h-5 w-px bg-gray-200" />
          <button className={button} onClick={() => void apply('')}>
            <Trash2 className="h-4 w-4" /> Delete
          </button>
          <button className={button} onClick={close}>
            <X className="h-4 w-4" /> Cancel
          </button>
          <button
            className="flex items-center gap-1 rounded-md bg-brand-600 px-3 py-1 text-white hover:bg-brand-700"
            onClick={() => void apply(text)}
          >
            <Check className="h-4 w-4" /> OK
          </button>
        </div>
        {(problem ? [problem] : notes).map((note) => (
          <p key={note} role="status" className={`px-2 py-1 ${problem ? 'text-red-700' : 'text-amber-700'}`}>
            {note}
          </p>
        ))}
      </div>
    </div>
  );
}
