import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs';
import { MaturationLot, MaturationLotDetail } from '../maturation-chamber';
import { lossError, LossesService, LossRequest, lossToday } from './losses.service';

@Component({
  selector: 'app-loss-register',
  imports: [ReactiveFormsModule],
  templateUrl: './loss-register.html',
  styleUrl: './loss-register.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LossRegister {
  readonly lot = input.required<MaturationLot>();
  readonly detail = input.required<MaturationLotDetail>();
  readonly saved = output<void>();
  readonly back = output<void>();
  readonly busyChange = output<boolean>();
  private readonly service = inject(LossesService);
  private readonly builder = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly today = lossToday();
  protected readonly qualities = ['A', 'B', 'C'] as const;
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly pending = signal<LossRequest | null>(null);
  protected readonly form = this.builder.nonNullable.group({
    quality: ['A' as 'A' | 'B' | 'C', Validators.required],
    quantity: [null as number | null, [Validators.required, Validators.min(1)]],
    date: [this.today, Validators.required],
    reason: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(500)]],
  });
  protected readonly quality = signal<'A' | 'B' | 'C'>('A');
  protected readonly available = computed(() => this.detail()[`tipo${this.quality()}`]);
  protected quantity(quality: 'A' | 'B' | 'C'): number {
    return this.detail()[`tipo${quality}`];
  }

  constructor() {
    try { this.pending.set(this.service.pending()); }
    catch (error) { this.error.set(lossError(error)); }
    this.form.controls.quality.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(quality => this.quality.set(quality));
  }

  protected save(): void {
    if (this.saving()) return;
    const value = this.form.getRawValue();
    this.form.markAllAsTouched();
    if (this.form.invalid || !Number.isInteger(value.quantity)
      || Number(value.quantity) > this.available() || value.date > this.today
      || value.reason.trim().length < 3) {
      this.error.set('Revisa la cantidad, la fecha y el motivo antes de registrar la pérdida.');
      return;
    }
    const camaraId = this.detail().camaraId;
    if (!camaraId) {
      this.error.set('Actualiza el backend y vuelve a consultar el lote antes de registrar pérdidas.');
      return;
    }
    this.submit({
      camara_id: camaraId, calidad: value.quality, cantidad: Number(value.quantity),
      fecha: value.date, motivo: value.reason.trim(), operacion: crypto.randomUUID(),
    });
  }

  protected retry(): void {
    const pending = this.pending();
    if (pending) this.submit(pending);
  }

  private submit(request: LossRequest): void {
    if (this.saving()) return;
    this.error.set(''); this.saving.set(true); this.busyChange.emit(true);
    try {
      this.service.create(request).pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => { this.saving.set(false); this.busyChange.emit(false); }),
      ).subscribe({
        next: () => { this.pending.set(null); this.saved.emit(); },
        error: error => { this.pending.set(this.service.pending()); this.error.set(lossError(error)); },
      });
    } catch (error) {
      this.saving.set(false); this.busyChange.emit(false); this.error.set(lossError(error));
    }
  }
}
