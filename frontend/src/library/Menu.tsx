import { useEffect, useRef, useState } from 'react';
import { MoreHorizontal } from 'lucide-react';

type Item = { label: string } & ({ onChoose: () => void } | { href: string; download: string });

const style = 'block w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-50';

export function Menu({ items }: { items: Item[] }) {
  const [isOpen, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent ? event.key === 'Escape' : !box.current?.contains(event.target as Node))
        setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
    };
  }, [isOpen]);

  return (
    <div ref={box} className="relative">
      <button
        aria-label="More"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        onClick={() => setOpen(!isOpen)}
        className="rounded-lg p-1 hover:bg-gray-200"
      >
        <MoreHorizontal className="h-5 w-5" />
      </button>
      {isOpen && (
        <div
          role="menu"
          onClick={() => setOpen(false)}
          className="absolute right-0 z-10 mt-1 w-36 rounded-lg border border-gray-200 bg-white py-1 shadow-lg"
        >
          {items.map((item) =>
            'href' in item ? (
              <a key={item.label} role="menuitem" href={item.href} download={item.download} className={style}>
                {item.label}
              </a>
            ) : (
              <button key={item.label} role="menuitem" onClick={item.onChoose} className={style}>
                {item.label}
              </button>
            ),
          )}
        </div>
      )}
    </div>
  );
}
