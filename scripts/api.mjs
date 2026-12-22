// Prepares the data folder and database, then serves the API to this PC only.
import { closeSync, mkdirSync, openSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { backend, php } from './php.mjs';

const dataDir = process.env.KENDRIX_DATA_DIR || path.join(homedir(), 'KendrixPDF');
const port = process.env.KENDRIX_API_PORT || '8137';
process.env.KENDRIX_DATA_DIR = dataDir;

mkdirSync(dataDir, { recursive: true });
closeSync(openSync(path.join(dataDir, 'library.sqlite'), 'a'));

const migrated = await php(['artisan', 'migrate', '--force', '--no-interaction']);
if (migrated !== 0) process.exit(migrated);

console.log(`Documents are kept in ${dataDir}`);
process.exitCode = await php(
  ['-S', `127.0.0.1:${port}`, path.join(backend, 'vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php')],
  { cwd: path.join(backend, 'public') },
);
