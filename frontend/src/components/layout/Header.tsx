import { Link, useLocation } from 'react-router-dom';

export function Header() {
  const { pathname } = useLocation();
  return (
    <header className="sticky top-0 z-40 border-b border-brand-100 bg-white">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link to="/" className="flex items-center gap-2.5 text-xl font-bold tracking-tight">
          {/* A sheet on the mat, with one line marked. */}
          <svg viewBox="0 0 32 32" className="h-8 w-8" aria-hidden>
            <rect width="32" height="32" rx="5" className="fill-brand-600" />
            <path d="M9 5h14v22H9z" fill="#fff" />
            <path d="M12 10h8M12 21h8" className="stroke-brand-200" strokeWidth="2" />
            <path d="M12 14h8v3.5h-8z" className="fill-marker" />
          </svg>
          Kendrix PDF
        </Link>
        {pathname !== '/' && (
          <Link to="/" className="text-brand-600 underline underline-offset-4 hover:text-brand-900">
            All tools
          </Link>
        )}
      </div>
    </header>
  );
}
