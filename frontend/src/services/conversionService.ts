import api from './api';

export interface ConversionOptions {
  pageSize?: 'A4' | 'Letter';
  margin?: number;
}

export const conversionService = {
  async convertFile(file: File): Promise<Blob> {
    const formData = new FormData();
    formData.append('file', file);

    const response = await api.post('/convert/auto', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      responseType: 'blob',
    });
    return response.data;
  },

  async convertImageToPdf(file: File, options?: ConversionOptions): Promise<Blob> {
    const formData = new FormData();
    formData.append('file', file);
    if (options?.pageSize) formData.append('pageSize', options.pageSize);
    if (options?.margin) formData.append('margin', String(options.margin));

    const response = await api.post('/convert/image-to-pdf', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      responseType: 'blob',
    });
    return response.data;
  },

  async convertImagesToPdf(files: File[], options?: ConversionOptions): Promise<Blob> {
    const formData = new FormData();
    files.forEach((file) => formData.append('files', file));
    if (options?.pageSize) formData.append('pageSize', options.pageSize);
    if (options?.margin) formData.append('margin', String(options.margin));

    const response = await api.post('/convert/images-to-pdf', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      responseType: 'blob',
    });
    return response.data;
  },

  async convertTextToPdf(file: File): Promise<Blob> {
    const formData = new FormData();
    formData.append('file', file);

    const response = await api.post('/convert/text-to-pdf', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      responseType: 'blob',
    });
    return response.data;
  },

  async convertHtmlToPdf(file: File): Promise<Blob> {
    const formData = new FormData();
    formData.append('file', file);

    const response = await api.post('/convert/html-to-pdf', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      responseType: 'blob',
    });
    return response.data;
  },

  async convertMarkdownToPdf(file: File): Promise<Blob> {
    const formData = new FormData();
    formData.append('file', file);

    const response = await api.post('/convert/markdown-to-pdf', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      responseType: 'blob',
    });
    return response.data;
  },

  async convertOfficeToPdf(file: File): Promise<Blob> {
    const formData = new FormData();
    formData.append('file', file);

    const response = await api.post('/convert/office-to-pdf', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      responseType: 'blob',
    });
    return response.data;
  },

  async batchConvert(files: File[]): Promise<Blob> {
    const formData = new FormData();
    files.forEach((file) => formData.append('files', file));

    const response = await api.post('/convert/batch', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      responseType: 'blob',
    });
    return response.data;
  },

  getFileType(filename: string): string {
    const ext = filename.split('.').pop()?.toLowerCase() || '';
    const imageExtensions = ['png', 'jpg', 'jpeg', 'gif', 'bmp', 'tiff', 'webp'];
    const officeExtensions = ['docx', 'xlsx', 'pptx', 'doc', 'xls', 'ppt'];
    const textExtensions = ['txt'];
    const htmlExtensions = ['html', 'htm'];
    const markdownExtensions = ['md', 'markdown'];

    if (imageExtensions.includes(ext)) return 'image';
    if (officeExtensions.includes(ext)) return 'office';
    if (textExtensions.includes(ext)) return 'text';
    if (htmlExtensions.includes(ext)) return 'html';
    if (markdownExtensions.includes(ext)) return 'markdown';
    if (ext === 'pdf') return 'pdf';
    return 'unknown';
  },
};

export default conversionService;
