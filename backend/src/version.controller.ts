import { Controller, Get } from '@nestjs/common';

@Controller()
export class VersionController {
  @Get('version')
  consultar() {
    return {
      version: process.env.APP_VERSION?.trim() || 'no disponible',
      commit: process.env.GIT_COMMIT?.trim() || 'no disponible',
    };
  }
}
