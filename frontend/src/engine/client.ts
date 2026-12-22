// Opens a PDF in its own worker and offers the same calls as PdfSession, as promises.
import { READY, REMOTE, type Remote, type Reply, type Request } from './protocol';
import type { PdfInfo, PdfSession } from './session';

export type Pdf = {
  [K in Remote]: (...args: Parameters<PdfSession[K]>) => Promise<ReturnType<PdfSession[K]>>;
} & { info: PdfInfo; close(): void };

export type Opened = { status: 'open'; pdf: Pdf } | { status: 'password'; wrong: boolean } | { status: 'invalid' };

export async function openPdf(bytes: Uint8Array, password?: string): Promise<Opened> {
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  const waiting = new Map<number, { resolve: (value: unknown) => void; reject: (error: Error) => void }>();
  let lastId = READY;
  let stopped: Error | null = null;

  const stop = (reason: string) => {
    stopped = new Error(reason);
    worker.terminate();
    for (const { reject } of waiting.values()) reject(stopped);
    waiting.clear();
  };
  worker.onmessage = ({ data }: MessageEvent<Reply>) => {
    const call = waiting.get(data.id);
    waiting.delete(data.id);
    if ('error' in data) call?.reject(new Error(data.error));
    else call?.resolve(data.value);
  };
  worker.onerror = (event) => stop(`The PDF engine stopped working. ${event.message ?? ''}`.trim());

  const call = (method: Request['method'], args: unknown[]) =>
    new Promise<unknown>((resolve, reject) => {
      if (stopped) return reject(stopped);
      const id = ++lastId;
      waiting.set(id, { resolve, reject });
      worker.postMessage({ id, method, args } satisfies Request);
    });

  // MuPDF loads while the worker starts, and a message sent before it is ready would be lost.
  await new Promise((resolve, reject) => waiting.set(READY, { resolve, reject }));
  const result = (await call('open', [bytes, password])) as { status: 'open'; info: PdfInfo } | Exclude<Opened, { status: 'open' }>;
  if (result.status !== 'open') {
    stop('This PDF was not opened.');
    return result;
  }
  const calls = Object.fromEntries(REMOTE.map((method) => [method, (...args: unknown[]) => call(method, args)]));
  return { status: 'open', pdf: { ...calls, info: result.info, close: () => stop('This PDF was closed.') } as Pdf };
}
