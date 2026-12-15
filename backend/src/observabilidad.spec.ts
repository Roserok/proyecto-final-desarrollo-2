import { NextFunction, Request, Response } from 'express';
import { MetricasService } from './metricas.service';
import { MetricasController } from './metricas.controller';
import { ObservabilidadMiddleware } from './observabilidad.middleware';

describe('Observabilidad', () => {
  it('acumula solicitudes, errores y duración en formato de métricas', () => {
    const metricas = new MetricasService();
    metricas.registrar(200, 125);
    metricas.registrar(503, 75);
    const texto = new MetricasController(metricas).consultar();
    expect(texto).toContain('hotel_http_solicitudes_total 2\n');
    expect(texto).toContain('hotel_http_errores_total 1\n');
    expect(texto).toContain('hotel_http_duracion_segundos_total 0.200000\n');
    expect(texto).toContain('hotel_proceso_activo_segundos ');
  });

  it('registra el resultado sin incluir datos personales, consultas ni credenciales', () => {
    const metricas = new MetricasService();
    const middleware = new ObservabilidadMiddleware(metricas);
    const log = jest.spyOn(console, 'log').mockImplementation();
    let alTerminar: () => void = () => undefined;
    const req = {
      method: 'GET',
      route: { path: '/reservas/:codigo' },
      originalUrl: '/reservas/SECRET?token=SECRET',
      headers: { authorization: 'SECRET' },
    } as unknown as Request;
    const res = {
      statusCode: 200,
      once: (_evento: string, callback: () => void) => {
        alTerminar = callback;
      },
    } as unknown as Response;
    const next = jest.fn() as NextFunction;
    try {
      middleware.use(req, res, next);
      expect(next).toHaveBeenCalledTimes(1);
      alTerminar();
      const mensaje = log.mock.calls[0][0] as string;
      expect(mensaje).not.toContain('SECRET');
      expect(JSON.parse(mensaje)).toMatchObject({
        evento: 'solicitud_http',
        metodo: 'GET',
        ruta: '/reservas/:codigo',
        estado: 200,
      });
      expect(metricas.consultar()).toContain(
        'hotel_http_solicitudes_total 1\n',
      );
    } finally {
      log.mockRestore();
    }
  });
});
