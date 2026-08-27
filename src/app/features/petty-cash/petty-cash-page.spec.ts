import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';

import { ToastService } from '../../core/services/toast.service';
import { PettyCashPage } from './petty-cash-page';

describe('PettyCashPage', () => {
  const toast = { success: vi.fn(), error: vi.fn(), info: vi.fn() };

  async function createPage() {
    await TestBed.configureTestingModule({ imports: [PettyCashPage], providers: [provideRouter([]), { provide: ToastService, useValue: toast }] }).compileComponents();
    const fixture = TestBed.createComponent(PettyCashPage);
    fixture.detectChanges();
    return fixture;
  }

  it('inicializa el formulario con fecha y hora local', async () => {
    const fixture = await createPage();
    const component = fixture.componentInstance as any;
    expect(component.expenseForm.controls.dateTime.value).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
    expect(component.filterForm.controls.date.value).toBe(component.today);
  });

  it('valida y registra un gasto localmente', async () => {
    const fixture = await createPage();
    const component = fixture.componentInstance as any;
    component.saveExpense();
    fixture.detectChanges();
    expect(component.errorFor('description')).toContain('descripción');

    component.expenseForm.patchValue({ description: 'Almuerzo', amount: '25.50' });
    component.saveExpense();
    fixture.detectChanges();
    expect(component.expenses()).toHaveLength(1);
    expect(component.totalForFilter()).toBe(25.5);
    expect(toast.success).toHaveBeenCalledWith('Gasto registrado correctamente.');
  });

  it('aplica al monto la misma máscara monetaria del precio por caja', async () => {
    const fixture = await createPage();
    const component = fixture.componentInstance as any;
    const amountInput = document.createElement('input');
    amountInput.value = '1234';

    component.formatAmountInput({ target: amountInput });
    expect(amountInput.value).toBe('12.34');
    expect(component.expenseForm.controls.amount.value).toBe('12.34');

    component.formatAmountBlur({ target: amountInput });
    expect(amountInput.value).toBe('12.34');
  });

  it('filtra gastos por descripción y pagina de cinco en cinco', async () => {
    const fixture = await createPage();
    const component = fixture.componentInstance as any;
    component.expenses.set(Array.from({ length: 6 }, (_, index) => ({ id: index + 1, dateTime: `${component.today}T1${index}:00`, description: index === 5 ? 'Transporte' : `Gasto ${index + 1}`, amount: 10 })));
    fixture.detectChanges();
    expect(component.visibleExpenses()).toHaveLength(5);
    component.filterForm.controls.search.setValue('transporte');
    component.applyFilters();
    expect(component.visibleExpenses()).toHaveLength(1);
  });
});
