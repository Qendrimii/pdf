"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.batchConvert = exports.convertOfficeToPdf = exports.convertMarkdownToPdf = exports.convertHtmlToPdf = exports.convertTextToPdf = exports.convertImagesToPdf = exports.convertImageToPdf = exports.convertFile = void 0;
const promises_1 = __importDefault(require("fs/promises"));
const conversionService_1 = require("../services/conversionService");
const fileUtils_1 = require("../utils/fileUtils");
const archiver_1 = __importDefault(require("archiver"));
const convertFile = async (req, res, next) => {
    try {
        if (!req.file) {
            return res.status(400).json({ success: false, error: 'No file uploaded' });
        }
        const buffer = await promises_1.default.readFile(req.file.path);
        const result = await conversionService_1.conversionService.convert(buffer, req.file.originalname);
        await (0, fileUtils_1.deleteFile)(req.file.path);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', 'attachment; filename="converted.pdf"');
        res.send(result);
    }
    catch (error) {
        next(error);
    }
};
exports.convertFile = convertFile;
const convertImageToPdf = async (req, res, next) => {
    try {
        if (!req.file) {
            return res.status(400).json({ success: false, error: 'No file uploaded' });
        }
        const buffer = await promises_1.default.readFile(req.file.path);
        const options = {
            pageSize: req.body.pageSize || 'A4',
            margin: parseInt(req.body.margin, 10) || 40,
        };
        const result = await conversionService_1.conversionService.convertImage(buffer, options);
        await (0, fileUtils_1.deleteFile)(req.file.path);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', 'attachment; filename="image.pdf"');
        res.send(result);
    }
    catch (error) {
        next(error);
    }
};
exports.convertImageToPdf = convertImageToPdf;
const convertImagesToPdf = async (req, res, next) => {
    try {
        const files = req.files;
        if (!files || files.length === 0) {
            return res.status(400).json({ success: false, error: 'No files uploaded' });
        }
        const buffers = await Promise.all(files.map((f) => promises_1.default.readFile(f.path)));
        const options = {
            pageSize: req.body.pageSize || 'A4',
            margin: parseInt(req.body.margin, 10) || 40,
        };
        const result = await conversionService_1.conversionService.convertImages(buffers, options);
        // Cleanup uploaded files
        await Promise.all(files.map((f) => (0, fileUtils_1.deleteFile)(f.path)));
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', 'attachment; filename="images.pdf"');
        res.send(result);
    }
    catch (error) {
        next(error);
    }
};
exports.convertImagesToPdf = convertImagesToPdf;
const convertTextToPdf = async (req, res, next) => {
    try {
        let text;
        if (req.file) {
            const buffer = await promises_1.default.readFile(req.file.path);
            text = buffer.toString('utf-8');
            await (0, fileUtils_1.deleteFile)(req.file.path);
        }
        else if (req.body.text) {
            text = req.body.text;
        }
        else {
            return res.status(400).json({ success: false, error: 'No text or file provided' });
        }
        const result = await conversionService_1.conversionService.convertText(text);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', 'attachment; filename="text.pdf"');
        res.send(result);
    }
    catch (error) {
        next(error);
    }
};
exports.convertTextToPdf = convertTextToPdf;
const convertHtmlToPdf = async (req, res, next) => {
    try {
        let html;
        if (req.file) {
            const buffer = await promises_1.default.readFile(req.file.path);
            html = buffer.toString('utf-8');
            await (0, fileUtils_1.deleteFile)(req.file.path);
        }
        else if (req.body.html) {
            html = req.body.html;
        }
        else {
            return res.status(400).json({ success: false, error: 'No HTML or file provided' });
        }
        const result = await conversionService_1.conversionService.convertHtml(html);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', 'attachment; filename="html.pdf"');
        res.send(result);
    }
    catch (error) {
        next(error);
    }
};
exports.convertHtmlToPdf = convertHtmlToPdf;
const convertMarkdownToPdf = async (req, res, next) => {
    try {
        let markdown;
        if (req.file) {
            const buffer = await promises_1.default.readFile(req.file.path);
            markdown = buffer.toString('utf-8');
            await (0, fileUtils_1.deleteFile)(req.file.path);
        }
        else if (req.body.markdown) {
            markdown = req.body.markdown;
        }
        else {
            return res.status(400).json({ success: false, error: 'No Markdown or file provided' });
        }
        const result = await conversionService_1.conversionService.convertMarkdown(markdown);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', 'attachment; filename="markdown.pdf"');
        res.send(result);
    }
    catch (error) {
        next(error);
    }
};
exports.convertMarkdownToPdf = convertMarkdownToPdf;
const convertOfficeToPdf = async (req, res, next) => {
    try {
        if (!req.file) {
            return res.status(400).json({ success: false, error: 'No file uploaded' });
        }
        const buffer = await promises_1.default.readFile(req.file.path);
        const result = await conversionService_1.conversionService.convertOffice(buffer, req.file.originalname);
        await (0, fileUtils_1.deleteFile)(req.file.path);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', 'attachment; filename="document.pdf"');
        res.send(result);
    }
    catch (error) {
        next(error);
    }
};
exports.convertOfficeToPdf = convertOfficeToPdf;
const batchConvert = async (req, res, next) => {
    try {
        const files = req.files;
        if (!files || files.length === 0) {
            return res.status(400).json({ success: false, error: 'No files uploaded' });
        }
        const results = [];
        const errors = [];
        for (const file of files) {
            try {
                const buffer = await promises_1.default.readFile(file.path);
                const pdf = await conversionService_1.conversionService.convert(buffer, file.originalname);
                const pdfName = file.originalname.replace(/\.[^/.]+$/, '.pdf');
                results.push({ name: pdfName, buffer: pdf });
            }
            catch (err) {
                errors.push({
                    name: file.originalname,
                    error: err instanceof Error ? err.message : 'Unknown error',
                });
            }
            await (0, fileUtils_1.deleteFile)(file.path);
        }
        if (results.length === 0) {
            return res.status(400).json({
                success: false,
                error: 'No files could be converted',
                errors,
            });
        }
        // Create ZIP archive
        res.setHeader('Content-Type', 'application/zip');
        res.setHeader('Content-Disposition', 'attachment; filename="converted.zip"');
        const archive = (0, archiver_1.default)('zip', { zlib: { level: 9 } });
        archive.pipe(res);
        for (const { name, buffer } of results) {
            archive.append(buffer, { name });
        }
        await archive.finalize();
    }
    catch (error) {
        next(error);
    }
};
exports.batchConvert = batchConvert;
//# sourceMappingURL=conversionController.js.map