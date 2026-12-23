import type { Accept } from 'react-dropzone';

export const PDFS: Accept = { 'application/pdf': ['.pdf'] };
export const PICTURES: Accept = { 'image/png': ['.png'], 'image/jpeg': ['.jpg', '.jpeg'], 'image/webp': ['.webp'] };

const MOST_NAMES = 3;

/** Says which files were left out, and what can be used instead. */
export function refusal(names: string[], accept: Accept): string {
  const more = names.length - MOST_NAMES;
  const listed = more > 1 ? [...names.slice(0, MOST_NAMES), `${more} others`] : names;
  const left = listed.length > 1 ? `${listed.slice(0, -1).join(', ')} and ${listed.at(-1)}` : listed[0];
  const kinds = [
    ...('application/pdf' in accept ? ['PDFs'] : []),
    ...('image/png' in accept ? ['JPG, PNG or WebP pictures'] : []),
  ];
  return `${left} can't be used here, only ${kinds.join(' and ')}.`;
}
