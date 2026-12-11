import { Controller, Get } from '@nestjs/common';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export function leerVersion(contenido: string | undefined) {
  try {
    const info: unknown = JSON.parse(contenido ?? '');
    if (
      info &&
      typeof info === 'object' &&
      'version' in info &&
      typeof info.version === 'string' &&
      info.version.trim() &&
      'commit' in info &&
      typeof info.commit === 'string' &&
      info.commit.trim()
    )
      return { version: info.version, commit: info.commit };
  } catch {
    /* La información puede no existir al ejecutar fuera de Docker. */
  }
  return { version: 'no disponible', commit: 'no disponible' };
}

@Controller()
export class VersionController {
  @Get('version')
  consultar() {
    let contenido: string | undefined;
    try {
      contenido = readFileSync(join(process.cwd(), 'build-info.json'), 'utf8');
    } catch {
      /* La ejecución local sin imagen no incluye este archivo. */
    }
    return leerVersion(contenido);
  }
}
