import { useEffect, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { PasswordDialog } from '../components/PasswordDialog';
import { useLeaveQuestion } from '../components/useLeaveQuestion';
import { IS_PUBLIC } from '../mode';
import { OtherChangesDialog } from './OtherChangesDialog';
import { isUnsaved, useEditor } from './store';
import { Workspace } from './Workspace';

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
        <Link to="/" className="text-brand-600 hover:underline">
          {IS_PUBLIC ? 'Choose a PDF' : 'Back to the library'}
        </Link>
      </Message>
    );
  }
  if (passwordNeeded) return <PasswordPrompt again={passwordNeeded === 'again'} />;
  if (!file || !pdf) return <Message>Opening…</Message>;
  return (
    <>
      <LeaveGuard />
      <Workspace file={file} pdf={pdf} />
      {question && <OtherChangesDialog {...question} />}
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

function PasswordPrompt({ again }: { again: boolean }) {
  const navigate = useNavigate();
  return (
    <PasswordDialog
      title="This PDF needs a password"
      again={again}
      note={
        IS_PUBLIC
          ? 'The password is only used on this device. The file you download keeps the same password.'
          : 'The password is not stored. Saved versions keep the same password.'
      }
      onPassword={(password) => void useEditor.getState().unlock(password)}
      onClose={() => navigate('/')}
    />
  );
}

const LEAVE_WORDS = IS_PUBLIC
  ? {
      title: 'Leave without downloading?',
      text: 'This PDF is not downloaded yet, and your work on it will be lost.',
      leave: 'Leave without downloading',
    }
  : {
      title: 'Leave without saving?',
      text: 'Your changes since the last save will be lost.',
      leave: 'Leave without saving',
    };

/** Asks before unsaved changes are left behind, or a file that a tool made and nobody has downloaded. The library keeps such a file. */
function LeaveGuard() {
  const { state } = useLocation();
  const justMade = IS_PUBLIC && !!(state as { unsaved?: boolean } | null)?.unsaved;
  const atRisk = (editor = useEditor.getState()) => isUnsaved(editor) || (justMade && !editor.downloaded);
  useEditor(atRisk);
  return useLeaveQuestion(atRisk, LEAVE_WORDS).question;
}
