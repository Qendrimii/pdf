import {
  Combine,
  FileImage,
  Images,
  LayoutGrid,
  Lock,
  LockOpen,
  Minimize2,
  Scissors,
  type LucideIcon,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { TOOLS } from './list';

const ICONS: Record<keyof typeof TOOLS, LucideIcon> = {
  merge: Combine,
  split: Scissors,
  arrange: LayoutGrid,
  compress: Minimize2,
  picturesToPdf: Images,
  pdfToPictures: FileImage,
  addPassword: Lock,
  removePassword: LockOpen,
};

export function ToolList() {
  return (
    <ul className="grid gap-x-10 sm:grid-cols-2">
      {(Object.keys(ICONS) as (keyof typeof TOOLS)[]).map((key) => {
        const [Icon, tool] = [ICONS[key], TOOLS[key]];
        return (
          <li key={key}>
            <Link to={tool.path} className="-mx-3 flex items-start gap-4 rounded-lg px-3 py-4 hover:bg-brand-50">
              <Icon className="mt-0.5 h-6 w-6 shrink-0 text-brand-600" strokeWidth={1.75} />
              <span>
                <span className="block text-lg font-semibold">{tool.name}</span>
                <span className="block text-gray-600">{tool.does}</span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
