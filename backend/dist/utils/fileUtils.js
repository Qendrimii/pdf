"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ensureDirectories = ensureDirectories;
exports.deleteFile = deleteFile;
exports.cleanupOldFiles = cleanupOldFiles;
exports.getFileExtension = getFileExtension;
exports.getMimeType = getMimeType;
exports.isImageFile = isImageFile;
exports.isOfficeFile = isOfficeFile;
exports.isPdfFile = isPdfFile;
const promises_1 = __importDefault(require("fs/promises"));
const path_1 = __importDefault(require("path"));
const app_config_1 = require("../config/app.config");
async function ensureDirectories() {
    await promises_1.default.mkdir(app_config_1.config.uploadDir, { recursive: true });
    await promises_1.default.mkdir(app_config_1.config.tempDir, { recursive: true });
}
async function deleteFile(filePath) {
    try {
        await promises_1.default.unlink(filePath);
    }
    catch (error) {
        console.error(`Failed to delete file: ${filePath}`, error);
    }
}
async function cleanupOldFiles(maxAgeMs = 30 * 60 * 1000) {
    const now = Date.now();
    const directories = [app_config_1.config.uploadDir, app_config_1.config.tempDir];
    for (const dir of directories) {
        try {
            const files = await promises_1.default.readdir(dir);
            for (const file of files) {
                const filePath = path_1.default.join(dir, file);
                const stats = await promises_1.default.stat(filePath);
                if (now - stats.mtimeMs > maxAgeMs) {
                    await deleteFile(filePath);
                }
            }
        }
        catch (error) {
            console.error(`Failed to cleanup directory: ${dir}`, error);
        }
    }
}
function getFileExtension(filename) {
    return path_1.default.extname(filename).toLowerCase().slice(1);
}
function getMimeType(filename) {
    const ext = getFileExtension(filename);
    const mimeTypes = {
        pdf: 'application/pdf',
        png: 'image/png',
        jpg: 'image/jpeg',
        jpeg: 'image/jpeg',
        gif: 'image/gif',
        bmp: 'image/bmp',
        tiff: 'image/tiff',
        docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        txt: 'text/plain',
        html: 'text/html',
        md: 'text/markdown',
    };
    return mimeTypes[ext] || 'application/octet-stream';
}
function isImageFile(filename) {
    const imageExtensions = ['png', 'jpg', 'jpeg', 'gif', 'bmp', 'tiff'];
    return imageExtensions.includes(getFileExtension(filename));
}
function isOfficeFile(filename) {
    const officeExtensions = ['docx', 'xlsx', 'pptx'];
    return officeExtensions.includes(getFileExtension(filename));
}
function isPdfFile(filename) {
    return getFileExtension(filename) === 'pdf';
}
//# sourceMappingURL=fileUtils.js.map