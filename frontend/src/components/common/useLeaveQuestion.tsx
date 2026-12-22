import { useEffect, useState, type ReactNode } from 'react';
import { useBlocker } from 'react-router-dom';
import { Button } from './Button';
import { Modal } from './Modal';

/** Give this with an address that takes the work along, so that nothing has to be asked. */
export const CARRIED = { carried: true };

interface Words {
  title: string;
  text: string;
  leave: string;
}

/** Asks before work is lost: on the way to another page, when the tab closes, and before anything given to `ask`. */
export function useLeaveQuestion(atRisk: () => boolean, { title, text, leave }: Words): { ask: (go: () => void) => void; question: ReactNode } {
  const [waiting, setWaiting] = useState<(() => void) | null>(null);
  const blocker = useBlocker(
    ({ currentLocation, nextLocation, historyAction }) => {
      // Going back to a page that was once given something takes nothing along now.
      const carried = historyAction === 'PUSH' && (nextLocation.state as typeof CARRIED | null)?.carried;
      return atRisk() && currentLocation.pathname !== nextLocation.pathname && !carried;
    },
  );
  const risky = atRisk();
  useEffect(() => {
    if (!risky) return;
    const hold = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', hold);
    return () => window.removeEventListener('beforeunload', hold);
  }, [risky]);

  const stay = () => {
    setWaiting(null);
    blocker.reset?.();
  };
  const go = () => {
    setWaiting(null);
    waiting?.();
    blocker.proceed?.();
  };
  return {
    ask: (then) => (atRisk() ? setWaiting(() => then) : then()),
    question: (waiting || blocker.state === 'blocked') && (
      <Modal isOpen onClose={stay} title={title}>
        <p className="mb-4 text-sm text-gray-600">{text}</p>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={stay}>
            Stay
          </Button>
          <Button variant="danger" onClick={go}>
            {leave}
          </Button>
        </div>
      </Modal>
    ),
  };
}
