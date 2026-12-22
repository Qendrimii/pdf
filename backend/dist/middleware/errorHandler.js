"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.errorHandler = exports.DocumentNotFoundError = exports.ConversionFailedError = exports.UnsupportedFormatError = exports.FileTooLargeError = exports.AppError = void 0;
class AppError extends Error {
    constructor(message, statusCode) {
        super(message);
        this.statusCode = statusCode;
        this.isOperational = true;
        Error.captureStackTrace(this, this.constructor);
    }
}
exports.AppError = AppError;
class FileTooLargeError extends AppError {
    constructor(maxSize) {
        super(`File exceeds maximum size of ${Math.round(maxSize / 1024 / 1024)}MB`, 413);
    }
}
exports.FileTooLargeError = FileTooLargeError;
class UnsupportedFormatError extends AppError {
    constructor(format) {
        super(`Unsupported file format: ${format}`, 415);
    }
}
exports.UnsupportedFormatError = UnsupportedFormatError;
class ConversionFailedError extends AppError {
    constructor(reason) {
        super(`Conversion failed: ${reason}`, 500);
    }
}
exports.ConversionFailedError = ConversionFailedError;
class DocumentNotFoundError extends AppError {
    constructor(documentId) {
        super(`Document not found: ${documentId}`, 404);
    }
}
exports.DocumentNotFoundError = DocumentNotFoundError;
const errorHandler = (err, _req, res, _next) => {
    console.error('Error:', err);
    if (err instanceof AppError) {
        return res.status(err.statusCode).json({
            success: false,
            error: err.message,
        });
    }
    if (err.message?.includes('File too large')) {
        return res.status(413).json({
            success: false,
            error: 'File size exceeds the maximum allowed limit',
        });
    }
    if (err.message?.includes('Unsupported file type')) {
        return res.status(415).json({
            success: false,
            error: err.message,
        });
    }
    return res.status(500).json({
        success: false,
        error: 'Internal server error',
    });
};
exports.errorHandler = errorHandler;
//# sourceMappingURL=errorHandler.js.map