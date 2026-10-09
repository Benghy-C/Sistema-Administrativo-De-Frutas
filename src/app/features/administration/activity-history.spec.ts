import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ActivityRecord, OperationsService } from '../../core/services/operations.service';
import { ActivityHistory } from './activity-history';

const expense: ActivityRecord = {
  id: 8, entidad: 'gasto', registro_id: 2, accion: 'registrar', responsable: 'Test User',
  usuario_id: 1, created_at: '2026-10-09 07:21:30', motivo: null,
  antes: null, despues: { s_desc: 'Comida', s_monto: 23 },
};

describe('Referencias del historial', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ActivityHistory],
      providers: [{ provide: OperationsService, useValue: { history: () => of({ data: [expense], current_page: 1, last_page: 1, total: 1 }) } }],
    });
  });

  it('identifica el gasto de la misma manera en la tabla y en su detalle', () => {
    const fixture = TestBed.createComponent(ActivityHistory);
    fixture.detectChanges();
    const reference = fixture.nativeElement.querySelector('td[data-label="Registro"]');
    expect(reference.querySelector('strong').textContent).toBe('GAS-000002');
    expect(reference.querySelector('span').textContent).toBe('Comida');
    (fixture.componentInstance as any).selected.set(expense);
    fixture.detectChanges();
    const detail = fixture.nativeElement.querySelector('.history-operation .history-reference');
    expect(detail.querySelector('strong').textContent).toBe('GAS-000002');
    expect(detail.querySelector('span').textContent).toBe('Comida');
  });

  it('mantiene una referencia estable aunque falte la descripción y admite instantáneas antiguas', () => {
    const page = TestBed.createComponent(ActivityHistory).componentInstance as any;
    expect(page.reference({ ...expense, despues: null })).toBe('GAS-000002');
    expect(page.expenseDescription({ ...expense, despues: null, antes: JSON.stringify({ descripcion: ' Taxi ' }) })).toBe('Taxi');
    expect(page.expenseDescription({ ...expense, despues: {}, antes: null })).toBeNull();
    expect(page.reference({ ...expense, entidad: 'venta' })).toBe('ENV-000002');
    expect(page.reference({ ...expense, entidad: 'perdida' })).toBe('PER-000002');
  });
});
