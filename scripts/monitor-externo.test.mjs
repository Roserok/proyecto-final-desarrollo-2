import { test } from 'node:test';
import assert from 'node:assert/strict';
import { comprobarDisponibilidad } from './monitor-externo.mjs';

test('comprueba el frontend y el estado de la API a través del proxy', async () => {
  const rutas = [];
  await comprobarDisponibilidad('https://hotel.example', async (url) => {
    rutas.push(url);
    return url.endsWith('/api/health')
      ? new Response('{"status":"ok"}', { headers: { 'content-type': 'application/json' } })
      : new Response('<html></html>', { headers: { 'content-type': 'text/html' } });
  });
  assert.deepEqual(rutas, ['https://hotel.example', 'https://hotel.example/api/health']);
});

test('detecta errores en la API aunque el frontend esté disponible', async () => {
  await assert.rejects(comprobarDisponibilidad('https://hotel.example', async (url) => url.endsWith('/api/health')
    ? new Response('{}', { status: 503 })
    : new Response('<html></html>', { headers: { 'content-type': 'text/html' } })), /API o la base/);
});

test('rechaza URL inseguras antes de hacer solicitudes', async () => {
  let solicitudes = 0;
  await assert.rejects(comprobarDisponibilidad('http://hotel.example', () => { solicitudes++; }), /HTTPS/);
  assert.equal(solicitudes, 0);
});
