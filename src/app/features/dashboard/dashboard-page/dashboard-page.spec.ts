import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { vi } from 'vitest';
import { Indicators, OperationsService } from '../../../core/services/operations.service';
import { DashboardPage } from './dashboard-page';

describe('Indicadores reales', () => {
  let response: Subject<Indicators>;
  const service = { indicators: vi.fn() };
  beforeEach(() => {
    response = new Subject<Indicators>(); service.indicators.mockReturnValue(response);
    TestBed.configureTestingModule({ imports: [DashboardPage], providers: [{ provide: OperationsService, useValue: service }] });
  });
  it('no muestra cifras de ejemplo antes de recibir los datos', () => {
    const fixture = TestBed.createComponent(DashboardPage); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.dashboard-metrics')).toBeNull();
    expect((fixture.componentInstance as any).loading()).toBe(true);
  });
  it('mantiene separadas las pérdidas en cajas de los importes monetarios', () => {
    const page = TestBed.createComponent(DashboardPage).componentInstance as any;
    response.next({ periodo: { desde: '2026-10-01', hasta: '2026-10-08' },
      totales: { compras: 100, envios: 70, perdidas: 2, gastos: 15 },
      meses: [{ mes: '2026-10', compras: 100, envios: 70, perdidas: 2, gastos: 15 }],
      calidades: { A: 2, B: 2, C: 0 }, proveedores: [], categorias: [], nota: '' });
    expect(page.data().totales.perdidas).toBe(2);
    expect(page.monthly().datasets.map((row: { label: string }) => row.label)).toEqual(['Compras', 'Envíos', 'Gastos']);
    expect(page.qualityTotal()).toBe(4);
  });
  it('rechaza el período invertido antes de consultar', () => {
    const page = TestBed.createComponent(DashboardPage).componentInstance as any;
    service.indicators.mockClear(); page.filters.patchValue({ desde: '2026-10-15', hasta: '2026-10-01' });
    page.load(); expect(service.indicators).not.toHaveBeenCalled(); expect(page.error()).toContain('período');
  });
});
