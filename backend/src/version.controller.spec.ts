import { leerVersion, VersionController } from './version.controller';

describe('VersionController', () => {
  it('devuelve la información de una entrega', () => {
    expect(leerVersion('{"version":"v0.2.0","commit":"abc123"}')).toEqual({
      version: 'v0.2.0',
      commit: 'abc123',
    });
  });
  it('informa cuando los datos faltan o son inválidos', () => {
    for (const contenido of [
      undefined,
      '',
      '{',
      '{}',
      '{"version":"", "commit":"abc"}',
      '{"version":"v0.2.0", "commit":5}',
    ]) {
      expect(leerVersion(contenido)).toEqual({
        version: 'no disponible',
        commit: 'no disponible',
      });
    }
  });
  it('responde sin datos inventados cuando no existe información en ejecución local', () => {
    expect(new VersionController().consultar()).toEqual({
      version: 'no disponible',
      commit: 'no disponible',
    });
  });
});
