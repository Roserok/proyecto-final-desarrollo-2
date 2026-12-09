import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { InventarioController } from './inventario.controller';
import { DatabaseService } from './database.service';
import { CatalogoController } from './catalogo.controller';
import { HabitacionesDisponiblesController } from './habitaciones-disponibles.controller';
import { ReservasController } from './reservas.controller';

@Module({
  imports: [],
  controllers: [
    AppController,
    InventarioController,
    CatalogoController,
    HabitacionesDisponiblesController,
    ReservasController,
  ],
  providers: [AppService, DatabaseService],
})
export class AppModule {}
