import { ArrowLeft, Download, Redo2, Save, Undo2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '../components/Button';
import type { LibraryDocument } from '../library/api';
import { IS_PUBLIC } from '../mode';
import { isUnsaved, useEditor } from './store';

const icon = 'h-4 w-4';

export function TitleBar({ file }: { file: LibraryDocument }) {
  const { past, future } = useEditor((s) => s.history);
  const working = useEditor((s) => s.working !== null);
  const unsaved = useEditor(isUnsaved);
  const { undo, redo, save, download } = useEditor.getState();
  return (
    <div className="flex items-center gap-x-2 border-b border-gray-200 bg-white px-2 py-2 sm:px-4">
      {!IS_PUBLIC && (
        <Link to="/" className="flex items-center gap-1 text-sm text-gray-600 hover:text-gray-900">
          <ArrowLeft className={icon} /> Library
        </Link>
      )}
      <h1 className="min-w-0 flex-1 truncate px-2 font-medium">
        {file.name}{' '}
        {!IS_PUBLIC && <span className="text-sm font-normal text-gray-500">version {file.latest.number}</span>}
      </h1>
      <Button size="sm" variant="ghost" disabled={!past.length} onClick={undo} leftIcon={<Undo2 className={icon} />}>
        <span className="max-sm:sr-only">Undo</span>
      </Button>
      <Button size="sm" variant="ghost" disabled={!future.length} onClick={redo} leftIcon={<Redo2 className={icon} />}>
        <span className="max-sm:sr-only">Redo</span>
      </Button>
      {!IS_PUBLIC && (
        <Button size="sm" disabled={!unsaved || working} onClick={save} leftIcon={<Save className={icon} />}>
          Save
        </Button>
      )}
      <Button
        size="sm"
        variant={IS_PUBLIC ? 'primary' : 'outline'}
        disabled={working}
        onClick={download}
        leftIcon={<Download className={icon} />}
      >
        Download
      </Button>
    </div>
  );
}
