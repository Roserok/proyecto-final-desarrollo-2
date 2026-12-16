import { Icon } from './icon';
import { Input, Output, EventEmitter } from '@angular/core';
import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Auth } from './auth';

interface TipoCatalogo {
  id: number;
  nombre: string;
  capacidad: number;
  tarifa_noche: string;
  amenidades: string[];
  imagenes: string[];
  habitaciones_disponibles: number;
}

interface HabitacionDisponible {
  id: number;
  numero: string;
  tipo_id: number;
  noches: number;
  noches_temporada_alta: number;
  subtotal: string;
  recargo: string;
  total: string;
}

@Component({
  selector: 'app-catalogo',
  imports: [Icon, CommonModule, FormsModule],
  templateUrl: './catalogo.html',
  styleUrl: './catalogo.css',
})
export class Catalogo implements OnInit {
  constructor(
    private readonly changeDetector: ChangeDetectorRef,
    public readonly auth: Auth,
  ) {}

  @Input() vista = 'Inicio';
  @Output() acceder = new EventEmitter<void>();
  foto = 0;
  filtros = false;
  verSalas() {
    requestAnimationFrame(() => document.getElementById('salas')?.scrollIntoView?.());
  }
  usarCodigo(codigo: string) {
    this.codigoGestion = this.codigoCancelacion = codigo;
    this.estadoGestion = this.errorGestion = this.error = this.destinoId = '';
    this.propuestaCancelacion = this.resultadoCancelacion = null;
  }
  reiniciar() {
    this.usarCodigo('');
    this.confirmacion = null;
    this.destinos = [];
    this.nombreHuesped = '';
    this.guardarPendiente = false;
    this.limpiarSeleccion();
    void this.buscar();
  }
  async elegir(tipo: TipoCatalogo, dialogo: HTMLDialogElement) {
    if (
      !this.entrada ||
      !this.salida ||
      !this.huespedes ||
      this.huespedes < 1 ||
      this.entrada >= this.salida
    ) {
      this.tipo = String(tipo.id);
      this.filtros = true;
      document.querySelector<HTMLInputElement>('input[name=entrada]')?.focus();
    } else dialogo.showModal();
    await this.seleccionarTipo(tipo);
  }
  tipos: TipoCatalogo[] = [];
  opciones: TipoCatalogo[] = [];
  entrada = '';
  salida = '';
  huespedes: number | null = 1;
  tipo = '';
  precioMaximo: number | null = null;
  error = '';
  cargando = false;
  habitaciones: HabitacionDisponible[] = [];
  tipoSeleccionado: string | null = null;
  habitacionSeleccionada = '';
  cargandoHabitaciones = false;
  nombreHuesped = '';
  reservando = false;
  confirmacion: { codigo: string; total: string; estado: string } | null = null;
  codigoCancelacion = '';
  propuestaCancelacion: { estado: string; cargo: string } | null = null;
  resultadoCancelacion: { estado: string; cargo: string } | null = null;
  procesandoCancelacion = false;
  guardarPendiente = false;
  codigoGestion = '';
  estadoGestion = '';
  errorGestion = '';
  procesandoGestion = false;
  destinos: { id: number; numero: string; estado: string; tipo_nombre: string }[] = [];
  destinoId = '';
  private consultaHabitaciones = 0;

  get habitacionElegida(): HabitacionDisponible | undefined {
    return this.habitaciones.find((habitacion) => String(habitacion.id) === this.habitacionSeleccionada);
  }

  async ngOnInit() {
    await this.buscar();
    this.opciones = [...this.tipos];
    this.changeDetector.markForCheck();
  }

  async buscar() {
    this.error = '';
    this.limpiarSeleccion();
    if (
      (this.entrada && !this.salida) ||
      (!this.entrada && this.salida) ||
      (this.entrada && this.salida && this.entrada >= this.salida)
    ) {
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
      const respuesta = await fetch(window.location.origin + '/api/catalogo?' + params.toString());
      if (!respuesta.ok) throw new Error('No fue posible consultar el catálogo. Revisa los filtros.');
      this.tipos = (await respuesta.json()) as TipoCatalogo[];
    } catch (error) {
      this.error = error instanceof Error ? error.message : 'No se pudo conectar con el servidor.';
    } finally {
      this.cargando = false;
      this.changeDetector.markForCheck();
    }
  }

  async seleccionarTipo(tipo: TipoCatalogo) {
    this.error = '';
    if (
      !this.entrada ||
      !this.salida ||
      this.entrada >= this.salida ||
      !this.huespedes ||
      this.huespedes < 1
    ) {
      this.error = 'Selecciona entrada, salida y cantidad de huéspedes antes de elegir habitación.';
      return;
    }
    this.tipoSeleccionado = tipo.nombre;
    const consulta = ++this.consultaHabitaciones;
    this.habitaciones = [];
    this.habitacionSeleccionada = '';
    this.cargandoHabitaciones = true;
    const params = new URLSearchParams({
      tipo: String(tipo.id),
      entrada: this.entrada,
      salida: this.salida,
      huespedes: String(this.huespedes),
    });
    try {
      const response = await fetch(window.location.origin + '/api/habitaciones-disponibles?' + params);
      if (!response.ok) throw new Error('No se pudieron consultar las habitaciones.');
      const habitaciones = (await response.json()) as HabitacionDisponible[];
      if (consulta === this.consultaHabitaciones) this.habitaciones = habitaciones;
    } catch (error) {
      if (consulta === this.consultaHabitaciones)
        this.error = error instanceof Error ? error.message : 'No se pudo conectar con el servidor.';
    } finally {
      if (consulta === this.consultaHabitaciones) this.cargandoHabitaciones = false;
      this.changeDetector.markForCheck();
    }
  }

  limpiarSeleccion() {
    this.consultaHabitaciones++;
    this.tipoSeleccionado = null;
    this.habitaciones = [];
    this.habitacionSeleccionada = '';
    this.cargandoHabitaciones = false;
  }

  async finalizar(dialogo: HTMLDialogElement) {
    this.confirmacion = null;
    await this.confirmarReserva();
    if (this.confirmacion) {
      dialogo.close();
      this.verSalas();
    }
  }
  async confirmarReserva() {
    if (!this.habitacionElegida || !this.nombreHuesped.trim() || !this.huespedes) {
      this.error = 'Selecciona una habitación e indica el nombre del huésped.';
      return;
    }
    this.reservando = true;
    this.error = '';
    try {
      const response = await fetch(window.location.origin + '/api/reservas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...this.auth.cabeceras() },
        body: JSON.stringify({
          habitacionId: this.habitacionElegida.id,
          nombreHuesped: this.nombreHuesped,
          huespedes: this.huespedes,
          entrada: this.entrada,
          salida: this.salida,
          estadoInicial: this.guardarPendiente ? 'Pendiente' : 'Confirmada',
        }),
      });
      const data = (await response.json()) as {
        codigo?: string;
        total?: string;
        estado?: string;
        message?: string;
      };
      if (!response.ok) throw new Error(data.message || 'No se pudo crear la reserva.');
      if (!data.codigo || !data.total || !data.estado) throw new Error('El servidor no devolvió la reserva.');
      this.confirmacion = { codigo: data.codigo, total: data.total, estado: data.estado };
      this.limpiarSeleccion();
      this.usarCodigo(data.codigo);
      await this.buscar();
    } catch (error) {
      this.error = error instanceof Error ? error.message : 'No se pudo conectar con el servidor.';
    } finally {
      this.reservando = false;
      this.changeDetector.markForCheck();
    }
  }

  async consultarCancelacion() {
    this.error = '';
    this.propuestaCancelacion = null;
    this.resultadoCancelacion = null;
    this.procesandoCancelacion = true;
    try {
      const response = await fetch(
        window.location.origin +
          '/api/reservas/' +
          encodeURIComponent(this.codigoCancelacion.trim()) +
          '/cancelacion',
        { headers: this.auth.cabeceras() },
      );
      const data = (await response.json()) as { estado?: string; cargo?: string; message?: string };
      if (!response.ok) throw new Error(data.message || 'No se pudo consultar la reserva.');
      if (!data.estado || data.cargo === undefined) throw new Error('El servidor no devolvió el cargo.');
      this.propuestaCancelacion = { estado: data.estado, cargo: data.cargo };
    } catch (error) {
      this.error = error instanceof Error ? error.message : 'No se pudo conectar con el servidor.';
    } finally {
      this.procesandoCancelacion = false;
      this.changeDetector.markForCheck();
    }
  }

  async cancelarReserva() {
    if (!this.propuestaCancelacion || this.procesandoCancelacion) return;
    this.procesandoCancelacion = true;
    this.error = '';
    try {
      const response = await fetch(
        window.location.origin +
          '/api/reservas/' +
          encodeURIComponent(this.codigoCancelacion.trim()) +
          '/cancelar',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...this.auth.cabeceras() },
          body: JSON.stringify({ cargoAceptado: this.propuestaCancelacion.cargo }),
        },
      );
      const data = (await response.json()) as { estado?: string; cargo?: string; message?: string };
      if (!response.ok) {
        this.propuestaCancelacion = null;
        throw new Error(data.message || 'No se pudo cancelar la reserva.');
      }
      if (!data.estado || data.cargo === undefined)
        throw new Error('El servidor no devolvió la cancelación.');
      this.resultadoCancelacion = { estado: data.estado, cargo: data.cargo };
      this.propuestaCancelacion = null;
      await this.buscar();
    } catch (error) {
      this.error = error instanceof Error ? error.message : 'No se pudo conectar con el servidor.';
    } finally {
      this.procesandoCancelacion = false;
      this.changeDetector.markForCheck();
    }
  }

  async gestionarReserva(accion: 'confirmar' | 'iniciar' | 'finalizar') {
    if (!this.codigoGestion.trim() || this.procesandoGestion) return;
    this.procesandoGestion = true;
    this.error = '';
    this.estadoGestion = '';
    try {
      const response = await fetch(
        window.location.origin +
          '/api/reservas/' +
          encodeURIComponent(this.codigoGestion.trim()) +
          '/' +
          accion,
        { method: 'POST', headers: this.auth.cabeceras() },
      );
      const data = (await response.json()) as { estado?: string; message?: string };
      if (!response.ok) throw new Error(data.message || 'No se pudo actualizar la reserva.');
      if (!data.estado) throw new Error('El servidor no devolvió el estado.');
      this.estadoGestion = data.estado;
      await this.buscar();
    } catch (error) {
      this.error = error instanceof Error ? error.message : 'No se pudo conectar con el servidor.';
    } finally {
      this.procesandoGestion = false;
      this.changeDetector.markForCheck();
    }
  }

  async cargarDestinos() {
    this.error = '';
    try {
      const response = await fetch(window.location.origin + '/api/inventario/habitaciones', {
        headers: this.auth.cabeceras(),
      });
      const data: unknown = await response.json();
      if (!response.ok)
        throw new Error(
          (data as { message?: string }).message || 'No se pudieron consultar las habitaciones.',
        );
      this.destinos = (data as typeof this.destinos).filter(
        (habitacion) => habitacion.estado === 'Disponible',
      );
      this.destinoId = '';
    } catch (error) {
      this.error = error instanceof Error ? error.message : 'No se pudo conectar con el servidor.';
    } finally {
      this.changeDetector.markForCheck();
    }
  }

  async cambiarHabitacion() {
    if (!this.codigoGestion.trim() || !this.destinoId || this.procesandoGestion) return;
    this.error = '';
    this.errorGestion = '';
    this.estadoGestion = '';
    this.procesandoGestion = true;
    try {
      const response = await fetch(
        window.location.origin +
          '/api/reservas/' +
          encodeURIComponent(this.codigoGestion.trim()) +
          '/cambiar-habitacion',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...this.auth.cabeceras() },
          body: JSON.stringify({ habitacionId: Number(this.destinoId) }),
        },
      );
      const data = (await response.json()) as { message?: string };
      if (!response.ok) throw new Error(data.message || 'No se pudo cambiar la habitación.');
      this.estadoGestion = 'En curso. Habitación actualizada.';
      await this.cargarDestinos();
      await this.buscar();
    } catch (error) {
      this.errorGestion = error instanceof Error ? error.message : 'No se pudo conectar con el servidor.';
    } finally {
      this.procesandoGestion = false;
      this.changeDetector.markForCheck();
    }
  }

  async descargarCuenta() {
    if (!this.codigoGestion.trim() || this.procesandoGestion) return;
    this.error = '';
    this.procesandoGestion = true;
    try {
      const response = await fetch(
        window.location.origin +
          '/api/recepcion/cuenta/' +
          encodeURIComponent(this.codigoGestion.trim()) +
          '/pdf',
        { headers: this.auth.cabeceras() },
      );
      if (!response.ok) {
        const data = (await response.json()) as { message?: string };
        throw new Error(data.message || 'No se pudo generar la cuenta.');
      }
      const enlace = document.createElement('a');
      const archivo = URL.createObjectURL(await response.blob());
      enlace.href = archivo;
      enlace.download =
        'cuenta-' +
        this.codigoGestion
          .trim()
          .toUpperCase()
          .replace(/[^A-Z0-9-]/g, '') +
        '.pdf';
      enlace.click();
      URL.revokeObjectURL(archivo);
    } catch (error) {
      this.error = error instanceof Error ? error.message : 'No se pudo conectar con el servidor.';
    } finally {
      this.procesandoGestion = false;
      this.changeDetector.markForCheck();
    }
  }
}
