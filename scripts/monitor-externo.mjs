import { pathToFileURL } from 'node:url';

export async function comprobarDisponibilidad(direccion, fetchImpl = fetch) {
  if (!direccion) throw new Error('Configura la variable FRONTEND_URL.');
  const url = new URL(direccion);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || (url.pathname !== '/' && url.pathname !== '')) {
    throw new Error('FRONTEND_URL debe ser una URL HTTPS sin rutas, credenciales ni parámetros.');
  }
  const frontend = await fetchImpl(url.origin, { signal: AbortSignal.timeout(30000), redirect: 'error' });
  if (!frontend.ok || !(frontend.headers.get('content-type') ?? '').includes('text/html')) throw new Error('El frontend no devuelve una página HTML disponible.');
  const health = await fetchImpl(`${url.origin}/api/health`, { signal: AbortSignal.timeout(30000), redirect: 'error' });
  if (!health.ok || (await health.json()).status !== 'ok') throw new Error('La API o la base de datos no están disponibles.');
  console.log('Frontend, API y conexión a la base de datos disponibles.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  comprobarDisponibilidad(process.env.FRONTEND_URL).catch((error) => {
    console.error(`La comprobación de disponibilidad falló: ${error.message}`);
    process.exitCode = 1;
  });
}
