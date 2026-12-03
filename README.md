# Hotel Bahía

Proyecto final de Desarrollo de Software II: sistema de gestión hotelera.

## Tecnologías previstas

- Frontend: Angular.
- Backend: NestJS.
- Base de datos: PostgreSQL.
- Integración y despliegue: GitHub Actions, GHCR y Render.

## Estado

Estructura inicial de frontend y backend. Las funcionalidades del hotel y el despliegue están pendientes.

## Ejecución local

Se necesita Node.js 24.15 o posterior de la versión 24 y npm. En dos terminales, desde la raíz del repositorio:

```bash
cd backend
npm ci
npm run start:dev
```

```bash
cd frontend
npm ci
npm start
```

El backend escucha en `http://localhost:3000` y el frontend en `http://localhost:4200`. Por ahora son aplicaciones iniciales independientes y no necesitan base de datos.

