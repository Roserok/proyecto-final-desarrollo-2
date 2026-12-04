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

El archivo `.env` queda fuera de Git. Conserva la contraseña para volver a conectar con el mismo volumen. Si el puerto 5432 está ocupado, cambia `PGPORT` en ese archivo. En la primera terminal:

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

Las migraciones se aplican una sola vez. En una base nueva la semilla crea tres tipos (Sencilla, Doble y Familiar) con cinco habitaciones por tipo. Las tarifas son valores de ejemplo en COP por noche. Repetir la semilla conserva los registros existentes.

Desde la raíz puedes verificar la distribución y después detener PostgreSQL conservando los datos:

```bash
docker compose exec db psql -U hotel_local -d hotel_bahia -c "SELECT t.nombre, count(h.id) FROM tipos_habitacion t LEFT JOIN habitaciones h ON h.tipo_id = t.id GROUP BY t.nombre ORDER BY t.nombre;"
docker compose stop db
```

