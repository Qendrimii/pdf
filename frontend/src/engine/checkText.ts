// Reads a page again after an edit. The look of a page can't show everything: letters lost right
// behind the changed line, or new ones hidden by the edge of a table cell.
import type { LineWithGlyphs } from './lines';

export interface Letter {
  text: string;
  x: number;
  y: number;
  visible: boolean;
}

export interface TextCheck {
  /** Every letter outside the changed line is still where it was. */
  othersKept: boolean;
  /** What the changed line says now: all that was asked for, only part of it that can be seen, or something else. */
  reads: 'whole' | 'cut' | 'wrong';
}

const split = (text: string) => [...text.normalize('NFKC').replace(/\s/g, '')];
const NEAR = 0.5;

export function lettersOf(lines: LineWithGlyphs[]): Letter[] {
  return lines.flatMap((line) =>
    line.chars.flatMap(({ text, origin: [x, y], visible }) =>
      split(text).map((letter) => ({ text: letter, x, y, visible })),
    ),
  );
}

export function checkText(others: Letter[], after: Letter[], wanted: string): TextCheck {
  // Kept by the whole point they are nearest to: a page can have thousands of the same letter.
  const places = new Map<string, Letter[]>();
  const placeOf = (text: string, x: number, y: number) => `${text} ${Math.round(x)} ${Math.round(y)}`;
  for (const letter of after) {
    const place = placeOf(letter.text, letter.x, letter.y);
    const list = places.get(place);
    if (list) list.push(letter);
    else places.set(place, [letter]);
  }
  const known = new Set<Letter>();
  const find = ({ x, y }: Letter, where: string[]): Letter | null => {
    let nearest: Letter | null = null;
    let distance = NEAR;
    for (const letter of where.flatMap((place) => places.get(place) ?? [])) {
      const d = Math.hypot(letter.x - x, letter.y - y);
      if (d < distance && !known.has(letter)) [nearest, distance] = [letter, d];
    }
    return nearest;
  };
  let othersKept = true;
  for (const letter of others) {
    const { text, x, y } = letter;
    const around = () => [-1, 0, 1].flatMap((dx) => [-1, 0, 1].map((dy) => placeOf(text, x + dx, y + dy)));
    const found = find(letter, [placeOf(text, x, y)]) ?? find(letter, around());
    if (found) known.add(found);
    else othersKept = false;
  }

  const line = after.filter((letter) => !known.has(letter));
  const asked = split(wanted);
  if (line.length === asked.length && line.every((l, i) => l.text === asked[i])) {
    return { othersKept, reads: line.every((l) => l.visible) ? 'whole' : 'cut' };
  }
  // Letters outside the page are not read at all, so some may be missing.
  let next = 0;
  for (const letter of asked) if (line[next]?.text === letter) next++;
  return { othersKept, reads: next === line.length ? 'cut' : 'wrong' };
}
