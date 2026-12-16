# Despliegue con Railway, GHCR y Neon

El frontend y el backend son servicios separados en Railway. PostgreSQL está en Neon. El frontend sirve Angular con Caddy y dirige `/api` al backend mediante `BACKEND_URL`. El backend ejecuta las migraciones al iniciar; la semilla se ejecuta solo al preparar una base vacía.

## Antes de activar el flujo

1. Comprueba que el repositorio pueda publicar paquetes GHCR con `GITHUB_TOKEN` (Settings → Actions → General → Workflow permissions). El primer paquete GHCR puede ser privado: hazlo **público** en los ajustes del paquete antes de desplegarlo. Railway requiere un plan Pro para usar credenciales de un registro privado; no subas secretos a la imagen. [Registros privados en Railway](https://docs.railway.com/builds/private-registries).
2. En Railway deja el frontend conectado al repositorio y a `main`. En ambos servicios desactiva los despliegues automáticos por GitHub para evitar despliegues duplicados o antes de pasar CI. El backend debe usar una imagen pública de GHCR como fuente. Para crearla, ejecuta manualmente el flujo en `main` con la opción `solo_publicar` activada; haz público el paquete y después conecta esa imagen al backend y ejecuta el flujo completo.
3. Mantén en el backend las variables privadas `DATABASE_URL` (conexión de Neon) y `JWT_SECRET`, y `NODE_ENV=production`. En su configuración deja el inicio `sh -c 'node db/run.mjs migrate && exec node dist/main.js'` y la comprobación `/health`. El frontend necesita `BACKEND_URL` con la URL HTTPS pública del backend y tipo de sitio Server. Los servicios deben tener dominios públicos.
4. En GitHub → Settings → Secrets and variables → Actions, agrega el secreto `RAILWAY_API_TOKEN` como token de cuenta de Railway con acceso al proyecto. No lo escribas en el repositorio ni en capturas de pantalla. Configura estas variables de Actions:

   | Variable | Contenido |
   | --- | --- |
   | `RAILWAY_ENVIRONMENT_ID` | ID del entorno de Railway. |
   | `RAILWAY_BACKEND_SERVICE_ID` | ID del servicio del backend. |
   | `RAILWAY_FRONTEND_SERVICE_ID` | ID del servicio del frontend. |
   | `BACKEND_URL` | URL HTTPS pública del backend, sin `/health`. |
   | `FRONTEND_URL` | URL HTTPS pública del frontend, sin `/api`. |
   | `RAILWAY_DEPLOY_ENABLED` | `true` para habilitar despliegues; omitirla o usar `false` mantiene Railway apagado. |

El token de Railway permite modificar servicios: limita el acceso a los secretos y reemplázalo si se expone. Las credenciales de Neon permanecen en Railway, no en GitHub Actions.

## Flujo automático

Cuando CI termina satisfactoriamente para un push a `main`, Actions construye `backend/Dockerfile` y publica `ghcr.io/propietario/repositorio:<commit-completo>`. La etiqueta identifica el commit y no se publica `latest`. El trabajo de despliegue omite commits que ya no sean la punta de `main`, actualiza la imagen del backend, inicia el despliegue y espera su resultado. Después despliega el mismo commit del frontend y comprueba `/health` y `/version` tanto directamente como a través de `/api`, además de la respuesta HTML del frontend.

También puede iniciarse desde Actions → Despliegue Railway → Run workflow, seleccionando `main`. GitHub solo permite lanzar este workflow manualmente una vez que el archivo esté en la rama principal. El trabajo de despliegue se omite hasta configurar `RAILWAY_DEPLOY_ENABLED=true`; aun así, la imagen se publica. Cada despliegue habilitado puede encender los servicios y consumir créditos. Las ejecuciones se serializan, pero la publicación de imagen y el estado de Railway deben revisarse ante un error; la primera ejecución real requiere comprobar que Railway haya tomado la imagen esperada.

`/health` comprueba la conexión a PostgreSQL; no sustituye probar manualmente el inicio de sesión y los flujos de reservas. `/version` debe mostrar el commit publicado. El frontend puede estar en un commit más reciente si existe un despliegue externo simultáneo; mantén desactivado el autodespliegue de Railway para evitar carreras.

## Comprobación inicial

1. Enciende los servicios solo cuando se vaya a realizar la prueba; ejecuta el flujo en `main` con todos los valores configurados.
2. Revisa Actions y Railway hasta que el flujo termine correctamente y confirma que el backend use la etiqueta GHCR con el commit indicado.
3. Abre la página, consulta las habitaciones e ingresa con una cuenta creada para la demostración. Comprueba una operación de prueba que el equipo haya acordado.
4. Si se deben conservar créditos, en Railway → Deployments → menú del despliegue activo → Remove para cada servicio. Esto detiene el despliegue, no elimina los servicios ni la base de Neon. Una ejecución posterior del flujo los vuelve a iniciar.

Nunca ejecutes la semilla de datos automáticamente en cada despliegue ni guardes contraseñas de demostración en el código. Para volver a una versión previa, coordina el procedimiento con la tarea de recuperación y verifica las migraciones compatibles antes de aplicarlo.

## Monitor externo

El workflow `Monitor externo de disponibilidad` se ejecuta desde GitHub, separado de Railway. Comprueba que el frontend responda con HTML y que `/api/health` confirme el backend y la conexión a PostgreSQL. Se puede ejecutar manualmente desde Actions; la comprobación programada cada 10 minutos se activa con la variable de Actions `MONITOR_ENABLED=true`. Utiliza la misma variable `FRONTEND_URL` del despliegue. GitHub puede retrasar o suspender ejecuciones programadas, por lo que no garantiza intervalos exactos. Configura las notificaciones de fallo de GitHub para recibir avisos y comprueba que lleguen. Las consultas periódicas pueden mantener activos los servicios y consumir créditos de Railway; desactiva el monitor con `MONITOR_ENABLED=false` si los servicios se apagan para conservarlos.

## Recuperación manual

El workflow `Recuperar versión en Railway` despliega una imagen GHCR existente y el frontend del mismo commit. Desde Actions, elige el workflow en `main`, indica el commit completo y confirma que revisaste la compatibilidad de las migraciones con la base actual. La imagen debe estar publicada y accesible, y el commit debe pertenecer al historial de `main` y ser posterior a la integración con Neon. Antes de ejecutar, compara las migraciones posteriores a esa versión y confirma que el código antiguo pueda usar el esquema actual; una migración aditiva no garantiza compatibilidad por sí sola.

La recuperación no restaura datos ni ejecuta la semilla. Comparte una cola con el despliegue automático, verifica `/health` y `/version` y puede consumir créditos. Si falla a mitad de camino, backend y frontend podrían quedar en versiones distintas: revisa Railway y vuelve a desplegar una versión compatible en ambos. Un despliegue posterior de `main` puede reemplazar la versión recuperada. Los workflows manuales se pueden ejecutar desde GitHub solo después de integrar el archivo en la rama principal.
