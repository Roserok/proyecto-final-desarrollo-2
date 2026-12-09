import { BadRequestException } from '@nestjs/common';
import { CodigoReservaPipe } from './codigo-reserva.pipe';

describe('CodigoReservaPipe', () => {
  const pipe = new CodigoReservaPipe();

  it('acepta códigos cortos en minúsculas y con guiones', () => {
    expect(pipe.transform('abcd-efgh-jkmn')).toBe('ABCDEFGHJKMN');
    expect(pipe.transform('abcdefghjkmn')).toBe('ABCDEFGHJKMN');
  });

  it('rechaza códigos incompletos o con caracteres ambiguos', () => {
    expect(() => pipe.transform('ABC')).toThrow(BadRequestException);
    expect(() => pipe.transform('ABCDEFGHIJKL')).toThrow(BadRequestException);
    expect(() =>
      pipe.transform('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'),
    ).toThrow(BadRequestException);
  });
});
