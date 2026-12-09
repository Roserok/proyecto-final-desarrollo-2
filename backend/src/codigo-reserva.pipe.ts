import { BadRequestException, PipeTransform } from '@nestjs/common';

export class CodigoReservaPipe implements PipeTransform<string, string> {
  transform(valor: string): string {
    const codigo = valor.trim().toUpperCase();
    if (/^[A-HJ-NP-Z2-9]{12}$/.test(codigo)) return codigo;
    if (/^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/.test(codigo))
      return codigo.replaceAll('-', '');
    throw new BadRequestException('El código de reserva no es válido.');
  }
}
