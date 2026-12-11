import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { DatabaseService } from '../src/database.service';

describe('Calendario mensual', () => {
  let app: INestApplication<App>;
  let db: DatabaseService;
  const usuarios: number[] = [];
  const habitaciones: number[] = [];
  let tipoId: number;
  let recepcion = '';
  let administrador = '';
  let huesped = '';

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = modulo.createNestApplication();
    await app.init();
    db = app.get(DatabaseService);
    const token = async (rol: string) => {
      const usuario = await db.pool.query<{ id: number }>(
        "INSERT INTO usuarios (email, clave_hash, rol) VALUES ($1, 'prueba', $2) RETURNING id",
        [crypto.randomUUID() + '@example.com', rol],
      );
      usuarios.push(usuario.rows[0].id);
      return app.get(JwtService).signAsync({ sub: usuario.rows[0].id });
    };
    recepcion = await token('recepcionista');
    administrador = await token('administrador');
    huesped = await token('huesped');
    const tipo = await db.pool.query<{ id: number }>(
      'INSERT INTO tipos_habitacion (nombre, capacidad, tarifa_noche) VALUES ($1, 2, 100) RETURNING id',
      ['Calendario ' + crypto.randomUUID()],
    );
    tipoId = tipo.rows[0].id;
    const rooms = await db.pool.query<{ id: number }>(
      "INSERT INTO habitaciones (numero, tipo_id, estado) VALUES ($1, $3, 'Disponible'), ($2, $3, 'En mantenimiento') RETURNING id",
      ['CAL-' + crypto.randomUUID(), 'CAL-' + crypto.randomUUID(), tipoId],
    );
    habitaciones.push(...rooms.rows.map((room) => room.id));
    await db.pool.query(
      `INSERT INTO reservas (habitacion_id, fecha_entrada, fecha_salida, estado) VALUES
        ($1, '2098-01-30', '2098-02-02', 'Confirmada'),
        ($1, '2098-02-02', '2098-02-04', 'Pendiente'),
        ($1, '2098-02-10', '2098-02-12', 'Cancelada'),
        ($1, '2098-02-27', '2098-03-02', 'Finalizada'),
        ($1, '2098-03-02', '2098-03-04', 'Confirmada')`,
      [habitaciones[0]],
    );
  });

  afterAll(async () => {
    if (habitaciones.length) {
      await db.pool.query(
        'DELETE FROM reservas WHERE habitacion_id = ANY($1::integer[])',
        [habitaciones],
      );
      await db.pool.query(
        'DELETE FROM habitaciones WHERE id = ANY($1::integer[])',
        [habitaciones],
      );
    }
    if (tipoId)
      await db.pool.query('DELETE FROM tipos_habitacion WHERE id = $1', [
        tipoId,
      ]);
    if (usuarios.length)
      await db.pool.query(
        'DELETE FROM usuarios WHERE id = ANY($1::integer[])',
        [usuarios],
      );
    if (app) await app.close();
  });

  it('exige sesión y rol de recepción o administración', async () => {
    await request(app.getHttpServer())
      .get('/calendario?mes=2098-02')
      .expect(401);
    await request(app.getHttpServer())
      .get('/calendario?mes=2098-02')
      .auth(huesped, { type: 'bearer' })
      .expect(403);
    await request(app.getHttpServer())
      .get('/calendario?mes=2098-02')
      .auth(administrador, { type: 'bearer' })
      .expect(200);
    await request(app.getHttpServer())
      .get('/calendario?mes=2098-13')
      .auth(recepcion, { type: 'bearer' })
      .expect(400);
  });

  it('incluye reservas que cruzan el mes y excluye cancelaciones y fechas fuera de rango', async () => {
    const response = await request(app.getHttpServer())
      .get('/calendario?mes=2098-02')
      .auth(recepcion, { type: 'bearer' })
      .expect(200);
    const data = response.body as {
      mes: string;
      habitaciones: {
        id: number;
        estado_operativo: string;
        reservas: { entrada: string; salida: string; estado: string }[];
      }[];
    };
    expect(data.mes).toBe('2098-02');
    const room = data.habitaciones.find((h) => h.id === habitaciones[0]);
    expect(room?.reservas.map((r) => [r.entrada, r.salida, r.estado])).toEqual([
      ['2098-01-30', '2098-02-02', 'Confirmada'],
      ['2098-02-02', '2098-02-04', 'Pendiente'],
      ['2098-02-27', '2098-03-02', 'Finalizada'],
    ]);
    const mantenimiento = data.habitaciones.find(
      (h) => h.id === habitaciones[1],
    );
    expect(mantenimiento?.estado_operativo).toBe('En mantenimiento');
    expect(mantenimiento?.reservas).toEqual([]);
  });
});
