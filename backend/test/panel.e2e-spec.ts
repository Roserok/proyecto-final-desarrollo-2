import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { DatabaseService } from '../src/database.service';

describe('Panel administrativo', () => {
  let app: INestApplication<App>;
  let db: DatabaseService;
  let admin: string;
  let staff: string;
  let guest: string;
  let totalHabitaciones = 0;
  let tipoId: number | undefined;
  let roomIds: number[] = [];
  const userIds: number[] = [];

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    await app.init();
    db = app.get(DatabaseService);
    const token = async (rol: string) => {
      const usuario = await db.pool.query<{ id: number }>(
        "INSERT INTO usuarios (email, clave_hash, rol) VALUES ($1, 'test', $2) RETURNING id",
        [randomUUID() + '@example.com', rol],
      );
      userIds.push(usuario.rows[0].id);
      return app.get(JwtService).signAsync({ sub: usuario.rows[0].id });
    };
    admin = await token('administrador');
    staff = await token('recepcionista');
    guest = await token('huesped');
    const tipo = await db.pool.query<{ id: number }>(
      "INSERT INTO tipos_habitacion (nombre, capacidad, tarifa_noche) VALUES ('Panel prueba', 2, 100) RETURNING id",
    );
    tipoId = tipo.rows[0].id;
    const rooms = await db.pool.query<{ id: number }>(
      "INSERT INTO habitaciones (numero, tipo_id) VALUES ('P1',$1),('P2',$1) RETURNING id",
      [tipo.rows[0].id],
    );
    roomIds = rooms.rows.map((room) => room.id);
    const conteo = await db.pool.query<{ total: number }>(
      'SELECT count(*)::int AS total FROM habitaciones',
    );
    totalHabitaciones = conteo.rows[0].total;
    await db.pool.query(
      `INSERT INTO reservas (habitacion_id, fecha_entrada, fecha_salida, estado, total, inicio_estancia, fin_estancia, cancelada_en, cargo_cancelacion)
       VALUES ($1, '2001-01-30', '2001-03-02', 'Finalizada', 300, '2001-01-30 15:00-05', '2001-02-02 10:00-05', NULL, NULL),
              ($2, '2001-02-02', '2001-02-04', 'Confirmada', 200, NULL, NULL, NULL, NULL),
              ($1, '2001-02-04', '2001-02-05', 'Cancelada', 100, NULL, NULL, '2001-02-04 12:00-05', 10),
              ($1, '2001-02-10', '2001-02-12', 'Finalizada', NULL, '2001-02-10 15:00-05', '2001-02-12 10:00-05', NULL, NULL),
              ($1, '2001-02-20', '2001-02-21', 'Finalizada', 500, NULL, NULL, NULL, NULL)`,
      [rooms.rows[0].id, rooms.rows[1].id],
    );
    const dotacion = await db.pool.query<{ id: number }>(
      "INSERT INTO dotacion (habitacion_id,nombre,categoria,existencia,minimo,precio) VALUES ($1,'Agua','minibar',2,0,10) RETURNING id",
      [rooms.rows[0].id],
    );
    await db.pool.query(
      `INSERT INTO consumos_minibar (solicitud_id,reserva_id,dotacion_id,nombre,cantidad,precio_unitario)
       SELECT $1,id,$2,'Agua',2,10 FROM reservas WHERE habitacion_id=$3 AND estado='Finalizada' AND total=300`,
      [randomUUID(), dotacion.rows[0].id, rooms.rows[0].id],
    );
  }, 30000);
  afterAll(async () => {
    if (db && roomIds.length) {
      await db.pool.query(
        'DELETE FROM consumos_minibar WHERE reserva_id IN (SELECT id FROM reservas WHERE habitacion_id = ANY($1::int[]))',
        [roomIds],
      );
      await db.pool.query(
        'DELETE FROM reservas WHERE habitacion_id = ANY($1::int[])',
        [roomIds],
      );
      await db.pool.query(
        'DELETE FROM dotacion WHERE habitacion_id = ANY($1::int[])',
        [roomIds],
      );
      await db.pool.query(
        'DELETE FROM habitaciones WHERE id = ANY($1::int[])',
        [roomIds],
      );
    }
    if (db && tipoId)
      await db.pool.query('DELETE FROM tipos_habitacion WHERE id = $1', [
        tipoId,
      ]);
    if (db && userIds.length)
      await db.pool.query('DELETE FROM usuarios WHERE id = ANY($1::int[])', [
        userIds,
      ]);
    if (app) await app.close();
  });

  it('restringe la consulta al administrador y valida el mes', async () => {
    await request(app.getHttpServer()).get('/panel?mes=2099-02').expect(401);
    await request(app.getHttpServer())
      .get('/panel?mes=2099-02')
      .auth(staff, { type: 'bearer' })
      .expect(403);
    await request(app.getHttpServer())
      .get('/panel?mes=2099-02')
      .auth(guest, { type: 'bearer' })
      .expect(403);
    await request(app.getHttpServer())
      .get('/panel?mes=2099-13')
      .auth(admin, { type: 'bearer' })
      .expect(400);
  });

  it('calcula estancias reales, estados y cuentas del mes y advierte de datos antiguos', async () => {
    const response = await request(app.getHttpServer())
      .get('/panel?mes=2001-02')
      .auth(admin, { type: 'bearer' })
      .expect(200);
    const data = response.body as {
      ocupacion: { fecha: string; ocupadas: number; total: number }[];
      estados: { estado: string; cantidad: number }[];
      cuentas: {
        hospedaje: string;
        consumos: string;
        cancelaciones: string;
        total: string;
        sin_total: number;
        sin_fecha_salida: number;
      };
      ocupacion_incompleta: number;
    };
    expect(data.ocupacion).toHaveLength(28);
    expect(data.ocupacion.find((d) => d.fecha === '2001-02-01')).toEqual({
      fecha: '2001-02-01',
      ocupadas: 1,
      total: totalHabitaciones,
    });
    expect(data.ocupacion.find((d) => d.fecha === '2001-02-03')?.ocupadas).toBe(
      0,
    );
    expect(data.estados.find((e) => e.estado === 'Confirmada')?.cantidad).toBe(
      1,
    );
    expect(data.estados.find((e) => e.estado === 'Finalizada')?.cantidad).toBe(
      2,
    );
    expect(Number(data.cuentas.hospedaje)).toBe(300);
    expect(Number(data.cuentas.consumos)).toBe(20);
    expect(Number(data.cuentas.cancelaciones)).toBe(10);
    expect(Number(data.cuentas.total)).toBe(330);
    expect(data.cuentas.sin_total).toBe(1);
    expect(data.cuentas.sin_fecha_salida).toBe(1);
    expect(data.ocupacion_incompleta).toBe(1);
  });

  it('atribuye cada tramo a la habitación ocupada antes y después de un cambio', async () => {
    const reserva = await db.pool.query<{ id: number }>(
      `INSERT INTO reservas (habitacion_id, fecha_entrada, fecha_salida, estado, total, inicio_estancia, fin_estancia)
       VALUES ($1, '2001-02-15', '2001-02-18', 'Finalizada', 0, '2001-02-15 15:00-05', '2001-02-17 10:00-05') RETURNING id`,
      [roomIds[1]],
    );
    try {
      await db.pool.query(
        `INSERT INTO cambios_habitacion (reserva_id, origen_id, destino_id, fecha_cambio, creado_en)
         VALUES ($1, $2, $3, '2001-02-16', '2001-02-16 12:00-05')`,
        [reserva.rows[0].id, roomIds[0], roomIds[1]],
      );
      const response = await request(app.getHttpServer())
        .get('/panel?mes=2001-02')
        .auth(admin, { type: 'bearer' })
        .expect(200);
      const dias = (
        response.body as { ocupacion: { fecha: string; ocupadas: number }[] }
      ).ocupacion;
      expect(dias.find((d) => d.fecha === '2001-02-15')?.ocupadas).toBe(1);
      expect(dias.find((d) => d.fecha === '2001-02-16')?.ocupadas).toBe(2);
      expect(dias.find((d) => d.fecha === '2001-02-17')?.ocupadas).toBe(1);
      expect(dias.find((d) => d.fecha === '2001-02-18')?.ocupadas).toBe(0);
    } finally {
      await db.pool.query(
        'DELETE FROM cambios_habitacion WHERE reserva_id = $1',
        [reserva.rows[0].id],
      );
      await db.pool.query('DELETE FROM reservas WHERE id = $1', [
        reserva.rows[0].id,
      ]);
    }
  });
});
