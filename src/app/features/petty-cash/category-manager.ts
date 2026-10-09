import { ChangeDetectionStrategy, Component, ElementRef, inject, input, output, signal, viewChild } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { ExpenseCategory, operationError, OperationsService } from '../../core/services/operations.service';

@Component({
  selector: 'app-category-manager',
  imports: [ReactiveFormsModule],
  templateUrl: './category-manager.html',
  styleUrl: './category-manager.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CategoryManager {
  readonly categories = input<ExpenseCategory[]>([]);
  readonly saved = output<void>();
  private readonly service = inject(OperationsService);
  protected readonly form = inject(FormBuilder).nonNullable.group({ nombre: '', activa: true });
  protected readonly editing = signal<number | null>(null);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly success = signal('');
  private readonly dialog = viewChild<ElementRef<HTMLDialogElement>>('categoryDialog');
  protected open(): void {
    this.cancel();
    this.error.set('');
    this.success.set('');
    this.dialog()?.nativeElement.showModal();
  }
  protected close(event?: Event): void {
    if (this.saving()) {
      event?.preventDefault();
      return;
    }
    this.dialog()?.nativeElement.close();
  }
  protected backdrop(event: MouseEvent): void {
    if (event.target !== this.dialog()?.nativeElement) return;
    const bounds = this.dialog()!.nativeElement.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) this.close();
  }
  protected edit(category: ExpenseCategory): void {
    this.editing.set(category.id); this.form.reset({ nombre: category.nombre, activa: category.activa });
    this.error.set(''); this.success.set('');
    this.dialog()?.nativeElement.querySelector('input')?.focus();
  }
  protected cancel(): void { this.editing.set(null); this.form.reset({ nombre: '', activa: true }); }
  protected save(): void {
    if (this.saving()) return;
    const value = this.form.getRawValue();
    if (!value.nombre.trim()) { this.error.set('Escribe el nombre de la categoría.'); return; }
    this.saving.set(true); this.error.set(''); this.success.set('');
    this.service.saveCategory({
      ...value, nombre: value.nombre.trim(), ...(this.editing() ? { id: this.editing()! } : {}),
    }).pipe(finalize(() => this.saving.set(false))).subscribe({
      next: () => { this.cancel(); this.success.set('Categoría guardada.'); this.saved.emit(); },
      error: error => this.error.set(operationError(error)),
    });
  }
}
