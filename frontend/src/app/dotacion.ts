import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Auth } from './auth';

interface Habitacion {
  id: number;
  numero: string;
}
interface Articulo {
  id: number;
  habitacion_id: number;
  habitacion: string;
  nombre: string;
  categoria: string;
  existencia: number;
  minimo: number;
  precio: string;
  baja: boolean;
  version: number;
}
interface Cuenta {
  codigo: string;
  estado: string;
  habitacion: string;
  hospedaje: string | null;
  consumos: string;
  total: string | null;
  detalle: { nombre: string; cantidad: number; precio_unitario: string; total: string }[];
}

@Component({
  selector: 'app-dotacion',
  imports: [FormsModule],
  templateUrl: './dotacion.html',
})
export class Dotacion implements OnInit {
  constructor(
    private readonly auth: Auth,
    private readonly detector: ChangeDetectorRef,
  ) {}
  consumos = false;
  habitaciones: Habitacion[] = [];
  articulos: Articulo[] = [];
  cuenta: Cuenta | null = null;
  error = '';
  errorConsumo = '';
  errorCuenta = '';
  mensaje = '';
  guardando = false;
  editando: number | null = null;
  articulo = {
    habitacionId: 0,
    nombre: '',
    categoria: 'toalla',
    existencia: 0,
    minimo: 0,
    precio: 0,
    version: 1,
  };
  consumo = { codigo: '', dotacionId: 0, cantidad: 1 };
  codigoCuenta = '';
  private pendiente: { clave: string; solicitudId: string } | null = null;

  ngOnInit() {
    void this.cargar();
  }

  private async solicitud(ruta: string, method = 'GET', body?: unknown): Promise<unknown> {
    const response = await fetch(window.location.origin + '/api/' + ruta, {
      method,
      headers: { 'Content-Type': 'application/json', ...this.auth.cabeceras() },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const datos: unknown = await response.json();
    if (!response.ok)
      throw new Error((datos as { message?: string }).message || 'No se pudo completar la operación.');
    return datos;
  }

  async cargar() {
    this.error = '';
    try {
      const [habitaciones, articulos] = await Promise.all([
        this.solicitud('inventario/habitaciones'),
        this.solicitud('dotacion'),
      ]);
      this.habitaciones = habitaciones as Habitacion[];
      this.articulos = articulos as Articulo[];
    } catch (error) {
      this.error = this.descripcion(error);
    } finally {
      this.detector.markForCheck();
    }
  }

  descripcion(error: unknown) {
    return error instanceof Error ? error.message : 'No se pudo conectar con el servidor.';
  }

  async guardar() {
    this.error = '';
    this.mensaje = '';
    this.guardando = true;
    try {
      await this.solicitud(
        'dotacion' + (this.editando === null ? '' : '/' + this.editando),
        this.editando === null ? 'POST' : 'PUT',
        {
          ...this.articulo,
          habitacionId: Number(this.articulo.habitacionId),
          existencia: Number(this.articulo.existencia),
          minimo: Number(this.articulo.minimo),
          precio: Number(this.articulo.precio),
        },
      );
      this.cancelar();
      await this.cargar();
      this.mensaje = 'Dotación guardada.';
    } catch (error) {
      this.error = this.descripcion(error);
    } finally {
      this.guardando = false;
      this.detector.markForCheck();
    }
  }

  editar(item: Articulo) {
    document.querySelector<HTMLInputElement>('app-dotacion input[name=nombre]')?.focus();
    this.editando = item.id;
    this.articulo = {
      habitacionId: item.habitacion_id,
      nombre: item.nombre,
      categoria: item.categoria,
      existencia: item.existencia,
      minimo: item.minimo,
      precio: Number(item.precio),
      version: item.version,
    };
  }

  cancelar() {
    this.editando = null;
    this.articulo = {
      habitacionId: 0,
      nombre: '',
      categoria: 'toalla',
      existencia: 0,
      minimo: 0,
      precio: 0,
      version: 1,
    };
  }

  async registrarConsumo() {
    this.errorConsumo = '';
    this.mensaje = '';
    this.guardando = true;
    const datos = {
      codigo: this.consumo.codigo.trim().toUpperCase(),
      dotacionId: Number(this.consumo.dotacionId),
      cantidad: Number(this.consumo.cantidad),
    };
    const clave = JSON.stringify(datos);
    if (this.pendiente?.clave !== clave) this.pendiente = { clave, solicitudId: crypto.randomUUID() };
    try {
      await this.solicitud('dotacion/consumos', 'POST', {
        ...datos,
        solicitudId: this.pendiente.solicitudId,
      });
      this.pendiente = null;
      this.codigoCuenta = datos.codigo;
      await this.cargar();
      await this.consultarCuenta();
      this.mensaje = 'Consumo registrado.';
    } catch (error) {
      this.errorConsumo = this.descripcion(error);
    } finally {
      this.guardando = false;
      this.detector.markForCheck();
    }
  }

  async consultarCuenta() {
    this.errorCuenta = '';
    this.cuenta = null;
    try {
      this.cuenta = (await this.solicitud(
        'dotacion/cuenta/' + encodeURIComponent(this.codigoCuenta.trim().toUpperCase()),
      )) as Cuenta;
    } catch (error) {
      this.errorCuenta = this.descripcion(error);
    } finally {
      this.detector.markForCheck();
    }
  }
}
