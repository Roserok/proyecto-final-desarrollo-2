import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from './database.service';
import { InventarioController } from './inventario.controller';

describe('InventarioController', () => {
  const query = jest.fn();
  const controller = new InventarioController({
    pool: { query },
  } as unknown as DatabaseService);
  const tipo = {
    nombre: 'Suite',
    capacidad: 2,
    tarifa_noche: 100,
    amenidades: [],
    imagenes: [],
  };
  const habitacion = { numero: '501', tipo_id: 1, estado: 'Disponible' };

  beforeEach(() => {
    query.mockReset();
  });

  it('consulta tipos y habitaciones', async () => {
    query.mockResolvedValue({ rows: [{ id: 1 }] });
    expect(await controller.tipos()).toEqual([{ id: 1 }]);
    expect(await controller.habitaciones()).toEqual([{ id: 1 }]);
  });

  it('crea y actualiza tipos y habitaciones', async () => {
    query.mockResolvedValue({ rows: [{ id: 1 }], rowCount: 1 });
    expect(await controller.crearTipo(tipo)).toEqual({ id: 1 });
    expect(await controller.editarTipo(1, tipo)).toEqual({ id: 1 });
    expect(await controller.crearHabitacion(habitacion)).toEqual({ id: 1 });
    expect(await controller.editarHabitacion(1, habitacion)).toEqual({ id: 1 });
    expect(await controller.eliminarTipo(1)).toEqual({ id: 1 });
    expect(await controller.eliminarHabitacion(1)).toEqual({ id: 1 });
  });

  it('rechaza valores inválidos', async () => {
    for (const invalid of [
      null,
      { ...tipo, nombre: ' ' },
      { ...tipo, capacidad: 0 },
      { ...tipo, tarifa_noche: -1 },
      { ...tipo, amenidades: [''] },
      { ...tipo, imagenes: null },
    ]) {
      await expect(
        controller.crearTipo(invalid as typeof tipo),
      ).rejects.toThrow(BadRequestException);
    }
    for (const invalid of [
      null,
      { ...habitacion, numero: '' },
      { ...habitacion, tipo_id: 0 },
      { ...habitacion, estado: 'otro' },
    ]) {
      await expect(
        controller.crearHabitacion(invalid as typeof habitacion),
      ).rejects.toThrow(BadRequestException);
    }
  });

  it('informa registros ausentes', async () => {
    query.mockResolvedValue({ rows: [], rowCount: 0 });
    await expect(controller.editarTipo(1, tipo)).rejects.toThrow(
      NotFoundException,
    );
    await expect(controller.editarHabitacion(1, habitacion)).rejects.toThrow(
      NotFoundException,
    );
    await expect(controller.eliminarTipo(1)).rejects.toThrow(NotFoundException);
    await expect(controller.eliminarHabitacion(1)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('informa conflictos y errores de datos de PostgreSQL', async () => {
    for (const code of ['23505', '23503']) {
      query.mockRejectedValueOnce({ code });
      await expect(controller.crearTipo(tipo)).rejects.toThrow(
        ConflictException,
      );
    }
    for (const code of ['22003', '23514']) {
      query.mockRejectedValueOnce({ code });
      await expect(controller.crearTipo(tipo)).rejects.toThrow(
        BadRequestException,
      );
    }
    query.mockRejectedValueOnce(new Error('fallo'));
    await expect(controller.crearTipo(tipo)).rejects.toThrow('fallo');
  });
});
