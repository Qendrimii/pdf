import { expect, test } from 'vitest';
import { parseOperations, type Arg } from './contentStream';

const bytes = (text: string) => Uint8Array.from(text, (c) => c.charCodeAt(0));
const parse = (text: string) => parseOperations(bytes(text));

/** A short readable form of an operation's arguments. */
function plain(arg: Arg): unknown {
  switch (arg.type) {
    case 'number':
    case 'keyword':
      return arg.value;
    case 'name':
      return `/${arg.value}`;
    case 'string':
      return String.fromCharCode(...arg.bytes);
    default:
      return arg.items.map(plain);
  }
}
const args = (text: string) => parse(text)[0].args.map(plain);

test('operations keep their exact place in the file', () => {
  const source = '  q\n1 0 0 1 10.5 -.25 cm % move\nBT (a) Tj ET';
  expect(parse(source).map((o) => source.slice(o.start, o.end))).toEqual([
    'q',
    '1 0 0 1 10.5 -.25 cm',
    'BT',
    '(a) Tj',
    'ET',
  ]);
  expect(args('1 0 0 1 10.5 -.25 cm')).toEqual([1, 0, 0, 1, 10.5, -0.25]);
});

test('each argument keeps its place too', () => {
  const source = '[(ab) -20 <63>] TJ';
  const list = parse(source)[0].args[0];
  if (list.type !== 'array') throw new Error('expected an array');
  expect(list.items.map((i) => source.slice(i.start, i.end))).toEqual(['(ab)', '-20', '<63>']);
});

test('strings with brackets, escapes and octal codes', () => {
  expect(args('(a (nested) b) Tj')).toEqual(['a (nested) b']);
  expect(args('(\\(x\\) \\\\ \\n) Tj')).toEqual(['(x) \\ \n']);
  expect(args('(\\313\\53\\0053) Tj')).toEqual(['\u00cb+\u00053']);
  expect(args('(one\\\r\ntwo) Tj')).toEqual(['onetwo']);
});

test('hex strings, also with spaces and an odd number of digits', () => {
  expect(args('<48 65 6C6c 7> Tj')).toEqual(['Hellp']);
});

test('names with escaped characters', () => {
  expect(args('/A#20B 12 Tf')).toEqual(['/A B', 12]);
});

test('dictionaries, true, false and null are arguments, not operators', () => {
  expect(args('/Span <</MCID 0 /On true /ActualText (hi) /None null>> BDC')).toEqual([
    '/Span',
    ['/MCID', 0, '/On', true, '/ActualText', 'hi', '/None', null],
  ]);
});

test('operators need no space before a string or name', () => {
  expect(parse("BT/F1 8 Tf(a)Tj(b)' ET").map((o) => o.op)).toEqual(['BT', 'Tf', 'Tj', "'", 'ET']);
});

test('an inline image is skipped even when its data looks like the end marker', () => {
  const source = 'q BI /W 4 /H 1 /BPC 8 /CS /G ID \u0001 EI \u0080\u00ff(\nEI Q (after) Tj';
  const ops = parse(source);
  expect(ops.map((o) => o.op)).toEqual(['q', 'BI', 'Q', 'Tj']);
  expect(source.slice(ops[1].start, ops[1].end)).toMatch(/^BI .*\(\nEI$/s);
});

test('damaged content does not hang or throw', () => {
  expect(parse('(never closed').length).toBe(0);
  expect(parse(']] >> ) 1 0 Td').map((o) => o.op)).toEqual(['Td']);
  expect(parse('<4').length).toBe(0);
});
