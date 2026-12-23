import * as mupdf from 'mupdf';
import { describe, expect, test } from 'vitest';
import { combine, type Part } from './combine';
import { changedPixels, type Picture } from './compare';
import { PdfSession } from './session';
import * as pdfs from './testing/pdfs';
import {
  linked,
  locked,
  noEditPermission,
  outsideThePage,
  photo,
  rotated,
  scan,
  storedText,
  twoLayer,
} from './testing/pdfs';

const open = (bytes: Uint8Array, password?: string) => {
  const result = PdfSession.open(bytes, password);
  if (result.status !== 'open') throw new Error(result.status);
  return result.session;
};
const pdf = (bytes: Uint8Array, password?: string): Part => ({ kind: 'pdf', bytes, password });
const words = (session: PdfSession, page: number) =>
  session
    .read(page)
    .lines.map((line) => line.text)
    .join('\n');
/** How different two pictures are on average, from 0 to 255. */
const difference = (a: Picture, b: Picture) => {
  expect([a.width, a.height]).toEqual([b.width, b.height]);
  return a.pixels.reduce((sum, v, i) => sum + Math.abs(v - b.pixels[i]), 0) / a.pixels.length;
};

describe('arranging pages', () => {
  test('puts pages in the new order and turns them', () => {
    const before = open(rotated(90));
    const { width, height } = before.info().pages[0];
    const after = open(before.arrange([{ page: 0, turn: 90 }]));
    expect(after.info().pages[0]).toEqual({ width: height, height: width });
    const two = open(twoLayer());
    const swapped = open(
      two.arrange([
        { page: 1, turn: 0 },
        { page: 0, turn: 0 },
      ]),
    );
    expect(words(swapped, 0)).toBe(words(two, 1));
    expect(words(swapped, 1)).toBe(words(two, 0));
    expect(changedPixels(two.render(0, 1), swapped.render(1, 1), [], 1)).toBe(0);
  });

  test.each([true, false])(
    'what only other pages draw is left out, even when all pages share one list (on every page: %s)',
    (onEveryPage) => {
      const whole = open(pdfs.sharedList(onEveryPage));
      const third = whole.arrange([{ page: 2, turn: 0 }]);
      const left = storedText(third);
      for (const gone of ['Drawn on page 1', 'Drawn on page 2', 'Mask on page 1']) expect(left).not.toContain(gone);
      for (const kept of ['Drawn on page 3', 'Nested on page 3', 'Pattern on page 3', 'Mask on page 3'])
        expect(left).toContain(kept);
      expect(changedPixels(whole.render(2, 1), open(third).render(0, 1), [], 0)).toBe(0);
      const two = open(
        whole.arrange([
          { page: 2, turn: 0 },
          { page: 0, turn: 0 },
        ]),
      );
      expect(changedPixels(whole.render(2, 1), two.render(0, 1), [], 0)).toBe(0);
      expect(changedPixels(whole.render(0, 1), two.render(1, 1), [], 0)).toBe(0);
    },
  );

  test('pages look the same after others were left out', () => {
    const sources = [
      pdfs.twoLayer(),
      pdfs.sharedForm(),
      pdfs.splitContents(),
      pdfs.tagged(),
      pdfs.hiddenLayer(),
      pdfs.scan(),
      pdfs.clippedCells(),
      pdfs.scanWithWords(),
      pdfs.listedForm(),
      pdfs.sharedContents(),
      pdfs.hiddenCopies(true),
      pdfs.outsideThePage(),
      pdfs.signature(false),
    ];
    for (const [i, bytes] of sources.entries()) {
      const before = open(combine([pdf(bytes), pdf(linked())]));
      const after = open(before.arrange([{ page: 0, turn: 0 }]));
      expect(changedPixels(before.render(0, 1), after.render(0, 1), [], 0), `document ${i}`).toBe(0);
    }
  });

  test('nothing of a page that was left out stays in the file', () => {
    const source = linked();
    expect(storedText(source)).toContain('Second page');
    const kept = open(source).arrange([{ page: 0, turn: 0 }]);
    expect(open(kept).info().pages).toHaveLength(1);
    expect(storedText(kept)).toContain('First page');
    expect(storedText(kept)).not.toContain('Second page');
  });

  test('a locked PDF stays locked with the same password', () => {
    const arranged = open(locked('secret'), 'secret').arrange([{ page: 0, turn: 180 }]);
    expect(PdfSession.open(arranged)).toEqual({ status: 'password', wrong: false });
    expect(open(arranged, 'secret').info().pages).toHaveLength(1);
  });

  test('the open PDF itself does not change, and one that forbids changes is refused', () => {
    const session = open(twoLayer());
    session.arrange([{ page: 1, turn: 90 }]);
    expect(session.info().pages).toHaveLength(2);
    expect(() => open(noEditPermission()).arrange([{ page: 0, turn: 0 }])).toThrow("don't allow changes");
  });
});

test('a page becomes a sharp JPEG or PNG', () => {
  const session = open(twoLayer());
  for (const [format, start] of [
    ['jpeg', [0xff, 0xd8]],
    ['png', [0x89, 0x50]],
  ] as const) {
    const data = session.pictureOf(0, format);
    expect([...data.slice(0, 2)]).toEqual(start);
    const image = new mupdf.Image(data);
    expect([image.getWidth(), image.getHeight()]).toEqual([1653, 2339]);
  }
});

describe('compressing', () => {
  const withPhoto = (more = {}) => combine([{ kind: 'picture', ...photo(3000, 2000, more) }, pdf(twoLayer())]);

  test('large pictures get much smaller and look the same', () => {
    const before = withPhoto();
    const after = open(before).shrink();
    expect(after.length).toBeLessThan(before.length / 3);
    const [a, b] = [open(before), open(after)];
    expect(difference(a.render(0, 1), b.render(0, 1))).toBeLessThan(4);
    expect(changedPixels(a.render(1, 2), b.render(1, 2), [], 1)).toBe(0);
    expect(words(b, 1)).toBe(words(a, 1));
  });

  test('see-through parts of a picture stay see-through', () => {
    const before = withPhoto({ seeThrough: true });
    const after = open(before).shrink();
    expect(after.length).toBeLessThan(before.length);
    const [a, b] = [open(before).render(0, 1), open(after).render(0, 1)];
    expect(difference(a, b)).toBeLessThan(4);
    expect([...a.pixels.slice(0, 3)]).toEqual([255, 255, 255]);
    expect([...b.pixels.slice(0, 3)]).toEqual([255, 255, 255]);
  });

  test('other kinds of pictures and pages without any stay exactly the same', () => {
    for (const source of [scan(), twoLayer(), outsideThePage()]) {
      const [before, after] = [open(source), open(open(source).shrink())];
      expect(changedPixels(before.render(0, 2), after.render(0, 2), [], 1)).toBe(0);
    }
  });
});

describe('passwords', () => {
  test.each(['simple', 'with space', 'a=b', 'ë€ş"\'', 'a,b', ',', '"quoted"', '""', '"', 'back\\', ' '])(
    'locks a PDF with %s',
    (password) => {
      const result = open(twoLayer()).withPassword(password);
      expect(storedText(twoLayer())).toContain('Reference 4145');
      expect(Buffer.from(result).toString('latin1')).not.toContain('Reference 4145');
      expect(PdfSession.open(result)).toEqual({ status: 'password', wrong: false });
      expect(PdfSession.open(result, 'other')).toEqual({ status: 'password', wrong: true });
      expect(open(result, password).info().canEdit).toBe(true);
    },
  );

  test('refuses an empty password', () => {
    expect(() => open(twoLayer()).withPassword('')).toThrow('empty');
  });

  test('replaces an old password, and removes one', () => {
    const changed = open(locked('old'), 'old').withPassword('new');
    expect(PdfSession.open(changed, 'old')).toEqual({ status: 'password', wrong: true });
    const free = open(open(changed, 'new').withoutPassword());
    expect(words(free, 0)).toBe(words(open(locked('old'), 'old'), 0));
  });
});
