import { TestBed } from '@angular/core/testing';
import { Version } from './version';

describe('Versión en la página', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('muestra la versión y el commit recibidos del backend', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ version: 'v0.2.0', commit: 'abc123' }) }));
    const fixture = TestBed.createComponent(Version);
    fixture.autoDetectChanges();
    await vi.waitFor(() => expect(fixture.nativeElement.textContent).toContain('v0.2.0'));
    expect(fixture.nativeElement.textContent).toContain('abc123');
  });

  it('informa cuando no se puede obtener la versión', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('sin conexión')));
    const fixture = TestBed.createComponent(Version);
    fixture.autoDetectChanges();
    await vi.waitFor(() => expect(fixture.nativeElement.textContent).toContain('no disponible'));
  });

  it('rechaza una respuesta incompleta', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ version: 'v0.2.0' }) }));
    const component = TestBed.createComponent(Version).componentInstance;
    await component.ngOnInit();
    expect(component.error).toBe(true);
  });
});
