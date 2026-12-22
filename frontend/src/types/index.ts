export interface DocumentInfo {
  documentId: string;
  pageCount: number;
  title?: string;
  author?: string;
  creationDate?: string;
  fileSize: number;
}

export interface PageInfo {
  pageNumber: number;
  width: number;
  height: number;
}

export interface TextAnnotation {
  id: string;
  type: 'text';
  pageNumber: number;
  text: string;
  x: number;
  y: number;
  fontSize: number;
  fontFamily: string;
  color: string;
}

export interface ImageAnnotation {
  id: string;
  type: 'image';
  pageNumber: number;
  imageBase64: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DrawingAnnotation {
  id: string;
  type: 'drawing';
  pageNumber: number;
  path: string;
  strokeColor: string;
  strokeWidth: number;
}

export interface ShapeAnnotation {
  id: string;
  type: 'shape';
  pageNumber: number;
  shapeType: 'rectangle' | 'circle' | 'arrow' | 'line';
  x: number;
  y: number;
  width: number;
  height: number;
  strokeColor: string;
  fillColor?: string;
  strokeWidth: number;
}

export interface HighlightAnnotation {
  id: string;
  type: 'highlight';
  pageNumber: number;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  opacity: number;
}

export type Annotation =
  | TextAnnotation
  | ImageAnnotation
  | DrawingAnnotation
  | ShapeAnnotation
  | HighlightAnnotation;

export interface WatermarkOptions {
  text?: string;
  imageBase64?: string;
  opacity: number;
  position: 'center' | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'tiled';
  pages?: number[];
  fontSize?: number;
  color?: string;
  rotation?: number;
}

export interface SplitRange {
  start: number;
  end: number;
}

export type EditorTool =
  | 'select'
  | 'text'
  | 'image'
  | 'draw'
  | 'highlight'
  | 'shape'
  | 'signature'
  | 'eraser'
  | 'whiteout';

export interface EditorState {
  activeTool: EditorTool;
  strokeColor: string;
  fillColor: string;
  strokeWidth: number;
  fontSize: number;
  fontFamily: string;
  shapeType: 'rectangle' | 'circle' | 'arrow' | 'line';
}

export interface ConversionFile {
  id: string;
  file: File;
  status: 'pending' | 'converting' | 'completed' | 'error';
  progress: number;
  error?: string;
  resultUrl?: string;
}
