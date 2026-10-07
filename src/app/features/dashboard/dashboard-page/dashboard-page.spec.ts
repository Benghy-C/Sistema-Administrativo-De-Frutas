import { ComponentFixture, TestBed } from '@angular/core/testing';

import { DashboardPage } from './dashboard-page';

describe('DashboardPage', () => {
  let component: DashboardPage;
  let fixture: ComponentFixture<DashboardPage>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DashboardPage],
    }).compileComponents();

    fixture = TestBed.createComponent(DashboardPage);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('calcula los indicadores a partir de las mismas series de los gráficos', () => {
    expect(component.salesTotal).toBe(301500);
    expect(component.lossTotal).toBe(14500);
    expect(component.qualityTotal).toBe(900);
    expect(component.suppliedTotal).toBe(1890);
    expect(component.monthlyRows[0]).toEqual({ label: 'Ene', sales: 15000, losses: 1200 });
    expect(component.qualityRows.map(row => row.percentage)).toEqual([50, 33, 17]);
    expect(component.expenseRows.map(row => row.value)).toEqual([45, 25, 20, 10]);
  });

  it('permite consultar las cifras de los gráficos sin depender del canvas', () => {
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelectorAll('.chart-data').length).toBe(2);
    expect(element.querySelectorAll('.chart-data tbody tr').length).toBe(18);
    expect(element.querySelectorAll('.distribution-list li').length).toBe(7);
    expect(element.querySelector('.chart-center')).toBeNull();
  });
});
