import { Trash2 } from 'lucide-react';
import type { AddedItem, StandardFont } from '../engine/types';
import { FONT_NAMES, measureText, withSize, type AddedText } from './look';
import { canWrite } from './store';

const COLORS = {
  text: ['#000000', '#1d4ed8', '#dc2626', '#15803d'],
  highlight: ['#ffee00', '#a7f3a0', '#a5d8ff', '#ffc2dd'],
};

interface Props {
  item: AddedItem;
  onChange: (change: (item: AddedItem) => AddedItem) => void;
  onRemove: () => void;
}

/** The settings of the selected text, picture or highlight. */
export function ItemControls({ item, onChange, onRemove }: Props) {
  return (
    <div role="group" aria-label="Selected item" className="ml-2 flex items-center gap-2 border-l border-gray-200 pl-3">
      {item.kind === 'text' && (
        <TextControls item={item} onChange={(change) => onChange((i) => (i.kind === 'text' ? change(i) : i))} />
      )}
      {item.kind !== 'image' &&
        COLORS[item.kind].map((color) => (
          <button
            key={color}
            aria-label={`Colour ${color}`}
            aria-pressed={item.color === color}
            onClick={() => onChange((i) => (i.kind === 'image' ? i : { ...i, color }))}
            className={`h-5 w-5 rounded-full border border-gray-300 ${item.color === color ? 'outline-2 outline-offset-1 outline-brand-500' : ''}`}
            style={{ backgroundColor: color }}
          />
        ))}
      <button
        onClick={onRemove}
        className="flex items-center gap-1 rounded-lg px-2 py-1 text-sm text-red-700 hover:bg-red-50"
      >
        <Trash2 className="h-4 w-4" /> Remove
      </button>
    </div>
  );
}

function TextControls({
  item,
  onChange,
}: {
  item: AddedText;
  onChange: (change: (item: AddedText) => AddedText) => void;
}) {
  const changeFont = async (font: StandardFont) => {
    if (await canWrite(font, item.text)) onChange((i) => ({ ...i, font, ...measureText(i.text, i.size, font) }));
  };
  return (
    <>
      <select
        aria-label="Font"
        value={item.font}
        onChange={(event) => void changeFont(event.target.value as StandardFont)}
        className="rounded-md border border-gray-300 px-2 py-1 text-sm"
      >
        {Object.entries(FONT_NAMES).map(([font, name]) => (
          <option key={font} value={font}>
            {name}
          </option>
        ))}
      </select>
      <input
        key={`${item.id} ${item.size}`}
        aria-label="Text size"
        type="number"
        min={4}
        max={200}
        defaultValue={item.size}
        onBlur={(event) => onChange((i) => withSize(i, Number(event.target.value) || i.size))}
        onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
        className="w-16 rounded-md border border-gray-300 px-2 py-1 text-sm"
      />
    </>
  );
}
