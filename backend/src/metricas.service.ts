import { Injectable } from '@nestjs/common';

@Injectable()
export class MetricasService {
  private solicitudes = 0;
  private errores = 0;
  private duracionSegundos = 0;

  registrar(status: number, duracionMs: number) {
    this.solicitudes++;
    if (status >= 500) this.errores++;
    this.duracionSegundos += duracionMs / 1000;
  }

  consultar(): string {
    return [
      '# HELP hotel_http_solicitudes_total Solicitudes HTTP completadas.',
      '# TYPE hotel_http_solicitudes_total counter',
      `hotel_http_solicitudes_total ${this.solicitudes}`,
      '# HELP hotel_http_errores_total Respuestas HTTP con estado 5xx.',
      '# TYPE hotel_http_errores_total counter',
      `hotel_http_errores_total ${this.errores}`,
      '# HELP hotel_http_duracion_segundos_total Duracion total de solicitudes HTTP.',
      '# TYPE hotel_http_duracion_segundos_total counter',
      `hotel_http_duracion_segundos_total ${this.duracionSegundos.toFixed(6)}`,
      '# HELP hotel_proceso_activo_segundos Tiempo de actividad del proceso.',
      '# TYPE hotel_proceso_activo_segundos gauge',
      `hotel_proceso_activo_segundos ${process.uptime().toFixed(3)}`,
      '',
    ].join('\n');
  }
}
