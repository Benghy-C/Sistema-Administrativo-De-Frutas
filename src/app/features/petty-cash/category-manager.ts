import { confirmDiscard } from '../../core/form-validation';
import { FormFeedback } from '../../core/form-feedback';
import { ChangeDetectionStrategy, Component, ElementRef, inject, input, output, signal, viewChild } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { ExpenseCategory, operationError, OperationsService } from '../../core/services/operations.service';

@Component({
  selector: 'app-category-manager',
  imports: [FormFeedback, ReactiveFormsModule],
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
    this.cancel(false);
    this.error.set('');
    this.success.set('');
    this.dialog()?.nativeElement.showModal();
  }
  protected async close(event?: Event): Promise<void> {
    if (this.saving()) {
      event?.preventDefault();
      return;
    }
    event?.preventDefault();
    if (this.form.dirty && !(await confirmDiscard(true))) return;
    this.dialog()?.nativeElement.close();
  }
  protected backdrop(event: MouseEvent): void {
    if (event.target !== this.dialog()?.nativeElement) return;
    const bounds = this.dialog()!.nativeElement.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) this.close();
  }
  protected async edit(category: ExpenseCategory): Promise<void> {
    if (this.form.dirty && !(await confirmDiscard(true))) return;
    this.editing.set(category.id); this.form.reset({ nombre: category.nombre, activa: category.activa });
    this.error.set(''); this.success.set('');
    this.dialog()?.nativeElement.querySelector('input')?.focus();
  }
  protected async cancel(ask = true): Promise<void> { if (ask && this.form.dirty && !(await confirmDiscard(true))) return; this.editing.set(null); this.form.reset({ nombre: '', activa: true }); }
  protected save(): void {
    if (this.saving()) return;
    const value = this.form.getRawValue();
    if (!value.nombre.trim()) { this.error.set('Escribe el nombre de la categoría.'); return; }
    const nombre = value.nombre.trim().replace(/\s+/g, ' ');
    if (nombre.length > 80) { this.error.set('El nombre admite hasta 80 caracteres.'); return; }
    const duplicate = this.categories().find(item => item.id !== this.editing() && item.nombre.toLocaleLowerCase('es-PE') === nombre.toLocaleLowerCase('es-PE'));
    if (duplicate) {
      this.error.set(duplicate.activa ? 'Ya existe una categoría con ese nombre.' : 'Ya existe una categoría inactiva con ese nombre. Puedes activarla desde la lista.');
      return;
    }
    const previous = this.categories().find(item => item.id === this.editing());
    if (previous?.activa && !value.activa && !window.confirm('Esta categoría dejará de estar disponible para nuevos gastos. Los gastos anteriores se conservarán. ¿Quieres desactivarla?')) return;
    this.saving.set(true); this.error.set(''); this.success.set('');
    this.service.saveCategory({
      ...value, nombre, ...(this.editing() ? { id: this.editing()! } : {}),
    }).pipe(finalize(() => this.saving.set(false))).subscribe({
      next: () => { this.cancel(false); this.success.set('Categoría guardada.'); this.saved.emit(); },
      error: error => this.error.set(operationError(error)),
    });
  }
}
