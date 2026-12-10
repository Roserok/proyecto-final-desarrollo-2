import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { DatabaseService } from '../src/database.service';
import { randomBytes } from 'node:crypto';

describe('Autenticación y permisos', () => {
  let app: INestApplication<App>;
  let db: DatabaseService;
  const ids: number[] = [];
  let token = '';
  let otroToken = '';
  let personal = '';
  let tipoId: number;
  let habitacionId: number;
  const codigo = Array.from(
    randomBytes(12),
    (byte) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[byte & 31],
  ).join('');
  const clave = 'contraseña-de-prueba';
  const email = () => crypto.randomUUID() + '@example.com';

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = modulo.createNestApplication();
    await app.init();
    db = app.get(DatabaseService);
    const crearHuesped = async () => {
      const correo = email();
      const creado = await request(app.getHttpServer())
        .post('/auth/registro')
        .send({ email: correo, clave, rol: 'administrador' })
        .expect(201);
      expect((creado.body as { rol: string }).rol).toBe('huesped');
      ids.push((creado.body as { id: number }).id);
      const sesion = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: correo, clave })
        .expect(201);
      return (sesion.body as { token: string }).token;
    };
    token = await crearHuesped();
    otroToken = await crearHuesped();
    const staff = await db.pool.query<{ id: number }>(
      "INSERT INTO usuarios (email, clave_hash, rol) VALUES ($1, 'test', 'recepcionista') RETURNING id",
      [email()],
    );
    ids.push(staff.rows[0].id);
    personal = await app.get(JwtService).signAsync({ sub: staff.rows[0].id });
    const tipo = await db.pool.query<{ id: number }>(
      'INSERT INTO tipos_habitacion (nombre, capacidad, tarifa_noche) VALUES ($1, 2, 100) RETURNING id',
      [email()],
    );
    tipoId = tipo.rows[0].id;
    const habitacion = await db.pool.query<{ id: number }>(
      'INSERT INTO habitaciones (numero, tipo_id) VALUES ($1, $2) RETURNING id',
      [email(), tipoId],
    );
    habitacionId = habitacion.rows[0].id;
    await db.pool.query(
      "INSERT INTO reservas (codigo_corto, habitacion_id, fecha_entrada, fecha_salida, estado, total, usuario_id) VALUES ($1, $2, '2099-01-01', '2099-01-02', 'Confirmada', 100, $3)",
      [codigo, habitacionId, ids[0]],
    );
  });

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
    if (ids.length)
      await db.pool.query(
        'DELETE FROM usuarios WHERE id = ANY($1::integer[])',
        [ids],
      );
    await app.close();
  });

  it('rechaza sesiones ausentes o inválidas y conserva el catálogo público', async () => {
    await request(app.getHttpServer()).get('/catalogo').expect(200);
    await request(app.getHttpServer()).get('/inventario/tipos').expect(401);
    await request(app.getHttpServer())
      .get('/inventario/tipos')
      .auth('token-invalido', { type: 'bearer' })
      .expect(401);
  });

  it('restringe inventario y check-in al personal', async () => {
    await request(app.getHttpServer())
      .get('/inventario/tipos')
      .auth(token, { type: 'bearer' })
      .expect(403);
    await request(app.getHttpServer())
      .post(`/reservas/${codigo}/iniciar`)
      .auth(token, { type: 'bearer' })
      .expect(403);
    await request(app.getHttpServer())
      .get('/inventario/tipos')
      .auth(personal, { type: 'bearer' })
      .expect(200);
  });

  it('protege las reservas entre huéspedes y permite al personal consultarlas', async () => {
    await request(app.getHttpServer())
      .get(`/reservas/${codigo}/cancelacion`)
      .auth(token, { type: 'bearer' })
      .expect(200);
    await request(app.getHttpServer())
      .get(`/reservas/${codigo}/cancelacion`)
      .auth(otroToken, { type: 'bearer' })
      .expect(403);
    await request(app.getHttpServer())
      .post(`/reservas/${codigo}/cancelar`)
      .auth(otroToken, { type: 'bearer' })
      .send({ cargoAceptado: '0' })
      .expect(403);
    await request(app.getHttpServer())
      .get(`/reservas/${codigo}/cancelacion`)
      .auth(personal, { type: 'bearer' })
      .expect(200);
  });

  it('rechaza credenciales incorrectas y usuarios desactivados', async () => {
    const correo = email();
    const creado = await request(app.getHttpServer())
      .post('/auth/registro')
      .send({ email: correo, clave })
      .expect(201);
    const id = (creado.body as { id: number }).id;
    ids.push(id);
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: correo, clave: 'clave-incorrecta' })
      .expect(401);
    await db.pool.query('UPDATE usuarios SET activo = false WHERE id = $1', [
      id,
    ]);
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: correo, clave })
      .expect(401);
    await db.pool.query('UPDATE usuarios SET activo = false WHERE id = $1', [
      ids[0],
    ]);
    await request(app.getHttpServer())
      .get(`/reservas/${codigo}/cancelacion`)
      .auth(token, { type: 'bearer' })
      .expect(401);
  });
});
