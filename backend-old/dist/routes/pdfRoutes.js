"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const upload_1 = require("../middleware/upload");
const pdfController = __importStar(require("../controllers/pdfController"));
const router = (0, express_1.Router)();
// PDF Upload and Info
router.post('/upload', upload_1.uploadPdf, pdfController.uploadPdf);
router.post('/info', upload_1.uploadPdf, pdfController.getDocumentInfo);
// Page Operations
router.get('/:documentId/page/:pageNumber', pdfController.getPageInfo);
// Annotations
router.post('/:documentId/add-text', pdfController.addText);
router.post('/:documentId/add-image', pdfController.addImage);
router.post('/:documentId/save', pdfController.saveDocument);
// Watermark
router.post('/add-watermark', upload_1.uploadPdf, pdfController.addWatermark);
// Rotation
router.post('/rotate', upload_1.uploadPdf, pdfController.rotatePdf);
// Merge
router.post('/merge', upload_1.uploadPdfs, pdfController.mergePdfs);
// Split
router.post('/split', upload_1.uploadPdf, pdfController.splitPdf);
// Extract Pages
router.post('/extract-pages', upload_1.uploadPdf, pdfController.extractPages);
// Reorder Pages
router.post('/reorder', upload_1.uploadPdf, pdfController.reorderPages);
// Delete Page
router.post('/delete-page', upload_1.uploadPdf, pdfController.deletePage);
// Cleanup
router.delete('/cleanup/:documentId', pdfController.cleanupDocument);
exports.default = router;
//# sourceMappingURL=pdfRoutes.js.map