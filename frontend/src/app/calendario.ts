import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Auth } from './auth';

interface ReservaCalendario { id: number; entrada: string; salida: string; estado: string }
interface HabitacionCalendario { id: number; numero: string; tipo: string; estado_operativo: string; reservas: ReservaCalendario[] }
interface ResultadoCalendario { mes: string; habitaciones: HabitacionCalendario[] }

@Component({
  selector: 'app-calendario',
  imports: [FormsModule],
  templateUrl: './calendario.html',
  styleUrl: './calendario.css',
})
export class Calendario implements OnInit {
  mes = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota', year: 'numeric', month: '2-digit' }).format(new Date());
  mesConsultado = '';
  dias: string[] = [];
  habitaciones: HabitacionCalendario[] = [];
  cargando = false;
  error = '';
  private consulta = 0;

  constructor(private readonly auth: Auth, private readonly detector: ChangeDetectorRef) {}

  ngOnInit() { void this.buscar(); }

  async buscar() {
    const consulta = ++this.consulta;
    const mes = this.mes;
    this.error = '';
    this.habitaciones = [];
    this.dias = [];
    this.mesConsultado = '';
    if (!/^(19\d{2}|[2-9]\d{3})-(0[1-9]|1[0-2])$/.test(mes)) {
      this.cargando = false;
      this.error = 'Selecciona un mes válido.';
      return;
    }
    this.cargando = true;
    try {
      const respuesta = await fetch(window.location.origin + '/api/calendario?mes=' + encodeURIComponent(mes), { headers: this.auth.cabeceras() });
      const data: unknown = await respuesta.json();
      if (!respuesta.ok) throw new Error((data as { message?: string }).message || 'No se pudo consultar el calendario.');
      if (consulta !== this.consulta) return;
      const resultado = data as ResultadoCalendario;
      const [anio, numeroMes] = mes.split('-').map(Number);
      const cantidad = new Date(Date.UTC(anio, numeroMes, 0)).getUTCDate();
      this.dias = Array.from({ length: cantidad }, (_, i) => mes + '-' + String(i + 1).padStart(2, '0'));
      this.habitaciones = resultado.habitaciones;
      this.mesConsultado = mes;
    } catch (error) {
      if (consulta === this.consulta) this.error = error instanceof Error ? error.message : 'No se pudo conectar con el servidor.';
    } finally {
      if (consulta === this.consulta) this.cargando = false;
      this.detector.markForCheck();
    }
  }

  reservasEnDia(habitacion: HabitacionCalendario, dia: string) {
    return habitacion.reservas.filter(reserva => reserva.entrada <= dia && dia < reserva.salida);
  }
}
