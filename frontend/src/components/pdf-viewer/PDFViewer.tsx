import React, { useState, useCallback, useRef, useEffect } from 'react';
import { Document, Page, pdfjs } from 'react-pdf';
import { ZoomIn, ZoomOut, ChevronLeft, ChevronRight, RotateCw } from 'lucide-react';
import { useDocumentStore } from '../../stores/documentStore';
import { useEditorStore } from '../../stores/editorStore';
import { Button } from '../common/Button';
import { PageCanvas, type PageCanvasHandle } from './PageCanvas';
import { SignaturePad } from '../editor/SignaturePad';
import { cn } from '../../utils/cn';
import 'react-pdf/dist/Page/AnnotationLayer.css';
import 'react-pdf/dist/Page/TextLayer.css';

// Set up PDF.js worker
pdfjs.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

interface PDFViewerProps {
  file: File | string;
  onPageChange?: (page: number) => void;
  showThumbnails?: boolean;
  onCanvasRef?: (handle: PageCanvasHandle | null, pageNumber: number) => void;
}

interface TextStyleInfo {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fontSize: number;
  fontFamily: string;
  color: string;
  fontWeight: string;
  fontStyle: string;
}

export const PDFViewer: React.FC<PDFViewerProps> = ({
  file,
  onPageChange,
  showThumbnails = true,
  onCanvasRef,
}) => {
  const {
    currentPage,
    totalPages,
    zoom,
    setCurrentPage,
    setTotalPages,
    zoomIn,
    zoomOut,
  } = useDocumentStore();

  const { activeTool, setActiveTool } = useEditorStore();

  const [pageRotations, setPageRotations] = useState<Map<number, number>>(new Map());
  const [pageDimensions, setPageDimensions] = useState<{ width: number; height: number } | null>(null);
  const [showSignaturePad, setShowSignaturePad] = useState(false);
  const [isEditMode, setIsEditMode] = useState(true); // Always in edit mode for PDF editing
  const canvasRefs = useRef<Map<number, PageCanvasHandle>>(new Map());
  const containerRef = useRef<HTMLDivElement>(null);
  const pageContainerRef = useRef<HTMLDivElement>(null);

  // Enable edit mode on text layer when page loads
  useEffect(() => {
    const enableEditMode = () => {
      const textLayers = document.querySelectorAll('.react-pdf__Page__textContent');
      textLayers.forEach((layer) => {
        if (isEditMode) {
          layer.classList.add('edit-mode');
        } else {
          layer.classList.remove('edit-mode');
        }
      });
    };

    // Run after a short delay to ensure text layer is rendered
    const timer = setTimeout(enableEditMode, 100);
    return () => clearTimeout(timer);
  }, [currentPage, isEditMode, pageDimensions]);

  const onDocumentLoadSuccess = useCallback(
    ({ numPages }: { numPages: number }) => {
      setTotalPages(numPages);
      setCurrentPage(1);
    },
    [setTotalPages, setCurrentPage]
  );

  const onPageLoadSuccess = useCallback(
    (page: { width: number; height: number }) => {
      setPageDimensions({ width: page.width * zoom, height: page.height * zoom });
    },
    [zoom]
  );

  const goToPage = (page: number) => {
    if (page >= 1 && page <= totalPages) {
      setCurrentPage(page);
      onPageChange?.(page);
    }
  };

  const rotatePage = () => {
    setPageRotations((prev) => {
      const newRotations = new Map(prev);
      const currentRotation = prev.get(currentPage) || 0;
      newRotations.set(currentPage, (currentRotation + 90) % 360);
      return newRotations;
    });
  };

  // Handle signature tool
  useEffect(() => {
    if (activeTool === 'signature') {
      setShowSignaturePad(true);
    }
  }, [activeTool]);

  const handleSignatureSave = useCallback(
    (signatureDataUrl: string) => {
      const canvasHandle = canvasRefs.current.get(currentPage);
      if (canvasHandle) {
        canvasHandle.addImage(signatureDataUrl);
      }
      setShowSignaturePad(false);
      setActiveTool('select');
    },
    [currentPage, setActiveTool]
  );

  // Handle image upload
  const imageUploadTriggered = useRef(false);

  const handleImageUpload = useCallback(() => {
    if (imageUploadTriggered.current) return;
    imageUploadTriggered.current = true;

    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = async (e) => {
      const selectedFile = (e.target as HTMLInputElement).files?.[0];
      if (selectedFile) {
        const reader = new FileReader();
        reader.onload = () => {
          const canvasHandle = canvasRefs.current.get(currentPage);
          if (canvasHandle) {
            canvasHandle.addImage(reader.result as string);
          }
        };
        reader.readAsDataURL(selectedFile);
      }
      imageUploadTriggered.current = false;
      setActiveTool('select');
    };
    input.oncancel = () => {
      imageUploadTriggered.current = false;
      setActiveTool('select');
    };
    input.click();
  }, [currentPage, setActiveTool]);

  useEffect(() => {
    if (activeTool === 'image' && !imageUploadTriggered.current) {
      handleImageUpload();
    }
  }, [activeTool, handleImageUpload]);

  const setCanvasRef = useCallback(
    (handle: PageCanvasHandle | null, pageNumber: number) => {
      if (handle) {
        canvasRefs.current.set(pageNumber, handle);
        onCanvasRef?.(handle, pageNumber);
      } else {
        canvasRefs.current.delete(pageNumber);
        onCanvasRef?.(null, pageNumber);
      }
    },
    [onCanvasRef]
  );

  // Extract computed styles from text element
  const extractTextStyles = useCallback((element: HTMLElement, pageRect: DOMRect): TextStyleInfo | null => {
    const text = element.textContent || '';
    if (!text.trim()) return null;

    const rect = element.getBoundingClientRect();
    const computedStyle = window.getComputedStyle(element);

    // Get the transform to extract actual font size (PDF.js uses transform for sizing)
    const transform = computedStyle.transform;
    let scaleFactor = 1;
    if (transform && transform !== 'none') {
      const matrix = transform.match(/matrix\(([^)]+)\)/);
      if (matrix) {
        const values = matrix[1].split(',').map(parseFloat);
        scaleFactor = Math.abs(values[0]) || 1;
      }
    }

    // Calculate actual font size
    const baseFontSize = parseFloat(computedStyle.fontSize) || 16;
    const actualFontSize = Math.round(baseFontSize * scaleFactor * zoom);

    // Extract color - PDF.js often uses transparent text, so default to black
    let color = computedStyle.color;
    if (color === 'transparent' || color === 'rgba(0, 0, 0, 0)') {
      color = '#000000';
    }

    // Convert rgb to hex if needed
    if (color.startsWith('rgb')) {
      const rgb = color.match(/\d+/g);
      if (rgb && rgb.length >= 3) {
        color = '#' + rgb.slice(0, 3).map(x => parseInt(x).toString(16).padStart(2, '0')).join('');
      }
    }

    // Get font family, clean it up
    let fontFamily = computedStyle.fontFamily || 'Arial';
    // Remove quotes and get first font
    fontFamily = fontFamily.split(',')[0].replace(/['"]/g, '').trim();
    // Map common PDF fonts to web-safe fonts
    if (fontFamily.toLowerCase().includes('times')) {
      fontFamily = 'Times New Roman';
    } else if (fontFamily.toLowerCase().includes('helvetica') || fontFamily.toLowerCase().includes('arial')) {
      fontFamily = 'Arial';
    } else if (fontFamily.toLowerCase().includes('courier')) {
      fontFamily = 'Courier New';
    }

    return {
      text,
      x: rect.left - pageRect.left,
      y: rect.top - pageRect.top,
      width: rect.width,
      height: rect.height,
      fontSize: actualFontSize || 14,
      fontFamily,
      color,
      fontWeight: computedStyle.fontWeight || 'normal',
      fontStyle: computedStyle.fontStyle || 'normal',
    };
  }, [zoom]);

  // Handle clicking on PDF text to edit it
  const handleTextLayerClick = useCallback((e: React.MouseEvent) => {
    const target = e.target as HTMLElement;

    // Check if clicked on a text span in the text layer
    if (target.tagName === 'SPAN' && target.closest('.react-pdf__Page__textContent')) {
      const pageContainer = pageContainerRef.current;
      if (!pageContainer) return;

      const pageRect = pageContainer.getBoundingClientRect();
      const styleInfo = extractTextStyles(target, pageRect);

      if (!styleInfo) return;

      // Get the canvas handle and add text replacement with full style info
      const canvasHandle = canvasRefs.current.get(currentPage);
      if (canvasHandle && 'replaceText' in canvasHandle) {
        (canvasHandle as PageCanvasHandle & {
          replaceText: (text: string, x: number, y: number, width: number, height: number, styles?: {
            fontSize?: number;
            fontFamily?: string;
            color?: string;
            fontWeight?: string;
            fontStyle?: string;
          }) => void
        }).replaceText(
          styleInfo.text,
          styleInfo.x,
          styleInfo.y,
          styleInfo.width,
          styleInfo.height,
          {
            fontSize: styleInfo.fontSize,
            fontFamily: styleInfo.fontFamily,
            color: styleInfo.color,
            fontWeight: styleInfo.fontWeight,
            fontStyle: styleInfo.fontStyle,
          }
        );
      }

      // Hide the original text element
      target.style.visibility = 'hidden';

      // Prevent the click from propagating to canvas
      e.stopPropagation();
    }
  }, [currentPage, extractTextStyles]);

  return (
    <div className="flex flex-col h-full">
      {/* Toolbar */}
      <div className="flex items-center justify-between p-3 bg-white border-b">
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => goToPage(currentPage - 1)}
            disabled={currentPage <= 1}
          >
            <ChevronLeft className="w-4 h-4" />
          </Button>
          <span className="text-sm">
            Page{' '}
            <input
              type="number"
              value={currentPage}
              onChange={(e) => goToPage(parseInt(e.target.value, 10))}
              className="w-12 px-2 py-1 text-center border rounded"
              min={1}
              max={totalPages}
            />{' '}
            of {totalPages}
          </span>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => goToPage(currentPage + 1)}
            disabled={currentPage >= totalPages}
          >
            <ChevronRight className="w-4 h-4" />
          </Button>
        </div>

        <div className="flex items-center gap-3">
          <div className="zoom-controls">
            <Button variant="ghost" size="sm" onClick={zoomOut} disabled={zoom <= 0.25}>
              <ZoomOut className="w-4 h-4" />
            </Button>
            <span>{Math.round(zoom * 100)}%</span>
            <Button variant="ghost" size="sm" onClick={zoomIn} disabled={zoom >= 4}>
              <ZoomIn className="w-4 h-4" />
            </Button>
          </div>
          <Button variant="ghost" size="sm" onClick={rotatePage} title="Rotate page">
            <RotateCw className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* PDF Display */}
      <div className="flex flex-1 overflow-hidden">
        {/* Thumbnails Sidebar */}
        {showThumbnails && totalPages > 0 && (
          <div className="w-32 bg-gray-100 border-r overflow-y-auto p-2 hidden md:block">
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => (
              <div
                key={pageNum}
                onClick={() => goToPage(pageNum)}
                className={cn(
                  'page-thumbnail mb-2 p-1 bg-white cursor-pointer hover:ring-2 hover:ring-blue-300',
                  currentPage === pageNum && 'ring-2 ring-blue-500'
                )}
              >
                <Document file={file}>
                  <Page
                    pageNumber={pageNum}
                    width={100}
                    renderTextLayer={false}
                    renderAnnotationLayer={false}
                  />
                </Document>
                <p className="text-xs text-center mt-1 text-gray-600">{pageNum}</p>
              </div>
            ))}
          </div>
        )}

        {/* Main PDF View with Canvas Overlay */}
        <div
          ref={containerRef}
          className="flex-1 overflow-auto flex justify-center p-4 bg-gray-200"
        >
          <Document
            file={file}
            onLoadSuccess={onDocumentLoadSuccess}
            loading={
              <div className="flex items-center justify-center h-full">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600" />
              </div>
            }
            error={
              <div className="text-red-500 text-center p-8">
                Failed to load PDF. Please try again.
              </div>
            }
          >
            <div
              ref={pageContainerRef}
              className="pdf-page-wrapper relative"
              style={{ display: 'inline-block' }}
              onClick={handleTextLayerClick}
            >
              {/* Edit Mode Indicator */}
              {isEditMode && (
                <div className="edit-mode-indicator">
                  Click text to edit
                </div>
              )}
              <Page
                pageNumber={currentPage}
                scale={zoom}
                rotate={pageRotations.get(currentPage) || 0}
                className="pdf-page-canvas"
                renderTextLayer={true}
                renderAnnotationLayer={true}
                onLoadSuccess={onPageLoadSuccess}
              />
              {/* Canvas Overlay for Editing */}
              {pageDimensions && (
                <div
                  className="absolute top-0 left-0"
                  style={{
                    width: pageDimensions.width,
                    height: pageDimensions.height,
                    pointerEvents: 'auto',
                  }}
                >
                  <PageCanvas
                    key={`canvas-${currentPage}-${Math.round(pageDimensions.width)}-${Math.round(pageDimensions.height)}`}
                    pageNumber={currentPage}
                    width={pageDimensions.width}
                    height={pageDimensions.height}
                    ref={(handle) => setCanvasRef(handle, currentPage)}
                  />
                </div>
              )}
            </div>
          </Document>
        </div>
      </div>

      {/* Signature Pad Modal */}
      <SignaturePad
        isOpen={showSignaturePad}
        onClose={() => {
          setShowSignaturePad(false);
          setActiveTool('select');
        }}
        onSave={handleSignatureSave}
      />
    </div>
  );
};
