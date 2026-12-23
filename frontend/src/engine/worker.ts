// Runs one open PDF off the main thread, so the screen never freezes while MuPDF works.
import { explain } from './messages';
import { PdfSession } from './session';
import { READY, type Reply, type Request } from './protocol';
import { combine } from './combine';

const scope = self as unknown as {
  onmessage: (event: MessageEvent<Request>) => void;
  postMessage(reply: Reply, transfer: Transferable[]): void;
};

let session: PdfSession | null = null;

scope.onmessage = ({ data: { id, method, args } }) => {
  try {
    let value: unknown;
    if (method === 'open') {
      const result = PdfSession.open(...(args as Parameters<typeof PdfSession.open>));
      if (result.status === 'open') session = result.session;
      value = result.status === 'open' ? { status: 'open', info: result.session.info() } : result;
    } else if (method === 'combine') {
      value = combine(...(args as Parameters<typeof combine>));
    } else {
      if (!session) throw new Error('No PDF is open.');
      value = (session[method] as (...args: unknown[]) => unknown)(...args);
    }
    scope.postMessage({ id, value }, buffersIn(value));
  } catch (error) {
    console.error(error);
    scope.postMessage({ id, error: explain(error) }, []);
  }
};

scope.postMessage({ id: READY, value: null }, []);

/** Pictures and files are handed over instead of copied. */
function buffersIn(value: unknown): Transferable[] {
  if (value instanceof Uint8Array) return [value.buffer as ArrayBuffer];
  if (value && typeof value === 'object')
    return Object.values(value).flatMap((v) => (v && typeof v === 'object' && !Array.isArray(v) ? buffersIn(v) : []));
  return [];
}
