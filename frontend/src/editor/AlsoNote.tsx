import { X } from 'lucide-react';
import type { Place } from '../engine/elsewhere';
import { useEditor } from './store';

const MOST_PLACES = 8;

/** Where the words that were just replaced can still be found. */
export function AlsoNote() {
  const also = useEditor((s) => s.also);
  if (!also) return null;
  const more = also.places.length - MOST_PLACES;
  return (
    <div
      role="status"
      className="flex items-center gap-1 border-b border-brand-200 bg-brand-50 px-4 py-2 text-sm text-brand-900"
    >
      The old text is also
      {also.places.slice(0, MOST_PLACES).map((place, i) => (
        <span key={i}>
          {i > 0 && '· '}
          <PlaceName place={place} currentPage={also.page} />
        </span>
      ))}
      {more > 0 && <span>· and {more} more places</span>}
      <button
        aria-label="Close"
        onClick={() => useEditor.setState({ also: null })}
        className="ml-auto rounded p-1 hover:bg-brand-100"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

function PlaceName({ place, currentPage }: { place: Place; currentPage: number }) {
  if (place.where === 'properties') return "in the document's properties";
  if (place.where === 'bookmarks') return 'in the bookmarks';
  const { page } = place;
  if (page === currentPage) return 'elsewhere on this page';
  return (
    <button
      onClick={() => useEditor.setState({ goTo: { page, onlyIfHidden: false } })}
      className="font-medium text-brand-700 underline"
    >
      on page {page + 1}
    </button>
  );
}
