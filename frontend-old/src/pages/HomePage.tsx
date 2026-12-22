import React, { useState, useCallback, useRef } from 'react';
import { FileText, Upload, Edit, Merge, Scissors, Image } from 'lucide-react';
import { FileDropzone } from '../components/common/FileDropzone';
import { PDFViewer } from '../components/pdf-viewer/PDFViewer';
import type { PageCanvasHandle } from '../components/pdf-viewer/PageCanvas';
import { EditorToolbar } from '../components/editor/EditorToolbar';
import { useDocumentStore } from '../stores/documentStore';
import { useEditorStore } from '../stores/editorStore';
import { Button } from '../components/common/Button';
import { PDFDocument, rgb } from 'pdf-lib';
import { saveAs } from 'file-saver';
import toast from 'react-hot-toast';

const features = [
  {
    icon: Edit,
    title: 'Edit PDF',
    description: 'Add text, images, drawings, and annotations',
  },
  {
    icon: Merge,
    title: 'Merge PDFs',
    description: 'Combine multiple PDFs into one document',
  },
  {
    icon: Scissors,
    title: 'Split PDF',
    description: 'Extract pages or split into multiple files',
  },
  {
    icon: Image,
    title: 'Convert Files',
    description: 'Convert images, docs, and more to PDF',
  },
];

// Helper to convert hex color to RGB values (0-1 range)
const hexToRgb = (hex: string): { r: number; g: number; b: number } => {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result
    ? {
        r: parseInt(result[1], 16) / 255,
        g: parseInt(result[2], 16) / 255,
        b: parseInt(result[3], 16) / 255,
      }
    : { r: 0, g: 0, b: 0 };
};

export const HomePage: React.FC = () => {
  const { currentFile, setFile, reset, zoom } = useDocumentStore();
  const { annotations, clearAnnotations } = useEditorStore();
  const [isProcessing, setIsProcessing] = useState(false);
  const canvasRefsMap = useRef<Map<number, PageCanvasHandle>>(new Map());

  const handleFileSelected = useCallback(
    (files: File[]) => {
      const file = files[0];
      if (file && file.type === 'application/pdf') {
        setFile(file);
        clearAnnotations();
        toast.success('PDF loaded successfully!');
      } else {
        toast.error('Please select a valid PDF file');
      }
    },
    [setFile, clearAnnotations]
  );

  const handleCanvasRef = useCallback((handle: PageCanvasHandle | null, pageNumber: number) => {
    if (handle) {
      canvasRefsMap.current.set(pageNumber, handle);
    } else {
      canvasRefsMap.current.delete(pageNumber);
    }
  }, []);

  const handleSave = async () => {
    if (!currentFile) return;

    setIsProcessing(true);
    try {
      const arrayBuffer = await currentFile.arrayBuffer();
      const pdfDoc = await PDFDocument.load(arrayBuffer);
      const pages = pdfDoc.getPages();

      // First, embed all canvas content as images (for drawings)
      const processedPages = new Set<number>();

      for (const [pageNumber, canvasHandle] of canvasRefsMap.current.entries()) {
        const pageIndex = pageNumber - 1;
        if (pageIndex < 0 || pageIndex >= pages.length) continue;

        try {
          const dataUrl = canvasHandle.getDataUrl();
          if (dataUrl && dataUrl.length > 100) { // Check if canvas has content
            const page = pages[pageIndex];
            const { width: pageWidth, height: pageHeight } = page.getSize();
            const base64Data = dataUrl.split(',')[1];
            const canvasImage = await pdfDoc.embedPng(
              Uint8Array.from(atob(base64Data), c => c.charCodeAt(0))
            );
            page.drawImage(canvasImage, {
              x: 0,
              y: 0,
              width: pageWidth,
              height: pageHeight,
              opacity: 1,
            });
            processedPages.add(pageNumber);
          }
        } catch (e) {
          console.error('Failed to embed canvas for page', pageNumber, e);
        }
      }

      // Apply non-drawing annotations from store
      for (const [pageNumber, pageAnnotations] of annotations.entries()) {
        // Skip if we already processed this page's canvas
        if (processedPages.has(pageNumber)) continue;

        const pageIndex = pageNumber - 1;
        if (pageIndex < 0 || pageIndex >= pages.length) continue;

        const page = pages[pageIndex];
        const { height: pageHeight } = page.getSize();

        // Calculate scale factor (canvas dimensions vs actual PDF dimensions)
        const scaleFactor = 1 / zoom;

        for (const annotation of pageAnnotations) {
          if (annotation.type === 'drawing') continue; // Skip drawings, handled by canvas

          switch (annotation.type) {
            case 'text': {
              const color = hexToRgb(annotation.color);
              // PDF coordinates are from bottom-left, canvas from top-left
              const y = pageHeight - (annotation.y * scaleFactor);
              page.drawText(annotation.text, {
                x: annotation.x * scaleFactor,
                y,
                size: annotation.fontSize * scaleFactor,
                color: rgb(color.r, color.g, color.b),
              });
              break;
            }

            case 'shape': {
              const strokeColor = hexToRgb(annotation.strokeColor);
              const x = annotation.x * scaleFactor;
              const y = pageHeight - (annotation.y * scaleFactor) - (annotation.height * scaleFactor);

              if (annotation.shapeType === 'rectangle') {
                page.drawRectangle({
                  x,
                  y,
                  width: annotation.width * scaleFactor,
                  height: annotation.height * scaleFactor,
                  borderColor: rgb(strokeColor.r, strokeColor.g, strokeColor.b),
                  borderWidth: annotation.strokeWidth,
                });
              } else if (annotation.shapeType === 'circle') {
                const radius = (annotation.width * scaleFactor) / 2;
                page.drawEllipse({
                  x: x + radius,
                  y: y + radius,
                  xScale: radius,
                  yScale: radius,
                  borderColor: rgb(strokeColor.r, strokeColor.g, strokeColor.b),
                  borderWidth: annotation.strokeWidth,
                });
              } else if (annotation.shapeType === 'line') {
                page.drawLine({
                  start: { x, y: pageHeight - (annotation.y * scaleFactor) },
                  end: { x: x + (annotation.width * scaleFactor), y: pageHeight - (annotation.y * scaleFactor) },
                  color: rgb(strokeColor.r, strokeColor.g, strokeColor.b),
                  thickness: annotation.strokeWidth,
                });
              }
              break;
            }

            case 'highlight': {
              const color = hexToRgb(annotation.color);
              const y = pageHeight - (annotation.y * scaleFactor) - (annotation.height * scaleFactor);
              page.drawRectangle({
                x: annotation.x * scaleFactor,
                y,
                width: annotation.width * scaleFactor,
                height: annotation.height * scaleFactor,
                color: rgb(color.r, color.g, color.b),
                opacity: annotation.opacity,
              });
              break;
            }

            case 'image': {
              try {
                // Handle base64 image data
                const imageData = annotation.imageBase64;
                let image;

                if (imageData.includes('data:image/png')) {
                  const base64Data = imageData.split(',')[1];
                  image = await pdfDoc.embedPng(Uint8Array.from(atob(base64Data), c => c.charCodeAt(0)));
                } else if (imageData.includes('data:image/jpeg') || imageData.includes('data:image/jpg')) {
                  const base64Data = imageData.split(',')[1];
                  image = await pdfDoc.embedJpg(Uint8Array.from(atob(base64Data), c => c.charCodeAt(0)));
                } else {
                  // Try PNG as default
                  const base64Data = imageData.split(',')[1] || imageData;
                  image = await pdfDoc.embedPng(Uint8Array.from(atob(base64Data), c => c.charCodeAt(0)));
                }

                const y = pageHeight - (annotation.y * scaleFactor) - (annotation.height * scaleFactor);
                page.drawImage(image, {
                  x: annotation.x * scaleFactor,
                  y,
                  width: annotation.width * scaleFactor,
                  height: annotation.height * scaleFactor,
                });
              } catch (imgError) {
                console.error('Failed to embed image:', imgError);
              }
              break;
            }
          }
        }
      }

      const pdfBytes = await pdfDoc.save();
      const blob = new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' });
      saveAs(blob, `edited-${currentFile.name}`);
      toast.success('PDF saved successfully!');
    } catch (error) {
      toast.error('Failed to save PDF');
      console.error(error);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleNewFile = () => {
    reset();
    clearAnnotations();
  };

  if (currentFile) {
    return (
      <div className="h-[calc(100vh-64px)] flex flex-col">
        <EditorToolbar onSave={handleSave} />
        <div className="flex-1 overflow-hidden relative">
          {isProcessing && (
            <div className="absolute inset-0 bg-white/80 z-50 flex items-center justify-center">
              <div className="text-center">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto" />
                <p className="mt-2 text-gray-600">Processing...</p>
              </div>
            </div>
          )}
          <PDFViewer file={currentFile} onCanvasRef={handleCanvasRef} />
        </div>
        <div className="p-3 bg-white border-t flex justify-between items-center">
          <Button variant="outline" onClick={handleNewFile}>
            Open New File
          </Button>
          <span className="text-sm text-gray-500">{currentFile.name}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-12">
      {/* Hero Section */}
      <div className="text-center mb-12">
        <h1 className="text-4xl font-bold text-gray-900 mb-4">
          Professional PDF Editor
        </h1>
        <p className="text-lg text-gray-600 max-w-2xl mx-auto">
          Edit, merge, split, and convert PDF files directly in your browser.
          No uploads to external servers - everything runs locally.
        </p>
      </div>

      {/* Upload Section */}
      <div className="mb-12">
        <FileDropzone
          onFilesSelected={handleFileSelected}
          accept={{ 'application/pdf': ['.pdf'] }}
          className="max-w-xl mx-auto"
        >
          <div className="flex flex-col items-center gap-4 py-8">
            <div className="w-20 h-20 rounded-full bg-blue-50 flex items-center justify-center">
              <Upload className="w-10 h-10 text-blue-600" />
            </div>
            <div className="text-center">
              <p className="text-xl font-medium text-gray-700">
                Drop your PDF here
              </p>
              <p className="text-sm text-gray-500 mt-1">
                or click to browse (max 50MB)
              </p>
            </div>
          </div>
        </FileDropzone>
      </div>

      {/* Features Grid */}
      <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
        {features.map(({ icon: Icon, title, description }) => (
          <div
            key={title}
            className="bg-white rounded-xl p-6 shadow-sm border border-gray-100 hover:shadow-md transition-shadow"
          >
            <div className="w-12 h-12 rounded-lg bg-blue-50 flex items-center justify-center mb-4">
              <Icon className="w-6 h-6 text-blue-600" />
            </div>
            <h3 className="font-semibold text-gray-900 mb-2">{title}</h3>
            <p className="text-sm text-gray-600">{description}</p>
          </div>
        ))}
      </div>

      {/* Info Section */}
      <div className="mt-16 text-center">
        <div className="inline-flex items-center gap-2 px-4 py-2 bg-green-50 rounded-full text-green-700 text-sm">
          <FileText className="w-4 h-4" />
          <span>100% Local Processing - Your files never leave your device</span>
        </div>
      </div>
    </div>
  );
};
