import { ServiceUnavailableException } from '@nestjs/common';
import { DatabaseService } from './database.service';
import { HealthController } from './health.controller';

describe('HealthController', () => {
  const query = jest.fn();
  const controller = new HealthController({
    pool: { query },
  } as unknown as DatabaseService);

  it('confirma que PostgreSQL responde', async () => {
    query.mockResolvedValueOnce({ rows: [{ '?column?': 1 }] });
    await expect(controller.health()).resolves.toEqual({ status: 'ok' });
  });

  it('informa si PostgreSQL no está disponible', async () => {
    query.mockRejectedValueOnce(new Error('falló la conexión'));
    await expect(controller.health()).rejects.toThrow(
      ServiceUnavailableException,
    );
  });
});
