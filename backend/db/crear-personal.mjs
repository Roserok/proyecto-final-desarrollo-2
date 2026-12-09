import { createInterface } from 'node:readline/promises';
import { randomBytes, scryptSync } from 'node:crypto';
import { Client } from 'pg';

const entrada = createInterface({ input: process.stdin, output: process.stdout });
const email = (await entrada.question('Correo del integrante: ')).trim().toLowerCase();
const rol = (await entrada.question('Rol (recepcionista o administrador): ')).trim();
entrada.close();
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || !['recepcionista', 'administrador'].includes(rol)) throw new Error('Correo o rol inválido.');
if (!process.stdin.isTTY) throw new Error('Usa una terminal interactiva para introducir la contraseña.');
process.stdout.write('Contraseña (mínimo 8 caracteres): ');
const clave = await new Promise((resolve, reject) => {
  let texto = '';
  process.stdin.setRawMode(true);
  process.stdin.resume();
  process.stdin.on('data', function leer(data) {
    for (const caracter of data.toString('utf8')) {
      if (caracter === '\u0003') { process.stdin.removeListener('data', leer); process.stdin.setRawMode(false); process.stdin.pause(); reject(new Error('Operación cancelada.')); return; }
      if (caracter === '\r' || caracter === '\n') {
        process.stdin.removeListener('data', leer); process.stdin.setRawMode(false); process.stdin.pause(); process.stdout.write('\n'); resolve(texto); return;
      }
      if (caracter === '\u007f' || caracter === '\b') texto = texto.slice(0, -1);
      else texto += caracter;
    }
  });
});
if (clave.length < 8 || clave.length > 128) throw new Error('La contraseña debe tener entre 8 y 128 caracteres.');
const sal = randomBytes(16).toString('hex');
const hash = `${sal}:${scryptSync(clave, sal, 64).toString('hex')}`;
const client = new Client();
await client.connect();
try {
  await client.query('INSERT INTO usuarios (email, clave_hash, rol) VALUES ($1, $2, $3)', [email, hash, rol]);
  console.log('Cuenta creada.');
} finally { await client.end(); }
