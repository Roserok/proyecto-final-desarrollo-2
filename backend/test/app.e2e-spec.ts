import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { AuthGuard } from '../src/auth.guard';

describe('AppController (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideGuard(AuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  it('/ (GET)', () => {
    return request(app.getHttpServer())
      .get('/')
      .expect(200)
      .expect('Hello World!');
  });

  it('/health confirma la conexión a PostgreSQL', () => {
    return request(app.getHttpServer())
      .get('/health')
      .expect(200)
      .expect({ status: 'ok' });
  });

  it('/metrics refleja las solicitudes completadas sin exponer sus datos', async () => {
    await request(app.getHttpServer())
      .get('/ruta-inexistente?dato=privado')
      .expect(404);
    const respuesta = await request(app.getHttpServer())
      .get('/metrics')
      .expect(200);
    expect(respuesta.headers['content-type']).toContain('text/plain');
    expect(respuesta.text).toContain('hotel_http_solicitudes_total 1');
    expect(respuesta.text).not.toContain('privado');
  });

  it('/version indica la versión y el commit configurados', async () => {
    const respuesta = await request(app.getHttpServer())
      .get('/version')
      .expect(200);
    expect(respuesta.body).toEqual({
      version: 'no disponible',
      commit: 'no disponible',
    });
  });

  it('returns 404 for an unknown route', () => {
    return request(app.getHttpServer()).get('/ruta-inexistente').expect(404);
  });

  it('gestiona tipos y habitaciones y protege las relaciones', async () => {
    const server = app.getHttpServer();
    const tipo = {
      nombre: 'Tipo prueba e2e ' + crypto.randomUUID(),
      capacidad: 2,
      tarifa_noche: 100,
      amenidades: [],
      imagenes: [],
    };
    const created = await request(server)
      .post('/inventario/tipos')
      .send(tipo)
      .expect(201);
    const tipoId = (created.body as { id: number }).id;
    let habitacionId: number | undefined;
    try {
      await request(server).post('/inventario/tipos').send(tipo).expect(409);
      await request(server)
        .post('/inventario/tipos')
        .send({ ...tipo, capacidad: 0 })
        .expect(400);
      await request(server)
        .put('/inventario/tipos/' + tipoId)
        .send({ ...tipo, capacidad: 3 })
        .expect(200);
      const room = await request(server)
        .post('/inventario/habitaciones')
        .send({
          numero: 'TEST-' + tipoId,
          tipo_id: tipoId,
          estado: 'Disponible',
        })
        .expect(201);
      habitacionId = (room.body as { id: number }).id;
      await request(server)
        .post('/inventario/habitaciones')
        .send({
          numero: 'TEST-' + tipoId,
          tipo_id: tipoId,
          estado: 'Disponible',
        })
        .expect(409);
      await request(server)
        .put('/inventario/habitaciones/' + habitacionId)
        .send({
          numero: 'TEST-' + tipoId,
          tipo_id: tipoId,
          estado: 'En mantenimiento',
        })
        .expect(200);
      await request(server)
        .delete('/inventario/tipos/' + tipoId)
        .expect(409);
      await request(server).get('/inventario/habitaciones').expect(200);
      await request(server).get('/inventario/tipos').expect(200);
    } finally {
      if (habitacionId)
        await request(server).delete(
          '/inventario/habitaciones/' + habitacionId,
        );
      await request(server).delete('/inventario/tipos/' + tipoId);
    }
    await request(server)
      .delete('/inventario/tipos/' + tipoId)
      .expect(404);
  });
  afterEach(async () => {
    await app.close();
  });
});
