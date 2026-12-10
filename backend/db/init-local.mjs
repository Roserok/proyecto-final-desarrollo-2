import { randomBytes } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';

const template = await readFile(new URL('../../.env.example', import.meta.url), 'utf8');
await writeFile(
  new URL('../../.env', import.meta.url),
  template
    .replace(/^PGPASSWORD=$/m, 'PGPASSWORD=' + randomBytes(32).toString('hex'))
    .replace(/^JWT_SECRET=$/m, 'JWT_SECRET=' + randomBytes(32).toString('hex')),
  { flag: 'wx', mode: 0o600 },
);
console.log('Archivo .env local creado.');
