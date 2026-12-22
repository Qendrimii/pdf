"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.rateLimitConfig = exports.cleanupConfig = exports.fileLimits = exports.config = void 0;
const path_1 = __importDefault(require("path"));
const dotenv_1 = __importDefault(require("dotenv"));
// Load environment variables
dotenv_1.default.config();
exports.config = {
    port: parseInt(process.env.PORT || '3001', 10),
    nodeEnv: process.env.NODE_ENV || 'development',
    isDev: process.env.NODE_ENV !== 'production',
    isProd: process.env.NODE_ENV === 'production',
    // Directories
    uploadDir: process.env.UPLOAD_DIR || path_1.default.join(__dirname, '../../uploads'),
    tempDir: process.env.TEMP_DIR || path_1.default.join(__dirname, '../../temp'),
    // CORS
    corsOrigins: (process.env.CORS_ORIGINS || 'http://localhost:5173').split(',').map(s => s.trim()),
    // LibreOffice
    libreOfficePath: process.env.LIBREOFFICE_PATH || '/usr/bin/libreoffice',
};
exports.fileLimits = {
    maxFileSize: parseInt(process.env.MAX_FILE_SIZE || '52428800', 10), // 50MB
    pdfMaxSize: parseInt(process.env.MAX_PDF_SIZE || '52428800', 10), // 50MB
    imageMaxSize: parseInt(process.env.MAX_IMAGE_SIZE || '10485760', 10), // 10MB
    officeMaxSize: parseInt(process.env.MAX_OFFICE_SIZE || '26214400', 10), // 25MB
    totalUploadSize: parseInt(process.env.MAX_FILE_SIZE || '52428800', 10), // 50MB
    maxPagesPerPdf: 500,
    maxFilesPerMerge: 20,
    maxFilesPerBatch: 10,
};
exports.cleanupConfig = {
    interval: parseInt(process.env.CLEANUP_INTERVAL || '900000', 10), // 15 minutes
    maxAge: parseInt(process.env.FILE_MAX_AGE || '1800000', 10), // 30 minutes
};
exports.rateLimitConfig = {
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000', 10), // 15 minutes
    maxRequests: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '100', 10),
};
//# sourceMappingURL=app.config.js.map