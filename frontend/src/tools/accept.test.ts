import { expect, test } from 'vitest';
import { PDFS, PICTURES, refusal } from './accept';

test('every file that was left out is named, with what the tool takes instead', () => {
  expect(refusal(['notes.docx'], PDFS)).toBe("notes.docx can't be used here, only PDFs.");
  expect(refusal(['notes.docx', 'photo.heic'], { ...PDFS, ...PICTURES })).toBe(
    "notes.docx and photo.heic can't be used here, only PDFs and JPG, PNG or WebP pictures.",
  );
  expect(refusal(['a.gif', 'b.gif', 'c.gif'], PICTURES)).toBe(
    "a.gif, b.gif and c.gif can't be used here, only JPG, PNG or WebP pictures.",
  );
});

test('a long list is cut short', () => {
  expect(refusal(['1.gif', '2.gif', '3.gif', '4.gif', '5.gif'], PDFS)).toBe(
    "1.gif, 2.gif, 3.gif and 2 others can't be used here, only PDFs.",
  );
});
