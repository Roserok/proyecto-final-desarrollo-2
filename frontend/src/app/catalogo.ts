import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

interface TipoCatalogo {
  id: number;
  nombre: string;
  capacidad: number;
  tarifa_noche: string;
  amenidades: string[];
  imagenes: string[];
  habitaciones_disponibles: number;
}

@Component({
  selector: 'app-catalogo',
  imports: [CommonModule, FormsModule],
  templateUrl: './catalogo.html',
  styleUrl: './catalogo.css',
})
export class Catalogo implements OnInit {
  constructor(private readonly changeDetector: ChangeDetectorRef) {}

  tipos: TipoCatalogo[] = [];
  opciones: TipoCatalogo[] = [];
  entrada = '';
  salida = '';
  huespedes: number | null = null;
  tipo = '';
  precioMaximo: number | null = null;
  error = '';
  cargando = false;

  async ngOnInit() {
    await this.buscar();
    this.opciones = [...this.tipos];
    this.changeDetector.markForCheck();
  }

  async buscar() {
    this.error = '';
    if ((this.entrada && !this.salida) || (!this.entrada && this.salida) ||
        (this.entrada && this.salida && this.entrada >= this.salida)) {
      this.error = 'Selecciona una fecha de entrada y una salida posterior.';
      return;
    }
    const params = new URLSearchParams();
    if (this.entrada) params.set('entrada', this.entrada);
    if (this.salida) params.set('salida', this.salida);
    if (this.huespedes !== null) params.set('huespedes', String(this.huespedes));
    if (this.tipo) params.set('tipo', this.tipo);
    if (this.precioMaximo !== null) params.set('precioMaximo', String(this.precioMaximo));
    this.cargando = true;
    try {
      const respuesta = await fetch('http://localhost:3000/catalogo?' + params.toString());
      if (!respuesta.ok) throw new Error('No fue posible consultar el catálogo. Revisa los filtros.');
      this.tipos = await respuesta.json() as TipoCatalogo[];
    } catch (error) {
      this.error = error instanceof Error ? error.message : 'No se pudo conectar con el servidor.';
    } finally {
      this.cargando = false;
      this.changeDetector.markForCheck();
    }
  }
}
