export const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3];
const BIGGEST_AT_FIRST = 1.25;
const MARGIN = 20;

/** On a small screen the page is as wide as the screen. */
export const fittingZoom = (width: number) => Math.min(BIGGEST_AT_FIRST, (window.innerWidth - MARGIN) / width);

export const nextZoom = (zoom: number, by: 1 | -1) =>
  by > 0 ? ZOOMS.find((z) => z > zoom) : ZOOMS.filter((z) => z < zoom).at(-1);
