import React, { useState, useCallback } from 'react';
import {
  FileText,
  Image,
  FileSpreadsheet,
  FileCode,
  Download,
  X,
  CheckCircle,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { FileDropzone } from '../components/common/FileDropzone';
import { Button } from '../components/common/Button';
import { conversionService } from '../services/conversionService';
import { saveAs } from 'file-saver';
import toast from 'react-hot-toast';

interface ConversionFile {
  id: string;
  file: File;
  type: string;
  status: 'pending' | 'converting' | 'completed' | 'error';
  error?: string;
  resultBlob?: Blob;
}

const getFileIcon = (type: string) => {
  switch (type) {
    case 'image':
      return <Image className="w-5 h-5 text-green-600" />;
    case 'office':
      return <FileSpreadsheet className="w-5 h-5 text-blue-600" />;
    case 'html':
    case 'markdown':
      return <FileCode className="w-5 h-5 text-purple-600" />;
    default:
      return <FileText className="w-5 h-5 text-gray-600" />;
  }
};

export const ConvertPage: React.FC = () => {
  const [files, setFiles] = useState<ConversionFile[]>([]);
  const [isConverting, setIsConverting] = useState(false);

  const handleFilesSelected = useCallback((selectedFiles: File[]) => {
    const newFiles: ConversionFile[] = selectedFiles.map((file) => ({
      id: `${file.name}-${Date.now()}-${Math.random()}`,
      file,
      type: conversionService.getFileType(file.name),
      status: 'pending',
    }));

    const validFiles = newFiles.filter((f) => f.type !== 'unknown' && f.type !== 'pdf');
    const invalidFiles = newFiles.filter((f) => f.type === 'unknown' || f.type === 'pdf');

    if (invalidFiles.length > 0) {
      toast.error(`${invalidFiles.length} file(s) cannot be converted`);
    }

    if (validFiles.length > 0) {
      setFiles((prev) => [...prev, ...validFiles]);
      toast.success(`Added ${validFiles.length} file(s)`);
    }
  }, []);

  const removeFile = (id: string) => {
    setFiles((prev) => prev.filter((f) => f.id !== id));
  };

  const convertFile = async (conversionFile: ConversionFile): Promise<ConversionFile> => {
    try {
      setFiles((prev) =>
        prev.map((f) => (f.id === conversionFile.id ? { ...f, status: 'converting' } : f))
      );

      const blob = await conversionService.convertFile(conversionFile.file);

      return { ...conversionFile, status: 'completed', resultBlob: blob };
    } catch (error) {
      return {
        ...conversionFile,
        status: 'error',
        error: error instanceof Error ? error.message : 'Conversion failed',
      };
    }
  };

  const handleConvertAll = async () => {
    const pendingFiles = files.filter((f) => f.status === 'pending');
    if (pendingFiles.length === 0) {
      toast.error('No files to convert');
      return;
    }

    setIsConverting(true);

    for (const file of pendingFiles) {
      const result = await convertFile(file);
      setFiles((prev) => prev.map((f) => (f.id === result.id ? result : f)));
    }

    setIsConverting(false);
    toast.success('Conversion complete!');
  };

  const handleDownload = (conversionFile: ConversionFile) => {
    if (conversionFile.resultBlob) {
      const pdfName = conversionFile.file.name.replace(/\.[^/.]+$/, '.pdf');
      saveAs(conversionFile.resultBlob, pdfName);
    }
  };

  const handleDownloadAll = () => {
    const completedFiles = files.filter((f) => f.status === 'completed' && f.resultBlob);
    completedFiles.forEach(handleDownload);
  };

  const supportedFormats = [
    { type: 'Images', formats: 'PNG, JPG, GIF, BMP, TIFF' },
    { type: 'Documents', formats: 'TXT, HTML, Markdown' },
    { type: 'Office', formats: 'DOCX, XLSX, PPTX (requires server)' },
  ];

  return (
    <div className="max-w-4xl mx-auto px-4 py-12">
      <div className="text-center mb-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">Convert to PDF</h1>
        <p className="text-gray-600">Convert various file formats to PDF</p>
      </div>

      {/* Supported Formats */}
      <div className="grid md:grid-cols-3 gap-4 mb-8">
        {supportedFormats.map(({ type, formats }) => (
          <div key={type} className="bg-white rounded-lg border p-4">
            <h3 className="font-medium text-gray-900">{type}</h3>
            <p className="text-sm text-gray-500 mt-1">{formats}</p>
          </div>
        ))}
      </div>

      {/* Drop Zone */}
      <FileDropzone
        onFilesSelected={handleFilesSelected}
        accept={{
          'image/*': ['.png', '.jpg', '.jpeg', '.gif', '.bmp', '.tiff'],
          'text/*': ['.txt', '.html', '.htm', '.md', '.markdown'],
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
          'application/vnd.openxmlformats-officedocument.presentationml.presentation': ['.pptx'],
        }}
        multiple
        className="mb-8"
      />

      {/* File List */}
      {files.length > 0 && (
        <div className="bg-white rounded-xl border shadow-sm mb-8">
          <div className="p-4 border-b bg-gray-50 rounded-t-xl flex justify-between items-center">
            <span className="font-medium text-gray-700">
              {files.length} file{files.length !== 1 ? 's' : ''}
            </span>
            <div className="flex gap-2">
              <Button variant="ghost" size="sm" onClick={() => setFiles([])}>
                Clear All
              </Button>
            </div>
          </div>

          <div className="divide-y">
            {files.map((conversionFile) => (
              <div key={conversionFile.id} className="flex items-center gap-4 p-4">
                <div className="w-10 h-10 bg-gray-50 rounded-lg flex items-center justify-center">
                  {getFileIcon(conversionFile.type)}
                </div>

                <div className="flex-1 min-w-0">
                  <p className="font-medium text-gray-900 truncate">
                    {conversionFile.file.name}
                  </p>
                  <p className="text-sm text-gray-500">
                    {conversionFile.type.toUpperCase()} •{' '}
                    {(conversionFile.file.size / 1024).toFixed(1)} KB
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {conversionFile.status === 'pending' && (
                    <span className="text-sm text-gray-500">Ready</span>
                  )}
                  {conversionFile.status === 'converting' && (
                    <Loader2 className="w-5 h-5 text-blue-600 animate-spin" />
                  )}
                  {conversionFile.status === 'completed' && (
                    <>
                      <CheckCircle className="w-5 h-5 text-green-600" />
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDownload(conversionFile)}
                      >
                        <Download className="w-4 h-4" />
                      </Button>
                    </>
                  )}
                  {conversionFile.status === 'error' && (
                    <div className="flex items-center gap-2">
                      <AlertCircle className="w-5 h-5 text-red-600" />
                      <span className="text-sm text-red-600" title={conversionFile.error}>
                        Failed
                      </span>
                    </div>
                  )}

                  <button
                    onClick={() => removeFile(conversionFile.id)}
                    className="p-1 text-gray-400 hover:text-red-600 transition-colors"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Action Buttons */}
      {files.length > 0 && (
        <div className="flex justify-center gap-4">
          <Button
            onClick={handleConvertAll}
            disabled={isConverting || files.every((f) => f.status !== 'pending')}
            isLoading={isConverting}
            size="lg"
          >
            Convert All
          </Button>

          {files.some((f) => f.status === 'completed') && (
            <Button variant="outline" size="lg" onClick={handleDownloadAll}>
              <Download className="w-5 h-5 mr-2" />
              Download All
            </Button>
          )}
        </div>
      )}
    </div>
  );
};
