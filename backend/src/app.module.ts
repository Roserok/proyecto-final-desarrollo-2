import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { InventarioController } from './inventario.controller';
import { DatabaseService } from './database.service';
import { CatalogoController } from './catalogo.controller';
import { HabitacionesDisponiblesController } from './habitaciones-disponibles.controller';
import { ReservasController } from './reservas.controller';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { AuthGuard } from './auth.guard';
import { HealthController } from './health.controller';
import { CalendarioController } from './calendario.controller';
import { DotacionController } from './dotacion.controller';
import { VersionController } from './version.controller';
import { RecepcionController } from './recepcion.controller';
import { PanelController } from './panel.controller';
import { MetricasController } from './metricas.controller';
import { MetricasService } from './metricas.service';
import { ObservabilidadMiddleware } from './observabilidad.middleware';

@Module({
  imports: [
    JwtModule.registerAsync({
      useFactory: () => {
        const secret = process.env.JWT_SECRET;
        if (!secret || secret.length < 32)
          throw new Error('Configura JWT_SECRET con al menos 32 caracteres.');
        return { secret, signOptions: { expiresIn: '8h' } };
      },
    }),
  ],
  controllers: [
    AppController,
    InventarioController,
    CatalogoController,
    HabitacionesDisponiblesController,
    ReservasController,
    AuthController,
    HealthController,
    CalendarioController,
    VersionController,
    RecepcionController,
    DotacionController,
    PanelController,
    MetricasController,
  ],
  providers: [
    AppService,
    DatabaseService,
    AuthService,
    AuthGuard,
    MetricasService,
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(ObservabilidadMiddleware).forRoutes('*');
  }
}
