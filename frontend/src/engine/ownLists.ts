import type { PDFDocument, PDFObject } from 'mupdf';

const latin1 = new TextDecoder('latin1');
const PLAIN = /^[!-~ ]*$/;

/** Every name in the drawing commands. Too many does no harm: only names that are in the list count. */
function namesIn(stream: PDFObject): string[] {
  const commands = latin1.decode(stream.readStream().asUint8Array());
  return Array.from(commands.matchAll(/\/([^\0\s()<>[\]{}/%]*)/g), ([, name]) => name.replace(/#([0-9a-f]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16))));
}

const entries = (dictionary: PDFObject) => {
  const found: [string, PDFObject][] = [];
  if (dictionary.isDictionary()) dictionary.forEach((value, key) => void found.push([String(key), value]));
  return found;
};
const streamsIn = (item: PDFObject): PDFObject[] => (item.isStream() ? [item] : entries(item).flatMap(([, value]) => streamsIn(value)));

/** What has drawing commands of its own: nested drawings, patterns, masks and drawn letters. */
function drawingIn(item: PDFObject): { owner: PDFObject; streams: PDFObject[] } | null {
  if (item.isStream()) return item.get('Subtype').asName() === 'Form' || !item.get('PatternType').isNull() ? { owner: item, streams: [item] } : null;
  if (!item.isDictionary()) return null;
  const letters = item.get('CharProcs');
  if (letters.isDictionary()) return { owner: item, streams: streamsIn(letters) };
  const mask = item.get('SMask', 'G');
  return mask.isStream() ? { owner: mask, streams: [mask] } : null;
}

/**
 * Many programs give all pages one list of everything drawn anywhere in the document. A page taken out
 * would carry the other pages along, unseen, so every page gets a list of only what it draws itself.
 */
export function giveOwnLists(doc: PDFDocument) {
  const done = new Set<number>();

  function trim(owner: PDFObject, list: PDFObject, streams: PDFObject[]) {
    const waiting = [...streams];
    const wanted = new Set<string>();
    const follow = (item: PDFObject) => {
      const drawing = drawingIn(item);
      if (!drawing) return;
      const own = drawing.owner.get('Resources');
      const number = drawing.owner.asIndirect();
      if (!own.isDictionary()) {
        waiting.push(...drawing.streams); // It uses the list of whatever it is drawn on.
      } else if (!done.has(number)) {
        done.add(number);
        trim(drawing.owner, own, drawing.streams);
      }
    };
    const kinds = entries(list).map(([kind, value]) => {
      const items = entries(value);
      // Names in other alphabets can't be compared safely, so then everything of that kind stays.
      return { kind, value, items, whole: !value.isDictionary() || !items.every(([name]) => PLAIN.test(name)) };
    });
    for (const { items, whole } of kinds) if (whole) for (const [, item] of items) follow(item);
    while (waiting.length) {
      for (const name of namesIn(waiting.pop()!)) {
        if (wanted.has(name)) continue;
        wanted.add(name);
        for (const { items, whole } of kinds) if (!whole) for (const [key, item] of items) if (key === name) follow(item);
      }
    }
    const own = doc.newDictionary();
    for (const { kind, value, items, whole } of kinds) {
      if (whole) {
        own.put(kind, value);
        continue;
      }
      const kept = doc.newDictionary();
      for (const [name, item] of items) if (wanted.has(name)) kept.put(name, item);
      own.put(kind, kept);
    }
    owner.put('Resources', own);
  }

  for (let i = 0; i < doc.countPages(); i++) {
    const page = doc.findPage(i);
    const contents = page.get('Contents');
    const streams: PDFObject[] = [];
    if (contents.isArray()) contents.forEach((part) => void (part.isStream() && streams.push(part)));
    else if (contents.isStream()) streams.push(contents);
    page.get('Annots').forEach((note) => {
      for (const look of streamsIn(note.get('AP'))) {
        const own = look.get('Resources');
        if (!own.isDictionary()) streams.push(look);
        else if (!done.has(look.asIndirect())) {
          done.add(look.asIndirect());
          trim(look, own, [look]);
        }
      }
    });
    const list = page.getInheritable('Resources');
    if (list.isDictionary()) trim(page, list, streams);
  }
  // Pages can also take their list over from the group they are in.
  doc.getTrailer().get('Root', 'Pages').delete('Resources');
}
