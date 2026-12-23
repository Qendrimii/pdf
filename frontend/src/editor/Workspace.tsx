import { useEffect, useRef, useState, type ReactNode } from 'react';
import toast from 'react-hot-toast';
import type { Pdf } from '../engine/client';
import type { AddedItem } from '../engine/types';
import type { LibraryDocument } from '../library/api';
import { messageOf } from '../utils/messageOf';
import { newId } from '../utils/newId';
import { readPicture } from '../utils/pictures';
import { AlsoNote } from './AlsoNote';
import { ItemControls } from './ItemControls';
import { PageView, Thumbnail, type Tool } from './PageView';
import { SignaturePad } from './SignaturePad';
import { isUnsaved, useEditor } from './store';
import { TitleBar } from './TitleBar';
import { Toolbar } from './Toolbar';
import { useShortcuts } from './useShortcuts';
import { fittingZoom, nextZoom } from './zoom';

const PICTURE_WIDTH = 240;
const SIGNATURE_WIDTH = 160;

/** The open document: what can be done with it above, its pages below. */
export function Workspace({ file, pdf }: { file: LibraryDocument; pdf: Pdf }) {
  const { pages, canEdit, signed } = pdf.info;
  const history = useEditor((s) => s.history);
  const goTo = useEditor((s) => s.goTo);
  const unsaved = useEditor(isUnsaved);
  const { changeItems } = useEditor.getState();
  const [tool, setTool] = useState<Tool>('edit');
  const [zoom, setZoom] = useState(() => fittingZoom(pages[0].width));
  const [selected, setSelected] = useState<string | null>(null);
  const [current, setCurrent] = useState(0);
  const [signing, setSigning] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const item = history.items.find((i) => i.id === selected);

  const pageElement = (page: number) => scroller.current!.querySelector(`[data-page="${page}"]`)!;
  /** The page in the middle of the screen. */
  const findCurrent = () => {
    const { top, height } = scroller.current!.getBoundingClientRect();
    const middle = top + height / 2;
    const found = pages.findIndex((_, i) => pageElement(i).getBoundingClientRect().bottom >= middle);
    return found < 0 ? pages.length - 1 : found;
  };

  useEffect(() => {
    if (!goTo) return;
    const view = scroller.current!.getBoundingClientRect();
    const target = scroller.current!.querySelector(`[data-page="${goTo.page}"]`)!;
    const { top, bottom } = target.getBoundingClientRect();
    if (!goTo.onlyIfHidden || bottom < view.top || top > view.bottom) target.scrollIntoView();
  }, [goTo]);

  /** The same place stays in view. */
  const changeZoom = (by: 1 | -1) => {
    const next = nextZoom(zoom, by);
    if (!next) return;
    const box = scroller.current!;
    const at = (box.scrollTop + box.clientHeight / 2) / box.scrollHeight;
    setZoom(next);
    requestAnimationFrame(() => (box.scrollTop = at * box.scrollHeight - box.clientHeight / 2));
  };

  const changeItem = (change: (item: AddedItem) => AddedItem) =>
    changeItems((items) => items.map((i) => (i.id === selected ? change(i) : i)));
  const removeItem = () => {
    changeItems((items) => items.filter((i) => i.id !== selected));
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
      const paper = pageElement(page).getBoundingClientRect();
      const middle = (view.top + view.height / 2 - paper.top) / zoom;
      const y = Math.min(Math.max(0, middle - height / 2), pageHeight - height);
      const added: AddedItem = { id: newId(), page, x: (pageWidth - width) / 2, y, width, height, kind: 'image', data };
      changeItems((items) => [...items, added]);
      setSelected(added.id);
      setTool('edit');
    } catch (error) {
      toast.error(messageOf(error));
    }
  };

  useShortcuts({
    enabled: !signing,
    onRemove: item && removeItem,
    onEscape: () => {
      setSelected(null);
      setTool('edit');
    },
  });

  return (
    <div className="flex h-[calc(100vh-4rem)] flex-col">
      <TitleBar file={file} />
      <Toolbar
        canEdit={canEdit}
        tool={tool}
        onTool={setTool}
        onPicture={() => picker.current!.click()}
        onSignature={() => setSigning(true)}
        zoom={zoom}
        onZoom={changeZoom}
      >
        {item && <ItemControls item={item} onChange={changeItem} onRemove={removeItem} />}
      </Toolbar>

      {!canEdit && <Banner>This PDF's own settings don't allow changes, so you can only view it.</Banner>}
      {canEdit && signed && (
        <Banner>
          This PDF has a digital signature. Saving or downloading a changed copy makes that signature invalid.
        </Banner>
      )}
      {canEdit && !history.past.length && !unsaved && file.latest.number === 1 && (
        <p className="border-b border-gray-200 bg-brand-50 px-4 py-2 text-sm">
          Click a line to change it, then press Enter.
        </p>
      )}
      <AlsoNote />

      <div className="flex min-h-0 flex-1">
        <nav
          aria-label="Pages"
          className="hidden w-32 shrink-0 space-y-3 overflow-y-auto border-r border-gray-200 bg-gray-50 px-5 py-3 md:block"
        >
          {pages.map((size, i) => (
            <Thumbnail
              key={i}
              page={i}
              size={size}
              current={i === current}
              onChoose={() => useEditor.setState({ goTo: { page: i, onlyIfHidden: false } })}
            />
          ))}
        </nav>
        <div
          ref={scroller}
          onScroll={() => setCurrent(findCurrent())}
          className="flex-1 overflow-auto bg-gray-200 px-2 pb-40 sm:px-6"
        >
          {pages.map((size, i) => (
            <PageView
              key={i}
              page={i}
              size={size}
              zoom={zoom}
              tool={tool}
              onToolUsed={() => setTool('edit')}
              selected={selected}
              onSelect={setSelected}
            />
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
          if (chosen) void addPicture(chosen, PICTURE_WIDTH);
        }}
      />
      {signing && (
        <SignaturePad
          onClose={() => setSigning(false)}
          onSave={(signature) => void addPicture(signature, SIGNATURE_WIDTH)}
        />
      )}
    </div>
  );
}

const Banner = ({ children }: { children: ReactNode }) => (
  <p role="status" className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900">
    {children}
  </p>
);
