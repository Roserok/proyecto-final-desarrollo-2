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
    const verde = '#123d3d';
    const dorado = '#946733';
    pdf.rect(0, 0, pdf.page.width, 115).fill('#092e30');
    pdf
      .fillColor('#ffffff')
      .font('Times-Roman')
      .fontSize(25)
      .text('Hotel Bahía');
    pdf
      .fillColor('#e6c995')
      .font('Helvetica')
      .fontSize(11)
      .text('CUENTA DE HOSPEDAJE Y CONSUMOS');
    pdf.y = 140;
    pdf.fillColor(verde).fontSize(11);
    pdf.text(`Reserva: ${cuenta.codigo}`);
    pdf.text(`Huésped: ${cuenta.nombre || 'Sin registrar'}`);
    pdf.text(`Habitación actual: ${cuenta.habitacion}`);
    pdf.text(`Estancia: ${cuenta.entrada} a ${cuenta.salida}`);
    pdf.text(`Estado: ${cuenta.estado}`);
    pdf
      .moveDown()
      .fillColor(dorado)
      .font('Helvetica-Bold')
      .fontSize(13)
      .text('Consumos de minibar');
    pdf.fillColor(verde).font('Helvetica').fontSize(11);
    if (!cuenta.detalle.length) pdf.text('Sin consumos registrados.');
    for (const item of cuenta.detalle)
      pdf.text(
        `${item.nombre} — ${item.cantidad} x COP ${item.precio_unitario} = COP ${item.total}`,
      );
    pdf.moveDown().text(`Hospedaje: COP ${cuenta.hospedaje}`);
    pdf.text(`Consumos: COP ${cuenta.consumos}`);
    pdf
      .moveDown(0.4)
      .fillColor(verde)
      .font('Helvetica-Bold')
      .fontSize(13)
      .text(`Total: COP ${cuenta.total}`);
    pdf.end();
    return new StreamableFile(pdf, {
      type: 'application/pdf',
      disposition: `attachment; filename="cuenta-${codigo}.pdf"`,
    });
  }
}
