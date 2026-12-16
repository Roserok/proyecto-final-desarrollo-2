import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recuperar } from './recuperar-railway.mjs';

const commit = 'a'.repeat(40);
const env = {
  RAILWAY_API_TOKEN: 'token-prueba', RAILWAY_ENVIRONMENT_ID: 'entorno', RAILWAY_BACKEND_SERVICE_ID: 'backend',
  RAILWAY_FRONTEND_SERVICE_ID: 'frontend', BACKEND_URL: 'https://backend.example', FRONTEND_URL: 'https://frontend.example',
  COMMIT: commit, GITHUB_REPOSITORY: 'Roserok/proyecto-final-desarrollo-2', COMPATIBILIDAD_VERIFICADA: 'true',
};
const respuesta = (objeto, status = 200) => new Response(JSON.stringify(objeto), { status, headers: { 'content-type': 'application/json' } });

test('no modifica Railway si falta validar la compatibilidad', async () => {
  let llamadas = 0;
  await assert.rejects(recuperar({ ...env, COMPATIBILIDAD_VERIFICADA: 'false' }, () => { llamadas++; }), /compatibilidad/);
  assert.equal(llamadas, 0);
});

test('recupera la imagen y frontend del mismo commit y comprueba ambos servicios', async () => {
  const operaciones = [];
  const simular = async (url, opciones = {}) => {
    if (url.includes('railway.com')) {
      const { query, variables } = JSON.parse(opciones.body);
      operaciones.push({ query, variables });
      if (query.includes('mutation Update')) return respuesta({ data: { serviceInstanceUpdate: true } });
      if (query.includes('mutation Deploy')) return respuesta({ data: { serviceInstanceDeployV2: variables.serviceId } });
      return respuesta({ data: { deployment: { status: 'SUCCESS' } } });
    }
    if (url.endsWith('/health')) return respuesta({ status: 'ok' });
    if (url.endsWith('/version')) return respuesta({ commit });
    return new Response('<html></html>', { headers: { 'content-type': 'text/html' } });
  };
  await recuperar(env, simular, async () => {});
  assert.equal(operaciones[0].variables.input.source.image, `ghcr.io/roserok/proyecto-final-desarrollo-2:${commit}`);
  assert.deepEqual(operaciones.filter((o) => o.query.includes('mutation Deploy')).map((o) => [o.variables.serviceId, o.variables.commitSha]), [['backend', null], ['frontend', commit]]);
});

test('si falla el backend no despliega el frontend', async () => {
  let frontendDesplegado = false;
  const simular = async (_url, opciones = {}) => {
    const { query, variables } = JSON.parse(opciones.body);
    if (query.includes('mutation Update')) return respuesta({ data: { serviceInstanceUpdate: true } });
    if (query.includes('mutation Deploy')) {
      if (variables.serviceId === 'frontend') frontendDesplegado = true;
      return respuesta({ data: { serviceInstanceDeployV2: variables.serviceId } });
    }
    return respuesta({ data: { deployment: { status: 'FAILED' } } });
  };
  await assert.rejects(recuperar(env, simular, async () => {}), /Falló el despliegue/);
  assert.equal(frontendDesplegado, false);
});
