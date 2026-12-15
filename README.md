# Hotel Bahía

Proyecto final de Desarrollo de Software II: sistema de gestión hotelera.

## Tecnologías previstas

- Frontend: Angular.
- Backend: NestJS.
- Base de datos: PostgreSQL.
- Integración y despliegue: GitHub Actions, GHCR y Render.

## Estado

El backend usa PostgreSQL para almacenar tipos de habitación y habitaciones.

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

La API necesita `JWT_SECRET` y las variables de conexión de PostgreSQL (`PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD` y `PGDATABASE`). Pásalas al ejecutar el contenedor, sin incluirlas en la imagen. Para conectarse a PostgreSQL en la red de Compose, usa `PGHOST=db` y `PGPORT=5432`; el puerto del backend es `3000` por defecto y se puede cambiar con `PORT`.

Antes de iniciar la API manualmente con una base nueva, ejecuta las migraciones con `node db/run.mjs migrate` dentro de un contenedor de esta imagen conectado a la base y con las mismas variables. Para cargar los datos de ejemplo, usa `node db/run.mjs seed`. Compose ejecuta ambos pasos automáticamente.

Desde la raíz puedes verificar la distribución y después detener PostgreSQL conservando los datos:

```bash
docker compose exec db psql -U hotel_local -d hotel_bahia -c "SELECT t.nombre, count(h.id) FROM tipos_habitacion t LEFT JOIN habitaciones h ON h.tipo_id = t.id GROUP BY t.nombre ORDER BY t.nombre;"
docker compose stop db
```

## Publicación de versiones

Para preparar el despliegue automático, consulta la [guía de Railway, GHCR y Neon](docs/despliegue-railway-neon.md).

El proyecto utiliza versionado semántico con etiquetas como `v0.1.0`.
Antes de cada entrega, registra los cambios en `CHANGELOG.md`, integra la
versión en `main` y crea y sube una etiqueta sobre el commit de la entrega:

```bash
git switch main
git pull --ff-only
git tag -a v0.2.0 -m "Segunda entrega"
git push origin v0.2.0
```

La etiqueta activa GitHub Actions, que publica una release con notas generadas,
un ZIP del código registrado en Git y `SHA256SUMS.txt`. Comprueba el resultado
en la sección Releases de GitHub. Las etiquetas existentes, incluida `v0.1.0`,
no activan este flujo de forma retroactiva. El proyecto debe contar con al menos
tres releases durante su desarrollo.

