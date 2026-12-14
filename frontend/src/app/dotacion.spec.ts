import { TestBed } from '@angular/core/testing';
import { Auth } from './auth';
import { Dotacion } from './dotacion';

describe('Dotación', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [Dotacion],
      providers: [{ provide: Auth, useValue: { cabeceras: () => ({ Authorization: 'Bearer prueba' }) } }],
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  it('conserva el identificador al reintentar un consumo y muestra la cuenta', async () => {
    const fetchMock = vi.fn()
      .mockRejectedValueOnce(new Error('sin conexión'))
      .mockResolvedValueOnce({ ok: true, json: async () => ({ id: 1 }) })
      .mockResolvedValueOnce({ ok: true, json: async () => [] })
      .mockResolvedValueOnce({ ok: true, json: async () => [] })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ hospedaje: '100.00', consumos: '50.00', total: '150.00', detalle: [] }) });
    vi.stubGlobal('fetch', fetchMock);
    const component = TestBed.createComponent(Dotacion).componentInstance;
    component.consumo = { codigo: 'abcdefghjklm', dotacionId: 7, cantidad: 1 };
    await component.registrarConsumo();
    expect(component.errorConsumo).toContain('sin conexión');
    await component.registrarConsumo();
    const primera = JSON.parse(fetchMock.mock.calls[0][1].body);
    const segunda = JSON.parse(fetchMock.mock.calls[1][1].body);
    expect(segunda).toEqual(primera);
    expect(segunda.codigo).toBe('ABCDEFGHJKLM');
    expect(component.cuenta?.total).toBe('150.00');
  });

  it('carga la lista y la alerta de existencias bajas', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => [{ id: 1, numero: '101' }] })
      .mockResolvedValueOnce({ ok: true, json: async () => [{
        id: 7, habitacion_id: 1, habitacion: '101', nombre: 'Agua', categoria: 'minibar',
        existencia: 1, minimo: 1, precio: '100.00', baja: true, version: 1,
      }] }));
    const fixture = TestBed.createComponent(Dotacion);
    fixture.autoDetectChanges();
    await vi.waitFor(() => expect(fixture.nativeElement.textContent).toContain('Existencias bajas'));
    expect(fixture.nativeElement.textContent).toContain('101 — Agua');
  });
});
