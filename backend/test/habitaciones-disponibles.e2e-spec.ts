import { Client } from 'pg';
import { DatabaseService } from '../src/database.service';
import { HabitacionesDisponiblesController } from '../src/habitaciones-disponibles.controller';

describe('Selección de habitaciones en PostgreSQL', () => {
  const client = new Client();
  const controller = new HabitacionesDisponiblesController({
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

  it('excluye mantenimiento y solapamientos y permite fechas contiguas', async () => {
    const tipo = await client.query<{ id: number }>(
      'INSERT INTO tipos_habitacion (nombre, capacidad, tarifa_noche) VALUES ($1, 2, 100) RETURNING id',
      ['Selección ' + crypto.randomUUID()],
    );
    const id = tipo.rows[0].id;
    const rooms = await client.query<{ id: number }>(
      "INSERT INTO habitaciones (numero, tipo_id, estado) VALUES ($1, $3, 'Disponible'), ($2, $3, 'En mantenimiento') RETURNING id",
      ['TEST-' + crypto.randomUUID(), 'TEST-' + crypto.randomUUID(), id],
    );
    await client.query(
      "INSERT INTO reservas (habitacion_id, fecha_entrada, fecha_salida, estado) VALUES ($1, '2027-05-10', '2027-05-12', 'Confirmada')",
      [rooms.rows[0].id],
    );
    expect(
      await controller.listar(String(id), '2027-05-11', '2027-05-13', '2'),
    ).toHaveLength(0);
    const libre = await controller.listar(
      String(id),
      '2027-05-12',
      '2027-05-13',
      '2',
    );
    expect(libre.map((room) => room.id)).toEqual([rooms.rows[0].id]);
    expect(
      await controller.listar(String(id), '2027-05-12', '2027-05-13', '3'),
    ).toHaveLength(0);
  });

  it('calcula el recargo solo para las noches de diciembre', async () => {
    const tipo = await client.query<{ id: number }>(
      'INSERT INTO tipos_habitacion (nombre, capacidad, tarifa_noche) VALUES ($1, 2, 180000) RETURNING id',
      ['Tarifa ' + crypto.randomUUID()],
    );
    await client.query(
      'INSERT INTO habitaciones (numero, tipo_id) VALUES ($1, $2)',
      ['TEST-' + crypto.randomUUID(), tipo.rows[0].id],
    );
    const id = String(tipo.rows[0].id);
    const mixta = await controller.listar(id, '2027-11-30', '2027-12-02', '2');
    expect(mixta[0]).toMatchObject({
      noches: 2,
      noches_temporada_alta: 1,
      subtotal: '360000.00',
      recargo: '36000.00',
      total: '396000.00',
    });
    const normal = await controller.listar(id, '2027-11-28', '2027-11-30', '2');
    expect(normal[0]).toMatchObject({
      noches_temporada_alta: 0,
      recargo: '0.00',
      total: '360000.00',
    });
    const alta = await controller.listar(id, '2027-12-30', '2028-01-02', '2');
    expect(alta[0]).toMatchObject({
      noches: 3,
      noches_temporada_alta: 2,
      recargo: '72000.00',
      total: '612000.00',
    });
  });
});
