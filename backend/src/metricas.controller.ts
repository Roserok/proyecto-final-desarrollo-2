import { Controller, Get, Header } from '@nestjs/common';
import { MetricasService } from './metricas.service';

@Controller()
export class MetricasController {
  constructor(private readonly metricas: MetricasService) {}

  @Get('metrics')
  @Header('Content-Type', 'text/plain; version=0.0.4; charset=utf-8')
  consultar() {
    return this.metricas.consultar();
  }
}
