import { execFileSync, spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const git = (...args) => execFileSync('git', args, { cwd: raiz, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
let commit = 'no disponible';
let version = 'sin etiqueta';
try {
  commit = git('rev-parse', 'HEAD');
  try { version = git('describe', '--tags', '--exact-match', 'HEAD'); } catch { /* HEAD todavía no tiene etiqueta. */ }
  if (git('status', '--porcelain', '--untracked-files=normal')) version += ' (con cambios locales)';
} catch {
  console.error('No se pudo obtener la información de Git.');
  process.exit(1);
}

const resultado = spawnSync('docker', ['compose', 'up', '--build', '-d', '--wait'], {
  cwd: raiz,
  env: { ...process.env, APP_VERSION: version, GIT_COMMIT: commit },
  stdio: 'inherit',
});
if (resultado.error) {
  console.error('No se pudo ejecutar Docker Compose:', resultado.error.message);
  process.exit(1);
}
process.exit(resultado.status ?? 1);
