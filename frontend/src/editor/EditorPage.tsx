import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import toast from 'react-hot-toast';
import { Link, useBlocker, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Download, Highlighter, Image, MousePointer2, PenLine, Redo2, Save, Trash2, Type, Undo2, X, ZoomIn, ZoomOut } from 'lucide-react';
import { Button } from '../components/common/Button';
import { Modal } from '../components/common/Modal';
import { SignaturePad } from '../components/editor/SignaturePad';
import type { Picture } from '../engine/compare';
import type { Place } from '../engine/elsewhere';
import type { AddedItem, StandardFont } from '../engine/types';
import { drawPicture, FONT_NAMES, measureText, withSize } from './look';
import { PageView, Thumbnail, type Tool } from './PageView';
import { readPicture } from './pictures';
import { canWrite, isUnsaved, useEditor } from './store';

const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3];
const TEXT_COLORS = ['#000000', '#1d4ed8', '#dc2626', '#15803d'];
const HIGHLIGHT_COLORS = ['#ffee00', '#a7f3a0', '#a5d8ff', '#ffc2dd'];

export function EditorPage() {
  const { id = '' } = useParams();
  const { document: file, pdf, problem, passwordNeeded, question, working } = useEditor();
  const { load, close } = useEditor.getState();
  useEffect(() => {
    void load(id);
    return close;
  }, [id, load, close]);

  if (problem) {
    return (
      <Message>
        <p role="alert">{problem}</p>
        <Link to="/" className="text-blue-600 hover:underline">
          Back to the library
        </Link>
      </Message>
    );
  }
  if (passwordNeeded) return <PasswordPrompt again={passwordNeeded === 'again'} />;
  if (!file || !pdf) return <Message>Opening…</Message>;
  return (
    <>
      <LeaveGuard />
      <Workspace />
      {question && <OtherChangesDialog />}
      {working && (
        <div role="status" className="fixed inset-0 z-40 grid cursor-wait place-items-center bg-white/40">
          <span className="rounded-lg bg-slate-800 px-4 py-2 text-white">{working}</span>
        </div>
      )}
    </>
  );
}

const Message = ({ children }: { children: ReactNode }) => (
  <div className="flex h-[calc(100vh-4rem)] flex-col items-center justify-center gap-3 text-gray-600">{children}</div>
);

function Workspace() {
  const { document: file, pdf, history, working } = useEditor();
  const { undo, redo, save, download } = useEditor.getState();
  const goTo = useEditor((s) => s.goTo);
  const unsaved = useEditor(isUnsaved);
  const [tool, setTool] = useState<Tool>('edit');
  const [zoom, setZoom] = useState(1.25);
  const [selected, setSelected] = useState<string | null>(null);
  const [current, setCurrent] = useState(0);
  const [signing, setSigning] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const { pages, canEdit, signed } = pdf!.info;
  const item = history.items.find((i) => i.id === selected);

  const pageElement = (page: number) => scroller.current?.querySelector(`[data-page="${page}"]`);
  /** The page in the middle of the screen. */
  const findCurrent = () => {
    const { top, height } = scroller.current!.getBoundingClientRect();
    const middle = top + height / 2;
    const found = pages.findIndex((_, i) => pageElement(i)!.getBoundingClientRect().bottom >= middle);
    return found < 0 ? pages.length - 1 : found;
  };

  useEffect(() => {
    if (!goTo) return;
    const view = scroller.current!.getBoundingClientRect();
    const target = scroller.current!.querySelector(`[data-page="${goTo.page}"]`)!;
    const { top, bottom } = target.getBoundingClientRect();
    if (!goTo.onlyIfHidden || bottom < view.top || top > view.bottom) target.scrollIntoView();
  }, [goTo]);

  // The same place stays in view when the zoom changes.
  const changeZoom = (by: 1 | -1) => {
    const next = ZOOMS[ZOOMS.indexOf(zoom) + by];
    if (!next) return;
    const box = scroller.current!;
    const at = (box.scrollTop + box.clientHeight / 2) / box.scrollHeight;
    setZoom(next);
    requestAnimationFrame(() => (box.scrollTop = at * box.scrollHeight - box.clientHeight / 2));
  };

  const changeItem = (change: (item: AddedItem) => AddedItem) =>
    useEditor.getState().changeItems((items) => items.map((i) => (i.id === selected ? change(i) : i)));
  const removeItem = () => {
    useEditor.getState().changeItems((items) => items.filter((i) => i.id !== selected));
    setSelected(null);
  };

  /** Puts a picture in the middle of what is on screen. */
  const addPicture = async (source: Blob, widest: number) => {
    try {
      const { data, ...pixels } = await readPicture(source);
      const page = findCurrent();
      const { width: pageWidth, height: pageHeight } = pages[page];
      const scale = Math.min(widest / pixels.width, (pageHeight * 0.8) / pixels.height, 1);
      const [width, height] = [pixels.width * scale, pixels.height * scale];
      const view = scroller.current!.getBoundingClientRect();
      const paper = pageElement(page)!.getBoundingClientRect();
      const middle = (view.top + view.height / 2 - paper.top) / zoom;
      const y = Math.min(Math.max(0, middle - height / 2), pageHeight - height);
      const added: AddedItem = { id: crypto.randomUUID(), page, x: (pageWidth - width) / 2, y, width, height, kind: 'image', data };
      useEditor.getState().changeItems((items) => [...items, added]);
      setSelected(added.id);
      setTool('edit');
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const onKey = useRef<(event: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    onKey.current = (event) => {
      const typing = (event.target as HTMLElement).closest('input, textarea, select');
      if (typing || useEditor.getState().question || signing) return;
      const key = event.key.toLowerCase();
      if (event.ctrlKey && key === 'z') void (event.shiftKey ? redo() : undo());
      else if (event.ctrlKey && key === 'y') void redo();
      else if (event.ctrlKey && key === 's') void save();
      else if ((key === 'delete' || key === 'backspace') && item) removeItem();
      else if (key === 'escape') {
        setSelected(null);
        setTool('edit');
        return;
      } else return;
      event.preventDefault();
    };
  });
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onKey.current(event);
    window.addEventListener('keydown', listen);
    return () => window.removeEventListener('keydown', listen);
  }, []);

  const toolButton = (label: string, icon: ReactNode, onClick: () => void, active = false) => (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm ${active ? 'bg-blue-50 text-blue-600' : 'text-gray-700 hover:bg-gray-100'}`}
    >
      {icon} {label}
    </button>
  );
  const icon = 'h-4 w-4';

  return (
    <div className="flex h-[calc(100vh-4rem)] flex-col">
      <div className="flex items-center gap-2 border-b border-gray-200 bg-white px-4 py-2">
        <Link to="/" className="flex items-center gap-1 text-sm text-gray-600 hover:text-gray-900">
          <ArrowLeft className={icon} /> Library
        </Link>
        <h1 className="min-w-0 flex-1 truncate px-2 font-medium">
          {file!.name} <span className="text-sm font-normal text-gray-500">version {file!.latest.number}</span>
        </h1>
        <Button size="sm" variant="ghost" disabled={!history.past.length} onClick={undo} leftIcon={<Undo2 className={icon} />}>
          Undo
        </Button>
        <Button size="sm" variant="ghost" disabled={!history.future.length} onClick={redo} leftIcon={<Redo2 className={icon} />}>
          Redo
        </Button>
        <Button size="sm" disabled={!unsaved || !!working} onClick={save} leftIcon={<Save className={icon} />}>
          Save
        </Button>
        <Button size="sm" variant="outline" disabled={!!working} onClick={download} leftIcon={<Download className={icon} />}>
          Download
        </Button>
      </div>

      <div className="flex h-12 items-center gap-1 border-b border-gray-200 bg-white px-4">
        {canEdit && (
          <>
            {toolButton('Select / Edit', <MousePointer2 className={icon} />, () => setTool('edit'), tool === 'edit')}
            {toolButton('Add text', <Type className={icon} />, () => setTool('text'), tool === 'text')}
            {toolButton('Image', <Image className={icon} />, () => picker.current!.click())}
            {toolButton('Signature', <PenLine className={icon} />, () => setSigning(true))}
            {toolButton('Highlight', <Highlighter className={icon} />, () => setTool('highlight'), tool === 'highlight')}
            {item && (
              <div role="group" aria-label="Selected item" className="ml-2 flex items-center gap-2 border-l border-gray-200 pl-3">
                {item.kind === 'text' && (
                  <>
                    <select
                      aria-label="Font"
                      value={item.font}
                      onChange={async (event) => {
                        const font = event.target.value as StandardFont;
                        if (await canWrite(font, item.text)) changeItem((i) => (i.kind === 'text' ? { ...i, font, ...measureText(i.text, i.size, font) } : i));
                      }}
                      className="rounded-md border border-gray-300 px-2 py-1 text-sm"
                    >
                      {Object.entries(FONT_NAMES).map(([font, name]) => (
                        <option key={font} value={font}>
                          {name}
                        </option>
                      ))}
                    </select>
                    <input
                      key={`${item.id} ${item.size}`}
                      aria-label="Text size"
                      type="number"
                      min={4}
                      max={200}
                      defaultValue={item.size}
                      onBlur={(event) => changeItem((i) => (i.kind === 'text' ? withSize(i, Number(event.target.value) || i.size) : i))}
                      onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
                      className="w-16 rounded-md border border-gray-300 px-2 py-1 text-sm"
                    />
                  </>
                )}
                {item.kind !== 'image' &&
                  (item.kind === 'text' ? TEXT_COLORS : HIGHLIGHT_COLORS).map((color) => (
                    <button
                      key={color}
                      aria-label={`Colour ${color}`}
                      aria-pressed={item.color === color}
                      onClick={() => changeItem((i) => (i.kind === 'image' ? i : { ...i, color }))}
                      className={`h-5 w-5 rounded-full border border-gray-300 ${item.color === color ? 'outline-2 outline-offset-1 outline-blue-500' : ''}`}
                      style={{ backgroundColor: color }}
                    />
                  ))}
                <button onClick={removeItem} className="flex items-center gap-1 rounded-lg px-2 py-1 text-sm text-red-700 hover:bg-red-50">
                  <Trash2 className={icon} /> Remove
                </button>
              </div>
            )}
          </>
        )}
        <div className="ml-auto flex items-center gap-1 text-sm text-gray-600">
          <button aria-label="Zoom out" disabled={zoom === ZOOMS[0]} onClick={() => changeZoom(-1)} className="rounded-lg p-1.5 hover:bg-gray-100 disabled:opacity-40">
            <ZoomOut className={icon} />
          </button>
          <span className="w-12 text-center">{zoom * 100}%</span>
          <button aria-label="Zoom in" disabled={zoom === ZOOMS.at(-1)} onClick={() => changeZoom(1)} className="rounded-lg p-1.5 hover:bg-gray-100 disabled:opacity-40">
            <ZoomIn className={icon} />
          </button>
        </div>
      </div>

      {!canEdit && <Banner>This PDF's own settings don't allow changes, so you can only view it.</Banner>}
      {canEdit && signed && <Banner>This PDF has a digital signature. Saving or downloading a changed copy makes that signature invalid.</Banner>}
      <AlsoNote />

      <div className="flex min-h-0 flex-1">
        <nav aria-label="Pages" className="w-32 shrink-0 space-y-3 overflow-y-auto border-r border-gray-200 bg-gray-50 px-5 py-3">
          {pages.map((size, i) => (
            <Thumbnail key={i} page={i} size={size} current={i === current} onChoose={() => useEditor.setState({ goTo: { page: i, onlyIfHidden: false } })} />
          ))}
        </nav>
        <div ref={scroller} onScroll={() => setCurrent(findCurrent())} className="flex-1 overflow-auto bg-gray-200 px-6 pb-40">
          {pages.map((size, i) => (
            <PageView key={i} page={i} size={size} zoom={zoom} tool={tool} onToolUsed={() => setTool('edit')} selected={selected} onSelect={setSelected} />
          ))}
        </div>
      </div>

      <input
        ref={picker}
        type="file"
        aria-label="Choose a picture"
        accept="image/png,image/jpeg"
        className="hidden"
        onChange={(event) => {
          const [chosen] = event.target.files!;
          event.target.value = '';
          if (chosen) void addPicture(chosen, 240);
        }}
      />
      {signing && <SignaturePad isOpen onClose={() => setSigning(false)} onSave={async (url) => addPicture(await (await fetch(url)).blob(), 160)} />}
    </div>
  );
}

const Banner = ({ children }: { children: ReactNode }) => (
  <p role="status" className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900">
    {children}
  </p>
);

const MOST_PLACES = 8;

/** Where the words that were just replaced can still be found. */
function AlsoNote() {
  const also = useEditor((s) => s.also);
  if (!also) return null;
  const nameOf = (place: Place) => {
    if (place.where === 'properties') return "in the document's properties";
    if (place.where === 'bookmarks') return 'in the bookmarks';
    return place.page === also.page ? 'elsewhere on this page' : null;
  };
  return (
    <div role="status" className="flex items-center gap-1 border-b border-blue-200 bg-blue-50 px-4 py-2 text-sm text-blue-900">
      The old text is also
      {also.places.slice(0, MOST_PLACES).map((place, i) => (
        <span key={i}>
          {i > 0 && '· '}
          {nameOf(place) ?? (
            <button
              onClick={() => useEditor.setState({ goTo: { page: (place as { page: number }).page, onlyIfHidden: false } })}
              className="font-medium text-blue-700 underline"
            >
              on page {(place as { page: number }).page + 1}
            </button>
          )}
        </span>
      ))}
      {also.places.length > MOST_PLACES && <span>· and {also.places.length - MOST_PLACES} more places</span>}
      <button aria-label="Close" onClick={() => useEditor.setState({ also: null })} className="ml-auto rounded p-1 hover:bg-blue-100">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

function PasswordPrompt({ again }: { again: boolean }) {
  const navigate = useNavigate();
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void useEditor.getState().unlock(String(new FormData(event.currentTarget).get('password')));
  };
  return (
    <Modal isOpen onClose={() => navigate('/')} title="This PDF needs a password">
      <form onSubmit={submit} className="space-y-4">
        <label className="block text-sm text-gray-700">
          Password
          <input name="password" type="password" autoFocus autoComplete="off" className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2" />
        </label>
        {again && (
          <p role="alert" className="text-sm text-red-700">
            That password is not right.
          </p>
        )}
        <p className="text-xs text-gray-500">The password is not stored. Saved versions keep the same password.</p>
        <div className="flex justify-end">
          <Button type="submit">Open</Button>
        </div>
      </form>
    </Modal>
  );
}

/** Asked when a line can only be changed by also changing how other things on the page look. */
function OtherChangesDialog() {
  const { change, before, after } = useEditor((s) => s.question)!;
  const [problem, setProblem] = useState('');
  const cancel = useCallback(() => useEditor.setState({ question: null }), []);
  const accept = async () => {
    const failure = await useEditor.getState().editLine(change, true);
    if (failure) setProblem(failure);
  };
  return (
    <Modal isOpen onClose={cancel} title="This also changes other parts of the page" size="wide">
      <p className="mb-3 text-sm text-gray-600">
        “{change.line.text}” could only be changed by drawing the page again, and something else on it now looks different. Compare the two before you decide.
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

/** Asks before unsaved changes are left behind. */
function LeaveGuard() {
  const unsaved = useEditor(isUnsaved);
  const blocker = useBlocker(({ currentLocation, nextLocation }) => isUnsaved(useEditor.getState()) && currentLocation.pathname !== nextLocation.pathname);
  useEffect(() => {
    if (!unsaved) return;
    const ask = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [unsaved]);

  if (blocker.state !== 'blocked') return null;
  return (
    <Modal isOpen onClose={blocker.reset} title="Leave without saving?">
      <p className="mb-4 text-sm text-gray-600">Your changes since the last save will be lost.</p>
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={blocker.reset}>
          Stay
        </Button>
        <Button variant="danger" onClick={blocker.proceed}>
          Leave without saving
        </Button>
      </div>
    </Modal>
  );
}
