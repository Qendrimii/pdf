import { RotateCw, Trash2, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../components/Button';
import { Bar, Note } from './Frame';
import { TOOLS } from './list';
import { PagePicture } from './PagePicture';
import { attached } from './notes';
import { resultOf } from './result';
import { SinglePdf, type Work } from './SinglePdf';
import { SortableGrid } from './SortableGrid';

export const ArrangePage = () => <SinglePdf tool={TOOLS.arrange}>{(work) => <Arrange {...work} />}</SinglePdf>;

interface Card {
  id: string;
  page: number;
  turn: number;
  removed: boolean;
}

const small = 'rounded-md p-2 text-white hover:bg-white/15';

function Arrange({ file: { name, password, pdf }, busy, make, touch }: Work) {
  const [cards, setCards] = useState<Card[]>(() =>
    pdf.info.pages.map((_, page) => ({ id: `page ${page + 1}`, page, turn: 0, removed: false })),
  );
  const kept = cards.filter((card) => !card.removed);
  const update = (to: Card[]) => {
    setCards(to);
    touch();
  };
  const change = (id: string, to: Partial<Card>) =>
    update(cards.map((card) => (card.id === id ? { ...card, ...to } : card)));
  const save = () =>
    make(async () =>
      resultOf(`${name} (arranged).pdf`, await pdf.arrange(kept.map(({ page, turn }) => ({ page, turn }))), {
        password,
      }),
    );

  return (
    <>
      {pdf.info.attached && kept.length < cards.length && <Note>{attached()}</Note>}
      <p className="mb-6 text-brand-100">Drag a page to move it.</p>
      <SortableGrid
        items={cards}
        locked={busy}
        onOrder={update}
        nameOf={(card) => card.id}
        picture={(card) => (
          <span className={card.removed ? 'block opacity-30' : 'block'}>
            <PagePicture pdf={pdf} page={card.page} turn={card.turn} />
          </span>
        )}
        below={(card) => (
          <div className="flex items-center gap-1 text-white">
            <span className={`mr-1 ${card.removed ? 'line-through' : ''}`}>{card.page + 1}</span>
            {card.removed ? (
              <button
                aria-label={`Put back ${card.id}`}
                title="Put back"
                onClick={() => change(card.id, { removed: false })}
                className={small}
              >
                <Undo2 className="h-5 w-5" />
              </button>
            ) : (
              <>
                <button
                  aria-label={`Turn ${card.id}`}
                  title="Turn"
                  onClick={() => change(card.id, { turn: card.turn + 90 })}
                  className={small}
                >
                  <RotateCw className="h-5 w-5" />
                </button>
                <button
                  aria-label={`Remove ${card.id}`}
                  title="Remove"
                  onClick={() => change(card.id, { removed: true })}
                  className={small}
                >
                  <Trash2 className="h-5 w-5" />
                </button>
              </>
            )}
          </div>
        )}
      />
      <Bar>
        <Button
          variant="ghost"
          disabled={busy}
          onClick={() => update(cards.map((card) => ({ ...card, turn: card.turn + 90 })))}
          leftIcon={<RotateCw className="h-4 w-4" />}
        >
          Turn all
        </Button>
        <Button size="lg" onClick={save} isLoading={busy} disabled={!kept.length}>
          Make the new PDF
        </Button>
      </Bar>
    </>
  );
}
