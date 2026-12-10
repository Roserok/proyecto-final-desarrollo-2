import {
  BadRequestException,
  ConflictException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { AuthService, hashClave } from './auth.service';
import { DatabaseService } from './database.service';

describe('AuthService', () => {
  const query = jest.fn();
  const signAsync = jest.fn().mockResolvedValue('token');
  const service = new AuthService(
    { pool: { query } } as unknown as DatabaseService,
    { signAsync } as unknown as JwtService,
  );

  beforeEach(() => {
    query.mockReset();
    signAsync.mockClear();
  });

  it('valida correo y contraseña antes de guardar o iniciar sesión', async () => {
    for (const [correo, clave] of [
      [null, '12345678'],
      ['x'.repeat(255), '12345678'],
      ['sin-arroba', '12345678'],
      ['a@b.co', null],
      ['a@b.co', 'corta'],
      ['a@b.co', 'x'.repeat(129)],
    ]) {
      await expect(service.registrar(correo, clave)).rejects.toThrow(
        BadRequestException,
      );
    }
    expect(query).not.toHaveBeenCalled();
  });

  it('registra como huésped con correo normalizado y contraseña protegida', async () => {
    query.mockResolvedValueOnce({
      rows: [{ id: 1, email: 'a@b.co', rol: 'huesped' }],
    });
    await expect(service.registrar(' A@B.CO ', '12345678')).resolves.toEqual({
      id: 1,
      email: 'a@b.co',
      rol: 'huesped',
    });
    const llamadas = query.mock.calls as unknown as [string, string[]][];
    const valores = llamadas[0][1];
    expect(valores[0]).toBe('a@b.co');
    expect(valores[1]).not.toContain('12345678');
  });

  it('informa correo duplicado y propaga fallos inesperados', async () => {
    query.mockRejectedValueOnce({ code: '23505' });
    await expect(service.registrar('a@b.co', '12345678')).rejects.toThrow(
      ConflictException,
    );
    query.mockRejectedValueOnce(new Error('base de datos'));
    await expect(service.registrar('a@b.co', '12345678')).rejects.toThrow(
      'base de datos',
    );
  });

  it('valida las credenciales y devuelve un token sin contraseña', async () => {
    const clave_hash = await hashClave('12345678');
    const usuario = {
      id: 1,
      email: 'a@b.co',
      rol: 'huesped',
      clave_hash,
      activo: true,
    };
    query.mockResolvedValueOnce({ rows: [usuario] });
    await expect(service.iniciar('A@B.CO', '12345678')).resolves.toEqual({
      token: 'token',
      usuario: { id: 1, email: 'a@b.co', rol: 'huesped' },
    });
    expect(signAsync).toHaveBeenCalledWith({ sub: 1 });
    for (const filas of [
      [],
      [{ ...usuario, activo: false }],
      [{ ...usuario, clave_hash: 'incorrecto' }],
      [usuario],
    ]) {
      query.mockResolvedValueOnce({ rows: filas });
      await expect(service.iniciar('a@b.co', 'incorrecta')).rejects.toThrow(
        UnauthorizedException,
      );
    }
  });
});
