import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Auth } from './auth';

interface PanelResultado {
  mes: string;
  ocupacion: { fecha: string; ocupadas: number | null; total: number }[];
  estados: { estado: string; cantidad: number }[];
  cuentas: { hospedaje: string; consumos: string; cancelaciones: string; total: string; sin_total: number; sin_fecha_salida: number };
  ocupacion_incompleta: number;
}

@Component({ selector: 'app-panel', imports: [CommonModule, FormsModule], templateUrl: './panel.html' })
export class Panel implements OnInit {
  mes = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota', year: 'numeric', month: '2-digit' }).format(new Date());
  resultado: PanelResultado | null = null;
  error = '';
  cargando = false;
  private consulta = 0;

  constructor(private readonly auth: Auth, private readonly detector: ChangeDetectorRef) {}
  ngOnInit() { void this.buscar(); }

  async buscar() {
    const consulta = ++this.consulta;
    this.error = ''; this.resultado = null;
    if (!/^(19\d{2}|[2-9]\d{3})-(0[1-9]|1[0-2])$/.test(this.mes)) {
      this.cargando = false; this.error = 'Selecciona un mes válido.'; return;
    }
    this.cargando = true;
    try {
      const respuesta = await fetch(window.location.origin + '/api/panel?mes=' + encodeURIComponent(this.mes), { headers: this.auth.cabeceras() });
      const data: unknown = await respuesta.json();
      if (!respuesta.ok) throw new Error((data as { message?: string }).message || 'No se pudo consultar el panel.');
      if (consulta === this.consulta) this.resultado = data as PanelResultado;
    } catch (error) {
      if (consulta === this.consulta) this.error = error instanceof Error ? error.message : 'No se pudo conectar con el servidor.';
    } finally {
      if (consulta === this.consulta) this.cargando = false;
      this.detector.markForCheck();
    }
  }
}
