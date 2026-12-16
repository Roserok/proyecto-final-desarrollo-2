import { pathToFileURL } from 'node:url';

export async function recuperar(env, fetchImpl = fetch, esperar = (ms) => new Promise((r) => setTimeout(r, ms))) {
  const requeridas = ['RAILWAY_API_TOKEN', 'RAILWAY_ENVIRONMENT_ID', 'RAILWAY_BACKEND_SERVICE_ID', 'RAILWAY_FRONTEND_SERVICE_ID', 'BACKEND_URL', 'FRONTEND_URL', 'COMMIT', 'GITHUB_REPOSITORY'];
  for (const nombre of requeridas) if (!env[nombre]) throw new Error(`Falta configurar ${nombre}.`);
  if (env.COMPATIBILIDAD_VERIFICADA !== 'true') throw new Error('La compatibilidad de la base de datos debe verificarse antes de recuperar.');
  if (!/^[a-f0-9]{40}$/.test(env.COMMIT)) throw new Error('Indica un commit completo válido.');
  if (!/^[\w.-]+\/[\w.-]+$/.test(env.GITHUB_REPOSITORY)) throw new Error('Repositorio inválido.');
  for (const nombre of ['BACKEND_URL', 'FRONTEND_URL']) {
    const url = new URL(env[nombre]);
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname !== '/') {
      throw new Error(`${nombre} debe ser una URL HTTPS sin rutas, credenciales ni parámetros.`);
    }
  }
  const image = `ghcr.io/${env.GITHUB_REPOSITORY.toLowerCase()}:${env.COMMIT}`;

  async function json(url, opciones = {}) {
    const respuesta = await fetchImpl(url, { ...opciones, signal: AbortSignal.timeout(30000) });
    if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status} al consultar ${new URL(url).host}.`);
    return respuesta.json();
  }
  async function railway(query, variables) {
    const resultado = await json('https://backboard.railway.com/graphql/v2', {
      method: 'POST', headers: { Authorization: `Bearer ${env.RAILWAY_API_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, variables }),
    });
    if (resultado.errors?.length) throw new Error('Railway rechazó la operación; revisa el servicio y sus permisos.');
    return resultado.data;
  }
  async function deploy(serviceId, commitSha) {
    const datos = await railway('mutation Deploy($serviceId: String!, $environmentId: String!, $commitSha: String) { serviceInstanceDeployV2(serviceId: $serviceId, environmentId: $environmentId, commitSha: $commitSha) }', { serviceId, environmentId: env.RAILWAY_ENVIRONMENT_ID, commitSha });
    const id = datos?.serviceInstanceDeployV2;
    if (!id) throw new Error('Railway no devolvió el identificador del despliegue.');
    for (let intento = 0; intento < 90; intento++) {
      const resultado = await railway('query Deployment($id: String!) { deployment(id: $id) { id status } }', { id });
      if (resultado.deployment?.status === 'SUCCESS') return;
      if (['FAILED', 'CRASHED', 'REMOVED', 'SKIPPED'].includes(resultado.deployment?.status)) throw new Error(`Falló el despliegue ${id}.`);
      await esperar(10000);
    }
    throw new Error(`El despliegue ${id} no terminó a tiempo.`);
  }
  async function comprobar(url) {
    let error;
    for (let intento = 0; intento < 18; intento++) {
      try {
        const salud = await json(`${url}/health`);
        const version = await json(`${url}/version`);
        if (salud.status !== 'ok' || version.commit !== env.COMMIT) throw new Error('La versión anterior aún no responde correctamente.');
        return;
      } catch (e) { error = e; await esperar(10000); }
    }
    throw error;
  }

  const actualizado = await railway('mutation Update($serviceId: String!, $environmentId: String!, $input: ServiceInstanceUpdateInput!) { serviceInstanceUpdate(serviceId: $serviceId, environmentId: $environmentId, input: $input) }', { serviceId: env.RAILWAY_BACKEND_SERVICE_ID, environmentId: env.RAILWAY_ENVIRONMENT_ID, input: { source: { image } } });
  if (!actualizado?.serviceInstanceUpdate) throw new Error('Railway no confirmó la actualización de la imagen.');
  await deploy(env.RAILWAY_BACKEND_SERVICE_ID, null);
  await comprobar(env.BACKEND_URL.replace(/\/$/, ''));
  await deploy(env.RAILWAY_FRONTEND_SERVICE_ID, env.COMMIT);
  await comprobar(`${env.FRONTEND_URL.replace(/\/$/, '')}/api`);
  const frontend = await fetchImpl(env.FRONTEND_URL, { signal: AbortSignal.timeout(30000) });
  if (!frontend.ok || !(frontend.headers.get('content-type') ?? '').includes('text/html')) throw new Error('El frontend no devuelve una página HTML.');
  console.log(`Recuperación comprobada para ${env.COMMIT}.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  recuperar(process.env).catch((error) => {
    console.error('La recuperación falló. Revisa Railway: los servicios podrían haber quedado en versiones distintas.', error.message);
    process.exitCode = 1;
  });
}
