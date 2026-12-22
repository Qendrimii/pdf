import React from 'react';
import {
  MousePointer,
  Type,
  Image,
  Pencil,
  Highlighter,
  Square,
  PenTool,
  Eraser,
  Undo,
  Redo,
  Download,
  Circle,
  Minus,
  RectangleHorizontal,
} from 'lucide-react';
import { useEditorStore } from '../../stores/editorStore';
import type { EditorTool } from '../../types';
import { cn } from '../../utils/cn';

interface ToolButtonProps {
  tool: EditorTool;
  icon: React.ReactNode;
  label: string;
}

const ToolButton: React.FC<ToolButtonProps> = ({ tool, icon, label }) => {
  const { activeTool, setActiveTool } = useEditorStore();

  return (
    <button
      onClick={() => setActiveTool(tool)}
      className={cn('toolbar-btn', activeTool === tool && 'active')}
      title={label}
    >
      {icon}
    </button>
  );
};

interface EditorToolbarProps {
  onSave?: () => void;
}

export const EditorToolbar: React.FC<EditorToolbarProps> = ({ onSave }) => {
  const {
    strokeColor,
    setStrokeColor,
    strokeWidth,
    setStrokeWidth,
    fontSize,
    setFontSize,
    shapeType,
    setShapeType,
    undo,
    redo,
    canUndo,
    canRedo,
  } = useEditorStore();

  return (
    <div className="flex items-center gap-4 p-3 bg-white border-b flex-wrap editor-toolbar">
      {/* Tool Selection */}
      <div className="flex items-center gap-1 border-r pr-4">
        <ToolButton tool="select" icon={<MousePointer className="w-5 h-5" />} label="Select & Move" />
        <ToolButton tool="text" icon={<Type className="w-5 h-5" />} label="Add Text" />
        <ToolButton tool="image" icon={<Image className="w-5 h-5" />} label="Insert Image" />
        <ToolButton tool="draw" icon={<Pencil className="w-5 h-5" />} label="Freehand Draw" />
        <ToolButton tool="highlight" icon={<Highlighter className="w-5 h-5" />} label="Highlight" />
        <ToolButton tool="shape" icon={<Square className="w-5 h-5" />} label="Add Shape" />
        <ToolButton tool="signature" icon={<PenTool className="w-5 h-5" />} label="Add Signature" />
        <ToolButton tool="whiteout" icon={<RectangleHorizontal className="w-5 h-5" />} label="Whiteout (Cover Text)" />
        <ToolButton tool="eraser" icon={<Eraser className="w-5 h-5" />} label="Delete Object" />
      </div>

      {/* Shape Type Selector */}
      <div className="flex items-center gap-1 border-r pr-4">
        <span className="text-xs text-gray-500 mr-1">Shape:</span>
        <button
          onClick={() => setShapeType('rectangle')}
          className={cn('toolbar-btn', shapeType === 'rectangle' && 'active')}
          title="Rectangle"
        >
          <Square className="w-4 h-4" />
        </button>
        <button
          onClick={() => setShapeType('circle')}
          className={cn('toolbar-btn', shapeType === 'circle' && 'active')}
          title="Circle"
        >
          <Circle className="w-4 h-4" />
        </button>
        <button
          onClick={() => setShapeType('line')}
          className={cn('toolbar-btn', shapeType === 'line' && 'active')}
          title="Line"
        >
          <Minus className="w-4 h-4" />
        </button>
      </div>

      {/* Color Picker */}
      <div className="flex items-center gap-2 border-r pr-4">
        <label className="text-sm text-gray-600">Color:</label>
        <input
          type="color"
          value={strokeColor}
          onChange={(e) => setStrokeColor(e.target.value)}
          className="w-8 h-8 rounded cursor-pointer"
        />
      </div>

      {/* Stroke Width */}
      <div className="flex items-center gap-2 border-r pr-4">
        <label className="text-sm text-gray-600">Size:</label>
        <input
          type="range"
          min="1"
          max="20"
          value={strokeWidth}
          onChange={(e) => setStrokeWidth(parseInt(e.target.value, 10))}
          className="w-20"
        />
        <span className="text-sm text-gray-600 w-6">{strokeWidth}</span>
      </div>

      {/* Font Size */}
      <div className="flex items-center gap-2 border-r pr-4">
        <label className="text-sm text-gray-600">Font:</label>
        <select
          value={fontSize}
          onChange={(e) => setFontSize(parseInt(e.target.value, 10))}
          className="border rounded px-2 py-1 text-sm"
        >
          {[8, 10, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48, 64, 72].map((size) => (
            <option key={size} value={size}>
              {size}px
            </option>
          ))}
        </select>
      </div>

      {/* Undo/Redo */}
      <div className="flex items-center gap-1 border-r pr-4">
        <button
          onClick={undo}
          disabled={!canUndo()}
          className="toolbar-btn disabled:opacity-50"
          title="Undo"
        >
          <Undo className="w-5 h-5" />
        </button>
        <button
          onClick={redo}
          disabled={!canRedo()}
          className="toolbar-btn disabled:opacity-50"
          title="Redo"
        >
          <Redo className="w-5 h-5" />
        </button>
      </div>

      {/* Save */}
      <button
        onClick={onSave}
        className="ml-auto flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
      >
        <Download className="w-4 h-4" />
        Save PDF
      </button>
    </div>
  );
};
