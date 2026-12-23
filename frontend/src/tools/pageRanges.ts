/** Reads "1-3, 7" or "8-" as page indexes, in order. Null if it can't be understood or a page doesn't exist. */
export function pagesIn(typed: string, count: number): number[] | null {
  const pages = new Set<number>();
  for (const part of typed
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean)) {
    const match = /^(\d+)(?:\s*([-–])\s*(\d*))?$/.exec(part);
    if (!match) return null;
    const first = Number(match[1]);
    const last = match[2] ? Number(match[3] || count) : first;
    const [from, to] = [Math.min(first, last), Math.max(first, last)];
    if (from < 1 || to > count) return null;
    for (let page = from; page <= to; page++) pages.add(page - 1);
  }
  return [...pages].sort((a, b) => a - b);
}

export function rangesOf(pages: number[]): string {
  const ranges: [number, number][] = [];
  for (const page of [...pages].sort((a, b) => a - b)) {
    const last = ranges.at(-1);
    if (last && page === last[1] + 1) last[1] = page;
    else ranges.push([page, page]);
  }
  return ranges.map(([from, to]) => (from === to ? `${from + 1}` : `${from + 1}-${to + 1}`)).join(', ');
}
