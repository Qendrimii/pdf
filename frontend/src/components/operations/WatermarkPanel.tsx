import React, { useState } from 'react';
import { Droplet, Type, Image, Download } from 'lucide-react';
import { Button } from '../common/Button';
import { FileDropzone } from '../common/FileDropzone';
import type { WatermarkOptions } from '../../types';
import { PDFDocument, rgb, degrees, StandardFonts } from 'pdf-lib';
import { saveAs } from 'file-saver';
import toast from 'react-hot-toast';

interface WatermarkPanelProps {
  file: File | null;
  onClose?: () => void;
}

export const WatermarkPanel: React.FC<WatermarkPanelProps> = ({ file, onClose: _onClose }) => {
  const [watermarkType, setWatermarkType] = useState<'text' | 'image'>('text');
  const [text, setText] = useState('CONFIDENTIAL');
  const [fontSize, setFontSize] = useState(48);
  const [color, setColor] = useState('#888888');
  const [opacity, setOpacity] = useState(0.3);
  const [rotation, setRotation] = useState(-45);
  const [position, setPosition] = useState<WatermarkOptions['position']>('center');
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const handleImageSelected = (files: File[]) => {
    const imageFile = files[0];
    if (imageFile) {
      const reader = new FileReader();
      reader.onload = (e) => {
        setImageDataUrl(e.target?.result as string);
      };
      reader.readAsDataURL(imageFile);
    }
  };

  const handleApplyWatermark = async () => {
    if (!file) {
      toast.error('Please upload a PDF file first');
      return;
    }

    if (watermarkType === 'text' && !text.trim()) {
      toast.error('Please enter watermark text');
      return;
    }

    if (watermarkType === 'image' && !imageDataUrl) {
      toast.error('Please upload a watermark image');
      return;
    }

    setIsProcessing(true);
    try {
      const arrayBuffer = await file.arrayBuffer();
      const pdfDoc = await PDFDocument.load(arrayBuffer);
      const pages = pdfDoc.getPages();
      const font = await pdfDoc.embedFont(StandardFonts.Helvetica);

      const colorHex = color.replace('#', '');
      const r = parseInt(colorHex.substring(0, 2), 16) / 255;
      const g = parseInt(colorHex.substring(2, 4), 16) / 255;
      const b = parseInt(colorHex.substring(4, 6), 16) / 255;

      for (const page of pages) {
        const { width, height } = page.getSize();

        if (watermarkType === 'text') {
          const textWidth = font.widthOfTextAtSize(text, fontSize);

          let x = width / 2 - textWidth / 2;
          let y = height / 2;

          if (position === 'top-left') { x = 50; y = height - 50 - fontSize; }
          else if (position === 'top-right') { x = width - textWidth - 50; y = height - 50 - fontSize; }
          else if (position === 'bottom-left') { x = 50; y = 50; }
          else if (position === 'bottom-right') { x = width - textWidth - 50; y = 50; }

          page.drawText(text, {
            x,
            y,
            size: fontSize,
            font,
            color: rgb(r, g, b),
            opacity: opacity,
            rotate: degrees(rotation),
          });
        } else if (watermarkType === 'image' && imageDataUrl) {
          const imageData = imageDataUrl.replace(/^data:image\/\w+;base64,/, '');
          const imageBuffer = Uint8Array.from(atob(imageData), (c) => c.charCodeAt(0));

          let image;
          if (imageDataUrl.includes('image/png')) {
            image = await pdfDoc.embedPng(imageBuffer);
          } else {
            image = await pdfDoc.embedJpg(imageBuffer);
          }

          const imgDims = image.scale(0.3);
          const x = width / 2 - imgDims.width / 2;
          const y = height / 2 - imgDims.height / 2;

          page.drawImage(image, {
            x,
            y,
            width: imgDims.width,
            height: imgDims.height,
            opacity: opacity,
          });
        }
      }

      const pdfBytes = await pdfDoc.save();
      const blob = new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' });
      saveAs(blob, `watermarked-${file.name}`);
      toast.success('Watermark applied successfully!');
    } catch (error) {
      toast.error('Failed to apply watermark');
      console.error(error);
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="bg-white rounded-xl border shadow-sm p-6">
      <div className="flex items-center gap-3 mb-6">
        <div className="w-10 h-10 bg-blue-50 rounded-lg flex items-center justify-center">
          <Droplet className="w-5 h-5 text-blue-600" />
        </div>
        <div>
          <h2 className="font-semibold text-gray-900">Add Watermark</h2>
          <p className="text-sm text-gray-500">Add text or image watermark to your PDF</p>
        </div>
      </div>

      {/* Watermark Type Selection */}
      <div className="flex gap-4 mb-6">
        <button
          onClick={() => setWatermarkType('text')}
          className={`flex-1 p-4 rounded-lg border-2 transition-colors ${
            watermarkType === 'text'
              ? 'border-blue-500 bg-blue-50'
              : 'border-gray-200 hover:border-gray-300'
          }`}
        >
          <Type className="w-6 h-6 mx-auto mb-2" />
          <p className="font-medium">Text</p>
        </button>
        <button
          onClick={() => setWatermarkType('image')}
          className={`flex-1 p-4 rounded-lg border-2 transition-colors ${
            watermarkType === 'image'
              ? 'border-blue-500 bg-blue-50'
              : 'border-gray-200 hover:border-gray-300'
          }`}
        >
          <Image className="w-6 h-6 mx-auto mb-2" />
          <p className="font-medium">Image</p>
        </button>
      </div>

      {/* Text Watermark Options */}
      {watermarkType === 'text' && (
        <div className="space-y-4 mb-6">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Watermark Text
            </label>
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              placeholder="Enter watermark text"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Font Size
              </label>
              <input
                type="number"
                value={fontSize}
                onChange={(e) => setFontSize(parseInt(e.target.value, 10) || 48)}
                className="w-full px-3 py-2 border rounded-lg"
                min={12}
                max={144}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Color
              </label>
              <input
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className="w-full h-10 rounded-lg cursor-pointer"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Rotation: {rotation}°
            </label>
            <input
              type="range"
              value={rotation}
              onChange={(e) => setRotation(parseInt(e.target.value, 10))}
              className="w-full"
              min={-90}
              max={90}
            />
          </div>
        </div>
      )}

      {/* Image Watermark Options */}
      {watermarkType === 'image' && (
        <div className="mb-6">
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Watermark Image
          </label>
          {imageDataUrl ? (
            <div className="relative border rounded-lg p-4">
              <img
                src={imageDataUrl}
                alt="Watermark"
                className="max-h-32 mx-auto"
              />
              <button
                onClick={() => setImageDataUrl(null)}
                className="absolute top-2 right-2 p-1 bg-red-100 rounded-full text-red-600 hover:bg-red-200"
              >
                ×
              </button>
            </div>
          ) : (
            <FileDropzone
              onFilesSelected={handleImageSelected}
              accept={{ 'image/*': ['.png', '.jpg', '.jpeg'] }}
              className="py-4"
            >
              <p className="text-sm text-gray-500">Drop image or click to browse</p>
            </FileDropzone>
          )}
        </div>
      )}

      {/* Common Options */}
      <div className="space-y-4 mb-6">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Opacity: {Math.round(opacity * 100)}%
          </label>
          <input
            type="range"
            value={opacity}
            onChange={(e) => setOpacity(parseFloat(e.target.value))}
            className="w-full"
            min={0.1}
            max={1}
            step={0.1}
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Position
          </label>
          <div className="grid grid-cols-3 gap-2">
            {['top-left', 'center', 'top-right', 'bottom-left', 'center', 'bottom-right'].map(
              (pos, index) => (
                <button
                  key={index}
                  onClick={() => setPosition(pos as WatermarkOptions['position'])}
                  className={`p-2 text-xs rounded border ${
                    position === pos
                      ? 'border-blue-500 bg-blue-50 text-blue-700'
                      : 'border-gray-200 hover:border-gray-300'
                  }`}
                >
                  {pos === 'center' && index === 1 ? '•' : pos.replace('-', ' ')}
                </button>
              )
            )}
          </div>
        </div>
      </div>

      {/* Apply Button */}
      <Button
        onClick={handleApplyWatermark}
        disabled={!file || isProcessing}
        isLoading={isProcessing}
        className="w-full"
        leftIcon={<Download className="w-4 h-4" />}
      >
        Apply Watermark & Download
      </Button>
    </div>
  );
};
