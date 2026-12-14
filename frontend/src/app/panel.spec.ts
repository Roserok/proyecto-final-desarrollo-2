import { TestBed } from '@angular/core/testing';
import { Panel } from './panel';
import { Auth } from './auth';

describe('Panel administrativo', () => {
  it('muestra cifras, ocupación y advertencia sobre cuentas incompletas', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({
      mes: '2099-02', ocupacion: [{ fecha: '2099-02-01', reservadas: 1, total: 2 }],
      estados: [{ estado: 'Confirmada', cantidad: 1 }],
      cuentas: { hospedaje: '300', consumos: '20', total: '320', sin_total: 1 },
    }) }));
    TestBed.configureTestingModule({ imports: [Panel], providers: [{ provide: Auth, useValue: { cabeceras: () => ({}) } }] });
    const fixture = TestBed.createComponent(Panel);
    fixture.autoDetectChanges();
    await vi.waitFor(() => expect(fixture.nativeElement.textContent).toContain('2099-02-01'));
    expect(fixture.nativeElement.textContent).toContain('50%');
    expect(fixture.nativeElement.textContent).toContain('Confirmada: 1');
    expect(fixture.nativeElement.textContent).toContain('El total está incompleto');
    vi.unstubAllGlobals();
  });
});
