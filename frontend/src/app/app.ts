import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Catalogo } from './catalogo';

interface Tipo { id: number; nombre: string; capacidad: number; tarifa_noche: number | string; amenidades: string[]; imagenes: string[] }
interface Habitacion { id: number; numero: string; tipo_id: number; estado: string; tipo_nombre: string }

@Component({
  selector: 'app-root',
  imports: [FormsModule, Catalogo],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App implements OnInit {
  tipos: Tipo[] = [];
  habitaciones: Habitacion[] = [];
  estados = ['Disponible', 'Ocupada', 'En limpieza', 'En mantenimiento'];
  error = '';
  mensaje = '';
  tipoId: number | null = null;
  habitacionId: number | null = null;
  tipo = { nombre: '', capacidad: 1, tarifa_noche: 0, amenidades: '', imagenes: '' };
  habitacion = { numero: '', tipo_id: 0, estado: 'Disponible' };

  ngOnInit() { void this.cargar(); }

  async solicitud(ruta: string, method = 'GET', body?: unknown) {
    const response = await fetch('http://localhost:3000/inventario/' + ruta, {
      method, headers: { 'Content-Type': 'application/json' },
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
      this.tipos = await this.solicitud('tipos') as Tipo[];
      this.habitaciones = await this.solicitud('habitaciones') as Habitacion[];
      this.error = '';
    } catch (error) { this.error = this.descripcion(error); }
  }

  descripcion(error: unknown) {
    return error instanceof Error ? error.message : 'No se pudo conectar con el servidor';
  }

  async guardarTipo() {
    const body = { ...this.tipo, capacidad: Number(this.tipo.capacidad), tarifa_noche: Number(this.tipo.tarifa_noche),
      amenidades: this.tipo.amenidades.split(',').map(x => x.trim()).filter(Boolean),
      imagenes: this.tipo.imagenes.split(',').map(x => x.trim()).filter(Boolean) };
    try {
      await this.solicitud('tipos' + (this.tipoId === null ? '' : '/' + this.tipoId), this.tipoId === null ? 'POST' : 'PUT', body);
      this.cancelarTipo();
      await this.cargar();
      this.mensaje = 'Tipo guardado';
    } catch (error) { this.error = this.descripcion(error); }
  }

  editarTipo(tipo: Tipo) {
    this.tipoId = tipo.id;
    this.tipo = { nombre: tipo.nombre, capacidad: tipo.capacidad, tarifa_noche: Number(tipo.tarifa_noche),
      amenidades: tipo.amenidades.join(', '), imagenes: tipo.imagenes.join(', ') };
  }

  cancelarTipo() {
    this.tipoId = null;
    this.tipo = { nombre: '', capacidad: 1, tarifa_noche: 0, amenidades: '', imagenes: '' };
  }

  async guardarHabitacion() {
    try {
      await this.solicitud('habitaciones' + (this.habitacionId === null ? '' : '/' + this.habitacionId),
        this.habitacionId === null ? 'POST' : 'PUT', { ...this.habitacion, tipo_id: Number(this.habitacion.tipo_id) });
      this.cancelarHabitacion();
      await this.cargar();
      this.mensaje = 'Habitación guardada';
    } catch (error) { this.error = this.descripcion(error); }
  }

  editarHabitacion(habitacion: Habitacion) {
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
      this.mensaje = 'Registro eliminado';
    } catch (error) { this.error = this.descripcion(error); }
  }
}
