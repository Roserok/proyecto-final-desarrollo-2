import { execFile } from 'node:child_process';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { promisify } from 'node:util';

const ejecutar = promisify(execFile);
const script = resolve(__dirname, '../../scripts/generar-info-version.mjs');
const commit = 'a'.repeat(40);

describe('Información de la imagen', () => {
  let temporal: string;
  let salida: string;
  const env = { ...process.env, APP_VERSION: '', GIT_COMMIT: '' };

  beforeEach(async () => {
    temporal = await mkdtemp(join(tmpdir(), 'hotel-version-'));
    salida = join(temporal, 'salida.json');
    await mkdir(join(temporal, 'backend'));
  });

  afterEach(async () => {
    const ruta = resolve(temporal);
    if (
      !ruta.startsWith(resolve(tmpdir()) + sep) ||
      !ruta.slice(resolve(tmpdir()).length + 1).startsWith('hotel-version-')
    )
      throw new Error('Ruta temporal inesperada.');
    await rm(ruta, { recursive: true, force: true });
  });

  const generar = async (variables = env) => {
    await ejecutar(process.execPath, [script, temporal, salida], {
      env: variables,
    });
    return JSON.parse(await readFile(salida, 'utf8')) as {
      version: string;
      commit: string;
    };
  };

  it('conserva la etiqueta y el commit de una release sin .git', async () => {
    await writeFile(
      join(temporal, 'backend', 'build-info.json'),
      JSON.stringify({ version: 'v0.2.0', commit }),
    );
    await expect(generar()).resolves.toEqual({ version: 'v0.2.0', commit });
  });

  it('identifica el commit base de una copia local', async () => {
    await mkdir(join(temporal, '.git', 'refs', 'heads'), { recursive: true });
    await writeFile(join(temporal, '.git', 'HEAD'), 'ref: refs/heads/main\n');
    await writeFile(
      join(temporal, '.git', 'refs', 'heads', 'main'),
      commit + '\n',
    );
    await expect(generar()).resolves.toEqual({
      version: 'desarrollo (puede incluir cambios locales)',
      commit,
    });
  });

  it('identifica ramas empaquetadas y reconoce fuentes sin metadatos', async () => {
    await expect(generar()).resolves.toEqual({
      version: 'no disponible',
      commit: 'no disponible',
    });
    await mkdir(join(temporal, '.git'), { recursive: true });
    await writeFile(join(temporal, '.git', 'HEAD'), 'ref: refs/heads/main\n');
    await writeFile(
      join(temporal, '.git', 'packed-refs'),
      '# pack-refs\n' + commit + ' refs/heads/main\n',
    );
    await expect(generar()).resolves.toEqual({
      version: 'desarrollo (puede incluir cambios locales)',
      commit,
    });
  });

  it('acepta metadatos explícitos completos y rechaza datos parciales', async () => {
    await expect(
      generar({ ...env, APP_VERSION: 'v0.2.0', GIT_COMMIT: commit }),
    ).resolves.toEqual({ version: 'v0.2.0', commit });
    await expect(generar({ ...env, APP_VERSION: 'v0.2.0' })).rejects.toThrow();
  });
});
