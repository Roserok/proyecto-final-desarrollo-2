import { BadRequestException, Controller, Get, Query } from '@nestjs/common';
import { DatabaseService } from './database.service';

@Controller('habitaciones-disponibles')
export class HabitacionesDisponiblesController {
  constructor(private readonly db: DatabaseService) {}

  @Get()
  async listar(
    @Query('tipo') tipo: string,
    @Query('entrada') entrada: string,
    @Query('salida') salida: string,
    @Query('huespedes') huespedes: string,
  ) {
    const fechaValida = (valor: string) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
      const fecha = new Date(valor + 'T00:00:00Z');
      return (
        !Number.isNaN(fecha.getTime()) &&
        fecha.toISOString().slice(0, 10) === valor
      );
    };
    if (
      !tipo ||
      !/^[1-9]\d*$/.test(tipo) ||
      Number(tipo) > 2147483647 ||
      !huespedes ||
      !/^[1-9]\d*$/.test(huespedes) ||
      Number(huespedes) > 2147483647 ||
      !entrada ||
      !salida ||
      !fechaValida(entrada) ||
      !fechaValida(salida) ||
      entrada >= salida
    ) {
      throw new BadRequestException(
        'Selecciona un tipo, huéspedes y fechas válidas.',
      );
    }
    const result = await this.db.pool.query<Record<string, unknown>>(
      `SELECT h.id, h.numero, h.tipo_id, t.tarifa_noche,
              noches.total::integer AS noches,
              noches.diciembre::integer AS noches_temporada_alta,
              ROUND(t.tarifa_noche * noches.total, 2) AS subtotal,
              ROUND(t.tarifa_noche * noches.diciembre * 0.20, 2) AS recargo,
              ROUND(t.tarifa_noche * noches.total, 2)
                + ROUND(t.tarifa_noche * noches.diciembre * 0.20, 2) AS total
       FROM habitaciones h JOIN tipos_habitacion t ON t.id = h.tipo_id
       CROSS JOIN LATERAL (
         SELECT COUNT(*) AS total,
                COUNT(*) FILTER (WHERE EXTRACT(MONTH FROM noche) = 12) AS diciembre
         FROM generate_series($3::date::timestamp, ($4::date - 1)::timestamp, interval '1 day') AS noche
       ) noches
       WHERE t.id = $1 AND t.capacidad >= $2
         AND (h.estado = 'Disponible' OR (
           h.estado = 'Ocupada' AND EXISTS (
             SELECT 1 FROM reservas actual WHERE actual.habitacion_id = h.id
               AND actual.estado = 'En curso' AND actual.fecha_salida <= $3::date
           )
         ))
         AND NOT EXISTS (
           SELECT 1 FROM reservas r
           WHERE r.habitacion_id = h.id
             AND r.estado IN ('Pendiente', 'Confirmada', 'En curso')
             AND COALESCE(r.ocupacion_desde, r.fecha_entrada) < $4::date AND r.fecha_salida > $3::date
         )
       ORDER BY h.numero`,
      [tipo, huespedes, entrada, salida],
    );
    return result.rows;
  }
}
