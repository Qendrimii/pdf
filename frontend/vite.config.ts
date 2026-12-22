import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { TOOLS } from './src/tools/list';

const api = `http://127.0.0.1:${process.env.KENDRIX_API_PORT || 8137}`;

/** The browser itself then stops the public page from sending anything to another site. */
const RULES = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "connect-src 'self' blob: data:",
  "form-action 'none'",
  "base-uri 'none'",
].join('; ');

const HOME = 'Change the words in a PDF, merge, split, compress and more. Free, and your files never leave your device.';

/** Any simple web host can serve the public version: every tool gets a page of its own, with its own title and description. */
function publicPages(): Plugin {
  let out = '';
  return {
    name: 'public-pages',
    apply: 'build',
    configResolved: (config) => void (out = path.resolve(config.root, config.build.outDir)),
    transformIndexHtml: () => [
      { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: RULES }, injectTo: 'head-prepend' },
      { tag: 'meta', attrs: { name: 'description', content: HOME }, injectTo: 'head' },
    ],
    closeBundle() {
      const home = readFileSync(path.join(out, 'index.html'), 'utf8');
      for (const { path: address, name, does } of Object.values(TOOLS)) {
        const page = home.replace(/<title>.*<\/title>/, `<title>${name} – Kendrix PDF</title>`).replace(HOME, `${does} Free, and your files never leave your device.`);
        mkdirSync(path.join(out, address), { recursive: true });
        writeFileSync(path.join(out, address, 'index.html'), page);
      }
      // Shown for any other address, such as a document that was open before a reload.
      writeFileSync(path.join(out, '404.html'), home);
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), ...(mode === 'public' ? [publicPages()] : [])],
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
