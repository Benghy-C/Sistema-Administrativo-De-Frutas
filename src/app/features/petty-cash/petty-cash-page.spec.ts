import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { AuthService } from '../../core/services/auth.service';
import { OperationsService } from '../../core/services/operations.service';
import { ToastService } from '../../core/services/toast.service';
import { PettyCashPage } from './petty-cash-page';
import { PettyCashService } from './petty-cash.service';

describe('Caja chica', () => {
  const cash = { pending: vi.fn(() => null), listExpenses: vi.fn(() => of([])), createExpense: vi.fn(() => of({ error: 0, numid: 1 })) };
  const categories = { categories: () => of([{ id: 1, nombre: 'Transporte', activa: true }]) };
  beforeEach(() => {
    vi.clearAllMocks(); cash.listExpenses.mockReturnValue(of([]));
    TestBed.configureTestingModule({ imports: [PettyCashPage], providers: [
      { provide: PettyCashService, useValue: cash }, { provide: OperationsService, useValue: categories },
      { provide: AuthService, useValue: { isAdmin: () => false } },
      { provide: ToastService, useValue: { success: vi.fn() } },
    ] });
  });
  it('requiere categoría activa y monto positivo antes de enviar', () => {
    const fixture = TestBed.createComponent(PettyCashPage); const page = fixture.componentInstance as any;
    page.expenseForm.patchValue({ description: 'Taxi', amount: '0', category: '1' });
    page.saveExpense(); expect(cash.createExpense).not.toHaveBeenCalled();
    page.expenseForm.patchValue({ amount: '15', category: '' });
    page.saveExpense(); expect(cash.createExpense).not.toHaveBeenCalled();
    page.expenseForm.patchValue({ category: '1' }); page.saveExpense();
    expect(cash.createExpense).toHaveBeenCalledWith(expect.objectContaining({ s_monto: 15, categoria_id: 1, operacion: expect.any(String) }));
    expect(page.expenseForm.controls.description.value).toBe('');
  });
  it('suma todo el resultado aunque se muestren cinco registros por página', () => {
    const fixture = TestBed.createComponent(PettyCashPage); const page = fixture.componentInstance as any;
    page.expenses.set(Array.from({ length: 6 }, (_, i) => ({ id: i + 1, amount: 0.1, description: 'Gasto' })));
    expect(page.total()).toBe(0.6); expect(page.visibleExpenses()).toHaveLength(5);
    page.goToPage(2); expect(page.visibleExpenses()).toHaveLength(1);
  });
  it('no consulta un período invertido', () => {
    const page = TestBed.createComponent(PettyCashPage).componentInstance as any;
    cash.listExpenses.mockClear(); page.filters.patchValue({ desde: '2026-10-15', hasta: '2026-10-01' });
    page.loadExpenses(); expect(cash.listExpenses).not.toHaveBeenCalled(); expect(page.error()).toContain('fecha de inicio');
  });
  it('no deja cifras anteriores visibles después de una consulta fallida', () => {
    const fixture = TestBed.createComponent(PettyCashPage); const page = fixture.componentInstance as any;
    cash.listExpenses.mockReturnValue(throwError(() => new Error('Sin conexión')));
    page.loadExpenses(); fixture.detectChanges();
    expect(page.expenses()).toEqual([]); expect(fixture.nativeElement.textContent).toContain('Sin conexión');
  });
});
