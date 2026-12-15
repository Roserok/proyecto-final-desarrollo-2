import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { DatabaseService } from './database.service';
import { HabitacionesDisponiblesController } from './habitaciones-disponibles.controller';
import { CodigoReservaPipe } from './codigo-reserva.pipe';
import { AuthGuard, ReservaPropia, Roles } from './auth.guard';
import type { SolicitudAutenticada } from './auth.guard';

type Solicitud = {
  habitacionId: number;
  nombreHuesped: string;
  huespedes: number;
  entrada: string;
  salida: string;
  estadoInicial?: 'Pendiente' | 'Confirmada';
};

@Controller('reservas')
@UseGuards(AuthGuard)
export class ReservasController {
  constructor(private readonly db: DatabaseService) {}

  @Post()
  async crear(@Body() solicitud: Solicitud, @Req() req: SolicitudAutenticada) {
    if (
      !solicitud ||
      !Number.isSafeInteger(solicitud.habitacionId) ||
      solicitud.habitacionId < 1 ||
      solicitud.habitacionId > 2147483647 ||
      !Number.isSafeInteger(solicitud.huespedes) ||
      solicitud.huespedes < 1 ||
      typeof solicitud.nombreHuesped !== 'string' ||
      !solicitud.nombreHuesped.trim() ||
      solicitud.nombreHuesped.trim().length > 120 ||
      typeof solicitud.entrada !== 'string' ||
      typeof solicitud.salida !== 'string' ||
      (solicitud.estadoInicial !== undefined &&
        !['Pendiente', 'Confirmada'].includes(solicitud.estadoInicial))
    ) {
      throw new BadRequestException('Datos de la reserva inválidos.');
    }
    const hoy = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Bogota',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
    if (solicitud.entrada < hoy)
      throw new BadRequestException('La entrada no puede ser anterior a hoy.');

    const client = await this.db.pool.connect();
    try {
      await client.query('BEGIN');
      const habitacion = await client.query<{ tipo_id: number }>(
        'SELECT tipo_id FROM habitaciones WHERE id = $1 FOR UPDATE',
        [solicitud.habitacionId],
      );
      if (!habitacion.rowCount)
        throw new ConflictException('La habitación no existe.');
      const disponibles = new HabitacionesDisponiblesController({
        pool: client,
      } as unknown as DatabaseService);
      const opciones = await disponibles.listar(
        String(habitacion.rows[0].tipo_id),
        solicitud.entrada,
        solicitud.salida,
        String(solicitud.huespedes),
      );
      const elegida = opciones.find(
        (opcion) => opcion.id === solicitud.habitacionId,
      );
      if (!elegida)
        throw new ConflictException(
          'La habitación no está disponible para esas fechas o huéspedes.',
        );

      const resultado = await client.query<Record<string, unknown>>(
        `INSERT INTO reservas (codigo_corto, habitacion_id, fecha_entrada, fecha_salida, estado,
          nombre_huesped, huespedes, tarifa_noche, subtotal, recargo, total, usuario_id)
         VALUES ($11, $1, $2, $3, $10, $4, $5, $6, $7, $8, $9, $12)
         RETURNING id, codigo_corto AS codigo, habitacion_id, fecha_entrada, fecha_salida, estado,
                   nombre_huesped, huespedes, tarifa_noche, subtotal, recargo, total`,
        [
          solicitud.habitacionId,
          solicitud.entrada,
          solicitud.salida,
          solicitud.nombreHuesped.trim(),
          solicitud.huespedes,
          elegida.tarifa_noche,
          elegida.subtotal,
          elegida.recargo,
          elegida.total,
          solicitud.estadoInicial ?? 'Confirmada',
          Array.from(
            randomBytes(12),
            (byte) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[byte & 31],
          ).join(''),
          req.usuario.id,
        ],
      );
      await client.query('COMMIT');
      return resultado.rows[0];
    } catch (error) {
      await client.query('ROLLBACK');
      if ((error as { code?: string }).code === '23P01')
        throw new ConflictException(
          'La habitación ya está reservada para esas fechas.',
        );
      throw error;
    } finally {
      client.release();
    }
  }

  @Post(':codigo/confirmar')
  @ReservaPropia()
  async confirmar(@Param('codigo', new CodigoReservaPipe()) codigo: string) {
    const client = await this.db.pool.connect();
    try {
      await client.query('BEGIN');
      const reserva = await client.query<{
        id: number;
        habitacion_id: number;
        estado: string;
      }>(
        'SELECT id, habitacion_id, estado FROM reservas WHERE codigo_corto = $1 FOR UPDATE',
        [codigo],
      );
      if (!reserva.rowCount || reserva.rows[0].estado !== 'Pendiente')
        throw new ConflictException(
          'La reserva no existe o no está pendiente.',
        );
      const habitacion = await client.query<{ estado: string }>(
        'SELECT estado FROM habitaciones WHERE id = $1 FOR UPDATE',
        [reserva.rows[0].habitacion_id],
      );
      if (
        !habitacion.rowCount ||
        habitacion.rows[0].estado === 'En mantenimiento'
      )
        throw new ConflictException(
          'La habitación está en mantenimiento o no existe.',
        );
      await client.query(
        "UPDATE reservas SET estado = 'Confirmada' WHERE id = $1",
        [reserva.rows[0].id],
      );
      await client.query('COMMIT');
      return { estado: 'Confirmada' };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  @Post(':codigo/iniciar')
  @Roles('administrador', 'recepcionista')
  async iniciar(@Param('codigo', new CodigoReservaPipe()) codigo: string) {
    return this.cambiarEstancia(codigo, 'iniciar');
  }

  @Post(':codigo/finalizar')
  @Roles('administrador', 'recepcionista')
  async finalizar(@Param('codigo', new CodigoReservaPipe()) codigo: string) {
    return this.cambiarEstancia(codigo, 'finalizar');
  }

  @Post(':codigo/cambiar-habitacion')
  @Roles('administrador', 'recepcionista')
  async cambiarHabitacion(
    @Param('codigo', new CodigoReservaPipe()) codigo: string,
    @Body() body: { habitacionId: number },
  ) {
    if (
      !body ||
      !Number.isInteger(body.habitacionId) ||
      body.habitacionId < 1 ||
      body.habitacionId > 2147483647
    )
      throw new BadRequestException('Selecciona una habitación válida.');
    const client = await this.db.pool.connect();
    try {
      await client.query('BEGIN');
      const resultado = await client.query<{
        id: number;
        habitacion_id: number;
        estado: string;
        huespedes: number | null;
        vigente: boolean;
      }>(
        `SELECT id, habitacion_id, estado, huespedes,
          fecha_entrada <= (CURRENT_TIMESTAMP AT TIME ZONE 'America/Bogota')::date
          AND fecha_salida > (CURRENT_TIMESTAMP AT TIME ZONE 'America/Bogota')::date AS vigente
         FROM reservas WHERE codigo_corto=$1 FOR UPDATE`,
        [codigo],
      );
      if (!resultado.rowCount)
        throw new NotFoundException('Reserva no encontrada.');
      const reserva = resultado.rows[0];
      if (reserva.estado !== 'En curso' || !reserva.vigente)
        throw new ConflictException(
          'El cambio requiere una estancia en curso dentro de sus fechas.',
        );
      if (!reserva.huespedes)
        throw new ConflictException(
          'La reserva no tiene una cantidad de huéspedes válida.',
        );
      if (reserva.habitacion_id === body.habitacionId) {
        await client.query('COMMIT');
        return { habitacionId: reserva.habitacion_id };
      }
      const habitaciones = await client.query<{
        id: number;
        estado: string;
        capacidad: number;
      }>(
        `SELECT h.id, h.estado, t.capacidad FROM habitaciones h
         JOIN tipos_habitacion t ON t.id=h.tipo_id
         WHERE h.id=ANY($1::integer[]) ORDER BY h.id FOR UPDATE OF h`,
        [[reserva.habitacion_id, body.habitacionId]],
      );
      const origen = habitaciones.rows.find(
        (habitacion) => habitacion.id === reserva.habitacion_id,
      );
      const destino = habitaciones.rows.find(
        (habitacion) => habitacion.id === body.habitacionId,
      );
      if (!origen || origen.estado !== 'Ocupada')
        throw new ConflictException('La habitación actual no está ocupada.');
      if (!destino || destino.estado !== 'Disponible')
        throw new ConflictException(
          'La habitación elegida no está disponible.',
        );
      if (destino.capacidad < reserva.huespedes)
        throw new ConflictException(
          `La reserva tiene ${reserva.huespedes} huéspedes y la habitación elegida tiene capacidad para ${destino.capacidad}.`,
        );
      const conflicto = await client.query(
        `SELECT 1 FROM reservas actual JOIN reservas otra ON otra.habitacion_id=$2
         WHERE actual.id=$1 AND otra.id<>actual.id AND otra.estado IN ('Pendiente','Confirmada','En curso')
           AND COALESCE(otra.ocupacion_desde, otra.fecha_entrada) < actual.fecha_salida
           AND otra.fecha_salida > (CURRENT_TIMESTAMP AT TIME ZONE 'America/Bogota')::date LIMIT 1`,
        [reserva.id, body.habitacionId],
      );
      if (conflicto.rowCount)
        throw new ConflictException(
          'La habitación elegida tiene una reserva que se solapa.',
        );
      await client.query(
        "UPDATE reservas SET habitacion_id=$2, ocupacion_desde=(CURRENT_TIMESTAMP AT TIME ZONE 'America/Bogota')::date WHERE id=$1",
        [reserva.id, body.habitacionId],
      );
      await client.query(
        "UPDATE habitaciones SET estado='En limpieza' WHERE id=$1",
        [reserva.habitacion_id],
      );
      await client.query(
        "UPDATE habitaciones SET estado='Ocupada' WHERE id=$1",
        [body.habitacionId],
      );
      await client.query(
        `INSERT INTO cambios_habitacion (reserva_id,origen_id,destino_id,fecha_cambio)
         VALUES ($1,$2,$3,(CURRENT_TIMESTAMP AT TIME ZONE 'America/Bogota')::date)`,
        [reserva.id, reserva.habitacion_id, body.habitacionId],
      );
      await client.query('COMMIT');
      return { habitacionId: body.habitacionId };
    } catch (error) {
      await client.query('ROLLBACK');
      if (['23P01', '40P01'].includes((error as { code?: string }).code ?? ''))
        throw new ConflictException(
          'La habitación ya no está disponible. Intenta nuevamente.',
        );
      throw error;
    } finally {
      client.release();
    }
  }

  private async cambiarEstancia(
    codigo: string,
    accion: 'iniciar' | 'finalizar',
  ) {
    const client = await this.db.pool.connect();
    try {
      await client.query('BEGIN');
      const reserva = await client.query<{
        id: number;
        habitacion_id: number;
        estado: string;
        enFechas: boolean;
      }>(
        `SELECT id, habitacion_id, estado,
          fecha_entrada <= (CURRENT_TIMESTAMP AT TIME ZONE 'America/Bogota')::date
          AND fecha_salida > (CURRENT_TIMESTAMP AT TIME ZONE 'America/Bogota')::date AS "enFechas"
         FROM reservas WHERE codigo_corto = $1 FOR UPDATE`,
        [codigo],
      );
      if (!reserva.rowCount)
        throw new NotFoundException('Reserva no encontrada.');
      const actual = reserva.rows[0];
      const estadoEsperado = accion === 'iniciar' ? 'Confirmada' : 'En curso';
      if (actual.estado !== estadoEsperado)
        throw new ConflictException(
          'La reserva no está en el estado requerido.',
        );
      if (accion === 'iniciar' && !actual.enFechas)
        throw new ConflictException(
          'El check-in debe realizarse durante las fechas de la reserva.',
        );
      const habitacion = await client.query<{ estado: string }>(
        'SELECT estado FROM habitaciones WHERE id = $1 FOR UPDATE',
        [actual.habitacion_id],
      );
      const estadoHabitacion = accion === 'iniciar' ? 'Disponible' : 'Ocupada';
      if (
        !habitacion.rowCount ||
        habitacion.rows[0].estado !== estadoHabitacion
      )
        throw new ConflictException(
          'El estado de la habitación no permite esta operación.',
        );
      const estadoNuevo = accion === 'iniciar' ? 'En curso' : 'Finalizada';
      await client.query(
        `UPDATE reservas SET estado = $2,
        inicio_estancia = CASE WHEN $3 = 'iniciar' THEN CURRENT_TIMESTAMP ELSE inicio_estancia END,
        fin_estancia = CASE WHEN $3 = 'finalizar' THEN CURRENT_TIMESTAMP ELSE fin_estancia END
        WHERE id = $1`,
        [actual.id, estadoNuevo, accion],
      );
      await client.query('UPDATE habitaciones SET estado = $2 WHERE id = $1', [
        actual.habitacion_id,
        accion === 'iniciar' ? 'Ocupada' : 'En limpieza',
      ]);
      await client.query('COMMIT');
      return { estado: estadoNuevo };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  @Get(':codigo/cancelacion')
  @ReservaPropia()
  async consultarCancelacion(
    @Param('codigo', new CodigoReservaPipe()) codigo: string,
  ) {
    const resultado = await this.db.pool.query<{
      estado: string;
      cargo: string | null;
    }>(
      `SELECT estado,
         CASE WHEN estado = 'Cancelada' THEN cargo_cancelacion
              WHEN CURRENT_TIMESTAMP <= ((fecha_entrada + TIME '15:00') AT TIME ZONE 'America/Bogota') - INTERVAL '48 hours'
                THEN 0::numeric
              ELSE ROUND(total * 0.10, 2) END AS cargo
       FROM reservas WHERE codigo_corto = $1`,
      [codigo],
    );
    if (!resultado.rowCount)
      throw new NotFoundException('Reserva no encontrada.');
    const reserva = resultado.rows[0];
    if (!['Pendiente', 'Confirmada', 'Cancelada'].includes(reserva.estado))
      throw new ConflictException('Esta reserva ya no se puede cancelar.');
    if (reserva.cargo === null)
      throw new ConflictException(
        'No hay datos suficientes para calcular la cancelación.',
      );
    return { estado: reserva.estado, cargo: reserva.cargo };
  }

  @Post(':codigo/cancelar')
  @ReservaPropia()
  async cancelar(
    @Param('codigo', new CodigoReservaPipe()) codigo: string,
    @Body() body: { cargoAceptado: string },
  ) {
    if (
      !body ||
      typeof body.cargoAceptado !== 'string' ||
      !/^\d{1,12}(\.\d{1,2})?$/.test(body.cargoAceptado)
    )
      throw new BadRequestException('Confirma el cargo de cancelación.');
    const client = await this.db.pool.connect();
    try {
      await client.query('BEGIN');
      const resultado = await client.query<{
        estado: string;
        cargo: string | null;
        coincide: boolean;
      }>(
        `SELECT estado,
            CASE WHEN estado = 'Cancelada' THEN cargo_cancelacion
                 WHEN CURRENT_TIMESTAMP <= ((fecha_entrada + TIME '15:00') AT TIME ZONE 'America/Bogota') - INTERVAL '48 hours'
                   THEN 0::numeric
                 ELSE ROUND(total * 0.10, 2) END AS cargo,
            CASE WHEN estado = 'Cancelada' THEN cargo_cancelacion
                 WHEN CURRENT_TIMESTAMP <= ((fecha_entrada + TIME '15:00') AT TIME ZONE 'America/Bogota') - INTERVAL '48 hours'
                   THEN 0::numeric
                 ELSE ROUND(total * 0.10, 2) END = $2::numeric AS coincide
         FROM reservas WHERE codigo_corto = $1 FOR UPDATE`,
        [codigo, body.cargoAceptado],
      );
      if (!resultado.rowCount)
        throw new NotFoundException('Reserva no encontrada.');
      const reserva = resultado.rows[0];
      if (!['Pendiente', 'Confirmada', 'Cancelada'].includes(reserva.estado))
        throw new ConflictException('Esta reserva ya no se puede cancelar.');
      if (reserva.cargo === null)
        throw new ConflictException(
          'No hay datos suficientes para calcular la cancelación.',
        );
      if (reserva.estado !== 'Cancelada' && !reserva.coincide)
        throw new ConflictException(
          'El cargo cambió. Consulta de nuevo antes de cancelar.',
        );
      if (reserva.estado !== 'Cancelada') {
        await client.query(
          "UPDATE reservas SET estado = 'Cancelada', cancelada_en = CURRENT_TIMESTAMP, cargo_cancelacion = $2 WHERE codigo_corto = $1",
          [codigo, reserva.cargo],
        );
      }
      await client.query('COMMIT');
      return { estado: 'Cancelada', cargo: reserva.cargo };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
}
