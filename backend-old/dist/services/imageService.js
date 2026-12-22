"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.imageService = void 0;
const sharp_1 = __importDefault(require("sharp"));
const pdf_lib_1 = require("pdf-lib");
const PAGE_SIZES = {
    A4: { width: 595.28, height: 841.89 },
    Letter: { width: 612, height: 792 },
};
class ImageService {
    async getImageDimensions(buffer) {
        const metadata = await (0, sharp_1.default)(buffer).metadata();
        return {
            width: metadata.width || 0,
            height: metadata.height || 0,
        };
    }
    async resizeImage(buffer, maxWidth, maxHeight) {
        return (0, sharp_1.default)(buffer)
            .resize(maxWidth, maxHeight, {
            fit: 'inside',
            withoutEnlargement: true,
        })
            .toBuffer();
    }
    async convertToJpeg(buffer, quality = 80) {
        return (0, sharp_1.default)(buffer)
            .jpeg({ quality })
            .toBuffer();
    }
    async convertToPng(buffer) {
        return (0, sharp_1.default)(buffer)
            .png()
            .toBuffer();
    }
    async optimizeForPdf(buffer, maxDimension = 2000) {
        const metadata = await (0, sharp_1.default)(buffer).metadata();
        let sharpInstance = (0, sharp_1.default)(buffer);
        if ((metadata.width || 0) > maxDimension || (metadata.height || 0) > maxDimension) {
            sharpInstance = sharpInstance.resize(maxDimension, maxDimension, {
                fit: 'inside',
                withoutEnlargement: true,
            });
        }
        // Convert to JPEG for smaller file size
        return sharpInstance.jpeg({ quality: 85 }).toBuffer();
    }
    async imagesToPdf(imageBuffers, options = {}) {
        const pdfDoc = await pdf_lib_1.PDFDocument.create();
        const margin = options.margin || 0;
        for (const imageBuffer of imageBuffers) {
            const metadata = await (0, sharp_1.default)(imageBuffer).metadata();
            const imgWidth = metadata.width || 100;
            const imgHeight = metadata.height || 100;
            let pageWidth;
            let pageHeight;
            if (options.pageSize === 'fit') {
                pageWidth = imgWidth + margin * 2;
                pageHeight = imgHeight + margin * 2;
            }
            else {
                const size = PAGE_SIZES[options.pageSize || 'A4'];
                const isLandscape = options.orientation === 'landscape' ||
                    (options.orientation === 'auto' && imgWidth > imgHeight);
                pageWidth = isLandscape ? size.height : size.width;
                pageHeight = isLandscape ? size.width : size.height;
            }
            const page = pdfDoc.addPage([pageWidth, pageHeight]);
            // Calculate image position to center it
            const availableWidth = pageWidth - margin * 2;
            const availableHeight = pageHeight - margin * 2;
            const scale = Math.min(availableWidth / imgWidth, availableHeight / imgHeight);
            const scaledWidth = imgWidth * scale;
            const scaledHeight = imgHeight * scale;
            const x = (pageWidth - scaledWidth) / 2;
            const y = (pageHeight - scaledHeight) / 2;
            // Determine image format and embed
            let image;
            const format = metadata.format;
            if (format === 'png') {
                image = await pdfDoc.embedPng(imageBuffer);
            }
            else {
                // Convert to JPEG for other formats
                const jpegBuffer = await (0, sharp_1.default)(imageBuffer).jpeg({ quality: 90 }).toBuffer();
                image = await pdfDoc.embedJpg(jpegBuffer);
            }
            page.drawImage(image, {
                x,
                y,
                width: scaledWidth,
                height: scaledHeight,
            });
        }
        return Buffer.from(await pdfDoc.save());
    }
    async singleImageToPdf(imageBuffer, options = {}) {
        return this.imagesToPdf([imageBuffer], options);
    }
}
exports.imageService = new ImageService();
//# sourceMappingURL=imageService.js.map