import { UnsavedChanges } from '../../../core/unsaved-changes';
import { LoadingLayout } from '../../../core/components/loading-layout/loading-layout';
import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, ElementRef, HostListener, inject, signal, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { LossList } from '../losses/loss-list';
import { LossRegister, RegisteredLoss } from '../losses/loss-register';
import { bindRouteTabs } from '../../../core/route-tabs';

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
  imports: [FormsModule, LoadingLayout, LossList, LossRegister],
  templateUrl: './maturation-chamber-page.html',
  styleUrls: ['./maturation-chamber-page.scss', '../../../core/styles/list-density.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MaturationChamberPageComponent {
  private readonly unsaved = inject(UnsavedChanges);
  @ViewChild('lotDetailDialog') private lotDetailDialog?: ElementRef<HTMLElement>;

  private readonly maturationService = inject(MaturationChamberService);
  private readonly document = inject(DOCUMENT);
  private readonly auth = inject(AuthService);
  protected readonly canRegisterLoss = this.auth.isAdmin();
  protected readonly activeSection = signal<'lots' | 'losses'>('lots');
  protected readonly registeringLoss = signal(false);
  protected readonly lossBusy = signal(false);
  protected readonly savedLoss = signal<RegisteredLoss | null>(null);
  protected readonly viewingSavedLoss = signal(false);
  private readonly pageSize = 5;
  private lotDetailTrigger: HTMLElement | null = null;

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
  protected readonly providerQuery = signal('');
  protected readonly providerDropdownOpen = signal(false);
  protected readonly providerActiveIndex = signal(-1);
  protected readonly currentPage = signal(1);

  protected readonly filteredProviderOptions = computed(() => {
    const query = this.normalize(this.providerQuery());
    return this.providers().filter((provider) => !query || this.normalize(provider.nombre).includes(query));
  });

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

  protected readonly totalPages = computed(() =>
    Math.max(1, Math.ceil(this.filteredLots().length / this.pageSize)),
  );

  protected readonly pageNumbers = computed(() =>
    Array.from({ length: this.totalPages() }, (_, index) => index + 1),
  );

  protected readonly visibleLots = computed(() => {
    const safePage = Math.min(this.currentPage(), this.totalPages());
    const start = (safePage - 1) * this.pageSize;
    return this.filteredLots().slice(start, start + this.pageSize);
  });

  private readonly navigateSection: (section: 'lots' | 'losses') => Promise<boolean>;
  constructor() {
    this.navigateSection = bindRouteTabs('/camara-maduracion', {
      lotes: 'lots', perdidas: 'losses',
    }, this.activeSection, section => { if (section === 'lots') this.retryLots(); });
    this.loadLots();
    this.loadStats();
    this.loadProviders();
  }

  protected updateSearch(value: string): void {
    this.filters.update((filters) => ({ ...filters, search: value }));
    this.currentPage.set(1);
  }

  protected updateDate(value: string): void {
    this.filters.update((filters) => ({ ...filters, date: value }));
    this.currentPage.set(1);
  }

  protected updateProvider(value: string): void {
    this.filters.update((filters) => ({ ...filters, provider: value }));
    this.providerQuery.set(value);
    this.currentPage.set(1);
    this.providerDropdownOpen.set(false);
  }

  protected updateProviderQuery(value: string): void {
    this.providerQuery.set(value);
    this.filters.update((filters) => ({ ...filters, provider: '' }));
    this.providerActiveIndex.set(-1);
    this.currentPage.set(1);
    this.providerDropdownOpen.set(true);
  }

  protected openProviderDropdown(): void {
    if (!this.providersLoadError()) {
      this.providerDropdownOpen.set(true);
    }
  }

  protected selectProvider(provider: Proveedor): void {
    const value = provider.nombre;
    this.filters.update((filters) => ({ ...filters, provider: value }));
    this.providerQuery.set(value);
    this.providerActiveIndex.set(-1);
    this.currentPage.set(1);
    this.providerDropdownOpen.set(false);
  }

  protected handleProviderKeydown(event: KeyboardEvent): void {
    const providers = this.filteredProviderOptions();
    if (event.key === 'Escape') {
      event.preventDefault();
      this.closeProviderDropdown();
      return;
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp' && event.key !== 'Enter') return;

    if (event.key === 'Enter') {
      const provider = providers[this.providerActiveIndex()];
      if (!this.providerDropdownOpen() || !provider) return;
      event.preventDefault();
      this.selectProvider(provider);
      return;
    }

    event.preventDefault();
    this.openProviderDropdown();
    if (!providers.length) return;
    const currentIndex = this.providerActiveIndex();
    const direction = event.key === 'ArrowDown' ? 1 : -1;
    const nextIndex = currentIndex === -1
      ? (direction === 1 ? 0 : providers.length - 1)
      : (currentIndex + direction + providers.length) % providers.length;
    this.providerActiveIndex.set(nextIndex);
  }

  protected clearFilters(): void {
    this.filters.set({ search: '', date: '', provider: '' });
    this.providerQuery.set('');
    this.providerActiveIndex.set(-1);
    this.currentPage.set(1);
    this.providerDropdownOpen.set(false);
  }

  protected goToPage(page: number): void {
    if (page >= 1 && page <= this.totalPages()) {
      this.currentPage.set(page);
    }
  }

  @HostListener('document:click')
  protected closeProviderDropdown(): void {
    this.providerActiveIndex.set(-1);
    this.providerDropdownOpen.set(false);
  }

  @HostListener('document:keydown.escape')
  protected closeProviderDropdownOnEscape(): void {
    this.providerDropdownOpen.set(false);
  }

  protected openLotDetail(lot: MaturationLot, trigger: EventTarget | null): void {
    if (this.detailLoading()) return;

    this.lotDetailTrigger = trigger instanceof HTMLElement ? trigger : null;
    this.registeringLoss.set(false);
    this.savedLoss.set(null);
    this.viewingSavedLoss.set(false);
    this.selectedLot.set(lot);
    this.lotDetail.set(null);
    this.detailLoadError.set(false);
    this.detailLoading.set(true);
    setTimeout(() => this.focusLotDetailDialog());
    this.maturationService
      .getLotDetail(lot.id)
      .pipe(finalize(() => this.detailLoading.set(false)))
      .subscribe({
        next: (detail) => this.lotDetail.set(detail),
        error: () => this.detailLoadError.set(true),
      });
  }

  protected async closeLotDetail(): Promise<void> {
    if (this.lossBusy() || !(await this.unsaved.confirm())) return;
    this.registeringLoss.set(false);
    this.selectedLot.set(null);
    this.savedLoss.set(null);
    this.viewingSavedLoss.set(false);
    this.lotDetail.set(null);
    this.detailLoadError.set(false);
    this.detailLoading.set(false);
    setTimeout(() => this.lotDetailTrigger?.focus());
  }

  protected handleLotDetailKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.closeLotDetail();
      return;
    }

    if (event.key !== 'Tab') return;

    const dialog = this.lotDetailDialog?.nativeElement;
    if (!dialog) return;

    const focusableElements = Array.from(dialog.querySelectorAll<HTMLElement>('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'));
    const first = focusableElements[0];
    const last = focusableElements.at(-1);
    if (!first || !last) return;

    if (event.shiftKey && this.document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && this.document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  protected retryLots(): void {
    this.loadLots();
    this.loadStats();
  }

  protected selectSection(section: 'lots' | 'losses'): void {
    if (this.activeSection() === section) return;
    void this.navigateSection(section);
  }

  protected beginLoss(): void {
    this.registeringLoss.set(true);
    setTimeout(() => this.lotDetailDialog?.nativeElement
      .querySelector<HTMLInputElement>('app-loss-register input[type="radio"]')?.focus());
  }

  protected async backFromLoss(): Promise<void> {
    if (!(await this.unsaved.confirm())) return;
    this.registeringLoss.set(false);
    setTimeout(() => this.focusLotDetailDialog());
  }

  protected handleTabKey(event: KeyboardEvent): void {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const section = event.key === 'Home' ? 'lots' : event.key === 'End' ? 'losses'
      : this.activeSection() === 'lots' ? 'losses' : 'lots';
    this.selectSection(section);
    this.document.getElementById(`camera-${section}-tab`)?.focus();
  }

  protected lossSaved(loss: RegisteredLoss): void {
    this.lossBusy.set(false);
    this.registeringLoss.set(false);
    this.savedLoss.set(loss);
    this.viewingSavedLoss.set(false);
    this.loadLots(true);
    this.loadStats();
    setTimeout(() => this.focusLotDetailDialog());
  }

  protected viewSavedLoss(): void {
    this.viewingSavedLoss.set(true);
    setTimeout(() => this.focusLotDetailDialog());
  }

  protected formatDate(value: string): string {
    if (!value) return 'Sin registrar';
    return /^\d{4}-\d{2}-\d{2}/.test(value)
      ? value.slice(0, 10).split('-').reverse().join('/')
      : value;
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

  private focusLotDetailDialog(): void {
    this.lotDetailDialog?.nativeElement.querySelector<HTMLButtonElement>('[data-detail-close]')?.focus();
  }

  private loadLots(preservePage = false): void {
    this.lotsLoading.set(true);
    this.lotsLoadError.set(false);
    this.maturationService.getLots().subscribe({
      next: (lots) => {
        this.lots.set(lots);
        this.currentPage.set(preservePage ? Math.min(this.currentPage(), this.totalPages()) : 1);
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
