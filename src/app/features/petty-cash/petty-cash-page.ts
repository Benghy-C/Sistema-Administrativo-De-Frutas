import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal, ViewChild } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';

import { ToastService } from '../../core/services/toast.service';

interface PettyCashExpense { id: number; dateTime: string; description: string; amount: number; }
type ExpenseField = 'dateTime' | 'description' | 'amount';

@Component({
  selector: 'app-petty-cash-page',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './petty-cash-page.html',
  styleUrl: './petty-cash-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PettyCashPage {
  @ViewChild('deleteDialog') private deleteDialog?: ElementRef<HTMLElement>;

  private readonly formBuilder = inject(FormBuilder);
  private readonly toastService = inject(ToastService);
  private readonly pageSize = 5;
  private deleteTrigger: HTMLElement | null = null;
  private nextId = 1;

  protected readonly now = this.getLocalDateTimeValue();
  protected readonly today = this.now.slice(0, 10);
  protected readonly expenses = signal<PettyCashExpense[]>([]);
  protected readonly currentPage = signal(1);
  protected readonly editingExpense = signal<PettyCashExpense | null>(null);
  protected readonly expenseToDelete = signal<PettyCashExpense | null>(null);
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
  protected readonly formTitle = computed(() => this.editingExpense() ? 'Editar gasto' : 'Registrar nuevo gasto');
  protected readonly submitLabel = computed(() => this.editingExpense() ? 'Guardar cambios' : 'Registrar gasto');

  protected applyFilters(): void { this.filterRevision.update((value) => value + 1); this.currentPage.set(1); }

  protected resetToToday(): void {
    this.filterForm.reset({ date: this.today, search: '' });
    this.filterRevision.update((value) => value + 1);
    this.currentPage.set(1);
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

    this.saving.set(true);
    const editing = this.editingExpense();
    const expense = { id: editing?.id ?? this.nextId++, dateTime: value.dateTime, description: value.description.trim(), amount };
    this.expenses.update((items) => editing ? items.map((item) => item.id === editing.id ? expense : item) : [...items, expense]);
    this.saving.set(false);
    this.clearForm();
    this.toastService.success(editing ? 'Gasto actualizado correctamente.' : 'Gasto registrado correctamente.');
  }

  protected editExpense(expense: PettyCashExpense): void {
    this.editingExpense.set(expense);
    this.errors.set({});
    this.expenseForm.setValue({ dateTime: expense.dateTime, description: expense.description, amount: expense.amount.toFixed(2) });
    requestAnimationFrame(() => document.getElementById('petty-cash-description')?.focus());
  }

  protected clearForm(): void {
    this.editingExpense.set(null);
    this.errors.set({});
    this.expenseForm.reset({ dateTime: this.getLocalDateTimeValue(), description: '', amount: '' });
  }

  protected requestDelete(expense: PettyCashExpense, trigger: EventTarget | null): void {
    this.deleteTrigger = trigger instanceof HTMLElement ? trigger : null;
    this.expenseToDelete.set(expense);
    requestAnimationFrame(() => this.deleteDialog?.nativeElement.querySelector<HTMLElement>('[data-delete-cancel]')?.focus());
  }

  protected closeDeleteDialog(): void {
    this.expenseToDelete.set(null);
    requestAnimationFrame(() => this.deleteTrigger?.focus());
  }

  protected confirmDelete(): void {
    const expense = this.expenseToDelete();
    if (!expense) return;
    this.expenses.update((items) => items.filter((item) => item.id !== expense.id));
    if (this.currentPage() > this.totalPages()) this.currentPage.set(this.totalPages());
    this.closeDeleteDialog();
    this.toastService.success('Gasto eliminado correctamente.');
  }

  protected handleDeleteDialogKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') { event.preventDefault(); this.closeDeleteDialog(); return; }
    if (event.key !== 'Tab') return;
    const dialog = this.deleteDialog?.nativeElement;
    if (!dialog) return;
    const focusable = Array.from(dialog.querySelectorAll<HTMLElement>('button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])'));
    const first = focusable[0]; const last = focusable.at(-1);
    if (!first || !last) return;
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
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

  private focusFirstInvalid(): void {
    requestAnimationFrame(() => ['petty-cash-date-time', 'petty-cash-description', 'petty-cash-amount'].map((id) => document.getElementById(id)).find((element): element is HTMLElement => element instanceof HTMLElement && element.getAttribute('aria-invalid') === 'true')?.focus());
  }

  private normalize(value: string): string { return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toLowerCase(); }
  private formatMoneyChange(value: string): string { const digits = value.replace(/\D/g, ''); if (digits.length <= 2) return digits; return (Number(digits) / 100).toFixed(2); }
  private normalizeMoneyValue(value: string): string { if (!value) return ''; const amount = Number(value); return Number.isFinite(amount) ? amount.toFixed(2) : ''; }
  private getLocalDateTimeValue(date = new Date()): string { const offset = date.getTimezoneOffset() * 60_000; return new Date(date.getTime() - offset).toISOString().slice(0, 16); }
}
