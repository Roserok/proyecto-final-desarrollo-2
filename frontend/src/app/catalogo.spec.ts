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
});
