import { Body, Controller, Post } from '@nestjs/common';
import { AuthService } from './auth.service';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('registro')
  registrar(@Body() datos: { email?: unknown; clave?: unknown }) {
    return this.auth.registrar(datos?.email, datos?.clave);
  }

  @Post('login')
  iniciar(@Body() datos: { email?: unknown; clave?: unknown }) {
    return this.auth.iniciar(datos?.email, datos?.clave);
  }
}
