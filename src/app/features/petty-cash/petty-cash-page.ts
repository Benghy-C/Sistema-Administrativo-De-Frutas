import { LoadingLayout } from '../../core/components/loading-layout/loading-layout';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { finalize } from 'rxjs';

import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { PettyCashExpense, PettyCashService } from './petty-cash.service';
type ExpenseField = 'dateTime' | 'description' | 'amount';

@Component({
  selector: 'app-petty-cash-page',
  standalone: true,
  imports: [ReactiveFormsModule, LoadingLayout],
  templateUrl: './petty-cash-page.html',
  styleUrl: './petty-cash-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PettyCashPage {
  private readonly formBuilder = inject(FormBuilder);
  private readonly toastService = inject(ToastService);
  private readonly authService = inject(AuthService);
  private readonly pettyCashService = inject(PettyCashService);
  private readonly pageSize = 5;

  protected readonly now = this.getLocalDateTimeValue();
  protected readonly today = this.now.slice(0, 10);
  protected readonly expenses = signal<PettyCashExpense[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal(false);
  protected readonly currentPage = signal(1);
  protected readonly saving = signal(false);
  protected readonly errors = signal<Partial<Record<ExpenseField, string>>>({});
  private readonly filterRevision = signal(0);
  protected readonly filterForm = this.formBuilder.nonNullable.group({ date: this.today, search: '' });
  protected readonly expenseForm = this.formBuilder.nonNullable.group({ dateTime: this.now, description: '', amount: '' });

  protected readonly filteredExpenses = computed(() => {
    this.filterRevision();
    const { date, search } = this.filterForm.getRawValue();
    const query = this.normalize(search);
    return this.expenses().filter((expense) => {
      const matchesDate = !date || expense.dateTime.startsWith(date);
      return matchesDate && (!query || this.normalize(expense.description).includes(query));
    }).sort((first, second) => second.dateTime.localeCompare(first.dateTime));
  });
  protected readonly totalForFilter = computed(() => this.filteredExpenses().reduce((total, expense) => total + expense.amount, 0));
  protected readonly totalPages = computed(() => Math.max(1, Math.ceil(this.filteredExpenses().length / this.pageSize)));
  protected readonly visibleExpenses = computed(() => {
    const page = Math.min(this.currentPage(), this.totalPages());
    return this.filteredExpenses().slice((page - 1) * this.pageSize, page * this.pageSize);
  });
  protected readonly pageNumbers = computed(() => Array.from({ length: this.totalPages() }, (_, index) => index + 1));
  protected readonly resultsLabel = computed(() => {
    const total = this.filteredExpenses().length;
    return `${total} ${total === 1 ? 'registro' : 'registros'}`;
  });
  protected readonly totalLabel = computed(() => {
    this.filterRevision();
    return this.filterForm.controls.date.value === this.today ? 'Total gastado hoy' : `Total del ${this.formatDate(this.filterForm.controls.date.value)}`;
  });
  protected readonly latestExpense = computed(() => this.filteredExpenses()[0] ?? null);
  protected readonly formTitle = computed(() => 'Registrar nuevo gasto');
  protected readonly submitLabel = computed(() => 'Registrar gasto');

  protected readonly allExpensesDialogOpen = signal(false);
  protected readonly allExpenses = signal<PettyCashExpense[]>([]);
  protected readonly loadingAll = signal(false);
  protected readonly allExpensesCurrentPage = signal(1);
  protected readonly allExpensesTotalPages = computed(() => Math.max(1, Math.ceil(this.allExpenses().length / this.pageSize)));
  protected readonly visibleAllExpenses = computed(() => {
    const page = Math.min(this.allExpensesCurrentPage(), this.allExpensesTotalPages());
    return this.allExpenses().slice((page - 1) * this.pageSize, page * this.pageSize);
  });
  protected readonly allExpensesPageNumbers = computed(() => Array.from({ length: this.allExpensesTotalPages() }, (_, index) => index + 1));

  constructor() {
    this.loadExpenses();
  }

  protected openAllExpensesModal(): void {
    this.allExpensesDialogOpen.set(true);
    this.loadingAll.set(true);
    this.allExpenses.set([]);
    this.allExpensesCurrentPage.set(1);
    this.pettyCashService.listAllExpenses().pipe(finalize(() => this.loadingAll.set(false))).subscribe({
      next: (expenses) => this.allExpenses.set(expenses),
      error: () => this.toastService.error('Error al cargar todos los gastos.'),
    });
  }

  protected closeAllExpensesModal(): void {
    this.allExpensesDialogOpen.set(false);
  }

  protected goToAllExpensesPage(page: number): void {
    if (page >= 1 && page <= this.allExpensesTotalPages()) {
      this.allExpensesCurrentPage.set(page);
    }
  }

  protected applyFilters(): void {
    this.filterRevision.update((value) => value + 1);
    this.currentPage.set(1);
  }

  protected applyDateFilter(): void {
    this.applyFilters();
    this.loadExpenses();
  }

  protected resetToToday(): void {
    this.filterForm.reset({ date: this.today, search: '' });
    this.filterRevision.update((value) => value + 1);
    this.currentPage.set(1);
    this.loadExpenses();
  }

  protected saveExpense(): void {
    if (this.saving()) return;
    const value = this.expenseForm.getRawValue();
    const amount = Number(value.amount);
    const errors: Partial<Record<ExpenseField, string>> = {};
    if (!value.dateTime) errors.dateTime = 'Selecciona la fecha y hora del gasto.';
    else if (value.dateTime > this.getLocalDateTimeValue()) errors.dateTime = 'La fecha y hora no puede ser futura.';
    if (!value.description.trim()) errors.description = 'Ingresa una descripción para el gasto.';
    if (!Number.isFinite(amount) || amount <= 0) errors.amount = 'Ingresa un monto mayor a S/ 0.00.';
    if (Object.keys(errors).length) {
      this.errors.set(errors);
      this.focusFirstInvalid();
      return;
    }

    const userId = this.authService.currentUser()?.id;
    if (!Number.isFinite(userId)) {
      this.toastService.error('No se pudo identificar al usuario autenticado para registrar el gasto.');
      return;
    }

    this.saving.set(true);
    this.pettyCashService.createExpense({
      s_monto: amount,
      s_desc: value.description.trim(),
      s_id_user: userId!,
      s_fecha: this.toBackendDateTime(value.dateTime),
    }).pipe(finalize(() => this.saving.set(false))).subscribe({
      next: (response) => {
        if (Number(response.error) !== 0) {
          this.toastService.error(String(response.mensa ?? 'No se pudo registrar el gasto.'));
          return;
        }

        const expenseDate = value.dateTime.slice(0, 10);
        this.filterForm.patchValue({ date: expenseDate, search: '' });
        this.applyFilters();
        this.clearForm();
        this.toastService.success(String(response.mensa ?? 'Gasto registrado correctamente.'));
        this.loadExpenses(expenseDate);
      },
      error: () => this.toastService.error('No se pudo registrar el gasto. Inténtalo nuevamente.'),
    });
  }

  protected clearForm(): void {
    this.errors.set({});
    this.expenseForm.reset({ dateTime: this.getLocalDateTimeValue(), description: '', amount: '' });
  }

  protected goToPage(page: number): void { if (page >= 1 && page <= this.totalPages()) this.currentPage.set(page); }
  protected formatAmountInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const formattedValue = this.formatMoneyChange(input.value);
    input.value = formattedValue;
    input.setSelectionRange(formattedValue.length, formattedValue.length);
    this.expenseForm.controls.amount.setValue(formattedValue, { emitEvent: false });
    this.clearError('amount');
  }
  protected formatAmountBlur(event: Event): void {
    const input = event.target as HTMLInputElement;
    const normalizedValue = this.normalizeMoneyValue(input.value);
    input.value = normalizedValue;
    this.expenseForm.controls.amount.setValue(normalizedValue, { emitEvent: false });
    this.clearError('amount');
  }
  protected clearError(field: ExpenseField): void { this.errors.update((errors) => { const next = { ...errors }; delete next[field]; return next; }); }
  protected readonly hasErrors = computed(() => Object.keys(this.errors()).length > 0);
  protected focusDescription(): void { document.getElementById('petty-cash-description')?.focus(); }
  protected errorFor(field: ExpenseField): string | undefined { return this.errors()[field]; }
  protected formatMoney(value: number): string { return new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' }).format(value); }
  protected formatDate(value: string): string { if (!value) return 'todas las fechas'; return new Intl.DateTimeFormat('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(`${value}T00:00:00`)); }
  protected formatTime(value: string): string { return new Intl.DateTimeFormat('es-PE', { hour: '2-digit', minute: '2-digit', hour12: true }).format(new Date(value)); }

  protected loadExpenses(date = this.filterForm.controls.date.value): void {
    if (!date) {
      this.expenses.set([]);
      return;
    }

    this.loading.set(true);
    this.loadError.set(false);
    this.pettyCashService.listExpenses(date).pipe(finalize(() => this.loading.set(false))).subscribe({
      next: (expenses) => {
        this.expenses.set(expenses);
        this.currentPage.set(1);
      },
      error: () => {
        this.expenses.set([]);
        this.loadError.set(true);
      },
    });
  }

  private focusFirstInvalid(): void {
    requestAnimationFrame(() => ['petty-cash-date-time', 'petty-cash-description', 'petty-cash-amount'].map((id) => document.getElementById(id)).find((element): element is HTMLElement => element instanceof HTMLElement && element.getAttribute('aria-invalid') === 'true')?.focus());
  }

  private normalize(value: string): string { return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toLowerCase(); }
  private toBackendDateTime(value: string): string { return `${value.replace('T', ' ')}:00`; }
  private formatMoneyChange(value: string): string { const digits = value.replace(/\D/g, ''); if (digits.length <= 2) return digits; return (Number(digits) / 100).toFixed(2); }
  private normalizeMoneyValue(value: string): string { if (!value) return ''; const amount = Number(value); return Number.isFinite(amount) ? amount.toFixed(2) : ''; }
  private getLocalDateTimeValue(date = new Date()): string { const offset = date.getTimezoneOffset() * 60_000; return new Date(date.getTime() - offset).toISOString().slice(0, 16); }
}
