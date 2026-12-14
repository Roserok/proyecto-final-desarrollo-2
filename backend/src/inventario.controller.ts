import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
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

type Tipo = {
  nombre: string;
  capacidad: number;
  tarifa_noche: number;
  amenidades: string[];
  imagenes: string[];
};
type Habitacion = { numero: string; tipo_id: number; estado: string };

@Controller('inventario')
@UseGuards(AuthGuard)
@Roles('administrador', 'recepcionista')
export class InventarioController {
  constructor(private readonly db: DatabaseService) {}

  private texto(this: void, valor: unknown): valor is string {
    return typeof valor === 'string' && valor.trim().length > 0;
  }

  private validarTipo(tipo: Tipo) {
    if (
      !tipo ||
      !this.texto(tipo.nombre) ||
      !Number.isInteger(tipo.capacidad) ||
      tipo.capacidad < 1 ||
      typeof tipo.tarifa_noche !== 'number' ||
      !Number.isFinite(tipo.tarifa_noche) ||
      tipo.tarifa_noche < 0 ||
      tipo.tarifa_noche >= 10000000000 ||
      !Array.isArray(tipo.amenidades) ||
      !tipo.amenidades.every(this.texto) ||
      !Array.isArray(tipo.imagenes) ||
      !tipo.imagenes.every(this.texto)
    ) {
      throw new BadRequestException('Datos del tipo de habitación inválidos');
    }
  }

  private validarHabitacion(habitacion: Habitacion) {
    if (
      !habitacion ||
      !this.texto(habitacion.numero) ||
      !Number.isInteger(habitacion.tipo_id) ||
      habitacion.tipo_id < 1 ||
      !['Disponible', 'Ocupada', 'En limpieza', 'En mantenimiento'].includes(
        habitacion.estado,
      )
    ) {
      throw new BadRequestException('Datos de la habitación inválidos');
    }
  }

  private async ejecutar(sql: string, valores: unknown[]) {
    try {
      return await this.db.pool.query<Record<string, unknown>>(sql, valores);
    } catch (error: unknown) {
      const code = (error as { code?: string }).code;
      if (code === '23505')
        throw new ConflictException(
          'Ya existe un registro con ese nombre o número',
        );
      if (code === '23503')
        throw new ConflictException(
          'El tipo no existe o tiene habitaciones asociadas',
        );
      if (code === '22003' || code === '23514')
        throw new BadRequestException('Datos fuera de los valores permitidos');
      throw error;
    }
  }

  @Get('tipos')
  async tipos() {
    return (
      await this.db.pool.query<Record<string, unknown>>(
        'SELECT * FROM tipos_habitacion ORDER BY id',
      )
    ).rows;
  }

  @Post('tipos')
  async crearTipo(@Body() tipo: Tipo) {
    this.validarTipo(tipo);
    return (
      await this.ejecutar(
        'INSERT INTO tipos_habitacion (nombre, capacidad, tarifa_noche, amenidades, imagenes) VALUES ($1,$2,$3,$4,$5) RETURNING *',
        [
          tipo.nombre.trim(),
          tipo.capacidad,
          tipo.tarifa_noche,
          tipo.amenidades,
          tipo.imagenes,
        ],
      )
    ).rows[0];
  }

  @Put('tipos/:id')
  async editarTipo(@Param('id', ParseIntPipe) id: number, @Body() tipo: Tipo) {
    this.validarTipo(tipo);
    const result = await this.ejecutar(
      'UPDATE tipos_habitacion SET nombre=$1, capacidad=$2, tarifa_noche=$3, amenidades=$4, imagenes=$5 WHERE id=$6 RETURNING *',
      [
        tipo.nombre.trim(),
        tipo.capacidad,
        tipo.tarifa_noche,
        tipo.amenidades,
        tipo.imagenes,
        id,
      ],
    );
    if (!result.rowCount) throw new NotFoundException('Tipo no encontrado');
    return result.rows[0];
  }

  @Delete('tipos/:id')
  async eliminarTipo(@Param('id', ParseIntPipe) id: number) {
    const result = await this.ejecutar(
      'DELETE FROM tipos_habitacion WHERE id=$1 RETURNING id',
      [id],
    );
    if (!result.rowCount) throw new NotFoundException('Tipo no encontrado');
    return result.rows[0];
  }

  @Get('habitaciones')
  async habitaciones() {
    return (
      await this.db.pool.query<Record<string, unknown>>(
        'SELECT h.*, t.nombre AS tipo_nombre FROM habitaciones h JOIN tipos_habitacion t ON t.id=h.tipo_id ORDER BY h.numero',
      )
    ).rows;
  }

  @Get('reservas-por-habitacion')
  @Roles('administrador', 'recepcionista')
  async reservasPorHabitacion() {
    return (
      await this.db.pool.query<Record<string, unknown>>(
        `SELECT h.id, h.numero,
          COALESCE(json_agg(json_build_object(
            'codigo', r.codigo_corto,
            'nombre', r.nombre_huesped,
            'estado', r.estado,
            'entrada', to_char(r.fecha_entrada, 'YYYY-MM-DD'),
            'salida', to_char(r.fecha_salida, 'YYYY-MM-DD')
          ) ORDER BY r.fecha_entrada, r.id) FILTER (WHERE r.id IS NOT NULL), '[]'::json) AS reservas
         FROM habitaciones h
         LEFT JOIN reservas r ON r.habitacion_id = h.id
           AND r.estado IN ('Pendiente', 'Confirmada', 'En curso')
         GROUP BY h.id ORDER BY h.numero`,
      )
    ).rows;
  }

  @Post('habitaciones')
  async crearHabitacion(@Body() habitacion: Habitacion) {
    this.validarHabitacion(habitacion);
    return (
      await this.ejecutar(
        'INSERT INTO habitaciones (numero, tipo_id, estado) VALUES ($1,$2,$3) RETURNING *',
        [habitacion.numero.trim(), habitacion.tipo_id, habitacion.estado],
      )
    ).rows[0];
  }

  @Put('habitaciones/:id')
  async editarHabitacion(
    @Param('id', ParseIntPipe) id: number,
    @Body() habitacion: Habitacion,
  ) {
    this.validarHabitacion(habitacion);
    const result = await this.ejecutar(
      'UPDATE habitaciones SET numero=$1, tipo_id=$2, estado=$3 WHERE id=$4 RETURNING *',
      [habitacion.numero.trim(), habitacion.tipo_id, habitacion.estado, id],
    );
    if (!result.rowCount)
      throw new NotFoundException('Habitación no encontrada');
    return result.rows[0];
  }

  @Delete('habitaciones/:id')
  async eliminarHabitacion(@Param('id', ParseIntPipe) id: number) {
    const result = await this.ejecutar(
      'DELETE FROM habitaciones WHERE id=$1 RETURNING id',
      [id],
    );
    if (!result.rowCount)
      throw new NotFoundException('Habitación no encontrada');
    return result.rows[0];
  }
}
