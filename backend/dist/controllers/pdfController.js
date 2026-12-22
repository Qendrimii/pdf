"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.cleanupDocument = exports.getDocumentInfo = exports.saveDocument = exports.deletePage = exports.reorderPages = exports.extractPages = exports.splitPdf = exports.mergePdfs = exports.rotatePdf = exports.addWatermark = exports.addImage = exports.addText = exports.getPageInfo = exports.uploadPdf = void 0;
const promises_1 = __importDefault(require("fs/promises"));
const pdfService_1 = require("../services/pdfService");
const fileUtils_1 = require("../utils/fileUtils");
const archiver_1 = __importDefault(require("archiver"));
const uploadPdf = async (req, res, next) => {
    try {
        if (!req.file) {
            return res.status(400).json({ success: false, error: 'No file uploaded' });
        }
        const { documentId, info } = await pdfService_1.pdfService.loadDocument(req.file.path);
        res.json({
            success: true,
            ...info,
        });
    }
    catch (error) {
        next(error);
    }
};
exports.uploadPdf = uploadPdf;
const getPageInfo = async (req, res, next) => {
    try {
        const documentId = req.params.documentId;
        const pageNumber = req.params.pageNumber;
        const pageInfo = await pdfService_1.pdfService.getPageAsImage(documentId, parseInt(pageNumber, 10));
        res.json(JSON.parse(pageInfo.toString()));
    }
    catch (error) {
        next(error);
    }
};
exports.getPageInfo = getPageInfo;
const addText = async (req, res, next) => {
    try {
        const documentId = req.params.documentId;
        const annotation = req.body;
        await pdfService_1.pdfService.addText(documentId, annotation);
        res.json({ success: true, documentId });
    }
    catch (error) {
        next(error);
    }
};
exports.addText = addText;
const addImage = async (req, res, next) => {
    try {
        const documentId = req.params.documentId;
        const annotation = req.body;
        await pdfService_1.pdfService.addImage(documentId, annotation);
        res.json({ success: true, documentId });
    }
    catch (error) {
        next(error);
    }
};
exports.addImage = addImage;
const addWatermark = async (req, res, next) => {
    try {
        if (!req.file) {
            return res.status(400).json({ success: false, error: 'No file uploaded' });
        }
        const buffer = await promises_1.default.readFile(req.file.path);
        const options = req.body;
        const result = await pdfService_1.pdfService.addWatermark(buffer, options);
        await (0, fileUtils_1.deleteFile)(req.file.path);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', 'attachment; filename="watermarked.pdf"');
        res.send(result);
    }
    catch (error) {
        next(error);
    }
};
exports.addWatermark = addWatermark;
const rotatePdf = async (req, res, next) => {
    try {
        if (!req.file) {
            return res.status(400).json({ success: false, error: 'No file uploaded' });
        }
        const buffer = await promises_1.default.readFile(req.file.path);
        const { rotations } = req.body;
        const result = await pdfService_1.pdfService.rotatePages(buffer, rotations);
        await (0, fileUtils_1.deleteFile)(req.file.path);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', 'attachment; filename="rotated.pdf"');
        res.send(result);
    }
    catch (error) {
        next(error);
    }
};
exports.rotatePdf = rotatePdf;
const mergePdfs = async (req, res, next) => {
    try {
        const files = req.files;
        if (!files || files.length < 2) {
            return res.status(400).json({ success: false, error: 'At least 2 PDF files required' });
        }
        const buffers = await Promise.all(files.map((f) => promises_1.default.readFile(f.path)));
        const merged = await pdfService_1.pdfService.mergePDFs(buffers);
        // Cleanup uploaded files
        await Promise.all(files.map((f) => (0, fileUtils_1.deleteFile)(f.path)));
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', 'attachment; filename="merged.pdf"');
        res.send(merged);
    }
    catch (error) {
        next(error);
    }
};
exports.mergePdfs = mergePdfs;
const splitPdf = async (req, res, next) => {
    try {
        if (!req.file) {
            return res.status(400).json({ success: false, error: 'No file uploaded' });
        }
        const buffer = await promises_1.default.readFile(req.file.path);
        const { ranges } = req.body;
        const splitRanges = ranges === 'all' ? 'all' : JSON.parse(ranges);
        const splitBuffers = await pdfService_1.pdfService.splitPDF(buffer, splitRanges);
        await (0, fileUtils_1.deleteFile)(req.file.path);
        // Create ZIP archive
        res.setHeader('Content-Type', 'application/zip');
        res.setHeader('Content-Disposition', 'attachment; filename="split.zip"');
        const archive = (0, archiver_1.default)('zip', { zlib: { level: 9 } });
        archive.pipe(res);
        splitBuffers.forEach((buf, i) => {
            archive.append(buf, { name: `page_${i + 1}.pdf` });
        });
        await archive.finalize();
    }
    catch (error) {
        next(error);
    }
};
exports.splitPdf = splitPdf;
const extractPages = async (req, res, next) => {
    try {
        if (!req.file) {
            return res.status(400).json({ success: false, error: 'No file uploaded' });
        }
        const buffer = await promises_1.default.readFile(req.file.path);
        const { pages } = req.body;
        const pageNumbers = JSON.parse(pages);
        const result = await pdfService_1.pdfService.extractPages(buffer, pageNumbers);
        await (0, fileUtils_1.deleteFile)(req.file.path);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', 'attachment; filename="extracted.pdf"');
        res.send(result);
    }
    catch (error) {
        next(error);
    }
};
exports.extractPages = extractPages;
const reorderPages = async (req, res, next) => {
    try {
        if (!req.file) {
            return res.status(400).json({ success: false, error: 'No file uploaded' });
        }
        const buffer = await promises_1.default.readFile(req.file.path);
        const { newOrder } = req.body;
        const order = JSON.parse(newOrder);
        const result = await pdfService_1.pdfService.reorderPages(buffer, order);
        await (0, fileUtils_1.deleteFile)(req.file.path);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', 'attachment; filename="reordered.pdf"');
        res.send(result);
    }
    catch (error) {
        next(error);
    }
};
exports.reorderPages = reorderPages;
const deletePage = async (req, res, next) => {
    try {
        if (!req.file) {
            return res.status(400).json({ success: false, error: 'No file uploaded' });
        }
        const buffer = await promises_1.default.readFile(req.file.path);
        const { pageNumber } = req.body;
        const result = await pdfService_1.pdfService.deletePage(buffer, parseInt(pageNumber, 10));
        await (0, fileUtils_1.deleteFile)(req.file.path);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', 'attachment; filename="modified.pdf"');
        res.send(result);
    }
    catch (error) {
        next(error);
    }
};
exports.deletePage = deletePage;
const saveDocument = async (req, res, next) => {
    try {
        const documentId = req.params.documentId;
        const buffer = await pdfService_1.pdfService.saveDocument(documentId);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', 'attachment; filename="edited.pdf"');
        res.send(buffer);
    }
    catch (error) {
        next(error);
    }
};
exports.saveDocument = saveDocument;
const getDocumentInfo = async (req, res, next) => {
    try {
        if (!req.file) {
            return res.status(400).json({ success: false, error: 'No file uploaded' });
        }
        const buffer = await promises_1.default.readFile(req.file.path);
        const info = await pdfService_1.pdfService.getDocumentInfo(buffer);
        await (0, fileUtils_1.deleteFile)(req.file.path);
        res.json({ success: true, ...info });
    }
    catch (error) {
        next(error);
    }
};
exports.getDocumentInfo = getDocumentInfo;
const cleanupDocument = async (req, res, next) => {
    try {
        const documentId = req.params.documentId;
        pdfService_1.pdfService.removeDocument(documentId);
        res.json({ success: true });
    }
    catch (error) {
        next(error);
    }
};
exports.cleanupDocument = cleanupDocument;
//# sourceMappingURL=pdfController.js.map