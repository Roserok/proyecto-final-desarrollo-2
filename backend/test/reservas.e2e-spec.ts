import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { DatabaseService } from '../src/database.service';
import { randomBytes } from 'node:crypto';
import { AuthGuard, SolicitudAutenticada } from '../src/auth.guard';
import { ExecutionContext } from '@nestjs/common';

const codigoPrueba = () =>
  Array.from(
    randomBytes(12),
    (byte) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[byte & 31],
  ).join('');

describe('Creación de reservas', () => {
  let app: INestApplication<App>;
  let db: DatabaseService;
  let tipoId: number;
  let habitacionId: number;
  let mantenimientoId: number;
  let usuarioId: number;

  beforeAll(async () => {
    const module: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideGuard(AuthGuard)
      .useValue({
        canActivate: (context: ExecutionContext) => {
          context.switchToHttp().getRequest<SolicitudAutenticada>().usuario = {
            id: usuarioId,
            email: 'test@example.com',
            rol: 'administrador',
          };
          return true;
        },
      })
      .compile();
    app = module.createNestApplication();
    await app.init();
    db = app.get(DatabaseService);
    const usuario = await db.pool.query<{ id: number }>(
      "INSERT INTO usuarios (email, clave_hash, rol) VALUES ($1, 'test', 'administrador') RETURNING id",
      [crypto.randomUUID() + '@example.com'],
    );
    usuarioId = usuario.rows[0].id;
    const tipo = await db.pool.query<{ id: number }>(
      'INSERT INTO tipos_habitacion (nombre, capacidad, tarifa_noche) VALUES ($1, 2, 180000) RETURNING id',
      ['Reserva prueba ' + crypto.randomUUID()],
    );
    tipoId = tipo.rows[0].id;
    const habitaciones = await db.pool.query<{ id: number }>(
      "INSERT INTO habitaciones (numero, tipo_id, estado) VALUES ($1, $3, 'Disponible'), ($2, $3, 'En mantenimiento') RETURNING id",
      ['TEST-' + crypto.randomUUID(), 'TEST-' + crypto.randomUUID(), tipoId],
    );
    habitacionId = habitaciones.rows[0].id;
    mantenimientoId = habitaciones.rows[1].id;
  });

  afterAll(async () => {
    if (habitacionId && mantenimientoId) {
      await db.pool.query(
        'DELETE FROM reservas WHERE habitacion_id = ANY($1::integer[])',
        [[habitacionId, mantenimientoId]],
      );
      await db.pool.query(
        'DELETE FROM habitaciones WHERE id = ANY($1::integer[])',
        [[habitacionId, mantenimientoId]],
      );
    }
    if (tipoId)
      await db.pool.query('DELETE FROM tipos_habitacion WHERE id = $1', [
        tipoId,
      ]);
    if (usuarioId)
      await db.pool.query('DELETE FROM usuarios WHERE id = $1', [usuarioId]);
    await app.close();
  });

  it('confirma solo una solicitud simultánea y guarda el total', async () => {
    const body = {
      habitacionId,
      nombreHuesped: 'Huésped de prueba',
      huespedes: 2,
      entrada: '2099-11-30',
      salida: '2099-12-02',
    };
    const responses = await Promise.all([
      request(app.getHttpServer()).post('/reservas').send(body),
      request(app.getHttpServer()).post('/reservas').send(body),
    ]);
    expect(responses.map((response) => response.status).sort()).toEqual([
      201, 409,
    ]);
    const confirmada = responses.find((response) => response.status === 201);
    expect(confirmada?.body).toMatchObject({
      estado: 'Confirmada',
      subtotal: '360000.00',
      recargo: '36000.00',
      total: '396000.00',
    });
    expect((confirmada?.body as { codigo: string }).codigo).toMatch(
      /^[A-HJ-NP-Z2-9]{12}$/,
    );
  });

  it('rechaza mantenimiento, exceso de capacidad y fechas inválidas', async () => {
    const body = {
      habitacionId: mantenimientoId,
      nombreHuesped: 'Prueba',
      huespedes: 2,
      entrada: '2099-11-30',
      salida: '2099-12-02',
    };
    await request(app.getHttpServer()).post('/reservas').send(body).expect(409);
    await request(app.getHttpServer())
      .post('/reservas')
      .send({
        ...body,
        habitacionId,
        huespedes: 3,
        entrada: '2099-12-02',
        salida: '2099-12-03',
      })
      .expect(409);
    await request(app.getHttpServer())
      .post('/reservas')
      .send({ ...body, entrada: '2099-02-30' })
      .expect(400);
    await request(app.getHttpServer())
      .post('/reservas')
      .send({ ...body, nombreHuesped: '' })
      .expect(400);
  });

  it('permite crear y confirmar una reserva pendiente', async () => {
    const creada = await request(app.getHttpServer())
      .post('/reservas')
      .send({
        habitacionId,
        nombreHuesped: 'Prueba pendiente',
        huespedes: 1,
        entrada: '2099-12-10',
        salida: '2099-12-12',
        estadoInicial: 'Pendiente',
      })
      .expect(201);
    const data = creada.body as { codigo: string; estado: string };
    expect(data.estado).toBe('Pendiente');
    await db.pool.query(
      "UPDATE habitaciones SET estado = 'En mantenimiento' WHERE id = $1",
      [habitacionId],
    );
    try {
      await request(app.getHttpServer())
        .post('/reservas/' + data.codigo + '/confirmar')
        .expect(409);
    } finally {
      await db.pool.query(
        "UPDATE habitaciones SET estado = 'Disponible' WHERE id = $1",
        [habitacionId],
      );
    }
    const confirmada = await request(app.getHttpServer())
      .post(
        '/reservas/' +
          data.codigo.toLowerCase().replace(/(.{4})(.{4})(.{4})/, '$1-$2-$3') +
          '/confirmar',
      )
      .expect(201);
    expect(confirmada.body).toEqual({ estado: 'Confirmada' });
    await request(app.getHttpServer())
      .post('/reservas/' + data.codigo + '/confirmar')
      .expect(409);
  });

  it('realiza check-in y check-out y actualiza el estado operativo', async () => {
    const room = await db.pool.query<{ id: number }>(
      'INSERT INTO habitaciones (numero, tipo_id) VALUES ($1, $2) RETURNING id',
      ['TEST-' + crypto.randomUUID(), tipoId],
    );
    const id = room.rows[0].id;
    const codigo = codigoPrueba();
    try {
      await db.pool.query(
        `INSERT INTO reservas (codigo_corto, habitacion_id, fecha_entrada, fecha_salida, estado, total)
         VALUES ($1, $2, (now() AT TIME ZONE 'America/Bogota')::date,
         (now() AT TIME ZONE 'America/Bogota')::date + 1, 'Confirmada', 100)`,
        [codigo, id],
      );
      await request(app.getHttpServer())
        .post('/reservas/' + codigo + '/finalizar')
        .expect(409);
      const inicio = await request(app.getHttpServer())
        .post('/reservas/' + codigo + '/iniciar')
        .expect(201);
      expect(inicio.body).toEqual({ estado: 'En curso' });
      const ocupada = await db.pool.query<{ estado: string }>(
        'SELECT estado FROM habitaciones WHERE id = $1',
        [id],
      );
      expect(ocupada.rows[0].estado).toBe('Ocupada');
      await request(app.getHttpServer())
        .post('/reservas/' + codigo + '/cancelar')
        .send({ cargoAceptado: '10' })
        .expect(409);
      const fin = await request(app.getHttpServer())
        .post('/reservas/' + codigo + '/finalizar')
        .expect(201);
      expect(fin.body).toEqual({ estado: 'Finalizada' });
      const fechas = await db.pool.query<{
        inicio_estancia: Date;
        fin_estancia: Date;
      }>(
        'SELECT inicio_estancia, fin_estancia FROM reservas WHERE codigo_corto = $1',
        [codigo],
      );
      expect(fechas.rows[0].inicio_estancia).toBeInstanceOf(Date);
      expect(fechas.rows[0].fin_estancia).toBeInstanceOf(Date);
      expect(fechas.rows[0].fin_estancia.getTime()).toBeGreaterThanOrEqual(
        fechas.rows[0].inicio_estancia.getTime(),
      );
      const limpieza = await db.pool.query<{ estado: string }>(
        'SELECT estado FROM habitaciones WHERE id = $1',
        [id],
      );
      expect(limpieza.rows[0].estado).toBe('En limpieza');
    } finally {
      await db.pool.query('DELETE FROM reservas WHERE habitacion_id = $1', [
        id,
      ]);
      await db.pool.query('DELETE FROM habitaciones WHERE id = $1', [id]);
    }
  });

  it('la base impide solapamientos incluso fuera de la API', async () => {
    const room = await db.pool.query<{ id: number }>(
      'INSERT INTO habitaciones (numero, tipo_id) VALUES ($1, $2) RETURNING id',
      ['TEST-' + crypto.randomUUID(), tipoId],
    );
    const id = room.rows[0].id;
    try {
      const insertar = (entrada: string, salida: string, estado: string) =>
        db.pool.query(
          'INSERT INTO reservas (habitacion_id, fecha_entrada, fecha_salida, estado) VALUES ($1, $2, $3, $4)',
          [id, entrada, salida, estado],
        );
      await insertar('2099-11-01', '2099-11-03', 'Confirmada');
      await expect(
        insertar('2099-11-02', '2099-11-04', 'Pendiente'),
      ).rejects.toMatchObject({ code: '23P01' });
      await expect(
        insertar('2099-11-02', '2099-11-04', 'Cancelada'),
      ).resolves.toBeDefined();
      await expect(
        insertar('2099-11-03', '2099-11-04', 'Confirmada'),
      ).resolves.toBeDefined();
    } finally {
      await db.pool.query('DELETE FROM reservas WHERE habitacion_id = $1', [
        id,
      ]);
      await db.pool.query('DELETE FROM habitaciones WHERE id = $1', [id]);
    }
  });

  it('calcula el cargo, exige aceptarlo y libera fechas al cancelar', async () => {
    const room = await db.pool.query<{ id: number }>(
      'INSERT INTO habitaciones (numero, tipo_id) VALUES ($1, $2) RETURNING id',
      ['TEST-' + crypto.randomUUID(), tipoId],
    );
    const id = room.rows[0].id;
    const anticipada = codigoPrueba();
    const tardia = codigoPrueba();
    try {
      await db.pool.query(
        `INSERT INTO reservas (codigo_corto, habitacion_id, fecha_entrada, fecha_salida, estado, total)
         VALUES ($1, $3, ((now() AT TIME ZONE 'America/Bogota')::date + 5), ((now() AT TIME ZONE 'America/Bogota')::date + 6), 'Confirmada', 200000),
                ($2, $3, ((now() AT TIME ZONE 'America/Bogota')::date + 1), ((now() AT TIME ZONE 'America/Bogota')::date + 2), 'Confirmada', 200000)`,
        [anticipada, tardia, id],
      );
      const gratis = await request(app.getHttpServer())
        .get('/reservas/' + anticipada.toLowerCase() + '/cancelacion')
        .expect(200);
      expect(Number((gratis.body as { cargo: string }).cargo)).toBe(0);
      const cargo = await request(app.getHttpServer())
        .get('/reservas/' + tardia + '/cancelacion')
        .expect(200);
      expect(Number((cargo.body as { cargo: string }).cargo)).toBe(20000);
      await request(app.getHttpServer())
        .post('/reservas/' + tardia + '/cancelar')
        .send({ cargoAceptado: '0' })
        .expect(409);
      const cancelada = await request(app.getHttpServer())
        .post('/reservas/' + tardia + '/cancelar')
        .send({ cargoAceptado: '20000.00' })
        .expect(201);
      expect(cancelada.body).toMatchObject({
        estado: 'Cancelada',
        cargo: '20000.00',
      });
      const repetida = await request(app.getHttpServer())
        .post('/reservas/' + tardia + '/cancelar')
        .send({ cargoAceptado: '20000.00' })
        .expect(201);
      expect(repetida.body).toMatchObject({
        estado: 'Cancelada',
        cargo: '20000.00',
      });
      await request(app.getHttpServer())
        .post('/reservas/' + anticipada + '/cancelar')
        .send({ cargoAceptado: '0' })
        .expect(201);
      const estado = await db.pool.query<{
        estado: string;
        cargo_cancelacion: string;
      }>(
        'SELECT estado, cargo_cancelacion FROM reservas WHERE codigo_corto = $1',
        [tardia],
      );
      expect(estado.rows[0]).toEqual({
        estado: 'Cancelada',
        cargo_cancelacion: '20000.00',
      });
    } finally {
      await db.pool.query('DELETE FROM reservas WHERE habitacion_id = $1', [
        id,
      ]);
      await db.pool.query('DELETE FROM habitaciones WHERE id = $1', [id]);
    }
  });
});
