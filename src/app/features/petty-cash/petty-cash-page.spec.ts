import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { PettyCashPage } from './petty-cash-page';
import { CreatePettyCashExpenseRequest, CreatePettyCashExpenseResponse, PettyCashExpense, PettyCashService } from './petty-cash.service';

describe('PettyCashPage', () => {
  const toast = { success: vi.fn(), error: vi.fn(), info: vi.fn() };
  const auth = { currentUser: vi.fn(() => ({ id: 7, name: 'Usuario de prueba' })) };
  const pettyCash = {
    listExpenses: vi.fn<(date: string) => Observable<PettyCashExpense[]>>(() => of([])),
    createExpense: vi.fn<(request: CreatePettyCashExpenseRequest) => Observable<CreatePettyCashExpenseResponse>>(() => of({ mensa: 'Compra chica registrado correctamente', error: 0, numid: 0 })),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    auth.currentUser.mockReturnValue({ id: 7, name: 'Usuario de prueba' });
    pettyCash.listExpenses.mockReturnValue(of([]));
    pettyCash.createExpense.mockReturnValue(of({ mensa: 'Compra chica registrado correctamente', error: 0, numid: 0 }));
  });

  async function createPage() {
    await TestBed.configureTestingModule({ imports: [PettyCashPage], providers: [provideRouter([]), { provide: ToastService, useValue: toast }, { provide: AuthService, useValue: auth }, { provide: PettyCashService, useValue: pettyCash }] }).compileComponents();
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

  it('carga los gastos persistidos al iniciar', async () => {
    pettyCash.listExpenses.mockReturnValueOnce(of([{ id: 1, dateTime: '2026-09-04 10:30:00', description: 'Almuerzo', amount: 25.5 }]));
    const fixture = await createPage();
    const component = fixture.componentInstance as any;

    expect(pettyCash.listExpenses).toHaveBeenCalledWith(component.today);
    expect(component.expenses()).toHaveLength(1);
  });

  it('valida y registra un gasto mediante el servicio', async () => {
    const fixture = await createPage();
    const component = fixture.componentInstance as any;
    component.saveExpense();
    fixture.detectChanges();
    expect(component.errorFor('description')).toContain('descripción');

    component.expenseForm.patchValue({ description: 'Almuerzo', amount: '25.50' });
    component.saveExpense();
    fixture.detectChanges();
    expect(pettyCash.createExpense).toHaveBeenCalledWith(expect.objectContaining({ s_monto: 25.5, s_desc: 'Almuerzo', s_id_user: 7 }));
    expect(pettyCash.listExpenses).toHaveBeenCalledTimes(2);
    expect(toast.success).toHaveBeenCalledWith('Compra chica registrado correctamente');
  });

  it('muestra un error si no puede cargar el historial', async () => {
    pettyCash.listExpenses.mockReturnValueOnce(throwError(() => new Error('Sin conexión')));
    const fixture = await createPage();
    const component = fixture.componentInstance as any;

    expect(component.loadError()).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('No se pudo cargar el historial');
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
