import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const [raiz, destino] = process.argv.slice(2);
if (!raiz || !destino) throw new Error('Indica el origen y el archivo de destino.');
const leer = async (ruta) => {
  try { return await readFile(ruta, 'utf8'); }
  catch (error) { if (error.code === 'ENOENT') return ''; throw error; }
};
const hashValido = (valor) => /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(valor);
const versionExplicita = (process.env.APP_VERSION ?? '').trim();
const commitExplicito = (process.env.GIT_COMMIT ?? '').trim();
let info;

if (versionExplicita || commitExplicito) {
  if (!versionExplicita || !hashValido(commitExplicito)) throw new Error('APP_VERSION y GIT_COMMIT completos son necesarios para identificar la imagen.');
  info = { version: versionExplicita, commit: commitExplicito };
} else {
  const contenido = await leer(join(raiz, 'backend', 'build-info.json'));
  if (contenido) {
    const guardada = JSON.parse(contenido);
    if (typeof guardada.version !== 'string' || !guardada.version.trim() || typeof guardada.commit !== 'string' || !hashValido(guardada.commit)) throw new Error('La información de la entrega no es válida.');
    info = { version: guardada.version, commit: guardada.commit };
  } else {
    const git = join(raiz, '.git');
    const head = (await leer(join(git, 'HEAD'))).trim();
    let commit = head;
    if (head.startsWith('ref: ')) {
      const ref = head.slice(5);
      if (!/^refs\/heads\/[A-Za-z0-9._/-]+$/.test(ref) || ref.includes('..')) throw new Error('Referencia Git inválida.');
      commit = (await leer(join(git, ref))).trim();
      if (!commit) {
        const packed = await leer(join(git, 'packed-refs'));
        const linea = packed.split(/\r?\n/).find((item) => item.endsWith(' ' + ref));
        commit = linea?.split(' ')[0] ?? '';
      }
    }
    info = hashValido(commit)
      ? { version: 'desarrollo (puede incluir cambios locales)', commit }
      : { version: 'no disponible', commit: 'no disponible' };
  }
}
await writeFile(destino, JSON.stringify(info) + '\n');
