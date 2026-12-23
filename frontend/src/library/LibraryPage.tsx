import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useDropzone } from 'react-dropzone';
import toast from 'react-hot-toast';
import { Link, useNavigate } from 'react-router-dom';
import { FileText, FolderOpen } from 'lucide-react';
import { Button } from '../components/Button';
import { Modal } from '../components/Modal';
import { PDFS } from '../tools/accept';
import { refuse } from '../tools/refuse';
import { ToolList } from '../tools/ToolList';
import { messageOf } from '../utils/messageOf';
import { fileUrl, library, type LibraryDocument, type Version } from './api';
import { addForEditing } from './files';
import { fileSize, pages, when } from './format';
import { Menu } from './Menu';

type Dialog = { kind: 'rename' | 'versions' | 'delete'; document: LibraryDocument };

export function LibraryPage() {
  const navigate = useNavigate();
  const [documents, setDocuments] = useState<LibraryDocument[] | null>(null);
  const [problem, setProblem] = useState('');
  const [adding, setAdding] = useState('');
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const closeDialog = useCallback(() => setDialog(null), []);

  const load = async () => {
    try {
      setDocuments(await library.list());
      setProblem('');
    } catch (error) {
      setProblem(messageOf(error));
    }
  };
  useEffect(() => {
    library.list().then(setDocuments, (error: Error) => setProblem(error.message));
  }, []);

  const add = async (file: File) => {
    setAdding(file.name);
    try {
      navigate(await addForEditing(file));
    } catch (error) {
      toast.error(messageOf(error));
      setAdding('');
    }
  };

  const { getRootProps, getInputProps, isDragActive, open } = useDropzone({
    onDrop: ([file]) => file && void add(file),
    onDropRejected: refuse(PDFS),
    multiple: false,
    noClick: true,
    noKeyboard: true,
    disabled: adding !== '',
  });

  /** Runs an action from a dialog, then shows the list as it now is. */
  const change = async (action: () => Promise<unknown>) => {
    try {
      await action();
      closeDialog();
      await load();
    } catch (error) {
      toast.error(messageOf(error));
    }
  };

  return (
    <div {...getRootProps()} className="min-h-[calc(100vh-4rem)]">
      <input {...getInputProps()} />
      <div className="mx-auto max-w-4xl px-4 py-8">
        <div className="mb-6 flex items-center justify-between">
          <h1 className="text-2xl font-bold text-gray-900">Library</h1>
          <Button onClick={open} isLoading={adding !== ''} leftIcon={<FolderOpen className="h-4 w-4" />}>
            {adding ? 'Adding…' : 'Open a PDF'}
          </Button>
        </div>

        {problem && (
          <div
            role="alert"
            className="mb-6 flex items-center justify-between gap-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800"
          >
            {problem}
            <Button size="sm" variant="outline" onClick={load}>
              Try again
            </Button>
          </div>
        )}

        {documents && documents.length > 0 && (
          <ul className="divide-y divide-gray-100 rounded-lg border border-gray-200 bg-white">
            {documents.map((document) => (
              <li
                key={document.id}
                className="flex items-center gap-4 px-4 py-3 text-sm text-gray-500 hover:bg-gray-50"
              >
                <FileText className="h-5 w-5 shrink-0 text-brand-600" />
                <Link
                  to={`/documents/${document.id}`}
                  className="min-w-0 flex-1 truncate font-medium text-gray-900 hover:text-brand-600"
                >
                  {document.name}
                </Link>
                <span className="w-20 text-right">{pages(document.latest.pageCount)}</span>
                <span className="w-10 text-right">v{document.latest.number}</span>
                <span className="w-32 text-right">{when(document.updatedAt)}</span>
                <Menu
                  items={[
                    { label: 'Rename', onChoose: () => setDialog({ kind: 'rename', document }) },
                    { label: 'Versions', onChoose: () => setDialog({ kind: 'versions', document }) },
                    {
                      label: 'Download',
                      href: fileUrl(document.id, document.latest.number),
                      download: `${document.name}.pdf`,
                    },
                    { label: 'Delete', onChoose: () => setDialog({ kind: 'delete', document }) },
                  ]}
                />
              </li>
            ))}
          </ul>
        )}

        <p
          className={`mt-6 rounded-lg border-2 border-dashed p-10 text-center text-gray-500 ${isDragActive ? 'border-brand-500 bg-brand-50' : 'border-gray-300'}`}
        >
          Drop a PDF anywhere on this page
        </p>

        <h2 className="mt-12 mb-2 text-xl font-bold tracking-tight">Tools</h2>
        <ToolList />
      </div>

      {dialog?.kind === 'rename' && (
        <RenameDialog
          name={dialog.document.name}
          onClose={closeDialog}
          onRename={(name) => change(() => library.rename(dialog.document.id, name))}
        />
      )}
      {dialog?.kind === 'versions' && <VersionsDialog document={dialog.document} onClose={closeDialog} />}
      {dialog?.kind === 'delete' && (
        <Modal onClose={closeDialog} title="Delete this document?">
          <p className="mb-4 text-sm text-gray-600">
            “{dialog.document.name}” and every version of it will be deleted, including the original. This can't be
            undone.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={closeDialog}>
              Cancel
            </Button>
            <Button variant="danger" onClick={() => change(() => library.remove(dialog.document.id))}>
              Delete
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function RenameDialog({
  name,
  onClose,
  onRename,
}: {
  name: string;
  onClose: () => void;
  onRename: (name: string) => void;
}) {
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const wanted = String(new FormData(event.currentTarget).get('name')).trim();
    if (wanted) onRename(wanted);
  };
  return (
    <Modal onClose={onClose} title="Rename">
      <form onSubmit={submit} className="space-y-4">
        <label className="block text-sm text-gray-700">
          Name
          <input
            name="name"
            defaultValue={name}
            maxLength={255}
            autoFocus
            onFocus={(event) => event.target.select()}
            className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
          />
        </label>
        <div className="flex justify-end">
          <Button type="submit">Rename</Button>
        </div>
      </form>
    </Modal>
  );
}

function VersionsDialog({ document, onClose }: { document: LibraryDocument; onClose: () => void }) {
  const [versions, setVersions] = useState<Version[] | null>(null);
  const [problem, setProblem] = useState('');
  useEffect(() => {
    library.versions(document.id).then(setVersions, (error: Error) => setProblem(error.message));
  }, [document.id]);

  return (
    <Modal onClose={onClose} title={`Versions of ${document.name}`}>
      {problem && <p className="text-sm text-red-700">{problem}</p>}
      <table className="w-full text-left text-sm text-gray-600">
        <tbody>
          {versions?.map((version) => (
            <tr key={version.number} className="border-b border-gray-100 last:border-0">
              <td className="py-2 font-medium text-gray-900">
                {version.number === 1 ? 'Original' : `Version ${version.number}`}
              </td>
              <td>{when(version.createdAt)}</td>
              <td>{fileSize(version.size)}</td>
              <td className="text-right">
                <a
                  href={fileUrl(document.id, version.number)}
                  download={`${document.name} (version ${version.number}).pdf`}
                  aria-label={`Download version ${version.number}`}
                  className="text-brand-600 hover:underline"
                >
                  Download
                </a>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Modal>
  );
}
