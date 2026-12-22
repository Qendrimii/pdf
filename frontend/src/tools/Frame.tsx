import type { ReactNode } from 'react';
import type { Tool } from './list';

/** A tool's page: its name and what it does, with the work below on the mat. */
export function Frame({ tool, children }: { tool: Tool; children: ReactNode }) {
  return (
    <div className="mat min-h-[calc(100dvh-4rem)]">
      <title>{`${tool.name} – Kendrix PDF`}</title>
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">{tool.name}</h1>
        <p className="mt-2 text-lg text-brand-100">{tool.does}</p>
        <div className="mt-8">{children}</div>
      </div>
    </div>
  );
}

/** Something to know before going on. */
export const Note = ({ children }: { children: ReactNode }) => (
  <p role="status" className="paper mb-8 max-w-xl px-4 py-3">
    {children}
  </p>
);

/** The settings and the button, always in reach at the bottom of the screen. */
export const Bar = ({ progress, children }: { progress?: string; children: ReactNode }) => (
  <div className="paper sticky bottom-4 z-10 mx-auto mt-10 flex w-fit max-w-full flex-wrap items-center justify-center gap-x-6 gap-y-3 px-5 py-4">
    {progress ? (
      <p role="status" className="px-6 py-2 text-lg tabular-nums">
        {progress}
      </p>
    ) : (
      children
    )}
  </div>
);
