import { useEffect, useRef } from 'react';
import { IS_PUBLIC } from '../mode';
import { isSave, withCtrl } from './keys';
import { useEditor } from './store';

interface Options {
  enabled: boolean;
  /** Missing when nothing is selected. */
  onRemove?: () => void;
  onEscape: () => void;
}

/** The keys that work anywhere in the editor, except while typing. */
export function useShortcuts({ enabled, onRemove, onEscape }: Options) {
  const onKey = useRef<(event: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    onKey.current = (event) => {
      const typing = (event.target as HTMLElement).closest<HTMLElement>('input, textarea, select');
      if (typing && isSave(event))
        typing.blur(); // Which applies what was typed.
      else if (typing) return;
      const { question, undo, redo, save, download } = useEditor.getState();
      if (question || !enabled) return;

      const key = event.key.toLowerCase();
      if (key === 'escape') return onEscape();
      if (withCtrl(event) && key === 'z') void (event.shiftKey ? redo() : undo());
      else if (withCtrl(event) && key === 'y') void redo();
      else if (isSave(event)) void (IS_PUBLIC ? download() : save());
      else if (onRemove && (key === 'delete' || key === 'backspace')) onRemove();
      else return;
      event.preventDefault();
    };
  });
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onKey.current(event);
    window.addEventListener('keydown', listen);
    return () => window.removeEventListener('keydown', listen);
  }, []);
}
