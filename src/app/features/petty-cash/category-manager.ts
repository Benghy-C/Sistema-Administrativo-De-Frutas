import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { ExpenseCategory, operationError, OperationsService } from '../../core/services/operations.service';

@Component({
  selector: 'app-category-manager',
  imports: [ReactiveFormsModule],
  template: `
    <details class="category-editor">
      <summary>Categorías de gastos</summary>
      <p>Crea o edita categorías. Inactivarlas conserva los gastos anteriores.</p>
      <form [formGroup]="form" (ngSubmit)="save()">
        <label>Nombre<input formControlName="nombre" maxlength="80" required /></label>
        <label class="category-check"><input type="checkbox" formControlName="activa" /> Activa</label>
        <button type="submit" [disabled]="saving()">{{ editing() ? 'Guardar categoría' : 'Agregar categoría' }}</button>
        @if (editing()) { <button type="button" (click)="cancel()">Cancelar edición</button> }
      </form>
      @if (error()) { <p role="alert" class="category-error">{{ error() }}</p> }
      @if (success()) { <p role="status">{{ success() }}</p> }
      <ul>@for (category of categories(); track category.id) {
        <li><span>{{ category.nombre }} <small>{{ category.activa ? 'Activa' : 'Inactiva' }}</small></span>
          <button type="button" (click)="edit(category)" [disabled]="saving()" [attr.aria-label]="'Editar categoría ' + category.nombre">Editar</button>
        </li>
      } @empty { <li>No hay categorías registradas.</li> }</ul>
    </details>
  `,
  styles: `
    :host { display:block; margin-top:1.25rem; }
    .category-editor { border-top:1px solid var(--border-default); padding-top:1rem; }
    summary { cursor:pointer; font-weight:700; color:var(--brand-green); }
    p { font-size:.875rem; line-height:1.5; color:var(--text-muted); }
    form { display:flex; align-items:end; flex-wrap:wrap; gap:.75rem; }
    label { display:grid; gap:.4rem; font-size:.8rem; font-weight:700; flex:1; }
    input:not([type=checkbox]) { min-height:2.75rem; width:100%; border:1px solid var(--border-default); border-radius:.5rem; background:var(--surface-panel); color:var(--text-strong); padding:.6rem; }
    .category-check { cursor:pointer; display:flex; align-items:center; flex:0 0 auto; min-height:2.75rem; }
    .category-check input { width:1.1rem; height:1.1rem; margin:0 .15rem 0 0; accent-color:var(--brand-green); cursor:pointer; }
    input:not([type=checkbox]) { font:inherit; font-size:.875rem; font-weight:400; }
    button { font-family:inherit; font-size:.875rem; min-height:2.75rem; border:1px solid var(--border-default); border-radius:.5rem; background:var(--surface-panel); color:var(--brand-green); padding:.6rem .8rem; font-weight:700; cursor:pointer; }
    button:disabled { opacity:.5; cursor:wait; }
    ul { list-style:none; padding:0; }
    li { display:flex; justify-content:space-between; gap:1rem; align-items:center; border-bottom:1px solid var(--border-default); padding:.5rem 0; font-size:.875rem; }
    small { display:block; color:var(--text-muted); margin-top:.2rem; }
    .category-error { color:var(--error); }
    input:focus-visible, button:focus-visible, summary:focus-visible { outline:3px solid var(--focus-ring); outline-offset:2px; }
  `,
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
  protected edit(category: ExpenseCategory): void {
    this.editing.set(category.id); this.form.reset({ nombre: category.nombre, activa: category.activa });
    this.error.set(''); this.success.set('');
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
