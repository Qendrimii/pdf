import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { defineConfig } from '@playwright/test';

// Its own ports and an empty library, so tests never touch the owner's documents.
const [api, web, open] = ['8100', '5273', '5274'];
process.env.KENDRIX_DATA_DIR ??= mkdtempSync(path.join(tmpdir(), 'kendrix-e2e-'));
const env = { KENDRIX_DATA_DIR: process.env.KENDRIX_DATA_DIR, KENDRIX_API_PORT: api, KENDRIX_WEB_PORT: web };
const server = { env, timeout: 90_000, reuseExistingServer: true };

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'node_modules/.tmp/e2e',
  fullyParallel: true,
  expect: { timeout: 15_000 },
  workers: 3,
  projects: [
    { name: 'personal', testIgnore: 'tools.spec.ts', use: { baseURL: `http://localhost:${web}` } },
    // PUBLIC_URL runs the same tests on a finished build.
    {
      name: 'public',
      testMatch: 'tools.spec.ts',
      use: { baseURL: process.env.PUBLIC_URL ?? `http://localhost:${open}` },
    },
  ],
  use: { channel: 'chrome', actionTimeout: 15_000 },
  webServer: [
    { ...server, command: 'node ../scripts/api.mjs', url: `http://127.0.0.1:${api}/api/documents` },
    { ...server, command: 'npm run dev', url: `http://localhost:${web}` },
    { ...server, command: 'npm run dev:public', url: `http://localhost:${open}`, env: { KENDRIX_WEB_PORT: open } },
  ],
});
