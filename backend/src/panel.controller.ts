import {
  BadRequestException,
  Controller,
  Get,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard, Roles } from './auth.guard';
import { DatabaseService } from './database.service';

@Controller('panel')
@UseGuards(AuthGuard)
@Roles('administrador')
export class PanelController {
  constructor(private readonly db: DatabaseService) {}

  @Get()
  async consultar(@Query('mes') mes: string) {
    if (
      typeof mes !== 'string' ||
      !/^(19\d{2}|[2-9]\d{3})-(0[1-9]|1[0-2])$/.test(mes)
    )
      throw new BadRequestException('Indica un mes válido en formato AAAA-MM.');

    const resultado = await this.db.pool.query<{
      ocupacion: unknown[];
      estados: unknown[];
      cuentas: {
        hospedaje: string;
        consumos: string;
        total: string;
        sin_total: number;
      };
    }>(
      `WITH limites AS (SELECT $1::date AS inicio, ($1::date + interval '1 month')::date AS fin),
      movimientos AS (
        SELECT c.origen_id AS habitacion_id, r.id, r.estado,
          COALESCE(LAG(c.fecha_cambio) OVER (PARTITION BY c.reserva_id ORDER BY c.id), r.fecha_entrada) AS entrada,
          c.fecha_cambio AS salida
        FROM cambios_habitacion c JOIN reservas r ON r.id = c.reserva_id
      ), tramos AS (
        SELECT habitacion_id, id, estado, entrada, salida FROM movimientos
        UNION ALL
        SELECT r.habitacion_id, r.id, r.estado, COALESCE(ultimo.fecha_cambio, r.fecha_entrada), r.fecha_salida
        FROM reservas r LEFT JOIN LATERAL (
          SELECT c.fecha_cambio FROM cambios_habitacion c WHERE c.reserva_id = r.id ORDER BY c.id DESC LIMIT 1
        ) ultimo ON true
      ), dias AS (
        SELECT dia::date AS dia FROM limites,
          generate_series(inicio, fin - 1, interval '1 day') AS dia
      ), ocupacion AS (
        SELECT d.dia, (SELECT count(*)::int FROM habitaciones) AS total,
          count(DISTINCT t.habitacion_id)::int AS reservadas
        FROM dias d LEFT JOIN tramos t ON t.entrada <= d.dia AND t.salida > d.dia
          AND t.estado IN ('Pendiente', 'Confirmada', 'En curso', 'Finalizada')
        GROUP BY d.dia
      ), estados AS (
        SELECT e.estado, count(r.id)::int AS cantidad
        FROM unnest(ARRAY['Pendiente', 'Confirmada', 'En curso', 'Finalizada', 'Cancelada']) WITH ORDINALITY AS e(estado, orden)
        CROSS JOIN limites l LEFT JOIN reservas r ON r.estado=e.estado AND r.fecha_entrada >= l.inicio AND r.fecha_entrada < l.fin
        GROUP BY e.estado, e.orden ORDER BY e.orden
      ), finalizadas AS (
        SELECT r.id, r.total FROM reservas r CROSS JOIN limites l
        WHERE r.estado='Finalizada' AND r.fecha_salida >= l.inicio AND r.fecha_salida < l.fin
      ), cuentas AS (
        SELECT COALESCE((SELECT sum(total) FROM finalizadas), 0) AS hospedaje,
          COALESCE((SELECT sum(c.cantidad * c.precio_unitario) FROM consumos_minibar c JOIN finalizadas f ON f.id=c.reserva_id), 0) AS consumos,
          (SELECT count(*)::int FROM finalizadas WHERE total IS NULL) AS sin_total
      )
      SELECT
        (SELECT json_agg(json_build_object('fecha', to_char(dia, 'YYYY-MM-DD'), 'reservadas', reservadas, 'total', total) ORDER BY dia) FROM ocupacion) AS ocupacion,
        (SELECT json_agg(json_build_object('estado', estado, 'cantidad', cantidad)) FROM estados) AS estados,
        (SELECT json_build_object('hospedaje', hospedaje::text, 'consumos', consumos::text,
          'total', (hospedaje + consumos)::text, 'sin_total', sin_total) FROM cuentas) AS cuentas`,
      [mes + '-01'],
    );
    return { mes, ...resultado.rows[0] };
  }
}
