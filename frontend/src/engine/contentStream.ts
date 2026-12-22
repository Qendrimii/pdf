// Reads a page's drawing instructions, remembering exactly where each one sits in the file,
// so that one of them can be replaced without touching a single other byte.

type Place = { start: number; end: number };
export type Arg = Place &
  (
    | { type: 'number'; value: number }
    | { type: 'name'; value: string }
    | { type: 'keyword'; value: boolean | null }
    | { type: 'string'; bytes: Uint8Array }
    | { type: 'array'; items: Arg[] }
    /** Keys and values, one after the other. */
    | { type: 'dict'; items: Arg[] }
  );

export interface Operation extends Place {
  op: string;
  args: Arg[];
}

const SPACE = new Set([0, 9, 10, 12, 13, 32]);
const DELIMITER = new Set(Array.from('()<>[]{}/%', (c) => c.charCodeAt(0)));
const ESCAPES: Record<string, number> = { n: 10, r: 13, t: 9, b: 8, f: 12 };
const KEYWORDS: Record<string, boolean | null> = { true: true, false: false, null: null };

const isRegular = (byte: number) => !SPACE.has(byte) && !DELIMITER.has(byte);
const isOctal = (byte: number) => byte >= 48 && byte <= 55;

export function parseOperations(bytes: Uint8Array): Operation[] {
  const operations: Operation[] = [];
  const open: { type: 'array' | 'dict'; start: number; outer: Arg[] }[] = [];
  let args: Arg[] = [];
  let at = 0;

  const text = (start: number, end: number) => {
    let out = '';
    for (let i = start; i < end; i++) out += String.fromCharCode(bytes[i]);
    return out;
  };

  const literal = (): Uint8Array | null => {
    const out: number[] = [];
    let depth = 1;
    at++;
    while (at < bytes.length) {
      const byte = bytes[at++];
      if (byte === 0x5c) {
        const next = bytes[at++];
        if (isOctal(next)) {
          let value = next - 48;
          for (let i = 0; i < 2 && isOctal(bytes[at]); i++) value = value * 8 + bytes[at++] - 48;
          out.push(value & 255);
        } else if (next === 13) {
          if (bytes[at] === 10) at++;
        } else if (next !== 10) {
          out.push(ESCAPES[String.fromCharCode(next)] ?? next);
        }
        continue;
      }
      if (byte === 0x28) depth++;
      if (byte === 0x29 && --depth === 0) return Uint8Array.from(out);
      out.push(byte);
    }
    return null;
  };

  const hex = (): Uint8Array | null => {
    const digits: number[] = [];
    at++;
    while (at < bytes.length && bytes[at] !== 0x3e) {
      const digit = parseInt(String.fromCharCode(bytes[at++]), 16);
      if (!Number.isNaN(digit)) digits.push(digit);
    }
    if (at++ >= bytes.length) return null;
    if (digits.length % 2) digits.push(0);
    return Uint8Array.from({ length: digits.length / 2 }, (_, i) => digits[2 * i] * 16 + digits[2 * i + 1]);
  };

  /** Finds the EI that really ends an inline image: what follows it must read like instructions. */
  const skipImageData = () => {
    for (at++; at < bytes.length; at++) {
      if (!SPACE.has(bytes[at]) || bytes[at + 1] !== 0x45 || bytes[at + 2] !== 0x49) continue;
      if (at + 3 < bytes.length && !SPACE.has(bytes[at + 3])) continue;
      const after = bytes.subarray(at + 3, at + 19);
      if (after.every((b) => SPACE.has(b) || (b > 32 && b < 127))) {
        at += 3;
        return;
      }
    }
  };

  let imageStart = -1;
  while (at < bytes.length) {
    const byte = bytes[at];
    const start = at;
    if (SPACE.has(byte)) {
      at++;
    } else if (byte === 0x25) {
      while (at < bytes.length && bytes[at] !== 10 && bytes[at] !== 13) at++;
    } else if (byte === 0x28 || (byte === 0x3c && bytes[at + 1] !== 0x3c)) {
      const value = byte === 0x28 ? literal() : hex();
      if (value) args.push({ type: 'string', bytes: value, start, end: at });
    } else if (byte === 0x5b || byte === 0x3c) {
      at += byte === 0x5b ? 1 : 2;
      open.push({ type: byte === 0x5b ? 'array' : 'dict', start, outer: args });
      args = [];
    } else if (byte === 0x5d || byte === 0x3e) {
      at += byte === 0x3e && bytes[at + 1] === 0x3e ? 2 : 1;
      const group = open.pop();
      if (group) args = [...group.outer, { type: group.type, items: args, start: group.start, end: at }];
    } else if (byte === 0x2f) {
      at++;
      while (at < bytes.length && isRegular(bytes[at])) at++;
      const value = text(start + 1, at).replace(/#([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
      args.push({ type: 'name', value, start, end: at });
    } else if (!isRegular(byte)) {
      at++; // A stray bracket in a damaged file.
    } else {
      while (at < bytes.length && isRegular(bytes[at])) at++;
      const word = text(start, at);
      if (/^[+-]*(\d|\.\d)/.test(word)) {
        args.push({ type: 'number', value: parseFloat(word.replace(/^[+-]*(?=[+-])/, '')) || 0, start, end: at });
      } else if (word in KEYWORDS) {
        args.push({ type: 'keyword', value: KEYWORDS[word], start, end: at });
      } else if (word === 'BI') {
        imageStart = start;
      } else {
        if (word === 'ID' && imageStart >= 0) {
          skipImageData();
          operations.push({ op: 'BI', args, start: imageStart, end: at });
          imageStart = -1;
        } else {
          operations.push({ op: word, args, start: args[0]?.start ?? start, end: at });
        }
        args = [];
        open.length = 0;
      }
    }
  }
  return operations;
}
