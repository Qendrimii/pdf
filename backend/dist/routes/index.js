"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const pdfRoutes_1 = __importDefault(require("./pdfRoutes"));
const conversionRoutes_1 = __importDefault(require("./conversionRoutes"));
const router = (0, express_1.Router)();
router.use('/pdf', pdfRoutes_1.default);
router.use('/convert', conversionRoutes_1.default);
// Health check
router.get('/health', (_req, res) => {
    res.json({
        status: 'ok',
        timestamp: new Date().toISOString(),
    });
});
exports.default = router;
//# sourceMappingURL=index.js.map