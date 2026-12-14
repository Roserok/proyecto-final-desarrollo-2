import {
  BadRequestException,
  Controller,
  Get,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard, Roles } from './auth.guard';
import { DatabaseService } from './database.service';

@Controller('calendario')
@UseGuards(AuthGuard)
@Roles('recepcionista', 'administrador')
export class CalendarioController {
  constructor(private readonly db: DatabaseService) {}

  @Get()
  async consultar(@Query('mes') mes: string) {
    if (
      typeof mes !== 'string' ||
      !/^(19\d{2}|[2-9]\d{3})-(0[1-9]|1[0-2])$/.test(mes)
    ) {
      throw new BadRequestException('Indica un mes válido en formato AAAA-MM.');
    }
    const result = await this.db.pool.query(
      `WITH movimientos AS (
        SELECT c.reserva_id, c.origen_id AS habitacion_id,
          COALESCE(LAG(c.fecha_cambio) OVER (PARTITION BY c.reserva_id ORDER BY c.id), r.fecha_entrada) AS fecha_entrada,
          c.fecha_cambio AS fecha_salida, r.id, r.estado
        FROM cambios_habitacion c JOIN reservas r ON r.id=c.reserva_id
      ), tramos AS (
        SELECT habitacion_id, fecha_entrada, fecha_salida, id, estado FROM movimientos
        UNION ALL
        SELECT r.habitacion_id, COALESCE(ultimo.fecha_cambio, r.fecha_entrada), r.fecha_salida, r.id, r.estado
        FROM reservas r LEFT JOIN LATERAL (
          SELECT c.fecha_cambio FROM cambios_habitacion c WHERE c.reserva_id=r.id ORDER BY c.id DESC LIMIT 1
        ) ultimo ON true
      )
      SELECT h.id, h.numero, h.estado AS estado_operativo, t.nombre AS tipo,
        COALESCE(json_agg(json_build_object(
          'id', r.id,
          'entrada', to_char(r.fecha_entrada, 'YYYY-MM-DD'),
          'salida', to_char(r.fecha_salida, 'YYYY-MM-DD'),
          'estado', r.estado
        ) ORDER BY r.fecha_entrada, r.id) FILTER (WHERE r.id IS NOT NULL), '[]'::json) AS reservas
       FROM habitaciones h
       JOIN tipos_habitacion t ON t.id = h.tipo_id
       LEFT JOIN tramos r ON r.habitacion_id = h.id
         AND r.estado IN ('Pendiente', 'Confirmada', 'En curso', 'Finalizada')
         AND r.fecha_entrada < r.fecha_salida
         AND r.fecha_entrada < ($1::date + INTERVAL '1 month')::date
         AND r.fecha_salida > $1::date
       GROUP BY h.id, h.numero, h.estado, t.nombre
       ORDER BY h.numero, h.id`,
      [mes + '-01'],
    );
    return { mes, habitaciones: result.rows };
  }
}
