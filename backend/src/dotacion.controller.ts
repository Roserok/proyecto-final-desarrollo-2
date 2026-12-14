import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseIntPipe,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { DatabaseService } from './database.service';
import { AuthGuard, Roles } from './auth.guard';
import { CodigoReservaPipe } from './codigo-reserva.pipe';

type Dotacion = {
  habitacionId: number;
  nombre: string;
  categoria: string;
  existencia: number;
  minimo: number;
  precio: number;
  version?: number;
};
type Consumo = {
  codigo: string;
  dotacionId: number;
  cantidad: number;
  solicitudId: string;
};

@Controller('dotacion')
@UseGuards(AuthGuard)
@Roles('administrador', 'recepcionista')
export class DotacionController {
  constructor(private readonly db: DatabaseService) {}

  private validar(datos: Dotacion) {
    if (
      !datos ||
      !Number.isInteger(datos.habitacionId) ||
      datos.habitacionId < 1 ||
      datos.habitacionId > 2147483647 ||
      typeof datos.nombre !== 'string' ||
      !datos.nombre.trim() ||
      datos.nombre.trim().length > 120 ||
      !['toalla', 'kit', 'minibar'].includes(datos.categoria) ||
      !Number.isInteger(datos.existencia) ||
      datos.existencia < 0 ||
      datos.existencia > 2147483647 ||
      !Number.isInteger(datos.minimo) ||
      datos.minimo < 0 ||
      datos.minimo > 2147483647 ||
      typeof datos.precio !== 'number' ||
      !Number.isFinite(datos.precio) ||
      datos.precio < 0 ||
      datos.precio >= 10000000000 ||
      Math.abs(datos.precio * 100 - Math.round(datos.precio * 100)) > 0.000001
    )
      throw new BadRequestException('Datos de dotación inválidos.');
  }

  @Get()
  async listar() {
    return (
      await this.db.pool.query<Record<string, unknown>>(
        `SELECT d.*, h.numero AS habitacion, d.existencia <= d.minimo AS baja
       FROM dotacion d JOIN habitaciones h ON h.id = d.habitacion_id
       ORDER BY h.numero, d.nombre`,
      )
    ).rows;
  }

  @Post()
  async crear(@Body() datos: Dotacion) {
    this.validar(datos);
    try {
      const result = await this.db.pool.query<Record<string, unknown>>(
        `INSERT INTO dotacion (habitacion_id, nombre, categoria, existencia, minimo, precio)
         VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
        [
          datos.habitacionId,
          datos.nombre.trim(),
          datos.categoria,
          datos.existencia,
          datos.minimo,
          datos.precio,
        ],
      );
      return result.rows[0];
    } catch (error: unknown) {
      const code = (error as { code?: string }).code;
      if (code === '23505')
        throw new ConflictException(
          'El artículo ya existe en esta habitación.',
        );
      if (code === '23503')
        throw new BadRequestException('La habitación no existe.');
      throw error;
    }
  }

  @Put(':id')
  async editar(@Param('id', ParseIntPipe) id: number, @Body() datos: Dotacion) {
    this.validar(datos);
    if (
      typeof datos.version !== 'number' ||
      !Number.isInteger(datos.version) ||
      datos.version < 1 ||
      datos.version > 2147483647
    )
      throw new BadRequestException('La versión del artículo es inválida.');
    try {
      const result = await this.db.pool.query<Record<string, unknown>>(
        `UPDATE dotacion SET nombre=$2, categoria=$3, existencia=$4, minimo=$5, precio=$6, version=version+1
         WHERE id=$1 AND habitacion_id=$7 AND version=$8 RETURNING *`,
        [
          id,
          datos.nombre.trim(),
          datos.categoria,
          datos.existencia,
          datos.minimo,
          datos.precio,
          datos.habitacionId,
          datos.version,
        ],
      );
      if (!result.rowCount)
        throw new ConflictException(
          'El artículo cambió o ya no existe. Actualiza la lista.',
        );
      return result.rows[0];
    } catch (error: unknown) {
      if ((error as { code?: string }).code === '23505')
        throw new ConflictException(
          'El artículo ya existe en esta habitación.',
        );
      throw error;
    }
  }

  @Post('consumos')
  async consumir(@Body() datos: Consumo) {
    if (
      !datos ||
      typeof datos.codigo !== 'string' ||
      !Number.isInteger(datos.dotacionId) ||
      datos.dotacionId < 1 ||
      datos.dotacionId > 2147483647 ||
      !Number.isInteger(datos.cantidad) ||
      datos.cantidad < 1 ||
      datos.cantidad > 2147483647 ||
      typeof datos.solicitudId !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        datos.solicitudId,
      )
    )
      throw new BadRequestException('Datos del consumo inválidos.');
    const codigo = new CodigoReservaPipe().transform(datos.codigo);
    const client = await this.db.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
        [datos.solicitudId.toLowerCase()],
      );
      const anterior = await client.query<
        Record<string, unknown> & {
          id: number;
          codigo: string;
          dotacion_id: number;
          cantidad: number;
        }
      >(
        `SELECT c.*, r.codigo_corto AS codigo
         FROM consumos_minibar c JOIN reservas r ON r.id=c.reserva_id WHERE c.solicitud_id=$1`,
        [datos.solicitudId],
      );
      if (anterior.rowCount) {
        const existente = anterior.rows[0];
        if (
          existente.codigo !== codigo ||
          existente.dotacion_id !== datos.dotacionId ||
          existente.cantidad !== datos.cantidad
        )
          throw new ConflictException(
            'La solicitud ya se utilizó con otros datos.',
          );
        await client.query('COMMIT');
        const registrado: Record<string, unknown> = { ...existente };
        delete registrado.codigo;
        return registrado;
      }
      const reserva = await client.query<{
        id: number;
        habitacion_id: number;
        estado: string;
      }>(
        'SELECT id, habitacion_id, estado FROM reservas WHERE codigo_corto=$1 FOR UPDATE',
        [codigo],
      );
      if (!reserva.rowCount)
        throw new NotFoundException('Reserva no encontrada.');
      if (reserva.rows[0].estado !== 'En curso')
        throw new ConflictException(
          'La reserva debe estar en curso. Realiza el check-in antes de registrar el consumo.',
        );
      const item = await client.query<{
        id: number;
        nombre: string;
        precio: string;
      }>(
        `UPDATE dotacion SET existencia=existencia-$1, version=version+1
         WHERE id=$2 AND habitacion_id=$3 AND categoria='minibar' AND existencia >= $1
         RETURNING id, nombre, precio`,
        [datos.cantidad, datos.dotacionId, reserva.rows[0].habitacion_id],
      );
      if (!item.rowCount) {
        const articulo = await client.query<{
          habitacion_id: number;
          categoria: string;
        }>(
          'SELECT habitacion_id, categoria FROM dotacion WHERE id=$1 FOR UPDATE',
          [datos.dotacionId],
        );
        if (!articulo.rowCount || articulo.rows[0].categoria !== 'minibar')
          throw new ConflictException(
            'Selecciona un artículo de minibar válido.',
          );
        if (articulo.rows[0].habitacion_id !== reserva.rows[0].habitacion_id)
          throw new ConflictException(
            'El artículo pertenece a otra habitación. Selecciona uno de la habitación de la reserva.',
          );
        throw new ConflictException(
          'Las existencias son insuficientes para registrar el consumo.',
        );
      }
      const consumo = await client.query<Record<string, unknown>>(
        `INSERT INTO consumos_minibar (solicitud_id,reserva_id,dotacion_id,nombre,cantidad,precio_unitario)
         VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
        [
          datos.solicitudId,
          reserva.rows[0].id,
          item.rows[0].id,
          item.rows[0].nombre,
          datos.cantidad,
          item.rows[0].precio,
        ],
      );
      await client.query('COMMIT');
      return consumo.rows[0];
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  @Get('cuenta/:codigo')
  async cuenta(@Param('codigo', new CodigoReservaPipe()) codigo: string) {
    const result = await this.db.pool.query<Record<string, unknown>>(
      `SELECT r.id, r.codigo_corto AS codigo, r.estado, r.nombre_huesped AS nombre, h.numero AS habitacion,
        to_char(r.fecha_entrada, 'YYYY-MM-DD') AS entrada, to_char(r.fecha_salida, 'YYYY-MM-DD') AS salida,
        r.total AS hospedaje,
        COALESCE(SUM(c.cantidad * c.precio_unitario), 0)::numeric AS consumos,
        (r.total + COALESCE(SUM(c.cantidad * c.precio_unitario), 0))::numeric AS total,
        COALESCE(jsonb_agg(jsonb_build_object(
          'nombre', c.nombre, 'cantidad', c.cantidad,
          'precio_unitario', c.precio_unitario::text,
          'total', (c.cantidad * c.precio_unitario)::text,
          'creado_en', c.creado_en
        ) ORDER BY c.id) FILTER (WHERE c.id IS NOT NULL), '[]'::jsonb) AS detalle
       FROM reservas r JOIN habitaciones h ON h.id=r.habitacion_id
       LEFT JOIN consumos_minibar c ON c.reserva_id=r.id
       WHERE r.codigo_corto=$1 GROUP BY r.id, h.numero`,
      [codigo],
    );
    if (!result.rowCount) throw new NotFoundException('Reserva no encontrada.');
    return result.rows[0];
  }
}
