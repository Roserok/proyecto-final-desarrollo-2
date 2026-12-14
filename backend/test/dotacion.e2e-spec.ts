import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { randomBytes, randomUUID } from 'node:crypto';
import { AppModule } from '../src/app.module';
import { DatabaseService } from '../src/database.service';

describe('Dotación y cuenta (e2e)', () => {
  let app: INestApplication<App>;
  let db: DatabaseService;
  let personal: string;
  let huesped: string;
  let tipoId: number;
  let habitacionId: number;
  let reservaId: number;
  let dotacionId: number;
  let otroArticuloId: number;
  let personalId: number;
  let huespedId: number;
  const codigo = Array.from(
    randomBytes(12),
    (byte) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[byte & 31],
  ).join('');

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    await app.init();
    db = app.get(DatabaseService);
    const staff = await db.pool.query<{ id: number }>(
      "INSERT INTO usuarios (email, clave_hash, rol) VALUES ($1, 'test', 'recepcionista') RETURNING id",
      [randomUUID() + '@example.com'],
    );
    personalId = staff.rows[0].id;
    const guest = await db.pool.query<{ id: number }>(
      "INSERT INTO usuarios (email, clave_hash, rol) VALUES ($1, 'test', 'huesped') RETURNING id",
      [randomUUID() + '@example.com'],
    );
    huespedId = guest.rows[0].id;
    personal = await app.get(JwtService).signAsync({ sub: personalId });
    huesped = await app.get(JwtService).signAsync({ sub: huespedId });
    const tipo = await db.pool.query<{ id: number }>(
      'INSERT INTO tipos_habitacion (nombre, capacidad, tarifa_noche) VALUES ($1, 2, 100) RETURNING id',
      [randomUUID()],
    );
    tipoId = tipo.rows[0].id;
    const habitacion = await db.pool.query<{ id: number }>(
      'INSERT INTO habitaciones (numero, tipo_id) VALUES ($1, $2) RETURNING id',
      [randomUUID(), tipoId],
    );
    habitacionId = habitacion.rows[0].id;
    const reserva = await db.pool.query<{ id: number }>(
      `INSERT INTO reservas (codigo_corto, habitacion_id, fecha_entrada, fecha_salida, estado, total, usuario_id)
       VALUES ($1,$2,'2099-01-01','2099-01-02','En curso',100,$3) RETURNING id`,
      [codigo, habitacionId, huespedId],
    );
    reservaId = reserva.rows[0].id;
  }, 30000);

  afterAll(async () => {
    if (reservaId)
      await db.pool.query('DELETE FROM consumos_minibar WHERE reserva_id=$1', [
        reservaId,
      ]);
    if (dotacionId)
      await db.pool.query('DELETE FROM dotacion WHERE id=$1', [dotacionId]);
    if (otroArticuloId)
      await db.pool.query('DELETE FROM dotacion WHERE id=$1', [otroArticuloId]);
    if (reservaId)
      await db.pool.query('DELETE FROM reservas WHERE id=$1', [reservaId]);
    if (habitacionId)
      await db.pool.query('DELETE FROM habitaciones WHERE id=$1', [
        habitacionId,
      ]);
    if (tipoId)
      await db.pool.query('DELETE FROM tipos_habitacion WHERE id=$1', [tipoId]);
    if (personalId || huespedId)
      await db.pool.query(
        'DELETE FROM usuarios WHERE id = ANY($1::integer[])',
        [[personalId, huespedId]],
      );
    if (app) await app.close();
  });

  it('protege los datos y maneja stock, reintentos y cargos simultáneos', async () => {
    const server = app.getHttpServer();
    await request(server).get('/dotacion').expect(401);
    await request(server)
      .get('/dotacion')
      .auth(huesped, { type: 'bearer' })
      .expect(403);
    const item = await request(server)
      .post('/dotacion')
      .auth(personal, { type: 'bearer' })
      .send({
        habitacionId,
        nombre: 'Agua',
        categoria: 'minibar',
        existencia: 3,
        minimo: 1,
        precio: 2000,
      })
      .expect(201);
    dotacionId = (item.body as { id: number }).id;
    const otraHabitacion = await db.pool.query<{ id: number }>(
      'SELECT id FROM habitaciones WHERE id <> $1 LIMIT 1',
      [habitacionId],
    );
    const otro = await request(server)
      .post('/dotacion')
      .auth(personal, { type: 'bearer' })
      .send({
        habitacionId: otraHabitacion.rows[0].id,
        nombre: randomUUID(),
        categoria: 'minibar',
        existencia: 3,
        minimo: 1,
        precio: 2000,
      })
      .expect(201);
    otroArticuloId = (otro.body as { id: number }).id;
    const equivocado = await request(server)
      .post('/dotacion/consumos')
      .auth(personal, { type: 'bearer' })
      .send({
        codigo,
        dotacionId: otroArticuloId,
        cantidad: 1,
        solicitudId: randomUUID(),
      })
      .expect(409);
    expect((equivocado.body as { message: string }).message).toContain(
      'otra habitación',
    );
    const payload = {
      codigo,
      dotacionId,
      cantidad: 2,
      solicitudId: randomUUID(),
    };
    const results = await Promise.all([
      request(server)
        .post('/dotacion/consumos')
        .auth(personal, { type: 'bearer' })
        .send(payload),
      request(server)
        .post('/dotacion/consumos')
        .auth(personal, { type: 'bearer' })
        .send(payload),
    ]);
    expect(results.map((r) => r.status)).toEqual([201, 201]);
    expect(results[0].body).toEqual(results[1].body);
    await request(server)
      .post('/dotacion/consumos')
      .auth(personal, { type: 'bearer' })
      .send({ ...payload, cantidad: 1 })
      .expect(409);
    await request(server)
      .post('/dotacion/consumos')
      .auth(personal, { type: 'bearer' })
      .send({ ...payload, solicitudId: randomUUID() })
      .expect(409);
    const listado = await request(server)
      .get('/dotacion')
      .auth(personal, { type: 'bearer' })
      .expect(200);
    expect(
      (
        listado.body as { id: number; existencia: number; baja: boolean }[]
      ).find((x) => x.id === dotacionId),
    ).toMatchObject({ existencia: 1, baja: true });
    await request(server)
      .put('/dotacion/' + dotacionId)
      .auth(personal, { type: 'bearer' })
      .send({
        habitacionId,
        nombre: 'Agua',
        categoria: 'minibar',
        existencia: 3,
        minimo: 1,
        precio: 2000,
        version: 1,
      })
      .expect(409);
    const cuenta = await request(server)
      .get('/dotacion/cuenta/' + codigo)
      .auth(personal, { type: 'bearer' })
      .expect(200);
    expect(cuenta.body).toMatchObject({
      estado: 'En curso',
      hospedaje: '100.00',
      consumos: '4000.00',
      total: '4100.00',
    });
    expect((cuenta.body as { detalle: unknown[] }).detalle).toHaveLength(1);
    await db.pool.query("UPDATE reservas SET estado='Finalizada' WHERE id=$1", [
      reservaId,
    ]);
    await request(server)
      .post('/dotacion/consumos')
      .auth(personal, { type: 'bearer' })
      .send({ ...payload, cantidad: 1, solicitudId: randomUUID() })
      .expect(409);
  }, 30000);
});
