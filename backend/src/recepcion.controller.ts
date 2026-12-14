import {
  ConflictException,
  Controller,
  Get,
  Param,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import PDFDocument from 'pdfkit';
import { AuthGuard, Roles } from './auth.guard';
import { CodigoReservaPipe } from './codigo-reserva.pipe';
import { DatabaseService } from './database.service';
import { DotacionController } from './dotacion.controller';

type Detalle = {
  nombre: string;
  cantidad: number;
  precio_unitario: string;
  total: string;
};
type Cuenta = {
  codigo: string;
  nombre: string | null;
  habitacion: string;
  estado: string;
  entrada: string;
  salida: string;
  hospedaje: string | null;
  consumos: string;
  total: string | null;
  detalle: Detalle[];
};

@Controller('recepcion')
@UseGuards(AuthGuard)
@Roles('administrador', 'recepcionista')
export class RecepcionController {
  constructor(private readonly db: DatabaseService) {}

  @Get('cuenta/:codigo/pdf')
  async cuentaPdf(@Param('codigo', new CodigoReservaPipe()) codigo: string) {
    const cuenta = (await new DotacionController(this.db).cuenta(
      codigo,
    )) as Cuenta;
    if (cuenta.hospedaje === null || cuenta.total === null)
      throw new ConflictException(
        'La reserva no tiene un valor de hospedaje registrado.',
      );
    const pdf = new PDFDocument({
      margin: 50,
      info: { Title: 'Cuenta Hotel Bahía' },
    });
    pdf.fontSize(20).text('Hotel Bahía');
    pdf.fontSize(14).text('Cuenta de hospedaje y consumos');
    pdf.moveDown().fontSize(11);
    pdf.text(`Reserva: ${cuenta.codigo}`);
    pdf.text(`Huésped: ${cuenta.nombre || 'Sin registrar'}`);
    pdf.text(`Habitación actual: ${cuenta.habitacion}`);
    pdf.text(`Estancia: ${cuenta.entrada} a ${cuenta.salida}`);
    pdf.text(`Estado: ${cuenta.estado}`);
    pdf.moveDown().fontSize(13).text('Consumos de minibar');
    pdf.fontSize(11);
    if (!cuenta.detalle.length) pdf.text('Sin consumos registrados.');
    for (const item of cuenta.detalle)
      pdf.text(
        `${item.nombre} — ${item.cantidad} x COP ${item.precio_unitario} = COP ${item.total}`,
      );
    pdf.moveDown().text(`Hospedaje: COP ${cuenta.hospedaje}`);
    pdf.text(`Consumos: COP ${cuenta.consumos}`);
    pdf.font('Helvetica-Bold').text(`Total: COP ${cuenta.total}`);
    pdf.end();
    return new StreamableFile(pdf, {
      type: 'application/pdf',
      disposition: `attachment; filename="cuenta-${codigo}.pdf"`,
    });
  }
}
