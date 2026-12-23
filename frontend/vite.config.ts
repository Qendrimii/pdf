import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { publicPages } from './build/publicPages';

const api = `http://127.0.0.1:${process.env.KENDRIX_API_PORT || 8137}`;

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), ...(mode === 'public' ? [publicPages()] : [])],
  // Both versions can run at the same time.
  cacheDir: mode === 'public' ? 'node_modules/.vite-public' : 'node_modules/.vite',
  server: {
    host: 'localhost',
    port: Number(process.env.KENDRIX_WEB_PORT || 5173),
    strictPort: true,
    // The address of this site is passed on unchanged: the API only answers requests that come from it.
    proxy: mode === 'public' ? undefined : { '/api': { target: api, changeOrigin: false } },
  },
  // MuPDF loads its .wasm file from beside its own script, so it must not be bundled elsewhere.
  optimizeDeps: { exclude: ['mupdf'] },
  worker: { format: 'es' },
  build: { target: 'es2022' },
  test: { include: ['src/**/*.test.{ts,tsx}'] },
}));
