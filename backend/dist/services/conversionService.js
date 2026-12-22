"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.conversionService = void 0;
const imageService_1 = require("./imageService");
const fileUtils_1 = require("../utils/fileUtils");
const pdfkit_1 = __importDefault(require("pdfkit"));
class ConversionService {
    detectFileType(filename) {
        const ext = (0, fileUtils_1.getFileExtension)(filename);
        const imageExtensions = ['png', 'jpg', 'jpeg', 'gif', 'bmp', 'tiff', 'webp'];
        const officeExtensions = ['docx', 'xlsx', 'pptx', 'doc', 'xls', 'ppt'];
        const textExtensions = ['txt'];
        const htmlExtensions = ['html', 'htm'];
        const markdownExtensions = ['md', 'markdown'];
        if (imageExtensions.includes(ext))
            return 'image';
        if (officeExtensions.includes(ext))
            return 'office';
        if (textExtensions.includes(ext))
            return 'text';
        if (htmlExtensions.includes(ext))
            return 'html';
        if (markdownExtensions.includes(ext))
            return 'markdown';
        return 'unknown';
    }
    async convertImage(buffer, options = {}) {
        return imageService_1.imageService.singleImageToPdf(buffer, {
            pageSize: options.pageSize || 'A4',
            margin: options.margin || 40,
        });
    }
    async convertImages(buffers, options = {}) {
        return imageService_1.imageService.imagesToPdf(buffers, {
            pageSize: options.pageSize || 'A4',
            margin: options.margin || 40,
        });
    }
    async convertText(text, options = {}) {
        return new Promise((resolve, reject) => {
            const chunks = [];
            const doc = new pdfkit_1.default({
                size: options.pageSize || 'A4',
                margin: options.margin || 72,
            });
            doc.on('data', (chunk) => chunks.push(chunk));
            doc.on('end', () => resolve(Buffer.concat(chunks)));
            doc.on('error', reject);
            doc.font('Helvetica').fontSize(12);
            // Split text into lines and add to document
            const lines = text.split('\n');
            for (const line of lines) {
                doc.text(line, { continued: false });
            }
            doc.end();
        });
    }
    async convertTextFile(buffer, options = {}) {
        const text = buffer.toString('utf-8');
        return this.convertText(text, options);
    }
    async convertHtml(html, _options = {}) {
        // Simple HTML to PDF conversion without Puppeteer
        // Strip HTML tags and convert to plain text PDF
        const text = html
            .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
            .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
            .replace(/<[^>]+>/g, '\n')
            .replace(/&nbsp;/g, ' ')
            .replace(/&amp;/g, '&')
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/&quot;/g, '"')
            .replace(/\n\s*\n/g, '\n\n')
            .trim();
        return this.convertText(text, _options);
    }
    async convertHtmlFile(buffer, options = {}) {
        const html = buffer.toString('utf-8');
        return this.convertHtml(html, options);
    }
    async convertMarkdown(markdown, options = {}) {
        // Simple Markdown to text conversion
        const text = markdown
            .replace(/^#{1,6}\s+(.*)$/gm, '$1\n') // Headers
            .replace(/\*\*([^*]+)\*\*/g, '$1') // Bold
            .replace(/\*([^*]+)\*/g, '$1') // Italic
            .replace(/`([^`]+)`/g, '$1') // Inline code
            .replace(/```[\s\S]*?```/g, '') // Code blocks
            .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1') // Links
            .replace(/!\[([^\]]*)\]\([^)]+\)/g, '') // Images
            .replace(/^\s*[-*+]\s+/gm, '• ') // Unordered lists
            .replace(/^\s*\d+\.\s+/gm, '') // Ordered lists
            .replace(/^>\s+/gm, '') // Blockquotes
            .replace(/\n{3,}/g, '\n\n')
            .trim();
        return this.convertText(text, options);
    }
    async convertMarkdownFile(buffer, options = {}) {
        const markdown = buffer.toString('utf-8');
        return this.convertMarkdown(markdown, options);
    }
    async convertOffice(_buffer, _extension) {
        // Office conversion requires LibreOffice - throw informative error
        throw new Error('Office document conversion requires LibreOffice to be installed. ' +
            'Please install LibreOffice and ensure it is available in your system PATH.');
    }
    async convert(buffer, filename, options = {}) {
        const type = this.detectFileType(filename);
        switch (type) {
            case 'image':
                return this.convertImage(buffer, options);
            case 'text':
                return this.convertTextFile(buffer, options);
            case 'html':
                return this.convertHtmlFile(buffer, options);
            case 'markdown':
                return this.convertMarkdownFile(buffer, options);
            case 'office':
                return this.convertOffice(buffer, (0, fileUtils_1.getFileExtension)(filename));
            default:
                throw new Error(`Unsupported file type: ${filename}`);
        }
    }
}
exports.conversionService = new ConversionService();
//# sourceMappingURL=conversionService.js.map