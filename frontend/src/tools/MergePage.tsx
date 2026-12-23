import { PDFS, PICTURES } from './accept';
import { Joiner } from './Joiner';
import { TOOLS } from './list';

export const MergePage = () => (
  <Joiner
    key="merge"
    tool={TOOLS.merge}
    accept={{ ...PDFS, ...PICTURES }}
    choose="Choose files"
    least={2}
    button={(count) => (count > 1 ? `Merge ${count} files` : 'Merge')}
    result={(first) => `${first} (merged).pdf`}
  />
);

export const PicturesToPdfPage = () => (
  <Joiner
    key="pictures"
    tool={TOOLS.picturesToPdf}
    accept={PICTURES}
    choose="Choose pictures"
    least={1}
    button={() => 'Make one PDF'}
    result={(first) => `${first}.pdf`}
  />
);
