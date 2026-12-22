import type { NavigateFunction } from 'react-router-dom';

export interface Handoff {
  files: File[];
  password?: string;
}

// The address remembers only a number, so files never end up in the browser's history.
let last: { id: number; handoff: Handoff } | null = null;

/** Opens a tool with files that were already chosen or just made. */
export function sendTo(navigate: NavigateFunction, path: string, handoff: Handoff) {
  last = { id: (last?.id ?? 0) + 1, handoff };
  navigate(path, { state: { handoff: last.id } });
}

export const received = (state: { handoff?: number } | null): Handoff | null => (last && state?.handoff === last.id ? last.handoff : null);
