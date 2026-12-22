import { useRef, useEffect, useCallback, forwardRef, useImperativeHandle } from 'react';
import { Canvas, PencilBrush, Rect, Circle, Line, IText, FabricImage } from 'fabric';
import type { FabricObject, Path, TPointerEvent } from 'fabric';
import { useEditorStore } from '../../stores/editorStore';
import { useDocumentStore } from '../../stores/documentStore';
import type { Annotation } from '../../types';

export interface TextStyleOptions {
  fontSize?: number;
  fontFamily?: string;
  color?: string;
  fontWeight?: string;
  fontStyle?: string;
}

export interface PageCanvasHandle {
  addImage: (url: string) => void;
  getDataUrl: () => string | null;
  getObjects: () => FabricObject[];
  replaceText: (text: string, x: number, y: number, width: number, height: number, styles?: TextStyleOptions) => void;
}

interface PageCanvasProps {
  pageNumber: number;
  width: number;
  height: number;
  onAnnotationsChange?: (annotations: Annotation[]) => void;
}

export const PageCanvas = forwardRef<PageCanvasHandle, PageCanvasProps>(
  ({ pageNumber, width, height }, ref) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const fabricRef = useRef<Canvas | null>(null);
    const canvasElRef = useRef<HTMLCanvasElement | null>(null);

    const {
      activeTool,
      strokeColor,
      fillColor,
      strokeWidth,
      fontSize,
      fontFamily,
      shapeType,
      addAnnotation,
      setActiveTool,
    } = useEditorStore();

    const { currentPage } = useDocumentStore();
    const isCurrentPage = currentPage === pageNumber;

    // Store current values in refs for use in callbacks
    const activeToolRef = useRef(activeTool);
    const strokeColorRef = useRef(strokeColor);
    const fillColorRef = useRef(fillColor);
    const strokeWidthRef = useRef(strokeWidth);
    const fontSizeRef = useRef(fontSize);
    const fontFamilyRef = useRef(fontFamily);
    const shapeTypeRef = useRef(shapeType);

    useEffect(() => {
      activeToolRef.current = activeTool;
      strokeColorRef.current = strokeColor;
      fillColorRef.current = fillColor;
      strokeWidthRef.current = strokeWidth;
      fontSizeRef.current = fontSize;
      fontFamilyRef.current = fontFamily;
      shapeTypeRef.current = shapeType;
    }, [activeTool, strokeColor, fillColor, strokeWidth, fontSize, fontFamily, shapeType]);

    // Initialize Fabric canvas - only once
    useEffect(() => {
      if (!containerRef.current || fabricRef.current) return;

      // Create canvas element manually to avoid React conflicts
      const canvasEl = document.createElement('canvas');
      canvasEl.width = width;
      canvasEl.height = height;
      canvasEl.style.position = 'absolute';
      canvasEl.style.top = '0';
      canvasEl.style.left = '0';
      containerRef.current.appendChild(canvasEl);
      canvasElRef.current = canvasEl;

      const canvas = new Canvas(canvasEl, {
        width,
        height,
        selection: true,
        preserveObjectStacking: true,
        backgroundColor: 'transparent',
      });

      // Make all objects selectable and movable by default
      canvas.on('object:added', (e) => {
        const obj = e.target;
        if (obj) {
          obj.set({
            selectable: true,
            evented: true,
            hasControls: true,
            hasBorders: true,
            lockUniScaling: false,
          });
        }
      });

      // Handle mouse down for tools
      canvas.on('mouse:down', (opt) => {
        handleCanvasClickInternal(canvas, opt);
      });

      // Handle path creation (for drawing)
      canvas.on('path:created', (e: { path: FabricObject }) => {
        const path = e.path;
        if (path) {
          path.set({
            selectable: true,
            evented: true,
            hasControls: true,
          });

          if ('path' in path) {
            const pathData = (path as Path).path;
            const annotation: Annotation = {
              id: `drawing-${Date.now()}`,
              type: 'drawing',
              pageNumber,
              path: JSON.stringify(pathData),
              strokeColor: strokeColorRef.current,
              strokeWidth: strokeWidthRef.current,
            };
            addAnnotation(pageNumber, annotation);
          }
        }
        // Switch to select mode after drawing
        setTimeout(() => setActiveTool('select'), 100);
      });

      fabricRef.current = canvas;

      return () => {
        canvas.dispose();
        fabricRef.current = null;
        // Remove the canvas element we created
        if (canvasElRef.current && containerRef.current) {
          try {
            containerRef.current.removeChild(canvasElRef.current);
          } catch (e) {
            // Ignore if already removed
          }
        }
        canvasElRef.current = null;
      };
    }, [pageNumber, addAnnotation, setActiveTool]);

    // Update canvas dimensions when they change
    useEffect(() => {
      if (!fabricRef.current) return;
      fabricRef.current.setDimensions({ width, height });
      fabricRef.current.renderAll();
    }, [width, height]);

    // Handle canvas click internally
    const handleCanvasClickInternal = useCallback(
      (canvas: Canvas, opt: { e: TPointerEvent; absolutePointer?: { x: number; y: number }; target?: FabricObject | null }) => {
        if (!isCurrentPage) return;

        const tool = activeToolRef.current;

        // If clicking on existing object in select mode, don't add new objects
        if (opt.target && tool === 'select') {
          return;
        }

        const pointer = opt.absolutePointer || canvas.getViewportPoint(opt.e as MouseEvent);

        switch (tool) {
          case 'text': {
            if (opt.target) return;

            const text = new IText('Type here...', {
              left: pointer.x,
              top: pointer.y,
              fontSize: fontSizeRef.current,
              fontFamily: fontFamilyRef.current,
              fill: strokeColorRef.current,
              editable: true,
              selectable: true,
              hasControls: true,
            });
            canvas.add(text);
            canvas.setActiveObject(text);
            text.enterEditing();
            text.selectAll();

            setTimeout(() => setActiveTool('select'), 100);

            const annotation: Annotation = {
              id: `text-${Date.now()}`,
              type: 'text',
              pageNumber,
              text: 'Type here...',
              x: pointer.x,
              y: pointer.y,
              fontSize: fontSizeRef.current,
              fontFamily: fontFamilyRef.current,
              color: strokeColorRef.current,
            };
            addAnnotation(pageNumber, annotation);
            break;
          }

          case 'shape': {
            if (opt.target) return;

            let shape: Rect | Circle | Line;
            const shapeProps = {
              left: pointer.x,
              top: pointer.y,
              stroke: strokeColorRef.current,
              strokeWidth: strokeWidthRef.current,
              fill: fillColorRef.current === 'transparent' ? '' : fillColorRef.current,
              selectable: true,
              hasControls: true,
            };

            const currentShapeType = shapeTypeRef.current;
            switch (currentShapeType) {
              case 'circle':
                shape = new Circle({ ...shapeProps, radius: 50 });
                break;
              case 'line':
                shape = new Line([pointer.x, pointer.y, pointer.x + 100, pointer.y], {
                  stroke: strokeColorRef.current,
                  strokeWidth: strokeWidthRef.current,
                  selectable: true,
                  hasControls: true,
                });
                break;
              case 'rectangle':
              default:
                shape = new Rect({ ...shapeProps, width: 100, height: 60 });
                break;
            }

            canvas.add(shape);
            canvas.setActiveObject(shape);
            setTimeout(() => setActiveTool('select'), 100);

            const shapeAnnotation: Annotation = {
              id: `shape-${Date.now()}`,
              type: 'shape',
              pageNumber,
              shapeType: currentShapeType,
              x: pointer.x,
              y: pointer.y,
              width: 100,
              height: currentShapeType === 'circle' ? 100 : 60,
              strokeColor: strokeColorRef.current,
              fillColor: fillColorRef.current,
              strokeWidth: strokeWidthRef.current,
            };
            addAnnotation(pageNumber, shapeAnnotation);
            break;
          }

          case 'whiteout': {
            if (opt.target) return;

            const whiteRect = new Rect({
              left: pointer.x,
              top: pointer.y,
              width: 150,
              height: 30,
              fill: '#ffffff',
              stroke: '#cccccc',
              strokeWidth: 1,
              selectable: true,
              hasControls: true,
            });

            canvas.add(whiteRect);
            canvas.setActiveObject(whiteRect);
            setTimeout(() => setActiveTool('select'), 100);

            const whiteoutAnnotation: Annotation = {
              id: `shape-${Date.now()}`,
              type: 'shape',
              pageNumber,
              shapeType: 'rectangle',
              x: pointer.x,
              y: pointer.y,
              width: 150,
              height: 30,
              strokeColor: '#cccccc',
              fillColor: '#ffffff',
              strokeWidth: 1,
            };
            addAnnotation(pageNumber, whiteoutAnnotation);
            break;
          }

          case 'eraser': {
            if (opt.target) {
              canvas.remove(opt.target);
              canvas.discardActiveObject();
              canvas.renderAll();
            }
            break;
          }
        }
      },
      [isCurrentPage, pageNumber, addAnnotation, setActiveTool]
    );

    // Configure tool behavior
    useEffect(() => {
      const canvas = fabricRef.current;
      if (!canvas) return;

      // Reset drawing mode first
      canvas.isDrawingMode = false;
      canvas.selection = true;
      canvas.defaultCursor = 'default';

      // Make sure all objects remain selectable
      canvas.forEachObject((obj) => {
        obj.selectable = true;
        obj.evented = true;
      });

      switch (activeTool) {
        case 'draw':
          canvas.isDrawingMode = true;
          canvas.selection = false;
          const pencilBrush = new PencilBrush(canvas);
          pencilBrush.color = strokeColor;
          pencilBrush.width = strokeWidth;
          canvas.freeDrawingBrush = pencilBrush;
          break;

        case 'highlight':
          canvas.isDrawingMode = true;
          canvas.selection = false;
          const highlightBrush = new PencilBrush(canvas);
          highlightBrush.color = `${strokeColor}66`;
          highlightBrush.width = 20;
          canvas.freeDrawingBrush = highlightBrush;
          break;

        case 'text':
          canvas.defaultCursor = 'text';
          break;

        case 'shape':
        case 'whiteout':
          canvas.defaultCursor = 'crosshair';
          break;

        case 'eraser':
          canvas.defaultCursor = 'pointer';
          break;

        case 'select':
        default:
          canvas.selection = true;
          canvas.defaultCursor = 'default';
          break;
      }

      canvas.renderAll();
    }, [activeTool, strokeColor, strokeWidth, isCurrentPage]);

    // Method to add image to canvas
    const addImageToCanvas = useCallback(
      async (imageDataUrl: string) => {
        const canvas = fabricRef.current;
        if (!canvas) return;

        try {
          const img = await FabricImage.fromURL(imageDataUrl);

          const maxSize = 200;
          const scale = Math.min(maxSize / (img.width || 200), maxSize / (img.height || 200), 1);

          const centerX = width / 2;
          const centerY = height / 2;

          img.set({
            left: centerX - ((img.width || 200) * scale) / 2,
            top: centerY - ((img.height || 200) * scale) / 2,
            scaleX: scale,
            scaleY: scale,
            selectable: true,
            hasControls: true,
            hasBorders: true,
          });

          canvas.add(img);
          canvas.setActiveObject(img);
          canvas.renderAll();

          setActiveTool('select');

          const annotation: Annotation = {
            id: `image-${Date.now()}`,
            type: 'image',
            pageNumber,
            imageBase64: imageDataUrl,
            x: img.left || 50,
            y: img.top || 50,
            width: (img.width || 200) * scale,
            height: (img.height || 200) * scale,
          };
          addAnnotation(pageNumber, annotation);
        } catch (error) {
          console.error('Failed to add image:', error);
        }
      },
      [pageNumber, addAnnotation, setActiveTool, width, height]
    );

    // Method to get canvas as data URL
    const getCanvasDataUrl = useCallback(() => {
      const canvas = fabricRef.current;
      if (!canvas) return null;

      canvas.discardActiveObject();
      canvas.renderAll();

      return canvas.toDataURL({ format: 'png', multiplier: 2 });
    }, []);

    // Export canvas objects
    const getCanvasObjects = useCallback(() => {
      const canvas = fabricRef.current;
      if (!canvas) return [];
      return canvas.getObjects();
    }, []);

    // Method to replace PDF text with editable text
    const replaceTextOnCanvas = useCallback(
      (text: string, x: number, y: number, width: number, height: number, styles?: TextStyleOptions) => {
        const canvas = fabricRef.current;
        if (!canvas) return;

        // Use provided styles or fallback to calculated/default values
        const fontSize = styles?.fontSize || Math.max(10, Math.floor(height * 0.85));
        const fontFamily = styles?.fontFamily || 'Arial';
        const color = styles?.color || '#000000';
        const fontWeight = styles?.fontWeight || 'normal';
        const fontStyle = styles?.fontStyle || 'normal';

        // Create seamless white cover rectangle to hide original text
        // Make it slightly larger to ensure complete coverage
        const padding = 1;
        const cover = new Rect({
          left: x - padding,
          top: y - padding,
          width: width + (padding * 2),
          height: height + (padding * 2),
          fill: '#ffffff',
          stroke: 'transparent',
          strokeWidth: 0,
          selectable: false,
          evented: false,
          hasControls: false,
          hasBorders: false,
          opacity: 1,
        });
        canvas.add(cover);

        // Create editable text that matches the original styling
        const editableText = new IText(text, {
          left: x,
          top: y,
          fontSize: fontSize,
          fontFamily: fontFamily,
          fill: color,
          fontWeight: fontWeight === 'bold' || parseInt(fontWeight) >= 600 ? 'bold' : 'normal',
          fontStyle: fontStyle === 'italic' ? 'italic' : 'normal',
          editable: true,
          selectable: true,
          hasControls: true,
          hasBorders: true,
          borderColor: '#3b82f6',
          cornerColor: '#3b82f6',
          cornerSize: 8,
          cornerStyle: 'circle',
          transparentCorners: false,
          padding: 4,
        });

        canvas.add(editableText);
        canvas.setActiveObject(editableText);
        editableText.enterEditing();
        editableText.selectAll();
        canvas.renderAll();

        // Add annotation for the text replacement
        const annotation: Annotation = {
          id: `text-replace-${Date.now()}`,
          type: 'text',
          pageNumber,
          text: text,
          x: x,
          y: y,
          fontSize: fontSize,
          fontFamily: fontFamily,
          color: color,
        };
        addAnnotation(pageNumber, annotation);
      },
      [pageNumber, addAnnotation]
    );

    // Expose methods via ref
    useImperativeHandle(ref, () => ({
      addImage: addImageToCanvas,
      getDataUrl: getCanvasDataUrl,
      getObjects: getCanvasObjects,
      replaceText: replaceTextOnCanvas,
    }), [addImageToCanvas, getCanvasDataUrl, getCanvasObjects, replaceTextOnCanvas]);

    return (
      <div
        ref={containerRef}
        data-page={pageNumber}
        className="absolute inset-0"
        style={{
          pointerEvents: isCurrentPage ? 'auto' : 'none',
        }}
      />
    );
  }
);

PageCanvas.displayName = 'PageCanvas';

export default PageCanvas;
