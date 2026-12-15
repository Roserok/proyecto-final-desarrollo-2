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
        cancelaciones: string;
        total: string;
        sin_total: number;
        sin_fecha_salida: number;
      };
      ocupacion_incompleta: number;
    }>(
      `WITH limites AS (SELECT $1::date AS inicio, ($1::date + interval '1 month')::date AS fin),
      movimientos AS (
        SELECT c.origen_id AS habitacion_id,
          COALESCE(LAG(c.creado_en) OVER (PARTITION BY c.reserva_id ORDER BY c.creado_en, c.id), r.inicio_estancia) AS entrada,
          c.creado_en AS salida
        FROM cambios_habitacion c JOIN reservas r ON r.id = c.reserva_id
        WHERE r.inicio_estancia IS NOT NULL AND (r.estado = 'En curso' OR (r.estado = 'Finalizada' AND r.fin_estancia IS NOT NULL))
      ), tramos AS (
        SELECT habitacion_id, entrada, salida FROM movimientos
        UNION ALL
        SELECT r.habitacion_id, COALESCE(ultimo.creado_en, r.inicio_estancia), COALESCE(r.fin_estancia, CURRENT_TIMESTAMP)
        FROM reservas r LEFT JOIN LATERAL (
          SELECT c.creado_en FROM cambios_habitacion c WHERE c.reserva_id = r.id ORDER BY c.creado_en DESC, c.id DESC LIMIT 1
        ) ultimo ON true
        WHERE r.inicio_estancia IS NOT NULL AND (r.estado = 'En curso' OR (r.estado = 'Finalizada' AND r.fin_estancia IS NOT NULL))
      ), dias AS (
        SELECT dia::date AS dia FROM limites,
          generate_series(inicio, fin - 1, interval '1 day') AS dia
      ), ocupacion AS (
        SELECT d.dia, (SELECT count(*)::int FROM habitaciones) AS total,
          CASE WHEN d.dia > (CURRENT_TIMESTAMP AT TIME ZONE 'America/Bogota')::date THEN NULL
            ELSE count(DISTINCT t.habitacion_id)::int END AS ocupadas
        FROM dias d LEFT JOIN tramos t ON t.entrada < ((d.dia + 1)::timestamp AT TIME ZONE 'America/Bogota')
          AND t.salida > (d.dia::timestamp AT TIME ZONE 'America/Bogota') AND t.entrada < t.salida
        GROUP BY d.dia
      ), estados AS (
        SELECT e.estado, count(r.id)::int AS cantidad
        FROM unnest(ARRAY['Pendiente', 'Confirmada', 'En curso', 'Finalizada', 'Cancelada']) WITH ORDINALITY AS e(estado, orden)
        CROSS JOIN limites l LEFT JOIN reservas r ON r.estado=e.estado AND r.fecha_entrada >= l.inicio AND r.fecha_entrada < l.fin
        GROUP BY e.estado, e.orden ORDER BY e.orden
      ), finalizadas AS (
        SELECT r.id, r.total FROM reservas r CROSS JOIN limites l
        WHERE r.estado='Finalizada' AND (r.fin_estancia AT TIME ZONE 'America/Bogota')::date >= l.inicio
          AND (r.fin_estancia AT TIME ZONE 'America/Bogota')::date < l.fin
      ), cuentas AS (
        SELECT COALESCE((SELECT sum(total) FROM finalizadas), 0) AS hospedaje,
          COALESCE((SELECT sum(c.cantidad * c.precio_unitario) FROM consumos_minibar c JOIN finalizadas f ON f.id=c.reserva_id), 0) AS consumos,
          COALESCE((SELECT sum(r.cargo_cancelacion) FROM reservas r CROSS JOIN limites l WHERE r.estado='Cancelada'
            AND (r.cancelada_en AT TIME ZONE 'America/Bogota')::date >= l.inicio
            AND (r.cancelada_en AT TIME ZONE 'America/Bogota')::date < l.fin), 0) AS cancelaciones,
          (SELECT count(*)::int FROM finalizadas WHERE total IS NULL) AS sin_total,
          (SELECT count(*)::int FROM reservas r CROSS JOIN limites l WHERE r.estado='Finalizada' AND r.fin_estancia IS NULL
            AND r.fecha_salida >= l.inicio AND r.fecha_salida < l.fin) AS sin_fecha_salida
      )
      SELECT
        (SELECT json_agg(json_build_object('fecha', to_char(dia, 'YYYY-MM-DD'), 'ocupadas', ocupadas, 'total', total) ORDER BY dia) FROM ocupacion) AS ocupacion,
        (SELECT json_agg(json_build_object('estado', estado, 'cantidad', cantidad)) FROM estados) AS estados,
        (SELECT json_build_object('hospedaje', hospedaje::text, 'consumos', consumos::text,
          'cancelaciones', cancelaciones::text, 'total', (hospedaje + consumos + cancelaciones)::text,
          'sin_total', sin_total, 'sin_fecha_salida', sin_fecha_salida) FROM cuentas) AS cuentas,
        (SELECT count(*)::int FROM reservas r CROSS JOIN limites l
          WHERE r.estado IN ('En curso', 'Finalizada') AND (r.inicio_estancia IS NULL OR (r.estado='Finalizada' AND r.fin_estancia IS NULL))
          AND r.fecha_entrada < l.fin AND r.fecha_salida >= l.inicio) AS ocupacion_incompleta`,
      [mes + '-01'],
    );
    return { mes, ...resultado.rows[0] };
  }
}
