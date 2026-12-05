import { BadRequestException } from '@nestjs/common';
import { CatalogoController } from './catalogo.controller';
import { DatabaseService } from './database.service';

describe('CatalogoController', () => {
  const query = jest.fn().mockResolvedValue({ rows: [] });
  const controller = new CatalogoController({
    pool: { query },
  } as unknown as DatabaseService);

  it('envía los filtros a la consulta y devuelve sus resultados', async () => {
    await expect(
      controller.listar('2027-01-01', '2027-01-03', '2', '1', '200000'),
    ).resolves.toEqual([]);
    expect(query).toHaveBeenCalledWith(expect.any(String), [
      '2',
      '1',
      '200000',
      '2027-01-01',
      '2027-01-03',
    ]);
  });

  it('rechaza fechas o filtros inválidos', async () => {
    for (const args of [
      ['2027-01-01', undefined],
      ['2027-02-30', '2027-03-01'],
      ['2027-01-03', '2027-01-01'],
      [undefined, undefined, '0'],
      [undefined, undefined, undefined, 'x'],
      [undefined, undefined, undefined, undefined, '-2'],
    ])
      await expect(
        controller.listar(
          ...(args as [string?, string?, string?, string?, string?]),
        ),
      ).rejects.toThrow(BadRequestException);
  });
});
