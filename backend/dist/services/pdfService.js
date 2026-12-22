"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.pdfService = void 0;
const pdf_lib_1 = require("pdf-lib");
const fontkit_1 = __importDefault(require("@pdf-lib/fontkit"));
const promises_1 = __importDefault(require("fs/promises"));
const uuid_1 = require("uuid");
class PDFService {
    constructor() {
        this.documents = new Map();
    }
    async loadDocument(filePath) {
        const buffer = await promises_1.default.readFile(filePath);
        const pdfDoc = await pdf_lib_1.PDFDocument.load(buffer);
        const documentId = (0, uuid_1.v4)();
        this.documents.set(documentId, { path: filePath, buffer });
        const info = {
            documentId,
            pageCount: pdfDoc.getPageCount(),
            title: pdfDoc.getTitle() || undefined,
            author: pdfDoc.getAuthor() || undefined,
            creationDate: pdfDoc.getCreationDate() || undefined,
            fileSize: buffer.length,
        };
        return { documentId, info };
    }
    async getDocument(documentId) {
        const doc = this.documents.get(documentId);
        if (!doc) {
            throw new Error(`Document not found: ${documentId}`);
        }
        return doc.buffer;
    }
    async getPageAsImage(documentId, pageNumber) {
        // For now, return the PDF page info - actual rendering will be done client-side
        const buffer = await this.getDocument(documentId);
        const pdfDoc = await pdf_lib_1.PDFDocument.load(buffer);
        const page = pdfDoc.getPage(pageNumber - 1);
        const { width, height } = page.getSize();
        // Return page dimensions as JSON (client will render with pdfjs)
        return Buffer.from(JSON.stringify({ width, height, pageNumber }));
    }
    async addText(documentId, annotation) {
        const buffer = await this.getDocument(documentId);
        const pdfDoc = await pdf_lib_1.PDFDocument.load(buffer);
        pdfDoc.registerFontkit(fontkit_1.default);
        const page = pdfDoc.getPage(annotation.pageNumber - 1);
        const font = await pdfDoc.embedFont(pdf_lib_1.StandardFonts.Helvetica);
        const colorHex = annotation.color.replace('#', '');
        const r = parseInt(colorHex.substring(0, 2), 16) / 255;
        const g = parseInt(colorHex.substring(2, 4), 16) / 255;
        const b = parseInt(colorHex.substring(4, 6), 16) / 255;
        page.drawText(annotation.text, {
            x: annotation.x,
            y: page.getHeight() - annotation.y - annotation.fontSize,
            size: annotation.fontSize,
            font,
            color: (0, pdf_lib_1.rgb)(r, g, b),
        });
        const newBuffer = await pdfDoc.save();
        this.documents.set(documentId, {
            path: this.documents.get(documentId).path,
            buffer: Buffer.from(newBuffer)
        });
    }
    async addImage(documentId, annotation) {
        const buffer = await this.getDocument(documentId);
        const pdfDoc = await pdf_lib_1.PDFDocument.load(buffer);
        const page = pdfDoc.getPage(annotation.pageNumber - 1);
        const imageData = annotation.imageBase64.replace(/^data:image\/\w+;base64,/, '');
        const imageBuffer = Buffer.from(imageData, 'base64');
        let image;
        if (annotation.imageBase64.includes('image/png')) {
            image = await pdfDoc.embedPng(imageBuffer);
        }
        else {
            image = await pdfDoc.embedJpg(imageBuffer);
        }
        page.drawImage(image, {
            x: annotation.x,
            y: page.getHeight() - annotation.y - annotation.height,
            width: annotation.width,
            height: annotation.height,
        });
        const newBuffer = await pdfDoc.save();
        this.documents.set(documentId, {
            path: this.documents.get(documentId).path,
            buffer: Buffer.from(newBuffer)
        });
    }
    async addWatermark(buffer, options) {
        const pdfDoc = await pdf_lib_1.PDFDocument.load(buffer);
        const pages = pdfDoc.getPages();
        const font = await pdfDoc.embedFont(pdf_lib_1.StandardFonts.Helvetica);
        const pagesToWatermark = options.pages || pages.map((_, i) => i + 1);
        for (const pageNum of pagesToWatermark) {
            if (pageNum < 1 || pageNum > pages.length)
                continue;
            const page = pages[pageNum - 1];
            const { width, height } = page.getSize();
            if (options.text) {
                const fontSize = options.fontSize || 48;
                const textWidth = font.widthOfTextAtSize(options.text, fontSize);
                let x = width / 2 - textWidth / 2;
                let y = height / 2;
                if (options.position === 'top-left') {
                    x = 50;
                    y = height - 50;
                }
                else if (options.position === 'top-right') {
                    x = width - textWidth - 50;
                    y = height - 50;
                }
                else if (options.position === 'bottom-left') {
                    x = 50;
                    y = 50;
                }
                else if (options.position === 'bottom-right') {
                    x = width - textWidth - 50;
                    y = 50;
                }
                const colorHex = (options.color || '#888888').replace('#', '');
                const r = parseInt(colorHex.substring(0, 2), 16) / 255;
                const g = parseInt(colorHex.substring(2, 4), 16) / 255;
                const b = parseInt(colorHex.substring(4, 6), 16) / 255;
                page.drawText(options.text, {
                    x,
                    y,
                    size: fontSize,
                    font,
                    color: (0, pdf_lib_1.rgb)(r, g, b),
                    opacity: options.opacity,
                    rotate: (0, pdf_lib_1.degrees)(options.rotation || -45),
                });
            }
            if (options.imageBase64) {
                const imageData = options.imageBase64.replace(/^data:image\/\w+;base64,/, '');
                const imageBuffer = Buffer.from(imageData, 'base64');
                let image;
                if (options.imageBase64.includes('image/png')) {
                    image = await pdfDoc.embedPng(imageBuffer);
                }
                else {
                    image = await pdfDoc.embedJpg(imageBuffer);
                }
                const imgDims = image.scale(0.5);
                const x = width / 2 - imgDims.width / 2;
                const y = height / 2 - imgDims.height / 2;
                page.drawImage(image, {
                    x,
                    y,
                    width: imgDims.width,
                    height: imgDims.height,
                    opacity: options.opacity,
                });
            }
        }
        return Buffer.from(await pdfDoc.save());
    }
    async rotatePage(buffer, pageNumber, rotation) {
        const pdfDoc = await pdf_lib_1.PDFDocument.load(buffer);
        const page = pdfDoc.getPage(pageNumber - 1);
        const currentRotation = page.getRotation().angle;
        page.setRotation((0, pdf_lib_1.degrees)(currentRotation + rotation));
        return Buffer.from(await pdfDoc.save());
    }
    async rotatePages(buffer, rotations) {
        const pdfDoc = await pdf_lib_1.PDFDocument.load(buffer);
        for (const { pageNumber, degrees: deg } of rotations) {
            const page = pdfDoc.getPage(pageNumber - 1);
            const currentRotation = page.getRotation().angle;
            page.setRotation((0, pdf_lib_1.degrees)(currentRotation + deg));
        }
        return Buffer.from(await pdfDoc.save());
    }
    async deletePage(buffer, pageNumber) {
        const pdfDoc = await pdf_lib_1.PDFDocument.load(buffer);
        pdfDoc.removePage(pageNumber - 1);
        return Buffer.from(await pdfDoc.save());
    }
    async reorderPages(buffer, newOrder) {
        const srcDoc = await pdf_lib_1.PDFDocument.load(buffer);
        const newDoc = await pdf_lib_1.PDFDocument.create();
        for (const pageNum of newOrder) {
            const [copiedPage] = await newDoc.copyPages(srcDoc, [pageNum - 1]);
            newDoc.addPage(copiedPage);
        }
        return Buffer.from(await newDoc.save());
    }
    async mergePDFs(buffers) {
        const mergedDoc = await pdf_lib_1.PDFDocument.create();
        for (const buffer of buffers) {
            const srcDoc = await pdf_lib_1.PDFDocument.load(buffer);
            const pageIndices = srcDoc.getPageIndices();
            const copiedPages = await mergedDoc.copyPages(srcDoc, pageIndices);
            copiedPages.forEach((page) => mergedDoc.addPage(page));
        }
        return Buffer.from(await mergedDoc.save());
    }
    async splitPDF(buffer, ranges) {
        const srcDoc = await pdf_lib_1.PDFDocument.load(buffer);
        const pageCount = srcDoc.getPageCount();
        const results = [];
        if (ranges === 'all') {
            // Split into individual pages
            for (let i = 0; i < pageCount; i++) {
                const newDoc = await pdf_lib_1.PDFDocument.create();
                const [copiedPage] = await newDoc.copyPages(srcDoc, [i]);
                newDoc.addPage(copiedPage);
                results.push(Buffer.from(await newDoc.save()));
            }
        }
        else {
            for (const range of ranges) {
                const newDoc = await pdf_lib_1.PDFDocument.create();
                for (let i = range.start - 1; i < range.end && i < pageCount; i++) {
                    const [copiedPage] = await newDoc.copyPages(srcDoc, [i]);
                    newDoc.addPage(copiedPage);
                }
                results.push(Buffer.from(await newDoc.save()));
            }
        }
        return results;
    }
    async extractPages(buffer, pageNumbers) {
        const srcDoc = await pdf_lib_1.PDFDocument.load(buffer);
        const newDoc = await pdf_lib_1.PDFDocument.create();
        const indices = pageNumbers.map((p) => p - 1);
        const copiedPages = await newDoc.copyPages(srcDoc, indices);
        copiedPages.forEach((page) => newDoc.addPage(page));
        return Buffer.from(await newDoc.save());
    }
    async saveDocument(documentId) {
        return this.getDocument(documentId);
    }
    async getDocumentInfo(buffer) {
        const pdfDoc = await pdf_lib_1.PDFDocument.load(buffer);
        return {
            pageCount: pdfDoc.getPageCount(),
            title: pdfDoc.getTitle() || undefined,
            author: pdfDoc.getAuthor() || undefined,
            creationDate: pdfDoc.getCreationDate() || undefined,
            fileSize: buffer.length,
        };
    }
    removeDocument(documentId) {
        this.documents.delete(documentId);
    }
}
exports.pdfService = new PDFService();
//# sourceMappingURL=pdfService.js.map