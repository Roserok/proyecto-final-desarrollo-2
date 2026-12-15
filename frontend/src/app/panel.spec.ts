import { TestBed } from '@angular/core/testing';
import { Panel } from './panel';
import { Auth } from './auth';

describe('Panel administrativo', () => {
  it('muestra cifras, ocupación y advertencia sobre cuentas incompletas', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({
      mes: '2099-02', ocupacion: [{ fecha: '2099-02-01', ocupadas: 1, total: 2 }, { fecha: '2099-02-02', ocupadas: null, total: 2 }],
      estados: [{ estado: 'Confirmada', cantidad: 1 }],
      cuentas: { hospedaje: '300', consumos: '20', cancelaciones: '10', total: '330', sin_total: 1, sin_fecha_salida: 1 }, ocupacion_incompleta: 1,
    }) }));
    TestBed.configureTestingModule({ imports: [Panel], providers: [{ provide: Auth, useValue: { cabeceras: () => ({}) } }] });
    const fixture = TestBed.createComponent(Panel);
    fixture.autoDetectChanges();
    await vi.waitFor(() => expect(fixture.nativeElement.textContent).toContain('2099-02-01'));
    expect(fixture.nativeElement.textContent).toContain('50%');
    expect(fixture.nativeElement.textContent).toContain('Confirmada: 1');
    expect(fixture.nativeElement.textContent).toContain('El total está incompleto');
    expect(fixture.nativeElement.textContent).toContain('Aún no disponible');
    expect(fixture.nativeElement.textContent).toContain('sin fecha real de salida');
    expect(fixture.nativeElement.textContent).toContain('ocupación puede estar incompleta');
    vi.unstubAllGlobals();
  });
});
