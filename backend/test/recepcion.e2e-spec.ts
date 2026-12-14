import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { randomBytes, randomUUID } from 'node:crypto';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { DatabaseService } from '../src/database.service';

describe('Recepción y cuenta', () => {
  let app: INestApplication<App>;
  let db: DatabaseService;
  let staffId: number;
  let guestId: number;
  let tipoId: number;
  let origenId: number;
  let destinoId: number;
  let reservaId: number;
  let dotacionId: number;
  let staff: string;
  let guest: string;
  const codigo = Array.from(
    randomBytes(12),
    (byte) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[byte & 31],
  ).join('');

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = modulo.createNestApplication();
    await app.init();
    db = app.get(DatabaseService);
    const crearUsuario = async (rol: string) => {
      const resultado = await db.pool.query<{ id: number }>(
        "INSERT INTO usuarios (email, clave_hash, rol) VALUES ($1, 'test', $2) RETURNING id",
        [randomUUID() + '@example.com', rol],
      );
      return resultado.rows[0].id;
    };
    staffId = await crearUsuario('recepcionista');
    guestId = await crearUsuario('huesped');
    staff = await app.get(JwtService).signAsync({ sub: staffId });
    guest = await app.get(JwtService).signAsync({ sub: guestId });
    tipoId = (
      await db.pool.query<{ id: number }>(
        'INSERT INTO tipos_habitacion (nombre, capacidad, tarifa_noche) VALUES ($1, 2, 100) RETURNING id',
        [randomUUID()],
      )
    ).rows[0].id;
    const rooms = await db.pool.query<{ id: number }>(
      "INSERT INTO habitaciones (numero,tipo_id,estado) VALUES ($1,$3,'Ocupada'),($2,$3,'Disponible') RETURNING id",
      [randomUUID(), randomUUID(), tipoId],
    );
    origenId = rooms.rows[0].id;
    destinoId = rooms.rows[1].id;
    reservaId = (
      await db.pool.query<{ id: number }>(
        `INSERT INTO reservas (codigo_corto,habitacion_id,nombre_huesped,huespedes,fecha_entrada,fecha_salida,estado,total,usuario_id)
       VALUES ($1,$2,'Ana Prueba',2,(CURRENT_TIMESTAMP AT TIME ZONE 'America/Bogota')::date-1,
       (CURRENT_TIMESTAMP AT TIME ZONE 'America/Bogota')::date+2,'En curso',100,$3) RETURNING id`,
        [codigo, origenId, guestId],
      )
    ).rows[0].id;
    dotacionId = (
      await db.pool.query<{ id: number }>(
        "INSERT INTO dotacion (habitacion_id,nombre,categoria,existencia,minimo,precio) VALUES ($1,'Agua','minibar',2,0,50) RETURNING id",
        [origenId],
      )
    ).rows[0].id;
    await db.pool.query(
      "INSERT INTO consumos_minibar (solicitud_id,reserva_id,dotacion_id,nombre,cantidad,precio_unitario) VALUES ($1,$2,$3,'Agua',1,50)",
      [randomUUID(), reservaId, dotacionId],
    );
  }, 30000);

  afterAll(async () => {
    if (reservaId) {
      await db.pool.query('DELETE FROM consumos_minibar WHERE reserva_id=$1', [
        reservaId,
      ]);
      await db.pool.query(
        'DELETE FROM cambios_habitacion WHERE reserva_id=$1',
        [reservaId],
      );
      await db.pool.query('DELETE FROM reservas WHERE id=$1', [reservaId]);
    }
    if (dotacionId)
      await db.pool.query('DELETE FROM dotacion WHERE id=$1', [dotacionId]);
    if (destinoId)
      await db.pool.query('DELETE FROM reservas WHERE habitacion_id=$1', [
        destinoId,
      ]);
    if (origenId && destinoId)
      await db.pool.query(
        'DELETE FROM habitaciones WHERE id=ANY($1::integer[])',
        [[origenId, destinoId]],
      );
    if (tipoId)
      await db.pool.query('DELETE FROM tipos_habitacion WHERE id=$1', [tipoId]);
    if (staffId && guestId)
      await db.pool.query('DELETE FROM usuarios WHERE id=ANY($1::integer[])', [
        [staffId, guestId],
      ]);
    if (app) await app.close();
  });

  it('protege recepción, cambia habitación y conserva cargos y tarifa', async () => {
    const server = app.getHttpServer();
    const path = '/reservas/' + codigo + '/cambiar-habitacion';
    await request(server)
      .post(path)
      .send({ habitacionId: destinoId })
      .expect(401);
    await request(server)
      .post(path)
      .auth(guest, { type: 'bearer' })
      .send({ habitacionId: destinoId })
      .expect(403);
    await request(server)
      .get('/recepcion/cuenta/' + codigo + '/pdf')
      .auth(guest, { type: 'bearer' })
      .expect(403);
    await db.pool.query(
      `INSERT INTO reservas (habitacion_id, fecha_entrada, fecha_salida, estado)
       VALUES ($1, (CURRENT_TIMESTAMP AT TIME ZONE 'America/Bogota')::date-1,
       (CURRENT_TIMESTAMP AT TIME ZONE 'America/Bogota')::date, 'Confirmada')`,
      [destinoId],
    );
    const solapada = await db.pool.query<{ id: number }>(
      `INSERT INTO reservas (habitacion_id, fecha_entrada, fecha_salida, estado)
       VALUES ($1, (CURRENT_TIMESTAMP AT TIME ZONE 'America/Bogota')::date,
       (CURRENT_TIMESTAMP AT TIME ZONE 'America/Bogota')::date+1, 'Confirmada') RETURNING id`,
      [destinoId],
    );
    await request(server)
      .post(path)
      .auth(staff, { type: 'bearer' })
      .send({ habitacionId: destinoId })
      .expect(409);
    await db.pool.query('DELETE FROM reservas WHERE id=$1', [
      solapada.rows[0].id,
    ]);
    await request(server)
      .post(path)
      .auth(staff, { type: 'bearer' })
      .send({ habitacionId: destinoId })
      .expect(201);
    await request(server)
      .post(path)
      .auth(staff, { type: 'bearer' })
      .send({ habitacionId: destinoId })
      .expect(201);
    const rooms = await db.pool.query<{ id: number; estado: string }>(
      'SELECT id,estado FROM habitaciones WHERE id=ANY($1::integer[])',
      [[origenId, destinoId]],
    );
    expect(rooms.rows.find((r) => r.id === origenId)?.estado).toBe(
      'En limpieza',
    );
    expect(rooms.rows.find((r) => r.id === destinoId)?.estado).toBe('Ocupada');
    const cuenta = await request(server)
      .get('/dotacion/cuenta/' + codigo)
      .auth(staff, { type: 'bearer' })
      .expect(200);
    expect(cuenta.body).toMatchObject({
      hospedaje: '100.00',
      consumos: '50.00',
      total: '150.00',
    });
    const history = await db.pool.query(
      'SELECT 1 FROM cambios_habitacion WHERE reserva_id=$1',
      [reservaId],
    );
    expect(history.rowCount).toBe(1);
    const fechas = await db.pool.query<{
      mes: string;
      ayer: string;
      hoy: string;
    }>(
      `SELECT to_char((CURRENT_TIMESTAMP AT TIME ZONE 'America/Bogota')::date - 1, 'YYYY-MM') AS mes,
       to_char((CURRENT_TIMESTAMP AT TIME ZONE 'America/Bogota')::date - 1, 'YYYY-MM-DD') AS ayer,
       to_char((CURRENT_TIMESTAMP AT TIME ZONE 'America/Bogota')::date, 'YYYY-MM-DD') AS hoy`,
    );
    const calendar = await request(server)
      .get('/calendario?mes=' + fechas.rows[0].mes)
      .auth(staff, { type: 'bearer' })
      .expect(200);
    const calendario = calendar.body as {
      habitaciones: {
        id: number;
        reservas: { id: number; entrada: string; salida: string }[];
      }[];
    };
    const anterior = calendario.habitaciones.find((h) => h.id === origenId);
    expect(anterior?.reservas).toContainEqual(
      expect.objectContaining({
        id: reservaId,
        entrada: fechas.rows[0].ayer,
        salida: fechas.rows[0].hoy,
      }),
    );
    const pdf = await request(server)
      .get('/recepcion/cuenta/' + codigo + '/pdf')
      .auth(staff, { type: 'bearer' })
      .expect(200);
    expect(pdf.headers['content-type']).toContain('application/pdf');
    expect((pdf.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
    await request(server)
      .post('/reservas/' + codigo + '/finalizar')
      .auth(staff, { type: 'bearer' })
      .expect(201);
    const estado = await db.pool.query<{ estado: string }>(
      'SELECT estado FROM habitaciones WHERE id=$1',
      [destinoId],
    );
    expect(estado.rows[0].estado).toBe('En limpieza');
  }, 30000);
});
