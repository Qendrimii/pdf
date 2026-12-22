import React, { useState, useCallback } from 'react';
import { FileText, X, GripVertical, Download, Plus } from 'lucide-react';
import { FileDropzone } from '../components/common/FileDropzone';
import { Button } from '../components/common/Button';
import { PDFDocument } from 'pdf-lib';
import { saveAs } from 'file-saver';
import toast from 'react-hot-toast';

interface PdfFile {
  id: string;
  file: File;
  pageCount: number;
}

export const MergePage: React.FC = () => {
  const [files, setFiles] = useState<PdfFile[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);

  const handleFilesSelected = useCallback(async (selectedFiles: File[]) => {
    const pdfFiles: PdfFile[] = [];

    for (const file of selectedFiles) {
      if (file.type === 'application/pdf') {
        try {
          const arrayBuffer = await file.arrayBuffer();
          const pdfDoc = await PDFDocument.load(arrayBuffer);
          pdfFiles.push({
            id: `${file.name}-${Date.now()}-${Math.random()}`,
            file,
            pageCount: pdfDoc.getPageCount(),
          });
        } catch (error) {
          toast.error(`Failed to load ${file.name}`);
        }
      }
    }

    if (pdfFiles.length > 0) {
      setFiles((prev) => [...prev, ...pdfFiles]);
      toast.success(`Added ${pdfFiles.length} file(s)`);
    }
  }, []);

  const removeFile = (id: string) => {
    setFiles((prev) => prev.filter((f) => f.id !== id));
  };

  const moveFile = (fromIndex: number, toIndex: number) => {
    setFiles((prev) => {
      const newFiles = [...prev];
      const [removed] = newFiles.splice(fromIndex, 1);
      newFiles.splice(toIndex, 0, removed);
      return newFiles;
    });
  };

  const handleMerge = async () => {
    if (files.length < 2) {
      toast.error('Please add at least 2 PDF files to merge');
      return;
    }

    setIsProcessing(true);
    try {
      const mergedPdf = await PDFDocument.create();

      for (const { file } of files) {
        const arrayBuffer = await file.arrayBuffer();
        const pdfDoc = await PDFDocument.load(arrayBuffer);
        const pages = await mergedPdf.copyPages(pdfDoc, pdfDoc.getPageIndices());
        pages.forEach((page) => mergedPdf.addPage(page));
      }

      const pdfBytes = await mergedPdf.save();
      const blob = new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' });
      saveAs(blob, 'merged.pdf');
      toast.success('PDFs merged successfully!');
    } catch (error) {
      toast.error('Failed to merge PDFs');
      console.error(error);
    } finally {
      setIsProcessing(false);
    }
  };

  const totalPages = files.reduce((sum, f) => sum + f.pageCount, 0);

  return (
    <div className="max-w-4xl mx-auto px-4 py-12">
      <div className="text-center mb-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">Merge PDF Files</h1>
        <p className="text-gray-600">
          Combine multiple PDF files into a single document
        </p>
      </div>

      {/* Drop Zone */}
      <FileDropzone
        onFilesSelected={handleFilesSelected}
        accept={{ 'application/pdf': ['.pdf'] }}
        multiple
        className="mb-8"
      >
        <div className="flex flex-col items-center gap-3 py-6">
          <Plus className="w-10 h-10 text-blue-600" />
          <p className="text-gray-700 font-medium">Add PDF files</p>
          <p className="text-sm text-gray-500">Drop files or click to browse</p>
        </div>
      </FileDropzone>

      {/* File List */}
      {files.length > 0 && (
        <div className="bg-white rounded-xl border shadow-sm mb-8">
          <div className="p-4 border-b bg-gray-50 rounded-t-xl">
            <div className="flex justify-between items-center">
              <span className="font-medium text-gray-700">
                {files.length} file{files.length !== 1 ? 's' : ''} • {totalPages} total pages
              </span>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setFiles([])}
                className="text-red-600 hover:text-red-700 hover:bg-red-50"
              >
                Clear All
              </Button>
            </div>
          </div>

          <div className="divide-y">
            {files.map((pdfFile, index) => (
              <div
                key={pdfFile.id}
                className="flex items-center gap-4 p-4 hover:bg-gray-50"
              >
                <button className="cursor-grab text-gray-400 hover:text-gray-600">
                  <GripVertical className="w-5 h-5" />
                </button>

                <div className="w-10 h-10 bg-red-50 rounded-lg flex items-center justify-center">
                  <FileText className="w-5 h-5 text-red-600" />
                </div>

                <div className="flex-1 min-w-0">
                  <p className="font-medium text-gray-900 truncate">
                    {pdfFile.file.name}
                  </p>
                  <p className="text-sm text-gray-500">
                    {pdfFile.pageCount} page{pdfFile.pageCount !== 1 ? 's' : ''} •{' '}
                    {(pdfFile.file.size / 1024 / 1024).toFixed(2)} MB
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => index > 0 && moveFile(index, index - 1)}
                    disabled={index === 0}
                    className="p-1 text-gray-400 hover:text-gray-600 disabled:opacity-30"
                  >
                    ↑
                  </button>
                  <button
                    onClick={() => index < files.length - 1 && moveFile(index, index + 1)}
                    disabled={index === files.length - 1}
                    className="p-1 text-gray-400 hover:text-gray-600 disabled:opacity-30"
                  >
                    ↓
                  </button>
                  <button
                    onClick={() => removeFile(pdfFile.id)}
                    className="p-2 text-gray-400 hover:text-red-600 transition-colors"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Merge Button */}
      <div className="flex justify-center">
        <Button
          onClick={handleMerge}
          disabled={files.length < 2 || isProcessing}
          isLoading={isProcessing}
          size="lg"
          leftIcon={<Download className="w-5 h-5" />}
        >
          Merge & Download
        </Button>
      </div>
    </div>
  );
};
