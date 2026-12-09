import {
  ExecutionContext,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { AuthGuard } from './auth.guard';
import { DatabaseService } from './database.service';

describe('AuthGuard', () => {
  const verifyAsync = jest.fn();
  const query = jest.fn();
  const getAllAndOverride = jest.fn();
  const guard = new AuthGuard(
    { verifyAsync } as unknown as JwtService,
    { pool: { query } } as unknown as DatabaseService,
    { getAllAndOverride } as unknown as Reflector,
  );
  const req = {
    headers: { authorization: '' },
    params: { codigo: 'ABCDEFGHJKMN' },
    usuario: undefined as unknown,
  };
  const context = {
    switchToHttp: () => ({ getRequest: () => req }),
    getHandler: () => null,
    getClass: () => null,
  } as unknown as ExecutionContext;

  beforeEach(() => {
    jest.resetAllMocks();
    req.headers.authorization = 'Bearer valido';
    verifyAsync.mockResolvedValue({ sub: 1 });
    query.mockResolvedValue({
      rowCount: 1,
      rows: [{ id: 1, email: 'a@b.co', rol: 'huesped' }],
    });
    getAllAndOverride.mockReturnValue(undefined);
  });

  it('rechaza tokens ausentes, inválidos y usuarios inexistentes', async () => {
    req.headers.authorization = '';
    await expect(guard.canActivate(context)).rejects.toThrow(
      UnauthorizedException,
    );
    req.headers.authorization = 'Bearer invalido';
    verifyAsync.mockRejectedValueOnce(new Error());
    await expect(guard.canActivate(context)).rejects.toThrow(
      UnauthorizedException,
    );
    verifyAsync.mockResolvedValueOnce({ sub: 'no-numero' });
    await expect(guard.canActivate(context)).rejects.toThrow(
      UnauthorizedException,
    );
    query.mockResolvedValueOnce({ rowCount: 0, rows: [] });
    await expect(guard.canActivate(context)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('comprueba los roles y la propiedad de la reserva', async () => {
    getAllAndOverride.mockReturnValueOnce(['administrador']);
    await expect(guard.canActivate(context)).rejects.toThrow(
      ForbiddenException,
    );
    getAllAndOverride.mockReturnValueOnce(undefined).mockReturnValueOnce(true);
    query
      .mockResolvedValueOnce({
        rowCount: 1,
        rows: [{ id: 1, email: 'a@b.co', rol: 'huesped' }],
      })
      .mockResolvedValueOnce({ rowCount: 0 });
    await expect(guard.canActivate(context)).rejects.toThrow(
      ForbiddenException,
    );
    getAllAndOverride.mockReturnValueOnce(undefined).mockReturnValueOnce(true);
    query
      .mockResolvedValueOnce({
        rowCount: 1,
        rows: [{ id: 1, email: 'a@b.co', rol: 'huesped' }],
      })
      .mockResolvedValueOnce({ rowCount: 1 });
    await expect(guard.canActivate(context)).resolves.toBe(true);
    getAllAndOverride
      .mockReturnValueOnce(['huesped'])
      .mockReturnValueOnce(false);
    await expect(guard.canActivate(context)).resolves.toBe(true);
  });
});
