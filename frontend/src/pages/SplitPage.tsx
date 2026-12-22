import React, { useState, useCallback } from 'react';
import { FileText, Download, Scissors } from 'lucide-react';
import { FileDropzone } from '../components/common/FileDropzone';
import { Button } from '../components/common/Button';
import { PDFDocument } from 'pdf-lib';
import { saveAs } from 'file-saver';
import JSZip from 'jszip';
import toast from 'react-hot-toast';

type SplitMode = 'all' | 'range' | 'extract';

export const SplitPage: React.FC = () => {
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [splitMode, setSplitMode] = useState<SplitMode>('all');
  const [rangeStart, setRangeStart] = useState(1);
  const [rangeEnd, setRangeEnd] = useState(1);
  const [selectedPages, setSelectedPages] = useState<number[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);

  const handleFileSelected = useCallback(async (files: File[]) => {
    const selectedFile = files[0];
    if (selectedFile && selectedFile.type === 'application/pdf') {
      try {
        const arrayBuffer = await selectedFile.arrayBuffer();
        const pdfDoc = await PDFDocument.load(arrayBuffer);
        const pages = pdfDoc.getPageCount();
        setFile(selectedFile);
        setPageCount(pages);
        setRangeEnd(pages);
        setSelectedPages([]);
        toast.success(`Loaded PDF with ${pages} pages`);
      } catch (error) {
        toast.error('Failed to load PDF');
      }
    }
  }, []);

  const togglePageSelection = (page: number) => {
    setSelectedPages((prev) =>
      prev.includes(page) ? prev.filter((p) => p !== page) : [...prev, page].sort((a, b) => a - b)
    );
  };

  const handleSplit = async () => {
    if (!file) return;

    setIsProcessing(true);
    try {
      const arrayBuffer = await file.arrayBuffer();
      const srcDoc = await PDFDocument.load(arrayBuffer);
      const zip = new JSZip();

      if (splitMode === 'all') {
        // Split into individual pages
        for (let i = 0; i < pageCount; i++) {
          const newDoc = await PDFDocument.create();
          const [page] = await newDoc.copyPages(srcDoc, [i]);
          newDoc.addPage(page);
          const pdfBytes = await newDoc.save();
          zip.file(`page_${i + 1}.pdf`, pdfBytes);
        }
      } else if (splitMode === 'range') {
        // Extract a range of pages
        const newDoc = await PDFDocument.create();
        for (let i = rangeStart - 1; i < rangeEnd && i < pageCount; i++) {
          const [page] = await newDoc.copyPages(srcDoc, [i]);
          newDoc.addPage(page);
        }
        const pdfBytes = await newDoc.save();
        const blob = new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' });
        saveAs(blob, `pages_${rangeStart}-${rangeEnd}.pdf`);
        toast.success('Pages extracted successfully!');
        setIsProcessing(false);
        return;
      } else if (splitMode === 'extract') {
        // Extract selected pages
        if (selectedPages.length === 0) {
          toast.error('Please select at least one page');
          setIsProcessing(false);
          return;
        }
        const newDoc = await PDFDocument.create();
        for (const pageNum of selectedPages) {
          const [page] = await newDoc.copyPages(srcDoc, [pageNum - 1]);
          newDoc.addPage(page);
        }
        const pdfBytes = await newDoc.save();
        const blob = new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' });
        saveAs(blob, `extracted_pages.pdf`);
        toast.success('Pages extracted successfully!');
        setIsProcessing(false);
        return;
      }

      // Generate ZIP for 'all' mode
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      saveAs(zipBlob, 'split_pages.zip');
      toast.success('PDF split successfully!');
    } catch (error) {
      toast.error('Failed to split PDF');
      console.error(error);
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-12">
      <div className="text-center mb-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">Split PDF</h1>
        <p className="text-gray-600">
          Extract pages or split your PDF into multiple files
        </p>
      </div>

      {!file ? (
        <FileDropzone
          onFilesSelected={handleFileSelected}
          accept={{ 'application/pdf': ['.pdf'] }}
          className="max-w-xl mx-auto"
        >
          <div className="flex flex-col items-center gap-3 py-8">
            <Scissors className="w-12 h-12 text-blue-600" />
            <p className="text-gray-700 font-medium">Drop your PDF here</p>
            <p className="text-sm text-gray-500">or click to browse</p>
          </div>
        </FileDropzone>
      ) : (
        <div className="space-y-8">
          {/* File Info */}
          <div className="bg-white rounded-xl border p-4 flex items-center gap-4">
            <div className="w-12 h-12 bg-red-50 rounded-lg flex items-center justify-center">
              <FileText className="w-6 h-6 text-red-600" />
            </div>
            <div className="flex-1">
              <p className="font-medium text-gray-900">{file.name}</p>
              <p className="text-sm text-gray-500">{pageCount} pages</p>
            </div>
            <Button variant="outline" size="sm" onClick={() => setFile(null)}>
              Change File
            </Button>
          </div>

          {/* Split Mode Selection */}
          <div className="bg-white rounded-xl border p-6">
            <h2 className="font-semibold text-gray-900 mb-4">Split Mode</h2>
            <div className="grid md:grid-cols-3 gap-4">
              <button
                onClick={() => setSplitMode('all')}
                className={`p-4 rounded-lg border-2 text-left transition-colors ${
                  splitMode === 'all'
                    ? 'border-blue-500 bg-blue-50'
                    : 'border-gray-200 hover:border-gray-300'
                }`}
              >
                <h3 className="font-medium text-gray-900">Split All Pages</h3>
                <p className="text-sm text-gray-500 mt-1">
                  Create a separate PDF for each page
                </p>
              </button>

              <button
                onClick={() => setSplitMode('range')}
                className={`p-4 rounded-lg border-2 text-left transition-colors ${
                  splitMode === 'range'
                    ? 'border-blue-500 bg-blue-50'
                    : 'border-gray-200 hover:border-gray-300'
                }`}
              >
                <h3 className="font-medium text-gray-900">Extract Range</h3>
                <p className="text-sm text-gray-500 mt-1">
                  Extract a range of consecutive pages
                </p>
              </button>

              <button
                onClick={() => setSplitMode('extract')}
                className={`p-4 rounded-lg border-2 text-left transition-colors ${
                  splitMode === 'extract'
                    ? 'border-blue-500 bg-blue-50'
                    : 'border-gray-200 hover:border-gray-300'
                }`}
              >
                <h3 className="font-medium text-gray-900">Select Pages</h3>
                <p className="text-sm text-gray-500 mt-1">
                  Pick specific pages to extract
                </p>
              </button>
            </div>

            {/* Range Input */}
            {splitMode === 'range' && (
              <div className="mt-6 flex items-center gap-4">
                <label className="text-sm text-gray-600">From page:</label>
                <input
                  type="number"
                  min={1}
                  max={pageCount}
                  value={rangeStart}
                  onChange={(e) => setRangeStart(parseInt(e.target.value, 10) || 1)}
                  className="w-20 px-3 py-2 border rounded-lg"
                />
                <label className="text-sm text-gray-600">to:</label>
                <input
                  type="number"
                  min={rangeStart}
                  max={pageCount}
                  value={rangeEnd}
                  onChange={(e) => setRangeEnd(parseInt(e.target.value, 10) || pageCount)}
                  className="w-20 px-3 py-2 border rounded-lg"
                />
              </div>
            )}

            {/* Page Selection */}
            {splitMode === 'extract' && (
              <div className="mt-6">
                <p className="text-sm text-gray-600 mb-3">
                  Click to select pages ({selectedPages.length} selected)
                </p>
                <div className="flex flex-wrap gap-2">
                  {Array.from({ length: pageCount }, (_, i) => i + 1).map((page) => (
                    <button
                      key={page}
                      onClick={() => togglePageSelection(page)}
                      className={`w-10 h-10 rounded-lg border-2 text-sm font-medium transition-colors ${
                        selectedPages.includes(page)
                          ? 'border-blue-500 bg-blue-500 text-white'
                          : 'border-gray-200 hover:border-gray-300'
                      }`}
                    >
                      {page}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Split Button */}
          <div className="flex justify-center">
            <Button
              onClick={handleSplit}
              isLoading={isProcessing}
              size="lg"
              leftIcon={<Download className="w-5 h-5" />}
            >
              {splitMode === 'all' ? 'Split & Download ZIP' : 'Extract & Download'}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};
