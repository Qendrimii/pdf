/** Kept apart from the engine itself, so that showing it doesn't load the engine. */
export const NOT_ALLOWED = "This PDF's own settings don't allow changes.";

/** Says what went wrong in words that help. The engine's own words are notes for programmers. */
export function explain(error: unknown): string {
  const words = error instanceof Error ? error.message : String(error);
  if (/alloc|memory/i.test(words))
    return 'This is too big for the memory a browser tab can use. Try smaller files or fewer pages.';
  // Our own messages are whole sentences.
  return words.endsWith('.') ? words : "This tool can't handle this PDF. It may be damaged, or very unusual.";
}
