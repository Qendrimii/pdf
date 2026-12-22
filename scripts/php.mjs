// Runs PHP with this project's own settings, without touching the system php.ini.
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const backend = fileURLToPath(new URL('../backend/', import.meta.url));

export function php(args, options = {}) {
  const env = { ...process.env, PHP_INI_SCAN_DIR: path.join(backend, 'php') };
  return new Promise((resolve, reject) => {
    const child = spawn('php', args, { cwd: backend, stdio: 'inherit', ...options, env });
    child.on('error', reject);
    child.on('exit', (code) => resolve(code ?? 1));
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await php(process.argv.slice(2));
}
