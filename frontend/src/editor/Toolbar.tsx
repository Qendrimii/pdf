import { Highlighter, Image, MousePointer2, PenLine, Type, ZoomIn, ZoomOut, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Tool } from './PageView';
import { ZOOMS } from './zoom';

interface Props {
  canEdit: boolean;
  tool: Tool;
  onTool: (tool: Tool) => void;
  onPicture: () => void;
  onSignature: () => void;
  zoom: number;
  onZoom: (by: 1 | -1) => void;
  /** The settings of the selected item. */
  children: ReactNode;
}

export function Toolbar({ canEdit, tool, onTool, onPicture, onSignature, zoom, onZoom, children }: Props) {
  return (
    <div className="flex min-h-12 flex-wrap items-center gap-1 border-b border-gray-200 bg-white px-2 py-1 sm:px-4">
      {canEdit && (
        <>
          <ToolButton label="Edit text" Icon={MousePointer2} active={tool === 'edit'} onClick={() => onTool('edit')} />
          <ToolButton label="Add text" Icon={Type} active={tool === 'text'} onClick={() => onTool('text')} />
          <ToolButton label="Image" Icon={Image} onClick={onPicture} />
          <ToolButton label="Signature" Icon={PenLine} onClick={onSignature} />
          <ToolButton
            label="Highlight"
            Icon={Highlighter}
            active={tool === 'highlight'}
            onClick={() => onTool('highlight')}
          />
          {children}
        </>
      )}
      <div className="ml-auto flex items-center gap-1 text-sm text-gray-600">
        <ZoomButton label="Zoom out" Icon={ZoomOut} disabled={zoom <= ZOOMS[0]} onClick={() => onZoom(-1)} />
        <span className="w-12 text-center">{Math.round(zoom * 100)}%</span>
        <ZoomButton label="Zoom in" Icon={ZoomIn} disabled={zoom >= ZOOMS.at(-1)!} onClick={() => onZoom(1)} />
      </div>
    </div>
  );
}

interface ButtonProps {
  label: string;
  Icon: LucideIcon;
  onClick: () => void;
}

const ToolButton = ({ label, Icon, onClick, active = false }: ButtonProps & { active?: boolean }) => (
  <button
    onClick={onClick}
    aria-pressed={active}
    className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm ${active ? 'bg-brand-50 text-brand-600' : 'text-gray-700 hover:bg-gray-100'}`}
  >
    <Icon className="h-4 w-4" /> {label}
  </button>
);

const ZoomButton = ({ label, Icon, onClick, disabled }: ButtonProps & { disabled: boolean }) => (
  <button
    aria-label={label}
    disabled={disabled}
    onClick={onClick}
    className="rounded-lg p-1.5 hover:bg-gray-100 disabled:opacity-40"
  >
    <Icon className="h-4 w-4" />
  </button>
);
