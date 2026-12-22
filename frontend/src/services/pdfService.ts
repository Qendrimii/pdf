import api from './api';
import type { DocumentInfo, WatermarkOptions, SplitRange } from '../types';

export const pdfService = {
  async uploadPdf(file: File): Promise<DocumentInfo> {
    const formData = new FormData();
    formData.append('file', file);

    const response = await api.post('/pdf/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },

  async getDocumentInfo(file: File): Promise<DocumentInfo> {
    const formData = new FormData();
    formData.append('file', file);

    const response = await api.post('/pdf/info', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },

  async mergePdfs(files: File[]): Promise<Blob> {
    const formData = new FormData();
    files.forEach((file) => formData.append('files', file));

    const response = await api.post('/pdf/merge', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      responseType: 'blob',
    });
    return response.data;
  },

  async splitPdf(file: File, ranges: SplitRange[] | 'all'): Promise<Blob> {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('ranges', typeof ranges === 'string' ? ranges : JSON.stringify(ranges));

    const response = await api.post('/pdf/split', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      responseType: 'blob',
    });
    return response.data;
  },

  async rotatePdf(file: File, rotations: { pageNumber: number; degrees: number }[]): Promise<Blob> {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('rotations', JSON.stringify({ rotations }));

    const response = await api.post('/pdf/rotate', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      responseType: 'blob',
    });
    return response.data;
  },

  async addWatermark(file: File, options: WatermarkOptions): Promise<Blob> {
    const formData = new FormData();
    formData.append('file', file);
    Object.entries(options).forEach(([key, value]) => {
      formData.append(key, typeof value === 'object' ? JSON.stringify(value) : String(value));
    });

    const response = await api.post('/pdf/add-watermark', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      responseType: 'blob',
    });
    return response.data;
  },

  async extractPages(file: File, pages: number[]): Promise<Blob> {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('pages', JSON.stringify(pages));

    const response = await api.post('/pdf/extract-pages', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      responseType: 'blob',
    });
    return response.data;
  },

  async reorderPages(file: File, newOrder: number[]): Promise<Blob> {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('newOrder', JSON.stringify(newOrder));

    const response = await api.post('/pdf/reorder', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      responseType: 'blob',
    });
    return response.data;
  },

  async deletePage(file: File, pageNumber: number): Promise<Blob> {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('pageNumber', String(pageNumber));

    const response = await api.post('/pdf/delete-page', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      responseType: 'blob',
    });
    return response.data;
  },
};

export default pdfService;
