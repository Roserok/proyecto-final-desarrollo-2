import { readFile, readdir } from 'node:fs/promises';
import { Client } from 'pg';

const mode = process.argv[2];
if (!['migrate', 'seed'].includes(mode)) throw new Error('Usa migrate o seed');
const client = new Client({ connectionString: process.env.DATABASE_URL || undefined });
await client.connect();
try {
  await client.query('BEGIN');
  // Serializa la preparación si dos integrantes la ejecutan a la vez.
  await client.query('SELECT pg_advisory_xact_lock(29002)');
  if (mode === 'migrate') {
    await client.query('CREATE TABLE IF NOT EXISTS schema_migrations (nombre text PRIMARY KEY, aplicada_en timestamptz NOT NULL DEFAULT now())');
    const directory = new URL('./migrations/', import.meta.url);
    const files = (await readdir(directory)).filter(name => name.endsWith('.sql')).sort();
    for (const file of files) {
      const applied = await client.query('SELECT 1 FROM schema_migrations WHERE nombre = $1', [file]);
      if (applied.rowCount) continue;
      await client.query(await readFile(new URL(file, directory), 'utf8'));
      await client.query('INSERT INTO schema_migrations (nombre) VALUES ($1)', [file]);
    }
  } else {
    await client.query(await readFile(new URL('./seed.sql', import.meta.url), 'utf8'));
  }
  await client.query('COMMIT');
  console.log('Operación completada:', mode);
} catch (error) {
  await client.query('ROLLBACK');
  throw error;
} finally {
  await client.end();
}
