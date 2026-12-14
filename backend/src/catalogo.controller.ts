import { BadRequestException, Controller, Get, Query } from '@nestjs/common';
import { DatabaseService } from './database.service';

@Controller('catalogo')
export class CatalogoController {
  constructor(private readonly db: DatabaseService) {}

  @Get()
  async listar(
    @Query('entrada') entrada?: string,
    @Query('salida') salida?: string,
    @Query('huespedes') huespedes?: string,
    @Query('tipo') tipo?: string,
    @Query('precioMaximo') precioMaximo?: string,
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
      Boolean(entrada) !== Boolean(salida) ||
      (entrada &&
        salida &&
        (!fechaValida(entrada) || !fechaValida(salida) || entrada >= salida))
    )
      throw new BadRequestException(
        'Selecciona fechas válidas, con salida posterior a la entrada',
      );
    if (
      huespedes &&
      (!/^[1-9]\d*$/.test(huespedes) || Number(huespedes) > 2147483647)
    )
      throw new BadRequestException(
        'La cantidad de huéspedes debe ser un entero positivo',
      );
    if (tipo && (!/^[1-9]\d*$/.test(tipo) || Number(tipo) > 2147483647))
      throw new BadRequestException('El tipo de habitación no es válido');
    if (
      precioMaximo &&
      (!/^\d+(\.\d{1,2})?$/.test(precioMaximo) ||
        Number(precioMaximo) >= 10000000000)
    )
      throw new BadRequestException('El precio máximo no es válido');

    const result = await this.db.pool.query<Record<string, unknown>>(
      `SELECT t.id, t.nombre, t.capacidad, t.tarifa_noche, t.amenidades, t.imagenes,
              COUNT(h.id)::integer AS habitaciones_disponibles
       FROM tipos_habitacion t
       JOIN habitaciones h ON h.tipo_id = t.id
       WHERE (
         h.estado = 'Disponible'
         OR (
           h.estado = 'Ocupada'
           AND $4::date IS NOT NULL
           AND EXISTS (
             SELECT 1 FROM reservas actual
             WHERE actual.habitacion_id = h.id
               AND actual.estado = 'En curso'
               AND actual.fecha_salida <= $4::date
           )
         )
       )
         AND ($1::integer IS NULL OR t.capacidad >= $1)
         AND ($2::integer IS NULL OR t.id = $2)
         AND ($3::numeric IS NULL OR t.tarifa_noche <= $3)
         AND ($4::date IS NULL OR NOT EXISTS (
           SELECT 1 FROM reservas r
           WHERE r.habitacion_id = h.id
             AND r.estado IN ('Pendiente', 'Confirmada', 'En curso')
             AND COALESCE(r.ocupacion_desde, r.fecha_entrada) < $5::date AND r.fecha_salida > $4::date
         ))
       GROUP BY t.id ORDER BY t.tarifa_noche, t.id`,
      [
        huespedes || null,
        tipo || null,
        precioMaximo || null,
        entrada || null,
        salida || null,
      ],
    );
    return result.rows;
  }
}
