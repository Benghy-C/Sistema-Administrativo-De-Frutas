import { ChangeDetectionStrategy, Component, DestroyRef, inject, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { finalize, Subject, takeUntil } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { LoadingLayout } from '../../../core/components/loading-layout/loading-layout';
import { lossError, LossesService, LossPage, LossRequest } from './losses.service';

@Component({
  selector: 'app-loss-list',
  imports: [ReactiveFormsModule, LoadingLayout],
  templateUrl: './loss-list.html',
  styleUrls: ['../../cash/orders/orders-page.scss', './loss-list.scss', '../../../core/styles/select-fields.scss', '../../../core/styles/list-density.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LossList {
  readonly stockChanged = output<void>();
  private readonly service = inject(LossesService);
  private readonly auth = inject(AuthService);
  private readonly builder = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly reload = new Subject<void>();
  protected readonly page = signal<LossPage | null>(null);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly pending = signal<LossRequest | null>(null);
  protected readonly success = signal('');
  protected readonly canRegister = this.auth.isAdmin();
  protected readonly filters = this.builder.nonNullable.group({ buscar: '', desde: '', hasta: '', calidad: '' });
  protected readonly lotCode = (id: number) => `LOT-${String(id).padStart(4, '0')}`;
  protected readonly date = (value: string) => value.slice(0, 10).split('-').reverse().join('/');
  protected readonly pages = () => Array.from({ length: this.page()?.last_page ?? 0 }, (_, index) => index + 1);

  constructor() {
    try { this.pending.set(this.service.pending()); }
    catch (error) { this.error.set(lossError(error)); }
    this.load();
  }

  protected load(page = 1): void {
    const filters = this.filters.getRawValue();
    if (filters.desde && filters.hasta && filters.desde > filters.hasta) {
      this.error.set('La fecha de inicio no puede ser posterior a la fecha de fin.');
      return;
    }
    this.reload.next(); this.loading.set(true); this.error.set('');
    this.page.set(null);
    this.service.list({ ...filters, page }).pipe(
      takeUntil(this.reload), takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loading.set(false)),
    ).subscribe({ next: page => this.page.set(page), error: error => this.error.set(lossError(error)) });
  }

  protected clear(): void {
    this.filters.reset({ buscar: '', desde: '', hasta: '', calidad: '' }); this.load();
  }

  protected retry(): void {
    const pending = this.pending();
    if (!pending || this.saving()) return;
    this.saving.set(true); this.error.set('');
    try {
      this.service.create(pending).pipe(
        takeUntilDestroyed(this.destroyRef), finalize(() => this.saving.set(false)),
      ).subscribe({
        next: () => {
          this.pending.set(null); this.success.set('Pérdida registrada.');
          this.stockChanged.emit(); this.load();
        },
        error: error => { this.pending.set(this.service.pending()); this.error.set(lossError(error)); },
      });
    } catch (error) { this.saving.set(false); this.error.set(lossError(error)); }
  }
}
