import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { DotacionController } from './dotacion.controller';
import { DatabaseService } from './database.service';

describe('DotacionController', () => {
  const query = jest.fn();
  const client = { query: jest.fn(), release: jest.fn() };
  const db = {
    pool: { query, connect: jest.fn().mockResolvedValue(client) },
  } as unknown as DatabaseService;
  const controller = new DotacionController(db);
  const item = {
    habitacionId: 1,
    nombre: 'Agua',
    categoria: 'minibar',
    existencia: 5,
    minimo: 1,
    precio: 2000,
    version: 1,
  };
  const consumo = {
    codigo: 'ABCDEFGHJKLM',
    dotacionId: 1,
    cantidad: 2,
    solicitudId: '0e7a3c11-e665-4f8e-b081-143949e0db89',
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('valida los datos de dotación', async () => {
    for (const dato of [
      null,
      { ...item, habitacionId: 0 },
      { ...item, nombre: ' ' },
      { ...item, categoria: 'otra' },
      { ...item, existencia: -1 },
      { ...item, minimo: -1 },
      { ...item, precio: -1 },
      { ...item, precio: 0.001 },
    ]) {
      await expect(controller.crear(dato as typeof item)).rejects.toThrow(
        BadRequestException,
      );
    }
  });

  it('crea, consulta y edita artículos', async () => {
    query.mockResolvedValue({ rowCount: 1, rows: [{ id: 1 }] });
    expect(await controller.listar()).toEqual([{ id: 1 }]);
    expect(await controller.crear(item)).toEqual({ id: 1 });
    expect(await controller.editar(1, item)).toEqual({ id: 1 });
    query.mockResolvedValueOnce({ rowCount: 0, rows: [] });
    await expect(controller.editar(1, item)).rejects.toThrow(ConflictException);
  });

  it('traduce conflictos de nombre y habitación', async () => {
    query.mockRejectedValueOnce({ code: '23505' });
    await expect(controller.crear(item)).rejects.toThrow(ConflictException);
    query.mockRejectedValueOnce({ code: '23503' });
    await expect(controller.crear(item)).rejects.toThrow(BadRequestException);
    query.mockRejectedValueOnce({ code: '23505' });
    await expect(controller.editar(1, item)).rejects.toThrow(ConflictException);
    query.mockRejectedValueOnce(new Error('db'));
    await expect(controller.crear(item)).rejects.toThrow('db');
    query.mockRejectedValueOnce(new Error('db'));
    await expect(controller.editar(1, item)).rejects.toThrow('db');
  });

  it('rechaza consumos inválidos antes de acceder a la base', async () => {
    for (const dato of [
      null,
      { ...consumo, codigo: 3 },
      { ...consumo, dotacionId: 0 },
      { ...consumo, cantidad: 0 },
      { ...consumo, solicitudId: 'incorrecto' },
    ]) {
      await expect(controller.consumir(dato as typeof consumo)).rejects.toThrow(
        BadRequestException,
      );
    }
  });

  it('registra el consumo y confirma la transacción', async () => {
    client.query
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({ rowCount: 0 })
      .mockResolvedValueOnce({
        rowCount: 1,
        rows: [{ id: 7, habitacion_id: 3, estado: 'En curso' }],
      })
      .mockResolvedValueOnce({
        rowCount: 1,
        rows: [{ id: 1, nombre: 'Agua', precio: '2000' }],
      })
      .mockResolvedValueOnce({ rows: [{ id: 9 }] })
      .mockResolvedValueOnce({});
    expect(await controller.consumir(consumo)).toEqual({ id: 9 });
    expect(client.query).toHaveBeenCalledWith('COMMIT');
    expect(client.release).toHaveBeenCalled();
  });

  it('devuelve el consumo anterior al reintentar y rechaza datos distintos', async () => {
    const previo = {
      id: 9,
      codigo: consumo.codigo,
      dotacion_id: 1,
      cantidad: 2,
    };
    client.query
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({ rowCount: 1, rows: [previo] })
      .mockResolvedValueOnce({});
    expect(await controller.consumir(consumo)).toEqual({
      id: 9,
      dotacion_id: 1,
      cantidad: 2,
    });
    client.query
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({ rowCount: 1, rows: [previo] })
      .mockResolvedValueOnce({});
    await expect(
      controller.consumir({ ...consumo, cantidad: 3 }),
    ).rejects.toThrow(ConflictException);
    expect(client.query).toHaveBeenCalledWith('ROLLBACK');
  });

  it('revierte si no existe la reserva, no está en curso o no hay stock', async () => {
    for (const reserva of [
      { rowCount: 0 },
      {
        rowCount: 1,
        rows: [{ id: 7, habitacion_id: 3, estado: 'Finalizada' }],
      },
    ]) {
      client.query
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({ rowCount: 0 })
        .mockResolvedValueOnce(reserva)
        .mockResolvedValueOnce({});
      await expect(controller.consumir(consumo)).rejects.toThrow();
    }
    for (const [articulo, mensaje] of [
      [{ rowCount: 0 }, 'artículo de minibar válido'],
      [
        { rowCount: 1, rows: [{ habitacion_id: 9, categoria: 'minibar' }] },
        'otra habitación',
      ],
      [
        { rowCount: 1, rows: [{ habitacion_id: 3, categoria: 'minibar' }] },
        'existencias son insuficientes',
      ],
    ] as const) {
      client.query
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({ rowCount: 0 })
        .mockResolvedValueOnce({
          rowCount: 1,
          rows: [{ id: 7, habitacion_id: 3, estado: 'En curso' }],
        })
        .mockResolvedValueOnce({ rowCount: 0 })
        .mockResolvedValueOnce(articulo)
        .mockResolvedValueOnce({});
      await expect(controller.consumir(consumo)).rejects.toThrow(mensaje);
    }
  });

  it('consulta la cuenta o informa una reserva inexistente', async () => {
    query.mockResolvedValueOnce({
      rowCount: 1,
      rows: [{ total: '100', detalle: [] }],
    });
    expect(await controller.cuenta(consumo.codigo)).toEqual({
      total: '100',
      detalle: [],
    });
    query.mockResolvedValueOnce({ rowCount: 0, rows: [] });
    await expect(controller.cuenta(consumo.codigo)).rejects.toThrow(
      NotFoundException,
    );
  });
});
