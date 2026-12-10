import { execFile } from 'node:child_process';
import {
  copyFile,
  mkdir,
  mkdtemp,
  readFile,
  rmdir,
  unlink,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';

const ejecutar = promisify(execFile);

describe('Configuración local', () => {
  it('genera claves independientes y no sobrescribe una configuración existente', async () => {
    const temporal = await mkdtemp(join(tmpdir(), 'hotel-config-'));
    const db = join(temporal, 'backend', 'db');
    const destino = join(db, 'init-local.mjs');
    const ejemplo = join(temporal, '.env.example');
    const entorno = join(temporal, '.env');
    await mkdir(db, { recursive: true });
    try {
      await copyFile(resolve(__dirname, '../db/init-local.mjs'), destino);
      await copyFile(resolve(__dirname, '../../.env.example'), ejemplo);
      await ejecutar(process.execPath, [destino]);
      const contenido = await readFile(entorno, 'utf8');
      const pg = /^PGPASSWORD=([a-f0-9]{64})$/m.exec(contenido)?.[1];
      const jwt = /^JWT_SECRET=([a-f0-9]{64})$/m.exec(contenido)?.[1];
      expect(pg).toBeDefined();
      expect(jwt).toBeDefined();
      expect(jwt).not.toBe(pg);
      await expect(ejecutar(process.execPath, [destino])).rejects.toThrow();
      expect(await readFile(entorno, 'utf8')).toBe(contenido);
    } finally {
      for (const archivo of [entorno, ejemplo, destino]) {
        await unlink(archivo).catch((error: NodeJS.ErrnoException) => {
          if (error.code !== 'ENOENT') throw error;
        });
      }
      await rmdir(db);
      await rmdir(join(temporal, 'backend'));
      await rmdir(temporal);
    }
  });
});
