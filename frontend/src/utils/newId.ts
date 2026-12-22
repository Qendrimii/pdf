let last = 0;

/** A name for something that only lives as long as this tab. The browser's own random ids need https. */
export const newId = () => `new-${++last}`;
