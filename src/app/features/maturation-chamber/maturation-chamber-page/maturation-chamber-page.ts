import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';

import { SummarySkeleton } from '../../../core/components/summary-skeleton/summary-skeleton';
import { TableSkeleton } from '../../../core/components/table-skeleton/table-skeleton';
import {
  MaturationChamberService,
  MaturationLot,
  MaturationLotDetail,
  MaturationStats,
  Proveedor,
} from '../maturation-chamber';

@Component({
  selector: 'app-maturation-chamber-page',
  standalone: true,
  imports: [FormsModule, SummarySkeleton, TableSkeleton],
  templateUrl: './maturation-chamber-page.html',
  styleUrl: './maturation-chamber-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MaturationChamberPageComponent {
  private readonly maturationService = inject(MaturationChamberService);

  protected readonly lots = signal<MaturationLot[]>([]);
  protected readonly stats = signal<MaturationStats | null>(null);
  protected readonly providers = signal<Proveedor[]>([]);
  protected readonly lotsLoading = signal(true);
  protected readonly statsLoading = signal(true);
  protected readonly lotsLoadError = signal(false);
  protected readonly statsLoadError = signal(false);
  protected readonly providersLoadError = signal(false);
  protected readonly selectedLot = signal<MaturationLot | null>(null);
  protected readonly lotDetail = signal<MaturationLotDetail | null>(null);
  protected readonly detailLoading = signal(false);
  protected readonly detailLoadError = signal(false);
  protected readonly filters = signal({ search: '', date: '', provider: '' });

  protected readonly filteredLots = computed(() => {
    const filters = this.filters();
    const search = this.normalize(filters.search);

    return this.lots().filter((lot) => {
      const matchesSearch =
        !search ||
        this.normalize(lot.codigo).includes(search) ||
        this.normalize(lot.proveedor).includes(search) ||
        this.normalize(lot.fruta).includes(search);
      const matchesDate = !filters.date || lot.fecha.slice(0, 10) === filters.date;
      const matchesProvider = !filters.provider || lot.proveedor === filters.provider;

      return matchesSearch && matchesDate && matchesProvider;
    });
  });

  protected readonly filtersActive = computed(() => {
    const filters = this.filters();
    return Boolean(filters.search || filters.date || filters.provider);
  });

  constructor() {
    this.loadLots();
    this.loadStats();
    this.loadProviders();
  }

  protected updateSearch(value: string): void {
    this.filters.update((filters) => ({ ...filters, search: value }));
  }

  protected updateDate(value: string): void {
    this.filters.update((filters) => ({ ...filters, date: value }));
  }

  protected updateProvider(value: string): void {
    this.filters.update((filters) => ({ ...filters, provider: value }));
  }

  protected clearFilters(): void {
    this.filters.set({ search: '', date: '', provider: '' });
  }

  protected openLotDetail(lot: MaturationLot): void {
    if (this.detailLoading()) return;

    this.selectedLot.set(lot);
    this.lotDetail.set(null);
    this.detailLoadError.set(false);
    this.detailLoading.set(true);
    this.maturationService
      .getLotDetail(lot.id)
      .pipe(finalize(() => this.detailLoading.set(false)))
      .subscribe({
        next: (detail) => this.lotDetail.set(detail),
        error: () => this.detailLoadError.set(true),
      });
  }

  protected closeLotDetail(): void {
    if (!this.detailLoading()) this.selectedLot.set(null);
  }

  protected retryLots(): void {
    this.loadLots();
    this.loadStats();
  }

  protected formatDate(value: string): string {
    if (!value) {
      return '—';
    }

    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? value
      : new Intl.DateTimeFormat('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(date);
  }

  protected formatQuantity(value: number): string {
    return new Intl.NumberFormat('es-PE', { maximumFractionDigits: 2 }).format(value);
  }

  protected formatPercentage(value: number, total: number): string {
    if (!total) return '0.00%';

    return new Intl.NumberFormat('es-PE', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format((value / total) * 100) + '%';
  }

  protected formatLotCode(id: number): string {
    return `LOT-${String(id).padStart(4, '0')}`;
  }

  private loadLots(): void {
    this.lotsLoading.set(true);
    this.lotsLoadError.set(false);
    this.maturationService.getLots().subscribe({
      next: (lots) => {
        this.lots.set(lots);
        this.lotsLoading.set(false);
      },
      error: () => {
        this.lotsLoadError.set(true);
        this.lotsLoading.set(false);
      },
    });
  }

  private loadStats(): void {
    this.statsLoading.set(true);
    this.statsLoadError.set(false);
    this.maturationService.getStats().subscribe({
      next: (stats) => {
        this.stats.set(stats);
        this.statsLoading.set(false);
      },
      error: () => {
        this.statsLoadError.set(true);
        this.statsLoading.set(false);
      },
    });
  }

  private loadProviders(): void {
    this.providersLoadError.set(false);
    this.maturationService.getProveedores().subscribe({
      next: (providers) => this.providers.set(providers),
      error: () => this.providersLoadError.set(true),
    });
  }

  private normalize(value: string): string {
    return value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim()
      .toLocaleLowerCase('es');
  }
}
