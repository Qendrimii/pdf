import { create } from 'zustand';
import type { DocumentInfo } from '../types';

interface DocumentState {
  currentFile: File | null;
  documentInfo: DocumentInfo | null;
  currentPage: number;
  totalPages: number;
  zoom: number;
  isLoading: boolean;
  error: string | null;

  setFile: (file: File | null) => void;
  setDocumentInfo: (info: DocumentInfo | null) => void;
  setCurrentPage: (page: number) => void;
  setTotalPages: (pages: number) => void;
  setZoom: (zoom: number) => void;
  zoomIn: () => void;
  zoomOut: () => void;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;
  reset: () => void;
}

const initialState = {
  currentFile: null,
  documentInfo: null,
  currentPage: 1,
  totalPages: 0,
  zoom: 1,
  isLoading: false,
  error: null,
};

export const useDocumentStore = create<DocumentState>((set) => ({
  ...initialState,

  setFile: (file) => set({ currentFile: file }),
  setDocumentInfo: (info) => set({ documentInfo: info }),
  setCurrentPage: (page) => set({ currentPage: page }),
  setTotalPages: (pages) => set({ totalPages: pages }),
  setZoom: (zoom) => set({ zoom: Math.min(Math.max(zoom, 0.25), 4) }),
  zoomIn: () => set((state) => ({ zoom: Math.min(state.zoom + 0.25, 4) })),
  zoomOut: () => set((state) => ({ zoom: Math.max(state.zoom - 0.25, 0.25) })),
  setLoading: (loading) => set({ isLoading: loading }),
  setError: (error) => set({ error }),
  reset: () => set(initialState),
}));
