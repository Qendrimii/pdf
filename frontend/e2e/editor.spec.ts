import type { Locator, Page } from '@playwright/test';
import type { PdfSession } from '../src/engine/session';
import * as pdfs from '../src/engine/testing/pdfs';
import { addPdf, download, expect, test, uniqueName } from './local';

const line = (page: Page, text: string) => page.getByRole('button', { name: `Edit: ${text}`, exact: true });
const field = (page: Page) => page.getByRole('textbox', { name: 'Text of this line' });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const paper = (page: Page, number = 1) =>
  page
    .getByRole('region', { name: `Page ${number}` })
    .locator('> div')
    .last();
const texts = (pdf: PdfSession, page = 0) => pdf.read(page).lines.map((l) => l.text);

async function change(page: Page, from: string, to: string) {
  await line(page, from).first().click();
  await field(page).fill(to);
  await field(page).press('Enter');
  await expect(line(page, to)).toBeVisible();
}

test.describe('changing text', () => {
  test('Enter applies, Esc cancels, clicking elsewhere applies too', async ({ page }) => {
    const name = uniqueName('Edit');
    await addPdf(page, name, pdfs.twoLayer());
    await line(page, '12 March 2026').click();
    await field(page).fill('1 May 2026');
    await field(page).press('Escape');
    await expect(field(page)).toHaveCount(0);
    await expect(line(page, '12 March 2026')).toBeVisible();
    await expect(button(page, 'Save')).toBeDisabled();

    await change(page, '12 March 2026', '15 Prill 2027 Ëç');
    await line(page, 'Chassis AB123456').click();
    await field(page).fill('Chassis XY1');
    await line(page, 'Reference 4145').click(); // Straight from one line to the next.
    await expect(field(page)).toHaveValue('Reference 4145');
    await field(page).fill('Reference 1');
    await field(page).press('Enter');
    await expect(line(page, 'Reference 1')).toBeVisible();

    const file = await download(page);
    expect(file.name).toBe(`${name} (edited).pdf`);
    expect(texts(file.pdf)).toEqual(expect.arrayContaining(['15 Prill 2027 Ëç', 'Chassis XY1', 'Reference 1']));
  });

  test('an amount can keep its right edge, and a line can be deleted', async ({ page }) => {
    await addPdf(page, uniqueName('Amount'), pdfs.twoLayer());
    const right = async (text: string) => {
      const box = (await line(page, text).boundingBox())!;
      return box.x + box.width;
    };
    const before = await right('7,400.00');
    await line(page, '7,400.00').click();
    await button(page, 'Keep right edge').click();
    await field(page).fill('12,345,678.00');
    await button(page, 'OK').click();
    await expect(line(page, '12,345,678.00')).toBeVisible();
    expect(await right('12,345,678.00')).toBeCloseTo(before, 0);

    await line(page, 'Reference 4145').click();
    await button(page, 'Delete').click();
    await expect(line(page, 'Reference 4145')).toHaveCount(0);
  });

  test('says before applying when the font has to change or a letter exists nowhere', async ({ page }) => {
    await addPdf(page, uniqueName('Letters'), pdfs.twoLayer());
    await line(page, 'Enrollment:').click();
    await field(page).fill('Regjistrimi:');
    await expect(page.getByText('the whole line will change to Times-Roman')).toBeVisible();
    await field(page).press('Enter');
    await expect(line(page, 'Regjistrimi:')).toBeVisible();

    await line(page, 'Date:').click();
    await field(page).fill('\u{1F697}');
    await expect(page.getByText('No available font has \u{1F697}')).toBeVisible();
    await field(page).press('Enter');
    await expect(page.getByText('left as it was')).toBeVisible();
    await field(page).press('Escape');
    await expect(line(page, 'Date:')).toBeVisible();
  });

  test('shows before and after when more than the line would change', async ({ page }) => {
    await addPdf(page, uniqueName('Compare'), pdfs.redrawChangesMore());
    const ask = async () => {
      await line(page, 'Visible text').click();
      await field(page).fill('New text');
      await expect(page.getByText('This line has to be drawn again')).toBeVisible();
      await field(page).press('Enter');
      await expect(page.getByRole('dialog')).toContainText('Before');
    };
    await ask();
    await button(page, 'Leave it as it was').click();
    await expect(line(page, 'Visible text')).toBeVisible();
    await expect(button(page, 'Save')).toBeDisabled();
    await ask();
    await button(page, 'Use the new page').click();
    await expect(line(page, 'New text')).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('lists where the old text still is, and goes there', async ({ page }) => {
    await addPdf(page, uniqueName('Also'), pdfs.twoLayer());
    await change(page, pdfs.PLACEHOLDER, 'Rruga Ëndrra 5');
    await expect(page.getByText('elsewhere on this page')).toBeVisible();
    await expect(line(page, 'Terms')).not.toBeInViewport();
    await button(page, 'on page 2').click();
    await expect(line(page, 'Terms')).toBeInViewport();
  });
});

test('changes on two pages at different zooms survive saving and reopening', async ({ page }) => {
  const name = uniqueName('Pages');
  await addPdf(page, name, pdfs.twoLayer());
  await change(page, '12 March 2026', 'First page edit');
  await button(page, 'Zoom in').click();
  await button(page, 'Go to page 2').click();
  await change(page, 'Terms', 'Second page edit');
  await button(page, 'Zoom out').click();
  await button(page, 'Zoom out').click();
  await button(page, 'Save').click();
  await expect(page.getByText('version 2', { exact: true })).toBeVisible();
  await expect(button(page, 'Save')).toBeDisabled();
  await expect(button(page, 'Undo')).toBeDisabled();

  await page.reload();
  await expect(line(page, 'First page edit')).toBeVisible();
  await button(page, 'Go to page 2').click();
  await expect(line(page, 'Second page edit')).toBeVisible();
  expect(pdfs.storedText((await download(page)).pdf.export([]))).not.toMatch(/12 March|Terms/);
});

test.describe('adding', () => {
  test('text, moved, made bigger, recoloured and removed', async ({ page }) => {
    await addPdf(page, uniqueName('Text'), pdfs.twoLayer());
    await button(page, 'Add text').click();
    await paper(page).click({ position: { x: 300, y: 500 } });
    await page.keyboard.type('Paid Ë');
    await page.keyboard.press('Control+Enter');
    const item = button(page, 'Added text');
    await expect(item).toHaveText('Paid Ë');

    const onPage = async () => {
      const [box, sheet] = [(await item.boundingBox())!, (await paper(page).boundingBox())!];
      return { x: box.x - sheet.x, y: box.y - sheet.y, width: box.width };
    };
    const start = (await item.boundingBox())!;
    const before = await onPage();
    await page.mouse.move(start.x + 10, start.y + 8);
    await page.mouse.down();
    await page.mouse.move(start.x + 60, start.y + 58, { steps: 4 });
    await page.mouse.up();
    const moved = await onPage(); // Close to the edge of the window, where the page may scroll.
    expect(moved.x - before.x).toBeCloseTo(50, 0);
    expect(moved.y - before.y).toBeCloseTo(50, 0);

    await page.getByRole('spinbutton', { name: 'Text size' }).fill('24');
    await page.getByRole('spinbutton', { name: 'Text size' }).press('Enter');
    await expect.poll(async () => (await item.boundingBox())!.width / moved.width).toBeCloseTo(2, 1);
    await button(page, 'Colour #dc2626').click();

    const added = (await download(page)).pdf.read(0).lines.find((l) => l.text === 'Paid Ë')!;
    expect(added).toMatchObject({ size: 24, color: '#dc2626' });
    expect(added.bbox[0]).toBeCloseTo(moved.x / 1.25, 0);

    await item.press('Delete');
    await expect(item).toHaveCount(0);
    expect(texts((await download(page)).pdf)).not.toContain('Paid Ë');
  });

  test('the end of a very quick drag is not lost', async ({ page }) => {
    await addPdf(page, uniqueName('Quick'), pdfs.twoLayer());
    /** Press, move and release before the page is drawn again. */
    const drag = (target: Locator, by: number) =>
      target.evaluate((element, by) => {
        element.setPointerCapture = () => {}; // Only works for a real pointer.
        const { left, top } = element.getBoundingClientRect();
        for (const [type, moved] of [
          ['pointerdown', 0],
          ['pointermove', by / 2],
          ['pointermove', by],
          ['pointerup', by],
        ] as const) {
          const place = { clientX: left + 5 + moved, clientY: top + 5 + moved };
          element.dispatchEvent(new PointerEvent(type, { ...place, bubbles: true, button: 0, pointerId: 1 }));
        }
      }, by);

    await button(page, 'Highlight').click();
    await drag(paper(page), 100);
    const item = page.getByLabel('Highlight', { exact: true });
    await expect(item).toHaveCount(1);
    const drawn = (await item.boundingBox())!;
    expect(drawn.width).toBeCloseTo(100, 0);

    await drag(item, 40);
    await expect.poll(async () => (await item.boundingBox())!.x - drawn.x).toBeCloseTo(40, 0);
    await drag(page.getByLabel('Resize'), 60);
    await expect.poll(async () => (await item.boundingBox())!.width).toBeCloseTo(160, 0);
  });
  test('a picture, a signature and a highlight are all in the file', async ({ page }) => {
    await addPdf(page, uniqueName('Items'), pdfs.twoLayer());
    const empty = (await download(page)).pdf.render(0, 1);
    const png = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      [canvas.width, canvas.height] = [80, 40];
      canvas.getContext('2d')!.fillStyle = '#00ff00';
      canvas.getContext('2d')!.fillRect(0, 0, 80, 40);
      return canvas.toDataURL('image/png').split(',')[1];
    });
    await page
      .getByLabel('Choose a picture')
      .setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
    const picture = button(page, 'Added picture');
    await expect(picture).toHaveCount(1);
    const small = (await picture.boundingBox())!;
    const corner = (await page.getByLabel('Resize').boundingBox())!;
    await page.mouse.move(corner.x + 6, corner.y + 6);
    await page.mouse.down();
    await page.mouse.move(corner.x + 6 + small.width, corner.y + 6, { steps: 4 });
    await page.mouse.up();
    await expect.poll(async () => (await picture.boundingBox())!.width / small.width).toBeCloseTo(2, 1);
    const big = (await picture.boundingBox())!;
    expect(big.width / big.height).toBeCloseTo(2, 1);

    await button(page, 'Signature').click();
    const pad = (await page.getByRole('dialog').locator('canvas').boundingBox())!;
    await page.mouse.move(pad.x + pad.width * 0.25, pad.y + pad.height / 2);
    await page.mouse.down();
    await page.mouse.move(pad.x + pad.width * 0.75, pad.y + pad.height / 2, { steps: 5 });
    await page.mouse.up();
    await button(page, 'Use signature').click();
    await expect(picture).toHaveCount(2);

    await button(page, 'Highlight').click();
    const box = (await paper(page).boundingBox())!;
    await page.mouse.move(box.x + 100, box.y + 120);
    await page.mouse.down();
    await page.mouse.move(box.x + 300, box.y + 145, { steps: 4 });
    await page.mouse.up();
    await expect(page.getByRole('button', { name: 'Highlight' })).toHaveCount(2); // The tool and the item.

    const { pixels } = (await download(page)).pdf.render(0, 1);
    const count = (match: (r: number, g: number, b: number) => boolean) => {
      let found = 0;
      for (let i = 0; i < pixels.length; i += 3) {
        const same =
          pixels[i] === empty.pixels[i] &&
          pixels[i + 1] === empty.pixels[i + 1] &&
          pixels[i + 2] === empty.pixels[i + 2];
        found += +(!same && match(pixels[i], pixels[i + 1], pixels[i + 2]));
      }
      return found;
    };
    expect(count((r, g, b) => r < 60 && g > 200 && b < 60)).toBeGreaterThan(9000); // 160 x 80 less the signature.
    expect(count((r, g, b) => r > 240 && g > 220 && b < 60)).toBeGreaterThan(2500); // 160 x 20.
    expect(count((r, g, b) => r < 90 && g < 90 && b < 90)).toBeGreaterThan(40);
  });
});

test('an added item dragged to another page is on that page in the file', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1000 });
  await addPdf(page, uniqueName('Across'), pdfs.twoLayer());
  await button(page, 'Zoom out').click();
  await button(page, 'Zoom out').click();
  await button(page, 'Zoom out').click();
  await button(page, 'Add text').click();
  await paper(page).click({ position: { x: 200, y: 300 } });
  await page.keyboard.type('Moved note');
  await page.keyboard.press('Control+Enter');
  await paper(page, 2).scrollIntoViewIfNeeded();
  await paper(page).evaluate((el) => el.scrollIntoView({ block: 'end' }));
  await page.mouse.wheel(0, 200);
  await page.waitForTimeout(300);

  const item = (await button(page, 'Added text').boundingBox())!;
  const second = (await paper(page, 2).boundingBox())!;
  await page.mouse.move(item.x + 5, item.y + 5);
  await page.mouse.down();
  await page.mouse.move(item.x + 45, second.y + 65, { steps: 6 });
  await page.mouse.up();

  const on = page.getByRole('region', { name: 'Page 2' }).getByRole('button', { name: 'Added text' });
  await expect(on).toHaveCount(1);
  const shown = (await on.boundingBox())!;
  const sheet = (await paper(page, 2).boundingBox())!;
  const { pdf } = await download(page);
  expect(texts(pdf)).not.toContain('Moved note');
  const saved = pdf.read(1).lines.find((l) => l.text === 'Moved note')!;
  const zoom = sheet.width / 595;
  expect(saved.bbox[0]).toBeCloseTo((shown.x - sheet.x) / zoom, 0);
  expect(Math.abs(saved.bbox[1] - (shown.y - sheet.y) / zoom)).toBeLessThan(3);
});

test('added items stay on the page, and text too wide for it is pointed out', async ({ page }) => {
  await addPdf(page, uniqueName('Edge'), pdfs.twoLayer());
  await button(page, 'Add text').click();
  await paper(page).click({ position: { x: 700, y: 400 } });
  await page.keyboard.type('Longer than the room that is left');
  await page.keyboard.press('Control+Enter');
  const inside = async () => {
    const [box, sheet] = [(await button(page, 'Added text').boundingBox())!, (await paper(page).boundingBox())!];
    return box.x >= sheet.x - 1 && box.x + box.width <= sheet.x + sheet.width + 1;
  };
  await expect.poll(inside).toBe(true);
  await expect(page.getByText('wider than the page')).toHaveCount(0);
  expect(texts((await download(page)).pdf)).toContain('Longer than the room that is left');

  await button(page, 'Added text').dblclick();
  await page.keyboard.type(' and longer'.repeat(12));
  await page.keyboard.press('Control+Enter');
  await expect(page.getByText('wider than the page')).toBeVisible();
});

test('says why something can not be changed', async ({ page }) => {
  await addPdf(page, uniqueName('Why'), pdfs.outsideThePage());
  await paper(page).click({ position: { x: 301 * 1.25, y: 510 * 1.25 } });
  await expect(page.getByText('part of a picture or drawing')).toBeVisible();
  await button(page, 'Go to page 2').click();
  await paper(page, 2).click({ position: { x: 100 * 1.25, y: 232 * 1.25 } });
  await expect(page.getByText('This is a form field')).toBeVisible();
  await paper(page, 2).click({ position: { x: 100 * 1.25, y: 315 * 1.25 } });
  await expect(page.getByText('This is a note')).toBeVisible();
});

test('invisible words over a scan are left alone, with the reason; text that gets cut off is reported', async ({
  page,
}) => {
  await addPdf(page, uniqueName('Words'), pdfs.scanWithWords());
  await line(page, 'Recognised words').click();
  await field(page).fill('Other');
  await field(page).press('Enter');
  await expect(page.getByText('These words are invisible')).toBeVisible();
  await expect(button(page, 'Undo')).toBeDisabled();

  await addPdf(page, uniqueName('Cells'), pdfs.clippedCells());
  await change(page, 'Agim', 'Agim Berisha Prishtina e re');
  await expect(page.getByText("can't be seen")).toBeVisible();
});

test('text that is still being typed is part of what is saved or downloaded', async ({ page }) => {
  await addPdf(page, uniqueName('Typing'), pdfs.twoLayer());
  await line(page, '12 March 2026').click();
  await field(page).fill('Typed line');
  expect(texts((await download(page)).pdf)).toContain('Typed line');

  await button(page, 'Add text').click();
  await paper(page).click({ position: { x: 300, y: 500 } });
  await page.keyboard.type('Typed note');
  await button(page, 'Save').click();
  await expect(page.getByText('version 2', { exact: true })).toBeVisible();
  await expect(line(page, 'Typed note')).toBeVisible();
  await expect(line(page, 'Typed line')).toBeVisible();
});

test('undo and redo go back through both kinds of change, by button and by key', async ({ page }) => {
  await addPdf(page, uniqueName('Undo'), pdfs.twoLayer());
  await change(page, '12 March 2026', 'Edit one');
  await button(page, 'Add text').click();
  await paper(page).click({ position: { x: 300, y: 500 } });
  await page.keyboard.type('Note');
  await page.keyboard.press('Control+Enter');
  await change(page, 'Edit one', 'Edit two');

  await button(page, 'Undo').click();
  await expect(line(page, 'Edit one')).toBeVisible();
  await page.keyboard.press('Control+z');
  await expect(button(page, 'Added text')).toHaveCount(0);
  await page.keyboard.press('Control+z');
  await expect(line(page, '12 March 2026')).toBeVisible();
  await expect(button(page, 'Undo')).toBeDisabled();
  await expect(button(page, 'Save')).toBeDisabled();

  await page.keyboard.press('Control+y');
  await expect(line(page, 'Edit one')).toBeVisible();
  await button(page, 'Redo').click();
  await expect(button(page, 'Added text')).toHaveCount(1);
  await page.keyboard.press('Control+Shift+Z');
  await expect(line(page, 'Edit two')).toBeVisible();
  await expect(button(page, 'Redo')).toBeDisabled();
});

test('a save that fails says so, keeps the changes and works when tried again', async ({ page }) => {
  await addPdf(page, uniqueName('Retry'), pdfs.twoLayer());
  await change(page, '12 March 2026', 'Kept edit');
  await page.route('**/versions', (route) => route.fulfill({ status: 500, body: '' }));
  await button(page, 'Save').click();
  await expect(page.getByText('Your changes are still here')).toBeVisible();
  await expect(line(page, 'Kept edit')).toBeVisible();
  await page.unroute('**/versions');
  await button(page, 'Save').click();
  await expect(page.getByText('version 2', { exact: true })).toBeVisible();
  await expect(line(page, 'Kept edit')).toBeVisible();
});

test('leaving with unsaved changes asks first', async ({ page }) => {
  await addPdf(page, uniqueName('Leave'), pdfs.twoLayer());
  await line(page, '12 March 2026').click();
  await field(page).fill('Not applied yet');
  await page.getByRole('link', { name: 'Library' }).last().click();
  await expect(page.getByRole('dialog')).toContainText('will be lost');
  await button(page, 'Stay').click();
  await expect(line(page, 'Not applied yet')).toBeVisible();

  const asked = page.waitForEvent('dialog').then((dialog) => (dialog.accept(), dialog.type()));
  await page.reload();
  expect(await asked).toBe('beforeunload');
  await expect(line(page, '12 March 2026')).toBeVisible();
  await page.getByRole('link', { name: 'Library' }).last().click();
  await expect(page.getByRole('heading', { name: 'Library' })).toBeVisible();
});

test.describe('unusual documents', () => {
  test('a password is asked for, and saving keeps it', async ({ page }) => {
    await addPdf(page, uniqueName('Locked'), pdfs.locked('hunter2'));
    await page.getByRole('textbox', { name: 'Password' }).fill('wrong');
    await button(page, 'Open').click();
    await expect(page.getByText('That password is not right')).toBeVisible();
    await page.getByRole('textbox', { name: 'Password' }).fill('hunter2');
    await button(page, 'Open').click();
    await change(page, 'Protected text', 'Still protected');
    await button(page, 'Save').click();
    await expect(page.getByText('version 2', { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('textbox', { name: 'Password' })).toBeVisible();
  });

  test('a PDF that forbids changes can only be viewed', async ({ page }) => {
    await addPdf(page, uniqueName('View'), pdfs.noEditPermission());
    await expect(page.getByText('you can only view it')).toBeVisible();
    await expect(button(page, 'Add text')).toHaveCount(0);
    await expect(line(page, 'Protected text')).toHaveCount(0);
  });

  test('a scan says it is a picture, and can still be added to', async ({ page }) => {
    await addPdf(page, uniqueName('Scan'), pdfs.scan());
    await expect(page.getByText('This page is a picture, so there is no text to edit.')).toBeVisible();
    await button(page, 'Add text').click();
    await paper(page).click({ position: { x: 100, y: 200 } });
    await page.keyboard.type('On a scan');
    await page.keyboard.press('Control+Enter');
    expect(texts((await download(page)).pdf)).toEqual(['On a scan']);
  });

  test('a signed PDF warns that changing it breaks the signature', async ({ page }) => {
    await addPdf(page, uniqueName('Signed'), pdfs.signature(true));
    await expect(page.getByText('makes that signature invalid')).toBeVisible();
  });

  test('a document that is gone says so', async ({ page }) => {
    await page.goto('/documents/01aaaaaaaaaaaaaaaaaaaaaaaa');
    await expect(page.getByRole('alert')).toContainText('not in the library');
  });
});

test('Ctrl+S or Cmd+S while still typing saves what was typed', async ({ page }) => {
  await addPdf(page, uniqueName('Shortcut'), pdfs.twoLayer());
  for (const [i, [from, to, keys]] of [
    ['12 March 2026', '15 April 2026', 'Control+s'],
    ['7,400.00', '8,100.00', 'Meta+s'],
  ].entries()) {
    await page.getByRole('button', { name: `Edit: ${from}`, exact: true }).click();
    await page.getByRole('textbox', { name: 'Text of this line' }).fill(to);
    await page.keyboard.press(keys);
    await expect(page.getByText(`Saved as version ${i + 2}`)).toBeVisible();
    await expect(page.getByRole('button', { name: `Edit: ${to}`, exact: true })).toBeVisible();
  }
});
