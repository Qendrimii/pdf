// What a new file made from pages can't take along.
export const attached = (name = 'this PDF') => `Files that are attached to ${name} won't be in the new file.`;
export const signed = (name = 'This PDF') => `${name} has a digital signature. It won't be valid in the new file.`;
