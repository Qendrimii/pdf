import type { PDFDocument, PDFObject } from 'mupdf';
import { copyOf, entriesOf, partsOf } from './objects';

const latin1 = new TextDecoder('latin1');
/** A name as text, with one letter for every byte. Files can also write a byte as # and its number. */
const plain = (name: string) =>
  name.replace(/#([0-9a-f]{2})/gi, (_, hex) => latin1.decode(Uint8Array.of(parseInt(hex, 16))));
const nameOf = (name: PDFObject) => plain(String(name).slice(1));

function commandsOf(stream: PDFObject): string {
  const buffer = stream.readStream();
  const commands = latin1.decode(buffer.asUint8Array());
  buffer.destroy();
  return commands;
}

/**
 * The part of the list in which a drawing command looks up the name before it. In a picture that is
 * written between the commands, a name can be its colours: then more settings or the data follow.
 */
const PARTS = new Map([
  ['Do', 'XObject'],
  ['Tf', 'Font'],
  ['gs', 'ExtGState'],
  ['sh', 'Shading'],
  ...['cs', 'CS', '/', 'ID'].map((next) => [next, 'ColorSpace'] as const),
  ...['sc', 'SC', 'scn', 'SCN'].map((next) => [next, 'Pattern'] as const),
  ...['BDC', 'DP'].map((next) => [next, 'Properties'] as const),
]);
/** If one of these follows, the name only labels something. */
const LABELS = new Set(['BMC', 'MP', 'ri', ...'<>()[]{}']);

/** The names in drawing commands. Without a part, it could be any. Too many does no harm: only names that are in the list count. */
function* namesIn(commands: string): Generator<[name: string, part?: string]> {
  for (const [, name, next = ''] of commands.matchAll(
    /\/([^\0\t\n\f\r ()<>[\]{}/%]*)(?=[\0\t\n\f\r \d.+-]*([A-Za-z]+|[^A-Za-z])?)/g,
  )) {
    if (!LABELS.has(next)) yield [plain(name), PARTS.get(next)];
  }
}

const streamsIn = (item: PDFObject): PDFObject[] =>
  item.isStream() ? [item] : entriesOf(item).flatMap(([, value]) => streamsIn(value));

/** What has drawing commands of its own: nested drawings, patterns, masks and drawn letters. */
function drawingIn(item: PDFObject): { owner: PDFObject; streams: PDFObject[] } | null {
  if (item.isStream())
    return item.get('Subtype').asName() === 'Form' || !item.get('PatternType').isNull()
      ? { owner: item, streams: [item] }
      : null;
  if (!item.isDictionary()) return null;
  const letters = item.get('CharProcs');
  if (letters.isDictionary()) return { owner: item, streams: streamsIn(letters) };
  const mask = item.get('SMask', 'G');
  return mask.isStream() ? { owner: mask, streams: [mask] } : null;
}

/**
 * Many programs give all pages one list of everything drawn anywhere in the document. A page taken out
 * would carry the other pages along, unseen, so these pages get a list of only what they draw themselves.
 */
export function giveOwnLists(doc: PDFDocument, pages: PDFObject[]) {
  const done = new Set<number>();

  /** Without a list of its own, a drawing uses the one of whatever it is drawn on. */
  function enter(owner: PDFObject, streams: PDFObject[], outside: string[]) {
    const list = owner.get('Resources');
    const id = owner.asIndirect() || -owner.pointer;
    if (!list.isDictionary()) outside.push(...streams.map(commandsOf));
    else if (!done.has(id)) {
      done.add(id);
      trim(owner, list, streams.map(commandsOf));
    }
  }

  function trim(owner: PDFObject, list: PDFObject, waiting: string[]) {
    const parts = entriesOf(list).map(([name, all]) => ({
      name,
      all,
      left: new Map(entriesOf(all).map(([name, item]) => [nameOf(name), { name, item }])),
      own: doc.newDictionary(),
    }));
    const keep = (name: string, wanted?: string) => {
      for (const { name: part, left, own } of parts) {
        const found = left.get(name);
        if (!found || (wanted && wanted !== nameOf(part))) continue;
        left.delete(name);
        const drawing = drawingIn(found.item);
        if (drawing) enter(drawing.owner, drawing.streams, waiting);
        own.put(found.name, copyOf(doc, found.item));
      }
    };
    // These change what plain gray, red, green and blue mean, without being called.
    for (const name of ['DefaultGray', 'DefaultRGB', 'DefaultCMYK']) keep(name, 'ColorSpace');
    while (waiting.length) for (const [name, part] of namesIn(waiting.pop()!)) keep(name, part);
    const trimmed = doc.newDictionary();
    for (const { name, all, own } of parts) trimmed.put(name, all.isDictionary() ? own : copyOf(doc, all));
    owner.put('Resources', trimmed);
  }

  for (const page of pages) {
    // A command can begin in one part of the page and end in the next.
    const commands = [
      partsOf(page.get('Contents'))
        .filter((part) => part.isStream())
        .map(commandsOf)
        .join('\n'),
    ];
    for (const note of partsOf(page.get('Annots')))
      for (const look of streamsIn(note.get('AP'))) enter(look, [look], commands);
    const list = page.get('Resources');
    if (list.isDictionary()) trim(page, list, commands);
  }
}
