import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from './database.service';
import { ReservasController } from './reservas.controller';
import { SolicitudAutenticada } from './auth.guard';

describe('ReservasController', () => {
  const query = jest.fn();
  const release = jest.fn();
  const client = { query, release };
  const poolQuery = jest.fn();
  const controller = new ReservasController({
    pool: { query: poolQuery, connect: jest.fn().mockResolvedValue(client) },
  } as unknown as DatabaseService);
  const codigo = 'ABCDEFGHJKMN';
  const req = { usuario: { id: 1 } } as SolicitudAutenticada;

  beforeEach(() => {
    query.mockReset();
    poolQuery.mockReset();
    release.mockReset();
  });

  it('valida la solicitud y rechaza fechas pasadas', async () => {
    const valid = {
      habitacionId: 1,
      nombreHuesped: 'Ana',
      huespedes: 2,
      entrada: '2099-01-01',
      salida: '2099-01-02',
    };
    for (const value of [
      null,
      { ...valid, habitacionId: 0 },
      { ...valid, huespedes: 0 },
      { ...valid, nombreHuesped: '  ' },
      { ...valid, nombreHuesped: 'x'.repeat(121) },
      { ...valid, entrada: null },
      { ...valid, salida: null },
    ])
      await expect(
        controller.crear(value as typeof valid, req),
      ).rejects.toThrow(BadRequestException);
    await expect(
      controller.crear({ ...valid, entrada: '2000-01-01' }, req),
    ).rejects.toThrow(BadRequestException);
  });

  it('confirma una reserva y guarda la tarifa calculada', async () => {
    query
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({ rowCount: 1, rows: [{ tipo_id: 1 }] })
      .mockResolvedValueOnce({
        rows: [
          {
            id: 2,
            tarifa_noche: '100',
            subtotal: '100',
            recargo: '20',
            total: '120',
          },
        ],
      })
      .mockResolvedValueOnce({ rows: [{ codigo, total: '120' }] })
      .mockResolvedValueOnce({});
    await expect(
      controller.crear(
        {
          habitacionId: 2,
          nombreHuesped: 'Ana',
          huespedes: 1,
          entrada: '2099-12-01',
          salida: '2099-12-02',
        },
        req,
      ),
    ).resolves.toEqual({ codigo, total: '120' });
    expect(release).toHaveBeenCalled();
  });

  it('revierte la operación si la habitación no existe o no está disponible', async () => {
    const valid = {
      habitacionId: 2,
      nombreHuesped: 'Ana',
      huespedes: 1,
      entrada: '2099-12-01',
      salida: '2099-12-02',
    };
    query
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({ rowCount: 0 })
      .mockResolvedValueOnce({});
    await expect(controller.crear(valid, req)).rejects.toThrow(
      ConflictException,
    );
    query.mockReset();
    query
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({ rowCount: 1, rows: [{ tipo_id: 1 }] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({});
    await expect(controller.crear(valid, req)).rejects.toThrow(
      ConflictException,
    );
    expect(release).toHaveBeenCalledTimes(2);
  });

  it('consulta el cargo y rechaza reservas inexistentes o no cancelables', async () => {
    poolQuery.mockResolvedValueOnce({ rowCount: 0 });
    await expect(controller.consultarCancelacion(codigo)).rejects.toThrow(
      NotFoundException,
    );
    poolQuery.mockResolvedValueOnce({
      rowCount: 1,
      rows: [{ estado: 'En curso', cargo: '0' }],
    });
    await expect(controller.consultarCancelacion(codigo)).rejects.toThrow(
      ConflictException,
    );
    poolQuery.mockResolvedValueOnce({
      rowCount: 1,
      rows: [{ estado: 'Confirmada', cargo: null }],
    });
    await expect(controller.consultarCancelacion(codigo)).rejects.toThrow(
      ConflictException,
    );
    poolQuery.mockResolvedValueOnce({
      rowCount: 1,
      rows: [{ estado: 'Confirmada', cargo: '20000.00' }],
    });
    await expect(controller.consultarCancelacion(codigo)).resolves.toEqual({
      estado: 'Confirmada',
      cargo: '20000.00',
    });
  });

  it('cancela solo si el cargo no cambió y conserva el resultado al repetir', async () => {
    await expect(
      controller.cancelar(codigo, { cargoAceptado: '-1' }),
    ).rejects.toThrow(BadRequestException);
    query
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        rowCount: 1,
        rows: [{ estado: 'Confirmada', cargo: '20000.00', coincide: false }],
      })
      .mockResolvedValueOnce({});
    await expect(
      controller.cancelar(codigo, { cargoAceptado: '0' }),
    ).rejects.toThrow(ConflictException);
    query.mockReset();
    query
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        rowCount: 1,
        rows: [{ estado: 'Confirmada', cargo: '20000.00', coincide: true }],
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({});
    await expect(
      controller.cancelar(codigo, { cargoAceptado: '20000.00' }),
    ).resolves.toEqual({ estado: 'Cancelada', cargo: '20000.00' });
    query.mockReset();
    query
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        rowCount: 1,
        rows: [{ estado: 'Cancelada', cargo: '20000.00', coincide: true }],
      })
      .mockResolvedValueOnce({});
    await expect(
      controller.cancelar(codigo, { cargoAceptado: '20000.00' }),
    ).resolves.toEqual({ estado: 'Cancelada', cargo: '20000.00' });
  });
});
