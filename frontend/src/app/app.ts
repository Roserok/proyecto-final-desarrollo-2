import { Icon } from './icon';
import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Catalogo } from './catalogo';
import { Auth } from './auth';
import { Calendario } from './calendario';
import { Version } from './version';
import { Dotacion } from './dotacion';
import { Panel } from './panel';

interface Tipo {
  id: number;
  nombre: string;
  capacidad: number;
  tarifa_noche: number | string;
  amenidades: string[];
  imagenes: string[];
}
interface Habitacion {
  id: number;
  numero: string;
  tipo_id: number;
  estado: string;
  tipo_nombre: string;
}
interface ReservaHabitacion {
  codigo: string | null;
  nombre: string | null;
  estado: string;
  entrada: string;
  salida: string;
}
interface HabitacionReservas {
  id: number;
  numero: string;
  reservas: ReservaHabitacion[];
}

@Component({
  selector: 'app-root',
  imports: [Icon, FormsModule, Catalogo, Calendario, Version, Dotacion, Panel],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App implements OnInit {
  constructor(
    public readonly auth: Auth,
    private readonly detector: ChangeDetectorRef,
  ) {}
  vista = 'Inicio';
  tiposVisibles = false;
  menu = false;
  registro = false;
  esperando = false;
  pendiente = '';
  ir(vista: string) {
    this.menu = false;
    this.vista = vista;
    this.error = this.mensaje = '';
    if (vista === 'Recepción') void this.cargarReservas();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  abrir(dialogo: HTMLDialogElement, destino = '') {
    this.menu = false;
    this.pendiente = destino;
    this.registro = false;
    this.errorAcceso = this.mensajeAcceso = this.clave = '';
    dialogo.showModal();
  }
  email = '';
  clave = '';
  mensajeAcceso = '';
  errorAcceso = '';
  tipos: Tipo[] = [];
  habitaciones: Habitacion[] = [];
  habitacionesReservas: HabitacionReservas[] = [];
  errorReservas = '';
  estados = ['Disponible', 'Ocupada', 'En limpieza', 'En mantenimiento'];
  error = '';
  mensaje = '';
  tipoId: number | null = null;
  habitacionId: number | null = null;
  tipo = { nombre: '', capacidad: 1, tarifa_noche: 0, amenidades: '', imagenes: '' };
  habitacion = { numero: '', tipo_id: 0, estado: 'Disponible' };

  ngOnInit() {
    if (this.auth.personal()) {
      this.vista = 'Recepción';
      void this.cargar();
    }
  }

  async acceso(accion: 'registro' | 'login', dialogo: HTMLDialogElement) {
    this.esperando = true;
    this.errorAcceso = '';
    this.mensajeAcceso = '';
    try {
      await this.auth.enviar(accion, this.email, this.clave);
      this.clave = '';
      if (accion === 'registro') {
        this.registro = false;
        this.mensajeAcceso = 'Cuenta creada. Ahora inicia sesión.';
      } else {
        dialogo.close();
        if (this.pendiente) this.ir(this.pendiente);
        else if (this.auth.personal()) this.vista = 'Recepción';
        if (this.auth.personal()) await this.cargar();
      }
    } catch (error) {
      this.errorAcceso = this.descripcion(error);
    } finally {
      this.esperando = false;
      this.detector.markForCheck();
    }
  }

  salir() {
    this.auth.salir();
    this.ir('Inicio');
    this.cancelarTipo();
    this.cancelarHabitacion();
    this.email = '';
    this.tipos = [];
    this.habitaciones = [];
    this.habitacionesReservas = [];
    this.errorReservas = '';
    this.mensaje = '';
    this.error = '';
  }

  async cargarReservas() {
    this.errorReservas = '';
    try {
      this.habitacionesReservas = (await this.solicitud('reservas-por-habitacion')) as HabitacionReservas[];
    } catch (error) {
      this.habitacionesReservas = [];
      this.errorReservas = this.descripcion(error);
    } finally {
      this.detector.markForCheck();
    }
  }

  async solicitud(ruta: string, method = 'GET', body?: unknown) {
    const response = await fetch(window.location.origin + '/api/inventario/' + ruta, {
      method,
      headers: { 'Content-Type': 'application/json', ...this.auth.cabeceras() },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data: unknown = await response.json();
    if (!response.ok) {
      const detail = data as { message?: string };
      throw new Error(detail.message || 'No se pudo completar la operación');
    }
    return data;
  }

  async cargar() {
    try {
      this.tipos = (await this.solicitud('tipos')) as Tipo[];
      this.habitaciones = (await this.solicitud('habitaciones')) as Habitacion[];
      if (this.auth.personal()) await this.cargarReservas();
      this.error = '';
    } catch (error) {
      this.error = this.descripcion(error);
    } finally {
      this.detector.markForCheck();
    }
  }

  descripcion(error: unknown) {
    return error instanceof Error ? error.message : 'No se pudo conectar con el servidor';
  }

  async guardarTipo() {
    const body = {
      ...this.tipo,
      capacidad: Number(this.tipo.capacidad),
      tarifa_noche: Number(this.tipo.tarifa_noche),
      amenidades: this.tipo.amenidades
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean),
      imagenes: this.tipo.imagenes
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean),
    };
    try {
      await this.solicitud(
        'tipos' + (this.tipoId === null ? '' : '/' + this.tipoId),
        this.tipoId === null ? 'POST' : 'PUT',
        body,
      );
      this.cancelarTipo();
      await this.cargar();
      this.detector.markForCheck();
      this.mensaje = 'Tipo guardado';
    } catch (error) {
      this.error = this.descripcion(error);
    } finally {
      this.detector.markForCheck();
    }
  }

  editarTipo(tipo: Tipo) {
    document.querySelector<HTMLInputElement>('input[name=nombre]')?.focus();
    this.tipoId = tipo.id;
    this.tipo = {
      nombre: tipo.nombre,
      capacidad: tipo.capacidad,
      tarifa_noche: Number(tipo.tarifa_noche),
      amenidades: tipo.amenidades.join(', '),
      imagenes: tipo.imagenes.join(', '),
    };
  }

  cancelarTipo() {
    this.tipoId = null;
    this.tipo = { nombre: '', capacidad: 1, tarifa_noche: 0, amenidades: '', imagenes: '' };
  }

  async guardarHabitacion() {
    try {
      await this.solicitud(
        'habitaciones' + (this.habitacionId === null ? '' : '/' + this.habitacionId),
        this.habitacionId === null ? 'POST' : 'PUT',
        { ...this.habitacion, tipo_id: Number(this.habitacion.tipo_id) },
      );
      this.cancelarHabitacion();
      await this.cargar();
      this.detector.markForCheck();
      this.mensaje = 'Habitación guardada';
    } catch (error) {
      this.error = this.descripcion(error);
    } finally {
      this.detector.markForCheck();
    }
  }

  editarHabitacion(habitacion: Habitacion) {
    document.querySelector<HTMLInputElement>('input[name=numero]')?.focus();
    this.habitacionId = habitacion.id;
    this.habitacion = { numero: habitacion.numero, tipo_id: habitacion.tipo_id, estado: habitacion.estado };
  }

  cancelarHabitacion() {
    this.habitacionId = null;
    this.habitacion = { numero: '', tipo_id: 0, estado: 'Disponible' };
  }

  async eliminar(ruta: string, id: number) {
    if (!window.confirm('¿Eliminar este registro?')) return;
    try {
      await this.solicitud(ruta + '/' + id, 'DELETE');
      await this.cargar();
      this.detector.markForCheck();
      this.mensaje = 'Registro eliminado';
    } catch (error) {
      this.error = this.descripcion(error);
    } finally {
      this.detector.markForCheck();
    }
  }
}
