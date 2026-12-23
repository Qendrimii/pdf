export interface Version {
  number: number;
  /** Null while the PDF's password is unknown. */
  pageCount: number | null;
  size: number;
  sha256: string;
  createdAt: string;
}

export interface LibraryDocument {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  latest: Version;
}

/** PHP's built-in server gets very slow with large requests, so files are sent in pieces. */
const PIECE = 2 * 1024 * 1024;
const NOT_RUNNING = 'The library is not running. Start it with "npm run dev" and try again.';

async function call(path: string, method = 'GET', body?: object | Uint8Array): Promise<Response> {
  const raw = body instanceof Uint8Array;
  let response: Response;
  try {
    response = await fetch(`/api/${path}`, {
      method,
      headers: {
        Accept: 'application/json',
        ...(body && { 'Content-Type': raw ? 'application/octet-stream' : 'application/json' }),
      },
      body: raw ? (body as Uint8Array<ArrayBuffer>) : body && JSON.stringify(body),
    });
  } catch {
    throw new Error(NOT_RUNNING);
  }
  if (response.ok) return response;
  const message = await response.json().then(
    (answer) => answer.message as string,
    () => '',
  );
  if (message && response.status < 500) throw new Error(message);
  // The dev server answers with an empty error page when it can't reach the library.
  throw new Error(message ? 'The library could not do that. Nothing was changed.' : NOT_RUNNING);
}

async function send(bytes: Uint8Array): Promise<string> {
  const { id } = await (await call('uploads', 'POST')).json();
  for (let at = 0; at < bytes.length; at += PIECE) {
    await call(`uploads/${id}?offset=${at}`, 'POST', bytes.subarray(at, at + PIECE));
  }
  return id;
}

export const library = {
  list: async (): Promise<LibraryDocument[]> => (await call('documents')).json(),

  add: async (name: string, bytes: Uint8Array, pageCount: number | null): Promise<LibraryDocument> =>
    (await call('documents', 'POST', { uploadId: await send(bytes), name, pageCount })).json(),

  rename: async (id: string, name: string): Promise<LibraryDocument> =>
    (await call(`documents/${id}`, 'PATCH', { name })).json(),

  remove: async (id: string): Promise<void> => void (await call(`documents/${id}`, 'DELETE')),

  versions: async (id: string): Promise<Version[]> => (await call(`documents/${id}/versions`)).json(),

  addVersion: async (id: string, bytes: Uint8Array, pageCount: number): Promise<Version> =>
    (await call(`documents/${id}/versions`, 'POST', { uploadId: await send(bytes), pageCount })).json(),

  file: async (id: string, version: number): Promise<Uint8Array> =>
    new Uint8Array(await (await call(`documents/${id}/versions/${version}/file`)).arrayBuffer()),
};

/** Where a version's file can be downloaded from. */
export const fileUrl = (id: string, version: number) => `/api/documents/${id}/versions/${version}/file`;
