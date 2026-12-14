import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { randomBytes, randomUUID } from 'node:crypto';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { DatabaseService } from '../src/database.service';

describe('Reservas por habitación', () => {
  let app: INestApplication<App>;
  let db: DatabaseService;
  let adminId: number;
  let staffId: number;
  let guestId: number;
  let tipoId: number;
  let habitacionId: number;
  let admin: string;
  let staff: string;
  let guest: string;
  const codigo = () =>
    Array.from(
      randomBytes(12),
      (byte) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[byte & 31],
    ).join('');
  const primera = codigo();
  const segunda = codigo();
  const cancelada = codigo();

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    await app.init();
    db = app.get(DatabaseService);
    const crearUsuario = async (rol: string) => {
      const usuario = await db.pool.query<{ id: number }>(
        "INSERT INTO usuarios (email, clave_hash, rol) VALUES ($1, 'test', $2) RETURNING id",
        [randomUUID() + '@example.com', rol],
      );
      return usuario.rows[0].id;
    };
    adminId = await crearUsuario('administrador');
    staffId = await crearUsuario('recepcionista');
    guestId = await crearUsuario('huesped');
    admin = await app.get(JwtService).signAsync({ sub: adminId });
    staff = await app.get(JwtService).signAsync({ sub: staffId });
    guest = await app.get(JwtService).signAsync({ sub: guestId });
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
    await db.pool.query(
      `INSERT INTO reservas (codigo_corto, habitacion_id, nombre_huesped, fecha_entrada, fecha_salida, estado)
       VALUES ($1,$4,'Ana Prueba','2099-01-01','2099-01-03','Confirmada'),
              ($2,$4,'Luis Prueba','2099-01-03','2099-01-05','Pendiente'),
              ($3,$4,'Cancelada','2099-01-05','2099-01-07','Cancelada')`,
      [primera, segunda, cancelada, habitacionId],
    );
  }, 30000);

  afterAll(async () => {
    if (habitacionId) {
      await db.pool.query('DELETE FROM reservas WHERE habitacion_id = $1', [
        habitacionId,
      ]);
      await db.pool.query('DELETE FROM habitaciones WHERE id = $1', [
        habitacionId,
      ]);
    }
    if (tipoId)
      await db.pool.query('DELETE FROM tipos_habitacion WHERE id = $1', [
        tipoId,
      ]);
    if (adminId || staffId || guestId)
      await db.pool.query(
        'DELETE FROM usuarios WHERE id = ANY($1::integer[])',
        [[adminId, staffId, guestId]],
      );
    if (app) await app.close();
  });

  it('permite al personal ver varias reservas y protege los datos', async () => {
    const server = app.getHttpServer();
    await request(server)
      .get('/inventario/reservas-por-habitacion')
      .expect(401);
    await request(server)
      .get('/inventario/reservas-por-habitacion')
      .auth(guest, { type: 'bearer' })
      .expect(403);
    const response = await request(server)
      .get('/inventario/reservas-por-habitacion')
      .auth(admin, { type: 'bearer' })
      .expect(200);
    const rooms = response.body as { id: number; reservas: unknown[] }[];
    const room = rooms.find((item) => item.id === habitacionId);
    const staffResponse = await request(server)
      .get('/inventario/reservas-por-habitacion')
      .auth(staff, { type: 'bearer' })
      .expect(200);
    const staffRooms = staffResponse.body as {
      id: number;
      reservas: unknown[];
    }[];
    expect(staffRooms.find((item) => item.id === habitacionId)).toEqual(room);
    expect(room?.reservas).toEqual([
      {
        codigo: primera,
        nombre: 'Ana Prueba',
        estado: 'Confirmada',
        entrada: '2099-01-01',
        salida: '2099-01-03',
      },
      {
        codigo: segunda,
        nombre: 'Luis Prueba',
        estado: 'Pendiente',
        entrada: '2099-01-03',
        salida: '2099-01-05',
      },
    ]);
  }, 30000);
});
