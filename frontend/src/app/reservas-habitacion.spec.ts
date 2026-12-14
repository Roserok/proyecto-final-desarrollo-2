import { TestBed } from '@angular/core/testing';
import { App } from './app';
import { Auth } from './auth';

describe('Reservas por habitación', () => {
  it.each(['administrador', 'recepcionista'])('muestra códigos y huéspedes al %s', async (rol) => {
    const auth = { usuario: () => ({ rol }), personal: () => true, cabeceras: () => ({ Authorization: 'Bearer prueba' }) };
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async (url: string) => ({
      ok: true,
      json: async () => url.includes('reservas-por-habitacion')
        ? [{ id: 1, numero: '101', reservas: [{ codigo: 'ABCDEFGHJKLM', nombre: 'Ana Prueba', estado: 'Confirmada', entrada: '2099-01-01', salida: '2099-01-03' }] }]
        : url.includes('/panel?') ? { mes: '2099-01', ocupacion: [], estados: [], cuentas: { hospedaje: '0', consumos: '0', total: '0', sin_total: 0 } }
        : url.includes('calendario') ? { habitaciones: [] } : [],
    })));
    TestBed.configureTestingModule({ imports: [App], providers: [{ provide: Auth, useValue: auth }] });
    const fixture = TestBed.createComponent(App);
    fixture.autoDetectChanges();
    await vi.waitFor(() => expect(fixture.nativeElement.textContent).toContain('Ana Prueba'));
    expect(fixture.nativeElement.textContent).toContain('ABCDEFGHJKLM');
    expect(fixture.nativeElement.textContent).toContain('Habitación 101');
    vi.unstubAllGlobals();
  });
});
