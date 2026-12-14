import { ConflictException, StreamableFile } from '@nestjs/common';
import { RecepcionController } from './recepcion.controller';
import { DatabaseService } from './database.service';

describe('Cuenta PDF', () => {
  const query = jest.fn();
  const controller = new RecepcionController({
    pool: { query },
  } as unknown as DatabaseService);
  beforeEach(() => query.mockReset());

  it('genera un PDF de la cuenta con los consumos', async () => {
    query.mockResolvedValueOnce({
      rowCount: 1,
      rows: [
        {
          codigo: 'ABCDEFGHJKLM',
          nombre: 'Ana',
          habitacion: '101',
          entrada: '2026-12-14',
          salida: '2026-12-15',
          estado: 'En curso',
          hospedaje: '100.00',
          consumos: '50.00',
          total: '150.00',
          detalle: [
            {
              nombre: 'Agua',
              cantidad: 1,
              precio_unitario: '50.00',
              total: '50.00',
            },
          ],
        },
      ],
    });
    const file = await controller.cuentaPdf('ABCDEFGHJKLM');
    expect(file).toBeInstanceOf(StreamableFile);
    const chunks: Buffer[] = [];
    for await (const chunk of file.getStream()) chunks.push(chunk as Buffer);
    expect(Buffer.concat(chunks).subarray(0, 5).toString()).toBe('%PDF-');
  });

  it('rechaza cuentas antiguas sin total de hospedaje', async () => {
    query.mockResolvedValueOnce({
      rowCount: 1,
      rows: [{ hospedaje: null, total: null }],
    });
    await expect(controller.cuentaPdf('ABCDEFGHJKLM')).rejects.toThrow(
      ConflictException,
    );
  });
});
