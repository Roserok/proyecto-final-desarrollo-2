import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from './database.service';
import { ReservasController } from './reservas.controller';

describe('Cambio de habitación', () => {
  const query = jest.fn();
  const client = { query, release: jest.fn() };
  const controller = new ReservasController({
    pool: { connect: jest.fn().mockResolvedValue(client) },
  } as unknown as DatabaseService);
  const reserva = {
    id: 10,
    habitacion_id: 1,
    estado: 'En curso',
    huespedes: 2,
    vigente: true,
  };
  const rooms = [
    { id: 1, estado: 'Ocupada', capacidad: 2 },
    { id: 2, estado: 'Disponible', capacidad: 3 },
  ];
  beforeEach(() => jest.clearAllMocks());

  it('valida la habitación', async () => {
    await expect(
      controller.cambiarHabitacion('ABCDEFGHJKLM', { habitacionId: 0 }),
    ).rejects.toThrow(BadRequestException);
  });

  it('cambia la habitación y conserva la reserva', async () => {
    query
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({ rowCount: 1, rows: [reserva] })
      .mockResolvedValueOnce({ rows: rooms })
      .mockResolvedValueOnce({ rowCount: 0 })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({});
    await expect(
      controller.cambiarHabitacion('ABCDEFGHJKLM', { habitacionId: 2 }),
    ).resolves.toEqual({ habitacionId: 2 });
    expect(query).toHaveBeenCalledWith('COMMIT');
    expect(client.release).toHaveBeenCalled();
  });

  it('acepta el reintento de un cambio completado', async () => {
    query
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({ rowCount: 1, rows: [reserva] })
      .mockResolvedValueOnce({});
    await expect(
      controller.cambiarHabitacion('ABCDEFGHJKLM', { habitacionId: 1 }),
    ).resolves.toEqual({ habitacionId: 1 });
  });

  it('rechaza una reserva inexistente, finalizada o sin huéspedes', async () => {
    for (const rows of [
      [],
      [{ ...reserva, estado: 'Finalizada' }],
      [{ ...reserva, huespedes: null }],
    ]) {
      query
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({ rowCount: rows.length, rows })
        .mockResolvedValueOnce({});
      await expect(
        controller.cambiarHabitacion('ABCDEFGHJKLM', { habitacionId: 2 }),
      ).rejects.toThrow(rows.length ? ConflictException : NotFoundException);
    }
  });

  it('rechaza habitaciones incompatibles o reservadas', async () => {
    for (const opciones of [[], [rooms[0], { ...rooms[1], capacidad: 1 }]]) {
      query
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({ rowCount: 1, rows: [reserva] })
        .mockResolvedValueOnce({ rows: opciones })
        .mockResolvedValueOnce({});
      await expect(
        controller.cambiarHabitacion('ABCDEFGHJKLM', { habitacionId: 2 }),
      ).rejects.toThrow(ConflictException);
    }
    query
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({ rowCount: 1, rows: [reserva] })
      .mockResolvedValueOnce({ rows: rooms })
      .mockResolvedValueOnce({ rowCount: 1 })
      .mockResolvedValueOnce({});
    await expect(
      controller.cambiarHabitacion('ABCDEFGHJKLM', { habitacionId: 2 }),
    ).rejects.toThrow(ConflictException);
  });

  it('revierte y traduce el solapamiento concurrente', async () => {
    query
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({ rowCount: 1, rows: [reserva] })
      .mockResolvedValueOnce({ rows: rooms })
      .mockResolvedValueOnce({ rowCount: 0 })
      .mockRejectedValueOnce({ code: '23P01' })
      .mockResolvedValueOnce({});
    await expect(
      controller.cambiarHabitacion('ABCDEFGHJKLM', { habitacionId: 2 }),
    ).rejects.toThrow(ConflictException);
    expect(query).toHaveBeenCalledWith('ROLLBACK');
  });
});
