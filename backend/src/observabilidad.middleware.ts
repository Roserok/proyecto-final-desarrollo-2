import { Injectable, NestMiddleware } from '@nestjs/common';
import { NextFunction, Request, Response } from 'express';
import { MetricasService } from './metricas.service';

@Injectable()
export class ObservabilidadMiddleware implements NestMiddleware {
  constructor(private readonly metricas: MetricasService) {}

  use(req: Request, res: Response, next: NextFunction) {
    const inicio = process.hrtime.bigint();
    res.once('finish', () => {
      const duracionMs = Number(process.hrtime.bigint() - inicio) / 1_000_000;
      this.metricas.registrar(res.statusCode, duracionMs);
      const ruta = (req.route as { path?: unknown } | undefined)?.path;
      console.log(
        JSON.stringify({
          timestamp: new Date().toISOString(),
          evento: 'solicitud_http',
          metodo: req.method,
          ruta: typeof ruta === 'string' ? ruta : 'sin_ruta',
          estado: res.statusCode,
          duracion_ms: Number(duracionMs.toFixed(2)),
        }),
      );
    });
    next();
  }
}
