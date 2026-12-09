import { TestBed } from '@angular/core/testing';
import { App } from './app';

describe('App', () => {
  beforeEach(async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => [] }));
    await TestBed.configureTestingModule({ imports: [App] }).compileComponents();
  });

  afterEach(() => vi.unstubAllGlobals());

  it('muestra el acceso y mantiene oculto el inventario sin sesión', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Acceso');
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('Inventario de habitaciones');
  });
});
