import { BadRequestException } from '@nestjs/common';
import { DatabaseService } from './database.service';
import { HabitacionesDisponiblesController } from './habitaciones-disponibles.controller';

describe('HabitacionesDisponiblesController', () => {
  const query = jest
    .fn()
    .mockResolvedValue({ rows: [{ id: 1, numero: '101' }] });
  const controller = new HabitacionesDisponiblesController({
    pool: { query },
  } as unknown as DatabaseService);

  it('consulta habitaciones con parámetros validados', async () => {
    await expect(
      controller.listar('1', '2027-01-01', '2027-01-02', '2'),
    ).resolves.toEqual([{ id: 1, numero: '101' }]);
    expect(query).toHaveBeenCalledWith(expect.any(String), [
      '1',
      '2',
      '2027-01-01',
      '2027-01-02',
    ]);
  });

  it('rechaza tipos, huéspedes y fechas inválidos', async () => {
    for (const args of [
      ['', '2027-01-01', '2027-01-02', '1'],
      ['1', '2027-02-30', '2027-03-01', '1'],
      ['1', '2027-01-03', '2027-01-02', '1'],
      ['1', '2027-01-01', '2027-01-02', '0'],
      ['999999999999', '2027-01-01', '2027-01-02', '1'],
    ])
      await expect(
        controller.listar(...(args as [string, string, string, string])),
      ).rejects.toThrow(BadRequestException);
  });
});
