import { NumericInput } from '../../core/numeric-input';
import { confirmDiscard, decimalAmount, trimmedRequired } from '../../core/form-validation';
import { FormFeedback } from '../../core/form-feedback';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize, Subject, takeUntil } from 'rxjs';
import { LoadingLayout } from '../../core/components/loading-layout/loading-layout';
import { AuthService } from '../../core/services/auth.service';
import { ExpenseCategory, limaDateTime, operationError, OperationsService } from '../../core/services/operations.service';
import { ToastService } from '../../core/services/toast.service';
import { CategoryManager } from './category-manager';
import { CreatePettyCashExpenseRequest, PettyCashExpense, PettyCashService } from './petty-cash.service';

@Component({
  selector: 'app-petty-cash-page',
  imports: [NumericInput, FormFeedback, ReactiveFormsModule, LoadingLayout, CategoryManager],
  templateUrl: './petty-cash-page.html',
  styleUrls: ['./petty-cash-page.scss', '../../core/styles/select-fields.scss', '../../core/styles/list-density.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PettyCashPage {
  private readonly service = inject(PettyCashService);
  private readonly operations = inject(OperationsService);
  private readonly builder = inject(FormBuilder);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly reload = new Subject<void>();
  protected readonly auth = inject(AuthService);
  protected readonly today = limaDateTime().slice(0, 10);
  protected readonly now = limaDateTime();
  protected readonly filters = this.builder.nonNullable.group({
    desde: this.today, hasta: this.today, buscar: '', categoria_id: '',
  });
  protected readonly expenseForm = this.builder.nonNullable.group({
    dateTime: [this.now, [Validators.required, control => control.value > limaDateTime() ? { futureDate: true } : null]],
    description: ['', [trimmedRequired, Validators.maxLength(120)]],
    amount: ['', [Validators.required, decimalAmount(999999999, 0.01)]],
    category: ['', Validators.required],
  });
  protected readonly expenses = signal<PettyCashExpense[]>([]);
  protected readonly categories = signal<ExpenseCategory[]>([]);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly formError = signal('');
  protected readonly categoryError = signal('');
  protected readonly pending = signal<CreatePettyCashExpenseRequest | null>(null);
  protected readonly currentPage = signal(1);
  protected readonly total = computed(() => this.expenses().reduce((sum, item) => sum + Math.round(item.amount * 100), 0) / 100);
  protected readonly pages = computed(() => Array.from({ length: Math.max(1, Math.ceil(this.expenses().length / 5)) }, (_, i) => i + 1));
  protected readonly visible = computed(() => this.expenses().slice((this.currentPage() - 1) * 5, this.currentPage() * 5));
  protected readonly visibleExpenses = this.visible;
  protected readonly activeCategories = computed(() => this.categories().filter(item => item.activa));
  protected readonly money = (value: number) => new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' }).format(value);
  protected readonly date = (value: string) => value ? value.slice(0, 10).split('-').reverse().join('/') + ' ' + value.slice(11, 16) : 'Sin registrar';

  constructor() {
    try { this.pending.set(this.service.pending()); } catch (error) { this.formError.set(operationError(error, 'No se pudo confirmar el gasto. Reintenta el registro para conocer el resultado.')); }
    this.loadCategories();
    this.loadExpenses();
  }
  protected loadCategories(): void {
    this.categoryError.set('');
    this.operations.categories().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: items => this.categories.set(items),
      error: error => this.categoryError.set(operationError(error)),
    });
  }
  protected loadExpenses(): void {
    const filters = this.filters.getRawValue();
    if (!filters.desde || !filters.hasta || filters.desde > filters.hasta) {
      this.error.set(!filters.desde ? 'Indica la fecha de inicio.' : !filters.hasta ? 'Indica la fecha de fin.' : 'La fecha de inicio no puede ser posterior a la fecha de fin.');
      return;
    }
    this.reload.next();
    this.loading.set(true);
    this.error.set('');
    this.service.listExpenses(filters).pipe(
      takeUntil(this.reload), takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loading.set(false)),
    ).subscribe({
      next: items => { this.expenses.set(items); this.currentPage.set(1); },
      error: error => { this.expenses.set([]); this.error.set(operationError(error)); },
    });
  }
  protected reset(): void {
    this.filters.reset({ desde: this.today, hasta: this.today, buscar: '', categoria_id: '' });
    this.loadExpenses();
  }
  protected saveExpense(): void {
    if (this.saving() || this.pending()) return;
    const value = this.expenseForm.getRawValue();
    this.expenseForm.markAllAsTouched();
    const amount = Number(value.amount);
    if (this.expenseForm.invalid || !value.dateTime || value.dateTime > limaDateTime()
      || !value.description.trim() || value.description.trim().length > 120
      || !Number.isFinite(amount) || amount <= 0 || amount > 999999999
      || Math.abs(amount * 100 - Math.round(amount * 100)) > 0.00001
      || !this.activeCategories().some(item => item.id === Number(value.category))) {
      this.formError.set(!this.activeCategories().some(item => item.id === Number(value.category))
        ? 'Selecciona una categoría activa para el gasto.' : 'Revisa los campos marcados antes de guardar el gasto.');
      return;
    }
    this.submit({
      s_monto: amount, s_desc: value.description.trim(),
      s_fecha: value.dateTime.replace('T', ' ') + ':00',
      categoria_id: Number(value.category), operacion: crypto.randomUUID(),
    });
  }
  protected retry(): void {
    const pending = this.pending();
    if (pending && !this.saving()) this.submit(pending);
  }
  private submit(request: CreatePettyCashExpenseRequest): void {
    this.saving.set(true);
    this.formError.set('');
    try {
      this.service.createExpense(request).pipe(
        takeUntilDestroyed(this.destroyRef), finalize(() => this.saving.set(false)),
      ).subscribe({
        next: () => {
          this.saving.set(false);
          this.pending.set(null);
          this.clearForm(false);
          this.filters.reset({
            desde: request.s_fecha.slice(0, 10), hasta: request.s_fecha.slice(0, 10),
            buscar: '', categoria_id: '',
          });
          this.toast.success('Gasto registrado.');
          this.loadExpenses();
        },
        error: error => {
          this.pending.set(this.service.pending());
          this.formError.set(operationError(error, 'No se pudo confirmar el gasto. Reintenta el registro para conocer el resultado.'));
        },
      });
    } catch (error) { this.saving.set(false); this.formError.set(operationError(error, 'No se pudo confirmar el gasto. Reintenta el registro para conocer el resultado.')); }
  }
  protected async clearForm(ask = true): Promise<void> {
    if (this.saving() || this.pending()) return;
    if (ask && this.expenseForm.dirty && !(await confirmDiscard(true))) return;
    this.expenseForm.reset({ dateTime: limaDateTime(), description: '', amount: '', category: '' });
    this.formError.set('');
  }
  protected goToPage(page: number): void {
    if (page >= 1 && page <= this.pages().length) this.currentPage.set(page);
  }
}
