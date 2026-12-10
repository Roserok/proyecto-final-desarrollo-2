import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
} from 'node:crypto';
import { promisify } from 'node:util';
import { DatabaseService } from './database.service';

const scrypt = promisify(scryptCallback);
export type Rol = 'huesped' | 'recepcionista' | 'administrador';
export type Usuario = { id: number; email: string; rol: Rol };

export async function hashClave(clave: string): Promise<string> {
  const sal = randomBytes(16).toString('hex');
  const hash = (await scrypt(clave, sal, 64)) as Buffer;
  return `${sal}:${hash.toString('hex')}`;
}

async function verificarClave(
  clave: string,
  almacenada: string,
): Promise<boolean> {
  const [sal, hash] = almacenada.split(':');
  if (!sal || !/^[a-f0-9]{128}$/.test(hash ?? '')) return false;
  const calculado = (await scrypt(clave, sal, 64)) as Buffer;
  return timingSafeEqual(calculado, Buffer.from(hash, 'hex'));
}

@Injectable()
export class AuthService {
  constructor(
    private readonly db: DatabaseService,
    private readonly jwt: JwtService,
  ) {}

  private validar(
    email: unknown,
    clave: unknown,
  ): { email: string; clave: string } {
    if (
      typeof email !== 'string' ||
      email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
      typeof clave !== 'string' ||
      clave.length < 8 ||
      clave.length > 128
    ) {
      throw new BadRequestException(
        'Indica un correo válido y una contraseña de 8 a 128 caracteres.',
      );
    }
    return { email: email.trim().toLowerCase(), clave };
  }

  async registrar(email: unknown, clave: unknown): Promise<Usuario> {
    const datos = this.validar(email, clave);
    try {
      const resultado = await this.db.pool.query<Usuario>(
        "INSERT INTO usuarios (email, clave_hash, rol) VALUES ($1, $2, 'huesped') RETURNING id, email, rol",
        [datos.email, await hashClave(datos.clave)],
      );
      return resultado.rows[0];
    } catch (error) {
      if ((error as { code?: string }).code === '23505')
        throw new ConflictException('El correo ya está registrado.');
      throw error;
    }
  }

  async iniciar(email: unknown, clave: unknown) {
    const datos = this.validar(email, clave);
    const resultado = await this.db.pool.query<
      Usuario & { clave_hash: string; activo: boolean }
    >(
      'SELECT id, email, rol, clave_hash, activo FROM usuarios WHERE email = $1',
      [datos.email],
    );
    const usuario = resultado.rows[0];
    if (
      !usuario ||
      !usuario.activo ||
      !(await verificarClave(datos.clave, usuario.clave_hash))
    )
      throw new UnauthorizedException('Correo o contraseña incorrectos.');
    const perfil: Usuario = {
      id: usuario.id,
      email: usuario.email,
      rol: usuario.rol,
    };
    return {
      token: await this.jwt.signAsync({ sub: perfil.id }),
      usuario: perfil,
    };
  }
}
