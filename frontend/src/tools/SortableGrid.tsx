import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  rectSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { ReactNode } from 'react';

export const GRID =
  'grid grid-cols-[repeat(auto-fill,9.5rem)] justify-evenly gap-x-4 gap-y-8 sm:justify-start sm:gap-x-8';

interface Props<T> {
  items: T[];
  /** While the cards are being used, nothing about them can change. */
  locked: boolean;
  onOrder: (items: T[]) => void;
  nameOf: (item: T) => string;
  /** What is dragged. */
  picture: (item: T) => ReactNode;
  /** What stays below it: names and buttons. */
  below: (item: T) => ReactNode;
}

/** Cards that can be put in another order by mouse, touch or keyboard. */
export function SortableGrid<T extends { id: string }>({ items, locked, onOrder, nameOf, picture, below }: Props<T>) {
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }), // A quick swipe still scrolls.
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    const at = (id: unknown) => items.findIndex((item) => item.id === id);
    if (over && active.id !== over.id) onOrder(arrayMove(items, at(active.id), at(over.id)));
  };
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={items} strategy={rectSortingStrategy}>
        <ul className={GRID} inert={locked}>
          {items.map((item) => (
            <Card key={item.id} id={item.id} name={nameOf(item)} picture={picture(item)} below={below(item)} />
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  );
}

function Card({ id, name, picture, below }: { id: string; name: string; picture: ReactNode; below: ReactNode }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`flex w-38 flex-col items-center gap-2 ${isDragging ? 'z-10' : ''}`}
    >
      <button
        {...attributes}
        {...listeners}
        aria-label={`Move ${name}`}
        className="cursor-grab select-none active:cursor-grabbing"
      >
        {picture}
      </button>
      {below}
    </li>
  );
}
