export interface Tool {
  path: string;
  name: string;
  does: string;
}

export const TOOLS = {
  merge: { path: '/merge', name: 'Merge', does: 'Join PDFs and pictures into one PDF.' },
  split: { path: '/split', name: 'Split', does: 'Take out some pages, or save each page on its own.' },
  arrange: { path: '/arrange', name: 'Arrange pages', does: 'Move, turn or remove pages.' },
  compress: { path: '/compress', name: 'Compress', does: 'Make a PDF small enough to send.' },
  picturesToPdf: { path: '/pictures-to-pdf', name: 'Pictures to PDF', does: 'Turn photos into one PDF.' },
  pdfToPictures: { path: '/pdf-to-pictures', name: 'PDF to pictures', does: 'Save each page as a JPG or PNG.' },
  addPassword: {
    path: '/add-password',
    name: 'Add a password',
    does: 'Lock a PDF so only people you choose can open it.',
  },
  removePassword: {
    path: '/remove-password',
    name: 'Remove a password',
    does: 'Stop a PDF from asking for its password.',
  },
} satisfies Record<string, Tool>;
