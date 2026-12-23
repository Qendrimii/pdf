import { X } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';

const WIDTHS = { small: 'max-w-md', medium: 'max-w-lg', wide: 'max-w-6xl' };

interface Props {
  title: string;
  size?: keyof typeof WIDTHS;
  onClose: () => void;
  children: ReactNode;
}

export function Modal({ title, size = 'small', onClose, children }: Props) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  // The page behind it doesn't scroll along.
  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => void (document.body.style.overflow = '');
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-brand-900/60" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`m-4 max-h-[90vh] w-full overflow-auto rounded-lg bg-white ${WIDTHS[size]}`}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-gray-200 p-4">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button aria-label="Close" onClick={onClose} className="rounded-lg p-1 hover:bg-gray-100">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="p-4">{children}</div>
      </div>
    </div>
  );
}
