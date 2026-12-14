import { TestBed } from '@angular/core/testing';
import { Catalogo } from './catalogo';

describe('Catálogo', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it('solicita el cambio de habitación usando el código y el destino elegidos', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => [{ id: 2, numero: '102', tipo_nombre: 'Sencilla', estado: 'Disponible' }] })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ habitacionId: 2 }) })
      .mockResolvedValueOnce({ ok: true, json: async () => [] })
      .mockResolvedValueOnce({ ok: true, json: async () => [] });
    vi.stubGlobal('fetch', fetchMock);
    const component = TestBed.createComponent(Catalogo).componentInstance;
    component.codigoGestion = 'ABCDEFGHJKLM';
    await component.cargarDestinos();
    component.destinoId = '2';
    await component.cambiarHabitacion();
    expect(String(fetchMock.mock.calls[1][0])).toContain('/ABCDEFGHJKLM/cambiar-habitacion');
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ habitacionId: 2 });
    expect(component.estadoGestion).toContain('Habitación actualizada');
  });

  it('descarga la cuenta como PDF usando la sesión', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, blob: async () => new Blob(['pdf']) });
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn().mockReturnValue('blob:cuenta'), revokeObjectURL: vi.fn() }));
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const component = TestBed.createComponent(Catalogo).componentInstance;
    component.codigoGestion = 'ABCDEFGHJKLM';
    await component.descargarCuenta();
    expect(String(fetchMock.mock.calls[0][0])).toContain('/recepcion/cuenta/ABCDEFGHJKLM/pdf');
    expect(click).toHaveBeenCalledOnce();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:cuenta');
  });

  it('envía los filtros seleccionados al backend', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => [] });
    vi.stubGlobal('fetch', fetchMock);
    const component = TestBed.createComponent(Catalogo).componentInstance;
    component.entrada = '2027-01-01';
    component.salida = '2027-01-03';
    component.huespedes = 2;
    component.tipo = '1';
    component.precioMaximo = 200000;
    await component.buscar();
    const url = new URL(fetchMock.mock.calls[0][0]);
    expect(url.searchParams.get('entrada')).toBe('2027-01-01');
    expect(url.searchParams.get('salida')).toBe('2027-01-03');
    expect(url.searchParams.get('huespedes')).toBe('2');
    expect(url.searchParams.get('tipo')).toBe('1');
    expect(url.searchParams.get('precioMaximo')).toBe('200000');
  });

  it('rechaza rangos de fechas incompletos sin consultar el servidor', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const component = TestBed.createComponent(Catalogo).componentInstance;
    component.entrada = '2027-01-01';
    await component.buscar();
    expect(component.error).toContain('fecha');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('pide fechas y huéspedes antes de mostrar habitaciones', async () => {
    const component = TestBed.createComponent(Catalogo).componentInstance;
    await component.seleccionarTipo({
      id: 1, nombre: 'Doble', capacidad: 2, tarifa_noche: '180000',
      amenidades: [], imagenes: [], habitaciones_disponibles: 1,
    });
    expect(component.error).toContain('huéspedes');
  });

  it('consulta y permite seleccionar las habitaciones disponibles', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => [{ id: 12, numero: '201', tipo_id: 1, noches: 2, noches_temporada_alta: 1, subtotal: '360000.00', recargo: '36000.00', total: '396000.00' }] });
    vi.stubGlobal('fetch', fetchMock);
    const component = TestBed.createComponent(Catalogo).componentInstance;
    component.entrada = '2027-01-01';
    component.salida = '2027-01-03';
    component.huespedes = 2;
    await component.seleccionarTipo({
      id: 1, nombre: 'Doble', capacidad: 2, tarifa_noche: '180000',
      amenidades: [], imagenes: [], habitaciones_disponibles: 1,
    });
    expect(component.habitaciones[0].numero).toBe('201');
    component.habitacionSeleccionada = '12';
    expect(component.habitacionElegida?.total).toBe('396000.00');
    expect(String(fetchMock.mock.calls[0][0])).toContain('habitaciones-disponibles?');
    component.limpiarSeleccion();
    expect(component.habitacionElegida).toBeUndefined();
    expect(component.tipoSeleccionado).toBeNull();
  });

  it('muestra el código y total de la reserva confirmada', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true, json: async () => ({ codigo: 'codigo-prueba', total: '396000.00', estado: 'Confirmada' }),
    });
    vi.stubGlobal('fetch', fetchMock);
    const component = TestBed.createComponent(Catalogo).componentInstance;
    component.entrada = '2027-11-30';
    component.salida = '2027-12-02';
    component.huespedes = 2;
    component.nombreHuesped = 'Ana';
    component.habitaciones = [{
      id: 12, numero: '201', tipo_id: 1, noches: 2,
      noches_temporada_alta: 1, subtotal: '360000.00', recargo: '36000.00', total: '396000.00',
    }];
    component.habitacionSeleccionada = '12';
    await component.confirmarReserva();
    expect(component.confirmacion).toEqual({ codigo: 'codigo-prueba', total: '396000.00', estado: 'Confirmada' });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({
      habitacionId: 12, nombreHuesped: 'Ana', huespedes: 2,
    });
  });

  it('muestra el cargo antes de cancelar y envía el importe aceptado', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ estado: 'Confirmada', cargo: '20000.00' }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ estado: 'Cancelada', cargo: '20000.00' }) })
      .mockResolvedValueOnce({ ok: true, json: async () => [] });
    vi.stubGlobal('fetch', fetchMock);
    const component = TestBed.createComponent(Catalogo).componentInstance;
    component.codigoCancelacion = 'codigo-prueba';
    await component.consultarCancelacion();
    expect(component.propuestaCancelacion?.cargo).toBe('20000.00');
    await component.cancelarReserva();
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ cargoAceptado: '20000.00' });
    expect(component.resultadoCancelacion).toEqual({ estado: 'Cancelada', cargo: '20000.00' });
  });

  it('muestra el estado devuelto al gestionar una reserva', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ estado: 'En curso' }) })
      .mockResolvedValueOnce({ ok: true, json: async () => [] });
    vi.stubGlobal('fetch', fetchMock);
    const component = TestBed.createComponent(Catalogo).componentInstance;
    component.codigoGestion = 'codigo-prueba';
    await component.gestionarReserva('iniciar');
    expect(component.estadoGestion).toBe('En curso');
    expect(String(fetchMock.mock.calls[0][0])).toContain('/iniciar');
  });

  it('actualiza la pantalla cuando termina una búsqueda asíncrona', async () => {
    const sencilla = { id: 1, nombre: 'Sencilla', capacidad: 1, tarifa_noche: '120000',
      amenidades: [], imagenes: [], habitaciones_disponibles: 5 };
    const doble = { id: 2, nombre: 'Doble', capacidad: 2, tarifa_noche: '180000',
      amenidades: [], imagenes: [], habitaciones_disponibles: 4 };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => [sencilla, { ...doble, habitaciones_disponibles: 5 }] })
      .mockResolvedValueOnce({ ok: true, json: async () => [doble] });
    vi.stubGlobal('fetch', fetchMock);
    const fixture = TestBed.createComponent(Catalogo);
    fixture.autoDetectChanges();
    await vi.waitFor(() => expect(fixture.nativeElement.textContent).toContain('Sencilla'));
    fixture.componentInstance.tipo = '2';
    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit'));
    await vi.waitFor(() =>
      expect(fixture.nativeElement.querySelector('.tarjetas').textContent).toContain('4 disponibles'),
    );
    const text = fixture.nativeElement.querySelector('.tarjetas').textContent as string;
    expect(text).toContain('Doble');
    expect(text).toContain('4 disponibles');
    expect(text).not.toContain('Sencilla');
    expect(fixture.nativeElement.textContent).not.toContain('Consultando habitaciones');
  });
});
