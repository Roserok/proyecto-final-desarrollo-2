const required = ['RAILWAY_API_TOKEN', 'RAILWAY_ENVIRONMENT_ID', 'RAILWAY_BACKEND_SERVICE_ID', 'RAILWAY_FRONTEND_SERVICE_ID', 'BACKEND_URL', 'FRONTEND_URL', 'IMAGE_URL', 'COMMIT', 'GH_TOKEN', 'GITHUB_REPOSITORY'];
for (const name of required) {
  if (!process.env[name]) throw new Error(`Falta configurar ${name}.`);
}
const { RAILWAY_API_TOKEN: token, RAILWAY_ENVIRONMENT_ID: environmentId, RAILWAY_BACKEND_SERVICE_ID: backendId, RAILWAY_FRONTEND_SERVICE_ID: frontendId, IMAGE_URL: image, COMMIT: commit } = process.env;
if (!/^[a-f0-9]{40}$/.test(commit) || !image.endsWith(`:${commit}`)) throw new Error('La imagen debe estar identificada por el commit completo.');

async function json(url, options = {}) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`HTTP ${response.status} al consultar ${new URL(url).host}.`);
  return response.json();
}
async function railway(query, variables) {
  const result = await json('https://backboard.railway.com/graphql/v2', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  if (result.errors?.length) throw new Error(`Railway: ${result.errors.map((e) => e.message).join('; ')}`);
  return result.data;
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitForDeployment(id) {
  if (!id) throw new Error('Railway no devolvió el identificador del despliegue.');
  for (let attempt = 0; attempt < 90; attempt++) {
    const data = await railway('query Deployment($id: String!) { deployment(id: $id) { id status } }', { id });
    const status = data.deployment?.status;
    if (status === 'SUCCESS') return;
    if (['FAILED', 'CRASHED', 'REMOVED', 'SKIPPED'].includes(status)) throw new Error(`El despliegue ${id} terminó con estado ${status}.`);
    await sleep(10000);
  }
  throw new Error(`El despliegue ${id} no terminó a tiempo.`);
}
async function deploy(serviceId, sha) {
  const data = await railway('mutation Deploy($serviceId: String!, $environmentId: String!, $commitSha: String) { serviceInstanceDeployV2(serviceId: $serviceId, environmentId: $environmentId, commitSha: $commitSha) }', { serviceId, environmentId, commitSha: sha ?? null });
  await waitForDeployment(data.serviceInstanceDeployV2);
}
async function check(url, expectedCommit) {
  let lastError;
  for (let attempt = 0; attempt < 18; attempt++) {
    try {
      const health = await json(`${url}/health`);
      const version = await json(`${url}/version`);
      if (health.status !== 'ok' || version.commit !== expectedCommit) throw new Error('El servicio aún no responde con la versión esperada.');
      return;
    } catch (error) { lastError = error; await sleep(10000); }
  }
  throw lastError;
}

const latest = await json(`https://api.github.com/repos/${process.env.GITHUB_REPOSITORY}/commits/main`, { headers: { Authorization: `Bearer ${process.env.GH_TOKEN}`, 'User-Agent': 'hotel-bahia-deploy', Accept: 'application/vnd.github+json' } });
if (latest.sha !== commit) {
  console.log('Hay un commit más reciente en main; se omite este despliegue.');
  process.exit(0);
}

const updated = await railway('mutation Update($serviceId: String!, $environmentId: String!, $input: ServiceInstanceUpdateInput!) { serviceInstanceUpdate(serviceId: $serviceId, environmentId: $environmentId, input: $input) }', { serviceId: backendId, environmentId, input: { source: { image } } });
if (!updated.serviceInstanceUpdate) throw new Error('Railway no confirmó la actualización de la imagen.');
await deploy(backendId);
await deploy(frontendId, commit);
await check(process.env.BACKEND_URL.replace(/\/$/, ''), commit);
await check(`${process.env.FRONTEND_URL.replace(/\/$/, '')}/api`, commit);
const frontend = await fetch(process.env.FRONTEND_URL, { signal: AbortSignal.timeout(30000) });
if (!frontend.ok || !(frontend.headers.get('content-type') ?? '').includes('text/html')) throw new Error('El frontend no devuelve una página HTML.');
console.log(`Backend, conexión a la base de datos y frontend comprobados para ${commit}.`);
