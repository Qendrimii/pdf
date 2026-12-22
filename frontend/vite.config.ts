import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const api = `http://127.0.0.1:${process.env.KENDRIX_API_PORT || 8000}`;

export default defineConfig({
  plugins: [react()],
  server: {
    host: 'localhost',
    port: Number(process.env.KENDRIX_WEB_PORT || 5173),
    strictPort: true,
    proxy: { '/api': api },
  },
  // MuPDF loads its .wasm file from beside its own script, so it must not be bundled elsewhere.
  optimizeDeps: { exclude: ['mupdf'] },
  worker: { format: 'es' },
  build: { target: 'es2022' },
  test: { include: ['src/**/*.test.{ts,tsx}'] },
});
