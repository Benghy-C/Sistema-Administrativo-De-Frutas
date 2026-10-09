import { ChangeDetectionStrategy, Component, computed, DestroyRef, ElementRef, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { finalize, Subject, takeUntil } from 'rxjs';
import { TableSkeleton } from '../../../core/components/table-skeleton/table-skeleton';
import { limaDateTime, pageNumbers, operationError, OperationsService, ReportPage } from '../../../core/services/operations.service';
import { downloadReportPdf, reportValue } from './report-pdf';

@Component({
  selector: 'app-reports',
  imports: [ReactiveFormsModule, TableSkeleton],
  templateUrl: './reports.html',
  styleUrls: ['../../../core/styles/operations.scss', './reports.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Reports {
  private readonly service = inject(OperationsService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly reload = new Subject<void>();
  private readonly today = limaDateTime().slice(0, 10);
  protected readonly filters = inject(FormBuilder).nonNullable.group({
    tipo: 'compras', desde: this.today.slice(0, 8) + '01', hasta: this.today,
    buscar: '', calidad: '', proveedor_id: '', cliente_id: '', categoria_id: '', estado: '',
  });
  private readonly currentFilters = toSignal(this.filters.valueChanges, { initialValue: this.filters.getRawValue() });
  protected readonly filtersChanged = computed(() => !!this.result() && Object.entries(this.currentFilters()).some(([key, value]) => value !== this.applied()[key]));
  protected readonly kinds: Record<string, string> = {
    compras: 'Compras', envios: 'Envíos', existencias: 'Existencias', perdidas: 'Pérdidas', gastos: 'Gastos de caja chica',
  };
  protected readonly kindsList = Object.entries(this.kinds);
  protected readonly catalogs = signal<{ proveedores: { id: number; nombre: string }[]; clientes: { id: number; nombre: string }[]; categorias: { id: number; nombre: string }[] }>({ proveedores: [], clientes: [], categorias: [] });
  protected readonly catalogError = signal('');
  protected readonly result = signal<ReportPage | null>(null);
  protected readonly loading = signal(false);
  protected readonly exporting = signal(false);
  protected readonly error = signal('');
  protected readonly exportError = signal('');
  protected readonly applied = signal<Record<string, unknown>>({});
  protected readonly selected = signal<Record<string, unknown> | null>(null);
  private readonly detailDialog = viewChild<ElementRef<HTMLDialogElement>>('detailDialog');
  protected readonly summaryColumns = () => this.result()?.columnas.filter(column => !['subtotal', 'costos'].includes(column.clave)) ?? [];
  protected readonly detailRows = (row: Record<string, unknown>) => (row['detalle'] ?? []) as Record<string, unknown>[];
  protected openDetail(row: Record<string, unknown>): void {
    this.selected.set(row);
    this.detailDialog()?.nativeElement.showModal();
  }
  protected closeDetail(): void {
    const dialog = this.detailDialog()?.nativeElement;
    if (dialog?.open) dialog.close();
    this.selected.set(null);
  }
  protected closeOnBackdrop(event: MouseEvent): void {
    const dialog = this.detailDialog()?.nativeElement;
    if (!dialog || event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) this.closeDetail();
  }
  protected readonly value = reportValue;
  protected readonly pages = () => pageNumbers(this.result()?.current_page ?? 1, this.result()?.last_page ?? 1);
  constructor() { this.loadCatalogs(); this.load(); }
  protected loadCatalogs(): void {
    this.catalogError.set('');
    this.service.reportCatalogs().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: data => this.catalogs.set(data), error: error => this.catalogError.set(operationError(error)),
    });
  }
  protected changeKind(): void {
    const kind = this.filters.controls.tipo.value;
    this.filters.patchValue({ buscar: '', calidad: '', proveedor_id: '', cliente_id: '', categoria_id: '', estado: '',
      desde: kind === 'existencias' ? '' : this.today.slice(0, 8) + '01', hasta: kind === 'existencias' ? '' : this.today });
    this.load();
  }
  protected load(page?: number): void {
    this.closeDetail();
    const values = page == null ? this.filters.getRawValue() : this.applied();
    if (String(values['buscar'] ?? '').length > 100) { this.error.set('La búsqueda admite hasta 100 caracteres.'); return; }
    const from = String(values['desde'] ?? '');
    const until = String(values['hasta'] ?? '');
    if (from && until && from > until) { this.error.set('Desde no puede ser posterior a Hasta.'); return; }
    this.reload.next(); this.loading.set(true); this.error.set(''); this.exportError.set('');
    this.service.report({ ...values, page: page ?? 1 }).pipe(
      takeUntil(this.reload), takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loading.set(false)),
    ).subscribe({
      next: data => { this.result.set(data); this.applied.set(values); },
      error: error => { this.result.set(null); this.error.set(operationError(error)); },
    });
  }
  protected filterLabel(): string {
    const f = this.applied();
    const labels = [
      f['desde'] || f['hasta'] ? 'Período: ' + (f['desde'] || 'Inicio') + ' — ' + (f['hasta'] || 'Actualidad') : 'Todas las fechas',
    ];
    if (f['buscar']) labels.push('Búsqueda: ' + f['buscar']);
    if (f['calidad']) labels.push('Calidad ' + f['calidad'] + ' con cajas');
    if (f['estado'] !== '' && f['estado'] != null) labels.push(Number(f['estado']) === 1 ? 'Vigentes' : 'Anulados o cancelados');
    for (const [key, list] of [
      ['proveedor_id', this.catalogs().proveedores], ['cliente_id', this.catalogs().clientes],
      ['categoria_id', this.catalogs().categorias],
    ] as const) {
      if (f[key] !== '' && f[key] != null) labels.push(key === 'categoria_id' && Number(f[key]) === 0 ? 'Sin clasificar' : list.find(item => item.id === Number(f[key]))?.nombre ?? String(f[key]));
    }
    return labels.join(' · ');
  }
  protected export(format: 'csv' | 'pdf'): void {
    if (this.exporting() || this.loading() || !this.result()) return;
    const filters = { ...this.applied() };
    const label = this.filterLabel();
    if (format === 'pdf' && (this.result()?.total ?? 0) > 5000) {
      this.exportError.set('El PDF admite hasta 5000 registros. Reduce el período o aplica más filtros.');
      return;
    }
    this.exporting.set(true); this.exportError.set('');
    if (format === 'csv') {
      this.service.csv(filters).pipe(finalize(() => this.exporting.set(false))).subscribe({
        next: blob => {
          const url = URL.createObjectURL(blob); const link = document.createElement('a');
          link.href = url; link.download = 'florencia-' + filters['tipo'] + '.csv'; link.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        }, error: error => this.exportError.set(operationError(error)),
      });
    } else {
      this.service.report({ ...filters, formato: 'pdf' }).subscribe({
        next: async data => {
          try { await downloadReportPdf(data, 'Reporte de ' + this.kinds[String(filters['tipo'])].toLowerCase(), label); }
          catch (error) { this.exportError.set(operationError(error)); }
          finally { this.exporting.set(false); }
        }, error: error => { this.exporting.set(false); this.exportError.set(operationError(error)); },
      });
    }
  }
}
