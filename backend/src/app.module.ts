import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { InventarioController } from './inventario.controller';
import { DatabaseService } from './database.service';

@Module({
  imports: [],
  controllers: [AppController, InventarioController],
  providers: [AppService, DatabaseService],
})
export class AppModule {}
