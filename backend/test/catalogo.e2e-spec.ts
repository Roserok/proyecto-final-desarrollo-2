import { Client } from 'pg';
import { CatalogoController } from '../src/catalogo.controller';
import { DatabaseService } from '../src/database.service';

describe('Disponibilidad del catálogo con PostgreSQL', () => {
  const client = new Client();
  const controller = new CatalogoController({
    pool: client,
  } as unknown as DatabaseService);

  beforeAll(async () => {
    await client.connect();
    await client.query('BEGIN');
  });

  afterAll(async () => {
    await client.query('ROLLBACK');
    await client.end();
  });

  it('excluye reservas que se solapan y permite las fechas contiguas', async () => {
    const tipo = await client.query<{ id: number }>(
      'INSERT INTO tipos_habitacion (nombre, capacidad, tarifa_noche) VALUES ($1, 2, 100) RETURNING id',
      ['Prueba catálogo ' + crypto.randomUUID()],
    );
    const id = tipo.rows[0].id;
    const room = await client.query<{ id: number }>(
      'INSERT INTO habitaciones (numero, tipo_id) VALUES ($1, $2) RETURNING id',
      ['TEST-' + crypto.randomUUID(), id],
    );
    await client.query(
      "INSERT INTO reservas (habitacion_id, fecha_entrada, fecha_salida, estado) VALUES ($1, '2027-04-10', '2027-04-12', 'Confirmada')",
      [room.rows[0].id],
    );
    expect(
      await controller.listar('2027-04-11', '2027-04-13', '2', String(id)),
    ).toHaveLength(0);
    expect(
      await controller.listar('2027-04-12', '2027-04-13', '2', String(id)),
    ).toHaveLength(1);
    expect(
      await controller.listar('2027-04-12', '2027-04-13', '3', String(id)),
    ).toHaveLength(0);
    expect(
      await controller.listar(
        '2027-04-12',
        '2027-04-13',
        '2',
        String(id),
        '99',
      ),
    ).toHaveLength(0);
  });

  it('cuenta habitaciones libres y libera fechas al cancelar una reserva', async () => {
    const tipo = await client.query<{ id: number }>(
      'INSERT INTO tipos_habitacion (nombre, capacidad, tarifa_noche) VALUES ($1, 2, 100) RETURNING id',
      ['Prueba disponibilidad ' + crypto.randomUUID()],
    );
    const id = tipo.rows[0].id;
    const rooms = await client.query<{ id: number }>(
      "INSERT INTO habitaciones (numero, tipo_id, estado) VALUES ($1, $3, 'Disponible'), ($2, $3, 'En mantenimiento') RETURNING id",
      ['TEST-' + crypto.randomUUID(), 'TEST-' + crypto.randomUUID(), id],
    );
    const reserva = await client.query<{ id: number }>(
      "INSERT INTO reservas (habitacion_id, fecha_entrada, fecha_salida, estado) VALUES ($1, '2027-05-10', '2027-05-12', 'Pendiente') RETURNING id",
      [rooms.rows[0].id],
    );
    expect(
      await controller.listar(
        '2027-05-10',
        '2027-05-12',
        undefined,
        String(id),
      ),
    ).toHaveLength(0);
    await client.query(
      "UPDATE reservas SET estado = 'Cancelada' WHERE id = $1",
      [reserva.rows[0].id],
    );
    const disponible = await controller.listar(
      '2027-05-10',
      '2027-05-12',
      undefined,
      String(id),
    );
    expect(disponible).toHaveLength(1);
    expect(disponible[0].habitaciones_disponibles).toBe(1);
  });

  it('incluye una habitación ocupada después de la salida registrada y excluye mantenimiento', async () => {
    const tipo = await client.query<{ id: number }>(
      'INSERT INTO tipos_habitacion (nombre, capacidad, tarifa_noche) VALUES ($1, 2, 100) RETURNING id',
      ['Prueba salida ' + crypto.randomUUID()],
    );
    const id = tipo.rows[0].id;
    const rooms = await client.query<{ id: number }>(
      "INSERT INTO habitaciones (numero, tipo_id, estado) VALUES ($1, $4, 'Ocupada'), ($2, $4, 'Ocupada'), ($3, $4, 'En mantenimiento') RETURNING id",
      [
        'TEST-' + crypto.randomUUID(),
        'TEST-' + crypto.randomUUID(),
        'TEST-' + crypto.randomUUID(),
        id,
      ],
    );
    await client.query(
      "INSERT INTO reservas (habitacion_id, fecha_entrada, fecha_salida, estado) VALUES ($1, '2027-06-10', '2027-06-12', 'En curso'), ($2, '2027-06-10', '2027-06-12', 'En curso')",
      [rooms.rows[0].id, rooms.rows[2].id],
    );
    expect(
      await controller.listar(
        '2027-06-11',
        '2027-06-12',
        undefined,
        String(id),
      ),
    ).toHaveLength(0);
    const posterior = await controller.listar(
      '2027-06-12',
      '2027-06-13',
      undefined,
      String(id),
    );
    expect(posterior).toHaveLength(1);
    expect(posterior[0].habitaciones_disponibles).toBe(1);
    expect(
      await controller.listar(undefined, undefined, undefined, String(id)),
    ).toHaveLength(0);
  });
});
