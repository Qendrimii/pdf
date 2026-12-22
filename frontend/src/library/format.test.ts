import { expect, test } from 'vitest';
import { fileSize, pages, when } from './format';

test('dates read the way people say them', () => {
  const now = new Date(2026, 11, 22, 18, 0);
  expect(when(new Date(2026, 11, 22, 14, 20).toISOString(), now)).toBe('today 14:20');
  expect(when(new Date(2026, 11, 21, 9, 5).toISOString(), now)).toBe('yesterday 09:05');
  expect(when(new Date(2026, 11, 12, 9, 5).toISOString(), now)).toBe('12 Dec');
  expect(when(new Date(2025, 11, 12, 9, 5).toISOString(), now)).toBe('12 Dec 2025');
});

test('sizes and page counts', () => {
  expect([fileSize(300), fileSize(757_000), fileSize(31_457_280)]).toEqual(['1 KB', '739 KB', '30.0 MB']);
  expect([pages(1), pages(5), pages(null)]).toEqual(['1 page', '5 pages', 'locked']);
});
