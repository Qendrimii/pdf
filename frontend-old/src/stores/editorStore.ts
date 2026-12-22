import { create } from 'zustand';
import type { EditorTool, Annotation } from '../types';

interface HistoryState {
  annotations: Map<number, Annotation[]>;
}

interface EditorState {
  activeTool: EditorTool;
  strokeColor: string;
  fillColor: string;
  strokeWidth: number;
  fontSize: number;
  fontFamily: string;
  shapeType: 'rectangle' | 'circle' | 'arrow' | 'line';
  annotations: Map<number, Annotation[]>;
  selectedAnnotationId: string | null;
  undoStack: HistoryState[];
  redoStack: HistoryState[];

  setActiveTool: (tool: EditorTool) => void;
  setStrokeColor: (color: string) => void;
  setFillColor: (color: string) => void;
  setStrokeWidth: (width: number) => void;
  setFontSize: (size: number) => void;
  setFontFamily: (family: string) => void;
  setShapeType: (type: 'rectangle' | 'circle' | 'arrow' | 'line') => void;
  addAnnotation: (pageNumber: number, annotation: Annotation) => void;
  removeAnnotation: (pageNumber: number, annotationId: string) => void;
  updateAnnotation: (pageNumber: number, annotationId: string, updates: Partial<Annotation>) => void;
  getPageAnnotations: (pageNumber: number) => Annotation[];
  setSelectedAnnotation: (id: string | null) => void;
  undo: () => void;
  redo: () => void;
  canUndo: () => boolean;
  canRedo: () => boolean;
  clearAnnotations: () => void;
}

// Helper to deep clone the annotations map
const cloneAnnotations = (annotations: Map<number, Annotation[]>): Map<number, Annotation[]> => {
  const newMap = new Map<number, Annotation[]>();
  for (const [key, value] of annotations.entries()) {
    newMap.set(key, [...value.map(a => ({ ...a }))]);
  }
  return newMap;
};

export const useEditorStore = create<EditorState>((set, get) => ({
  activeTool: 'select',
  strokeColor: '#000000',
  fillColor: 'transparent',
  strokeWidth: 2,
  fontSize: 16,
  fontFamily: 'Helvetica',
  shapeType: 'rectangle',
  annotations: new Map(),
  selectedAnnotationId: null,
  undoStack: [],
  redoStack: [],

  setActiveTool: (tool) => set({ activeTool: tool }),
  setStrokeColor: (color) => set({ strokeColor: color }),
  setFillColor: (color) => set({ fillColor: color }),
  setStrokeWidth: (width) => set({ strokeWidth: width }),
  setFontSize: (size) => set({ fontSize: size }),
  setFontFamily: (family) => set({ fontFamily: family }),
  setShapeType: (type) => set({ shapeType: type }),

  addAnnotation: (pageNumber, annotation) => {
    const { annotations, undoStack } = get();

    // Save current state to undo stack
    const currentState: HistoryState = {
      annotations: cloneAnnotations(annotations),
    };

    const pageAnnotations = annotations.get(pageNumber) || [];
    const newAnnotations = new Map(annotations);
    newAnnotations.set(pageNumber, [...pageAnnotations, annotation]);

    set({
      annotations: newAnnotations,
      undoStack: [...undoStack, currentState],
      redoStack: [], // Clear redo stack on new action
    });
  },

  removeAnnotation: (pageNumber, annotationId) => {
    const { annotations, undoStack } = get();

    // Save current state to undo stack
    const currentState: HistoryState = {
      annotations: cloneAnnotations(annotations),
    };

    const pageAnnotations = annotations.get(pageNumber) || [];
    const newAnnotations = new Map(annotations);
    newAnnotations.set(
      pageNumber,
      pageAnnotations.filter((a) => a.id !== annotationId)
    );

    set({
      annotations: newAnnotations,
      undoStack: [...undoStack, currentState],
      redoStack: [],
    });
  },

  updateAnnotation: (pageNumber, annotationId, updates) => {
    const { annotations, undoStack } = get();

    // Save current state to undo stack
    const currentState: HistoryState = {
      annotations: cloneAnnotations(annotations),
    };

    const pageAnnotations = annotations.get(pageNumber) || [];
    const newAnnotations = new Map(annotations);
    newAnnotations.set(
      pageNumber,
      pageAnnotations.map((a) =>
        a.id === annotationId ? { ...a, ...updates } : a
      ) as Annotation[]
    );

    set({
      annotations: newAnnotations,
      undoStack: [...undoStack, currentState],
      redoStack: [],
    });
  },

  getPageAnnotations: (pageNumber) => {
    const { annotations } = get();
    return annotations.get(pageNumber) || [];
  },

  setSelectedAnnotation: (id) => set({ selectedAnnotationId: id }),

  undo: () => {
    const { undoStack, annotations, redoStack } = get();

    if (undoStack.length === 0) return;

    // Save current state to redo stack
    const currentState: HistoryState = {
      annotations: cloneAnnotations(annotations),
    };

    // Pop the last state from undo stack
    const previousState = undoStack[undoStack.length - 1];
    const newUndoStack = undoStack.slice(0, -1);

    set({
      annotations: previousState.annotations,
      undoStack: newUndoStack,
      redoStack: [...redoStack, currentState],
    });
  },

  redo: () => {
    const { redoStack, annotations, undoStack } = get();

    if (redoStack.length === 0) return;

    // Save current state to undo stack
    const currentState: HistoryState = {
      annotations: cloneAnnotations(annotations),
    };

    // Pop the last state from redo stack
    const nextState = redoStack[redoStack.length - 1];
    const newRedoStack = redoStack.slice(0, -1);

    set({
      annotations: nextState.annotations,
      undoStack: [...undoStack, currentState],
      redoStack: newRedoStack,
    });
  },

  canUndo: () => {
    return get().undoStack.length > 0;
  },

  canRedo: () => {
    return get().redoStack.length > 0;
  },

  clearAnnotations: () => set({
    annotations: new Map(),
    undoStack: [],
    redoStack: [],
  }),
}));
