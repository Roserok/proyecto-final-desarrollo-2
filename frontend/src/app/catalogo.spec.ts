import { TestBed } from '@angular/core/testing';
import { Catalogo } from './catalogo';

describe('Catálogo', () => {
  afterEach(() => vi.unstubAllGlobals());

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
