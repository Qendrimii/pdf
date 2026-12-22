"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const app_1 = __importDefault(require("./app"));
const app_config_1 = require("./config/app.config");
const fileUtils_1 = require("./utils/fileUtils");
const startServer = async () => {
    try {
        // Ensure upload and temp directories exist
        await (0, fileUtils_1.ensureDirectories)();
        // Start periodic cleanup
        setInterval(() => {
            (0, fileUtils_1.cleanupOldFiles)(app_config_1.cleanupConfig.maxAge);
        }, app_config_1.cleanupConfig.interval);
        // Initial cleanup on startup
        await (0, fileUtils_1.cleanupOldFiles)(app_config_1.cleanupConfig.maxAge);
        const server = app_1.default.listen(app_config_1.config.port, () => {
            console.log(`
╔════════════════════════════════════════════════════════════╗
║             Kendrix PDF API Server Started                 ║
╠════════════════════════════════════════════════════════════╣
║  Environment: ${app_config_1.config.nodeEnv.padEnd(43)}║
║  Port: ${String(app_config_1.config.port).padEnd(50)}║
║  API: http://localhost:${app_config_1.config.port}/api/v1${' '.repeat(28)}║
║  Health: http://localhost:${app_config_1.config.port}/health${' '.repeat(25)}║
╚════════════════════════════════════════════════════════════╝
      `);
        });
        // Graceful shutdown
        const gracefulShutdown = (signal) => {
            console.log(`\n${signal} received. Shutting down gracefully...`);
            server.close(() => {
                console.log('Server closed.');
                process.exit(0);
            });
            // Force close after 10 seconds
            setTimeout(() => {
                console.error('Could not close connections in time, forcefully shutting down');
                process.exit(1);
            }, 10000);
        };
        process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
        process.on('SIGINT', () => gracefulShutdown('SIGINT'));
    }
    catch (error) {
        console.error('Failed to start server:', error);
        process.exit(1);
    }
};
startServer();
//# sourceMappingURL=server.js.map