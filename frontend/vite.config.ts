import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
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

/**
 * For hosts that run Apache or LiteSpeed. The policy inside the pages doesn't reach the worker that opens the PDFs; as a
 * header it does.
 */
const HTACCESS = `DirectoryIndex index.html
ErrorDocument 404 /404.html
Options -Indexes
AddType application/wasm .wasm

<IfModule mod_deflate.c>
  AddOutputFilterByType DEFLATE text/html text/css text/plain text/javascript application/javascript application/wasm image/svg+xml
</IfModule>

<IfModule mod_headers.c>
  Header always set Content-Security-Policy "${RULES}; frame-ancestors 'none'"
  Header always set X-Content-Type-Options "nosniff"
  # The names of these files change with their content; everything else is asked for again after a deploy.
  Header set Cache-Control "no-cache"
  <FilesMatch "-[\\w-]{8}\\.(js|css|wasm|woff2)$">
    Header set Cache-Control "public, max-age=31536000, immutable"
  </FilesMatch>
</IfModule>
`;

const HOME = 'Change the words in a PDF, merge, split, compress and more. Free, and your files never leave your device.';

/** The licences of everything the public version ships ask for their text to be passed on. */
function licences(): string {
  const { packages } = JSON.parse(readFileSync('package-lock.json', 'utf8')) as { packages: Record<string, { dev?: boolean }> };
  const texts = Object.entries(packages)
    .filter(([place, { dev }]) => place && !dev && existsSync(place))
    .map(([place]) => {
      const { name, version, license } = JSON.parse(readFileSync(path.join(place, 'package.json'), 'utf8')) as Record<string, string>;
      const file = readdirSync(place).find((entry) => /^licen[cs]e/i.test(entry));
      return `${name} ${version} (${license})\n\n${file ? readFileSync(path.join(place, file), 'utf8') : ''}`;
    });
  return [...new Set(texts)].join(`\n${'-'.repeat(72)}\n\n`);
}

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
      writeFileSync(path.join(out, 'licences.txt'), licences());
      writeFileSync(path.join(out, '.htaccess'), HTACCESS);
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
