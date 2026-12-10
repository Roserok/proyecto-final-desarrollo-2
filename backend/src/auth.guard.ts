import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';
import { DatabaseService } from './database.service';
import { Rol, Usuario } from './auth.service';
import { CodigoReservaPipe } from './codigo-reserva.pipe';

export const Roles = (...roles: Rol[]) => SetMetadata('roles', roles);
export const ReservaPropia = () => SetMetadata('reservaPropia', true);
export type SolicitudAutenticada = Request & { usuario: Usuario };

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly db: DatabaseService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<SolicitudAutenticada>();
    const match = /^Bearer (\S+)$/.exec(req.headers.authorization ?? '');
    if (!match)
      throw new UnauthorizedException('Inicia sesión para continuar.');
    let payload: { sub?: unknown };
    try {
      payload = await this.jwt.verifyAsync<{ sub?: unknown }>(match[1]);
    } catch {
      throw new UnauthorizedException('La sesión no es válida o ha vencido.');
    }
    if (!Number.isSafeInteger(payload.sub))
      throw new UnauthorizedException('La sesión no es válida.');
    const resultado = await this.db.pool.query<Usuario>(
      'SELECT id, email, rol FROM usuarios WHERE id = $1 AND activo = true',
      [payload.sub],
    );
    if (!resultado.rowCount)
      throw new UnauthorizedException('La sesión no es válida.');
    req.usuario = resultado.rows[0];
    const roles = this.reflector.getAllAndOverride<Rol[]>('roles', [
      context.getHandler(),
      context.getClass(),
    ]);
    if (roles && !roles.includes(req.usuario.rol))
      throw new ForbiddenException('No tienes permiso para esta operación.');
    const propia = this.reflector.getAllAndOverride<boolean>('reservaPropia', [
      context.getHandler(),
      context.getClass(),
    ]);
    if (propia && req.usuario.rol === 'huesped') {
      const codigo = new CodigoReservaPipe().transform(
        String(req.params.codigo),
      );
      const reserva = await this.db.pool.query(
        'SELECT 1 FROM reservas WHERE codigo_corto = $1 AND usuario_id = $2',
        [codigo, req.usuario.id],
      );
      if (!reserva.rowCount)
        throw new ForbiddenException('No tienes permiso para esta reserva.');
    }
    return true;
  }
}
