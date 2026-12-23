// What the screens and the worker say to each other.
export const REMOTE = [
  'render',
  'read',
  'preview',
  'edit',
  'elsewhere',
  'whatIsAt',
  'lettersNotIn',
  'undoSteps',
  'undo',
  'redo',
  'export',
  'arrange',
  'shrink',
  'withPassword',
  'withoutPassword',
  'pictureOf',
] as const;
export type Remote = (typeof REMOTE)[number];

export interface Request {
  id: number;
  method: Remote | 'open' | 'combine';
  args: unknown[];
}
export type Reply = { id: number; value: unknown } | { id: number; error: string };

/** The id of the worker's first message, sent when it can take requests. */
export const READY = 0;
