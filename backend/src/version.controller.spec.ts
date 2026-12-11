import { VersionController } from './version.controller';

describe('VersionController', () => {
  const originalVersion = process.env.APP_VERSION;
  const originalCommit = process.env.GIT_COMMIT;
  const controller = new VersionController();

  afterEach(() => {
    if (originalVersion === undefined) delete process.env.APP_VERSION;
    else process.env.APP_VERSION = originalVersion;
    if (originalCommit === undefined) delete process.env.GIT_COMMIT;
    else process.env.GIT_COMMIT = originalCommit;
  });

  it('devuelve la versión y el commit configurados', () => {
    process.env.APP_VERSION = 'v0.2.0';
    process.env.GIT_COMMIT = 'abc123';
    expect(controller.consultar()).toEqual({
      version: 'v0.2.0',
      commit: 'abc123',
    });
  });

  it('indica si no hay información configurada', () => {
    delete process.env.APP_VERSION;
    process.env.GIT_COMMIT = ' ';
    expect(controller.consultar()).toEqual({
      version: 'no disponible',
      commit: 'no disponible',
    });
  });
});
