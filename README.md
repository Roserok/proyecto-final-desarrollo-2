# Hotel Bahía

Proyecto final de Desarrollo de Software II: sistema web para consultar habitaciones, gestionar reservas y apoyar las operaciones del Hotel Bahía.

**Aplicación publicada:** [Hotel Bahía](https://proyecto-final-desarrollo-2-production.up.railway.app).

## Funciones principales

- Catálogo con imágenes, tarifas, amenidades y filtros; consulta de disponibilidad y calendario mensual.
- Reservas con validación de fechas y capacidad, cálculo de tarifa, estados y cancelación. La cancelación es gratuita hasta 48 horas antes de la entrada.
- Inventario de tipos y habitaciones, dotación, alerta de existencias bajas y registro de consumos de minibar.
- Recepción con check-in, check-out, cambio de habitación y descarga de la cuenta en PDF.
- Panel administrativo con ocupación diaria, reservas por estado e ingresos registrados. Los valores del panel son cargos registrados, no pagos confirmados.
- Inicio de sesión con permisos para huésped, recepcionista y administrador.

## Tecnologías

- Frontend: Angular.
- Backend: NestJS.
- Base de datos: PostgreSQL.
- Integración y despliegue: GitHub Actions, GitHub Container Registry (GHCR), Railway y Neon.

## Entorno publicado

El frontend y el backend se ejecutan en servicios de Railway y usan PostgreSQL en Neon. El proyecto se despliega después de las comprobaciones de CI cuando el despliegue está habilitado. La base de datos publicada es independiente de la base local de Docker Compose.

La API ofrece `/health`, `/version` y `/metrics`. El frontend muestra la versión y el commit del backend en ejecución. El monitor externo se ejecuta desde GitHub Actions y la guía de despliegue explica cómo habilitarlo y recuperar una versión anterior.

## Ejecución local

Se necesita Node.js 24.15 o posterior de la versión 24, npm y Docker con Compose. Desde la raíz, genera una contraseña local la primera vez que prepares el proyecto:

```bash
node backend/db/init-local.mjs
```

El archivo `.env` queda fuera de Git y contiene una contraseña de PostgreSQL y una clave JWT generadas para el entorno local. Conserva la contraseña para volver a conectar con el mismo volumen. Si el puerto 5432 está ocupado, cambia `PGPORT` en ese archivo. Si ya tienes un `.env` anterior sin `JWT_SECRET`, agrega una clave aleatoria de al menos 32 caracteres sin cambiar la contraseña de PostgreSQL. El comando de inicialización no sobrescribe un `.env` existente. En la primera terminal:

```bash
docker compose up -d --wait db
cd backend
npm ci
npm run db:migrate
npm run db:seed
npm run start:dev
```

```bash
cd frontend
npm ci
npm start
```

El backend escucha en `http://localhost:3000` y comprueba la conexión a PostgreSQL al arrancar. El frontend escucha en `http://localhost:4200`.

## Ejecución con Docker Compose

Con Docker Desktop abierto, genera `.env` con el comando de inicialización
indicado arriba si aún no existe. Desde la raíz del proyecto:

```bash
docker compose up --build -d --wait
```

Con el comando habitual, `/version` y la página muestran el commit base de la
copia local e indican que puede contener cambios. El ZIP publicado de una
release incluye su etiqueta y commit, incluso sin la carpeta `.git`.

Si tienes Git instalado, también puedes usar este comando para mostrar la
etiqueta exacta del commit y si hay cambios locales:

```bash
node scripts/levantar-local.mjs
```

Si el commit actual no tiene etiqueta, se muestra `sin etiqueta`. Si hay cambios
locales, la versión lo indica y el commit mostrado es la base de esos cambios.
Si faltan tanto los datos de Git como los de la release, se muestra `no
disponible`. En un despliegue, el proceso de construcción puede proporcionar
ambos argumentos `APP_VERSION` y `GIT_COMMIT` correspondientes al código usado.

Compose inicia PostgreSQL, aplica las migraciones, carga los datos iniciales e
inicia el backend y el frontend. Abre `http://localhost:4200` para consultar
el catálogo. La API también queda disponible en `http://localhost:3000`.
Para detener los servicios sin borrar los datos:

```bash
docker compose stop
```

Los puertos locales se pueden cambiar en `.env` con `FRONTEND_PORT`,
`BACKEND_PORT` y `PGPORT`. El frontend envía las solicitudes a `/api` en
su mismo origen y nginx las redirige al backend. En desarrollo, `npm start`
usa un proxy equivalente que requiere el backend local en el puerto 3000.

Las migraciones se aplican una sola vez. En una base nueva la semilla crea tres tipos (Sencilla, Doble y Familiar) con cinco habitaciones por tipo. Las tarifas son valores de ejemplo en COP por noche. Repetir la semilla conserva los registros existentes.

## Imagen del backend

Desde la raíz, construye la imagen con `docker build -f backend/Dockerfile -t hotel-bahia-backend:local .`. La imagen ejecuta el backend como usuario sin privilegios y comprueba `/health`, que responde correctamente cuando PostgreSQL está disponible.

La API necesita `JWT_SECRET` y una conexión a PostgreSQL, que puede configurarse con `DATABASE_URL` o con las variables `PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD` y `PGDATABASE`. Pásalas al ejecutar el contenedor, sin incluirlas en la imagen. Para conectarse a PostgreSQL en la red de Compose, usa `PGHOST=db` y `PGPORT=5432`; el puerto del backend es `3000` por defecto y se puede cambiar con `PORT`.

Antes de iniciar la API manualmente con una base nueva, ejecuta las migraciones con `node db/run.mjs migrate` dentro de un contenedor de esta imagen conectado a la base y con las mismas variables. Para cargar los datos de ejemplo, usa `node db/run.mjs seed`. Compose ejecuta ambos pasos automáticamente.

## Pruebas

La integración continua ejecuta ESLint, pruebas unitarias, pruebas del frontend y pruebas de integración con una base PostgreSQL de prueba. También verifica la cobertura de ramas del backend y la reserva simultánea de una habitación.

Para ejecutar las pruebas unitarias y de cobertura del backend, después de instalar sus dependencias:

```bash
cd backend
npm run lint:check
npm run test:cov -- --runInBand
```

Para ejecutar las pruebas del frontend, en otra terminal:

```bash
cd frontend
npm test -- --watch=false
```

Las pruebas de integración necesitan una base de datos de prueba con las migraciones y los datos iniciales aplicados. En GitHub Actions se crea una base temporal para ejecutarlas con `npm run test:e2e -- --runInBand`.

## Publicación de versiones

Para preparar el despliegue automático, consulta la [guía de Railway, GHCR y Neon](docs/despliegue-railway-neon.md).

El proyecto utiliza versionado semántico con etiquetas como `v0.1.0`.
Antes de cada entrega, registra los cambios en `CHANGELOG.md`, integra la
versión en `main` y crea y sube una etiqueta sobre el commit de la entrega:

```bash
git switch main
git pull --ff-only
git tag -a v1.0.0 -m "Entrega final"
git push origin v1.0.0
```

La etiqueta activa GitHub Actions, que publica una release con notas generadas,
un ZIP del código registrado en Git y `SHA256SUMS.txt`. Comprueba el resultado
en la sección Releases de GitHub. El comando del ejemplo corresponde a la entrega final y debe ejecutarse una vez que todos los cambios estén integrados y revisados.

## Uso de inteligencia artificial

Para el desarrollo de este proyecto usamos ChatGPT de OpenAI como herramienta de apoyo en la planificación de tareas, la revisión de código, la identificación de errores y la preparación de pruebas.

