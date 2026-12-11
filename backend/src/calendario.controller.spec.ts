import { BadRequestException } from '@nestjs/common';
import { CalendarioController } from './calendario.controller';
import { DatabaseService } from './database.service';

describe('CalendarioController', () => {
  const query = jest.fn();
  const controller = new CalendarioController({
    pool: { query },
  } as unknown as DatabaseService);

  beforeEach(() => query.mockReset());

  it('rechaza meses inválidos antes de consultar la base de datos', async () => {
    for (const mes of [
      '',
      '2027-00',
      '2027-13',
      '2027-1',
      '2027-01-01',
      '1899-12',
    ]) {
      await expect(controller.consultar(mes)).rejects.toThrow(
        BadRequestException,
      );
    }
    await expect(
      controller.consultar(undefined as unknown as string),
    ).rejects.toThrow(BadRequestException);
    expect(query).not.toHaveBeenCalled();
  });

  it('consulta el mes solicitado y devuelve las habitaciones', async () => {
    query.mockResolvedValueOnce({
      rows: [{ id: 1, numero: '101', reservas: [] }],
    });
    await expect(controller.consultar('2027-02')).resolves.toEqual({
      mes: '2027-02',
      habitaciones: [{ id: 1, numero: '101', reservas: [] }],
    });
    expect(query).toHaveBeenCalledWith(expect.any(String), ['2027-02-01']);
  });
});
