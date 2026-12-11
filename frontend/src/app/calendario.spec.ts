import { TestBed } from '@angular/core/testing';
import { Calendario } from './calendario';

describe('Calendario mensual', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('presenta la habitación, su estado y las reservas en la tabla', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ mes: '2028-02', habitaciones: [{ id: 1, numero: '101', tipo: 'Doble', estado_operativo: 'En mantenimiento', reservas: [{ id: 2, entrada: '2028-02-01', salida: '2028-02-02', estado: 'Confirmada' }] }] }),
    }));
    const fixture = TestBed.createComponent(Calendario);
    fixture.componentInstance.mes = '2028-02';
    fixture.autoDetectChanges();
    await vi.waitFor(() => expect(fixture.nativeElement.querySelector('table')?.textContent).toContain('Confirmada'));
    const texto = fixture.nativeElement.querySelector('table').textContent as string;
    expect(texto).toContain('101');
    expect(texto).toContain('En mantenimiento');
  });

  it('muestra los días de febrero bisiesto y respeta la salida como fecha exclusiva', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ mes: '2028-02', habitaciones: [{ id: 1, numero: '101', tipo: 'Doble', estado_operativo: 'Disponible', reservas: [{ id: 2, entrada: '2028-01-31', salida: '2028-02-02', estado: 'Confirmada' }] }] }) }));
    const component = TestBed.createComponent(Calendario).componentInstance;
    component.mes = '2028-02';
    await component.buscar();
    expect(component.dias).toHaveLength(29);
    expect(component.reservasEnDia(component.habitaciones[0], '2028-02-01')).toHaveLength(1);
    expect(component.reservasEnDia(component.habitaciones[0], '2028-02-02')).toHaveLength(0);
  });

  it('no consulta meses inválidos y muestra los errores del servidor', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, json: async () => ({ message: 'Sesión vencida' }) });
    vi.stubGlobal('fetch', fetchMock);
    const component = TestBed.createComponent(Calendario).componentInstance;
    component.mes = '2028-13';
    await component.buscar();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(component.error).toContain('mes válido');
    component.mes = '2028-02';
    await component.buscar();
    expect(component.error).toBe('Sesión vencida');
    expect(component.cargando).toBe(false);
  });

  it('ignora respuestas antiguas cuando se consulta otro mes', async () => {
    let responderPrimera!: (value: unknown) => void;
    const primera = new Promise(resolve => { responderPrimera = resolve; });
    const fetchMock = vi.fn().mockReturnValueOnce(primera).mockResolvedValueOnce({ ok: true, json: async () => ({ mes: '2028-03', habitaciones: [] }) });
    vi.stubGlobal('fetch', fetchMock);
    const component = TestBed.createComponent(Calendario).componentInstance;
    component.mes = '2028-02';
    const consultaAnterior = component.buscar();
    component.mes = '2028-03';
    await component.buscar();
    responderPrimera({ ok: true, json: async () => ({ mes: '2028-02', habitaciones: [] }) });
    await consultaAnterior;
    expect(component.mesConsultado).toBe('2028-03');
    expect(component.dias).toHaveLength(31);
  });
});
