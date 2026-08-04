import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs';

import {
  AdministrationService,
  BackendMessage,
  ProviderRecord,
  UserRecord,
} from './administration.service';

type AdministrationTab = 'providers' | 'clients' | 'users';

@Component({
  selector: 'app-administration-page',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './administration-page.html',
  styleUrl: './administration-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdministrationPage implements OnInit {
  private readonly formBuilder = inject(FormBuilder);
  private readonly administrationService = inject(AdministrationService);

  protected readonly activeTab = signal<AdministrationTab>('providers');
  protected readonly providerDialogOpen = signal(false);
  protected readonly loading = signal(false);
  protected readonly providersLoading = signal(true);
  protected readonly providersLoadError = signal(false);
  protected readonly providerActionId = signal<number | null>(null);
  protected readonly providerFeedback = signal('');
  protected readonly providerFeedbackError = signal(false);
  protected readonly usersLoading = signal(false);
  protected readonly responseMessage = signal('');
  protected readonly responseError = signal(false);
  protected readonly users = signal<UserRecord[]>([]);
  protected readonly providerSearch = signal('');
  protected readonly providerStatus = signal<'Todos' | 'Activos' | 'Inactivos'>('Todos');
  protected readonly providerPage = signal(1);
  private readonly providerPageSize = 5;

  protected readonly providerForm = this.formBuilder.nonNullable.group({
    nombre: ['', [Validators.required]],
    cel: ['', [Validators.required]],
    telefono: ['', [Validators.required]],
    correo: ['', [Validators.required, Validators.email]],
    descripcion: ['', [Validators.required]],
  });

  protected readonly providers = signal<ProviderRecord[]>([]);

  ngOnInit(): void {
    this.loadProviders();
  }

  protected readonly filteredProviders = computed(() => {
    const search = this.providerSearch().trim().toLowerCase();
    const status = this.providerStatus();
    return this.providers().filter((provider) => {
      const matchesSearch = !search || [provider.nombre, provider.cel, provider.telefono, provider.correo]
        .some((value) => value.toLowerCase().includes(search));
      const matchesStatus = status === 'Todos' || (status === 'Activos' ? provider.estado === 1 : provider.estado !== 1);
      return matchesSearch && matchesStatus;
    });
  });

  protected readonly providerTotalPages = computed(() =>
    Math.max(1, Math.ceil(this.filteredProviders().length / this.providerPageSize)),
  );

  protected readonly providerPageNumbers = computed(() =>
    Array.from({ length: this.providerTotalPages() }, (_, index) => index + 1),
  );

  protected readonly visibleProviders = computed(() => {
    const page = Math.min(this.providerPage(), this.providerTotalPages());
    const start = (page - 1) * this.providerPageSize;
    return this.filteredProviders().slice(start, start + this.providerPageSize);
  });

  protected openProviderDialog(): void {
    this.providerForm.reset();
    this.responseMessage.set('');
    this.responseError.set(false);
    this.providerDialogOpen.set(true);
  }

  protected closeProviderDialog(): void {
    if (!this.loading()) {
      this.providerDialogOpen.set(false);
    }
  }

  protected setTab(tab: AdministrationTab): void {
    this.activeTab.set(tab);
    this.responseMessage.set('');
    this.responseError.set(false);
    if (tab === 'users' && !this.users().length) {
      this.loadUsers();
    }
  }

  protected loadProviders(): void {
    this.providersLoading.set(true);
    this.providersLoadError.set(false);
    this.administrationService
      .listProviders()
      .pipe(finalize(() => this.providersLoading.set(false)))
      .subscribe({
        next: (response) => {
          this.providers.set(response?.[0] ?? []);
          this.providerPage.set(1);
        },
        error: () => {
          this.providers.set([]);
          this.providersLoadError.set(true);
        },
      });
  }

  protected setProviderSearch(event: Event): void {
    this.providerSearch.set((event.target as HTMLInputElement).value);
    this.providerPage.set(1);
  }

  protected setProviderStatus(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    if (value === 'Activos' || value === 'Inactivos' || value === 'Todos') {
      this.providerStatus.set(value);
      this.providerPage.set(1);
    }
  }

  protected clearProviderFilters(): void {
    this.providerSearch.set('');
    this.providerStatus.set('Todos');
    this.providerPage.set(1);
  }

  protected goToProviderPage(page: number): void {
    if (page >= 1 && page <= this.providerTotalPages()) {
      this.providerPage.set(page);
    }
  }

  protected submitProvider(): void {
    if (this.providerForm.invalid) {
      this.providerForm.markAllAsTouched();
      return;
    }

    const value = this.providerForm.getRawValue();
    this.loading.set(true);
    this.responseMessage.set('');
    this.responseError.set(false);

    this.administrationService
      .createProvider({
        s_nombre: value.nombre.trim(),
        s_cel: value.cel.trim(),
        s_telefono: value.telefono.trim(),
        s_correo: value.correo.trim(),
        s_descripcion: value.descripcion.trim(),
      })
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (response) => {
          const result = this.firstResponse(response);
          this.responseMessage.set(result?.mensaje ?? result?.mensa ?? '');
          this.responseError.set(String(result?.error ?? '') !== '0');
          if (String(result?.error ?? '') === '0') {
            this.providerForm.reset();
            this.loadProviders();
          }
        },
        error: (error: { error?: { message?: string; mensaje?: string } }) => {
          this.responseMessage.set(error.error?.mensaje ?? error.error?.message ?? '');
          this.responseError.set(true);
        },
      });
  }

  protected toggleProviderStatus(provider: ProviderRecord): void {
    if (this.providerActionId() !== null) return;

    this.providerActionId.set(provider.id);
    this.providerFeedback.set('');
    this.providerFeedbackError.set(false);
    this.administrationService
      .changeProviderStatus(provider.id)
      .pipe(finalize(() => this.providerActionId.set(null)))
      .subscribe({
        next: (response) => {
          const result = this.firstResponse(response);
          const message = result?.mensaje ?? result?.mensa ?? '';
          const succeeded = String(result?.error ?? '') === '0';
          this.providerFeedback.set(message);
          this.providerFeedbackError.set(!succeeded);
          if (succeeded) {
            this.providers.update((providers) => providers.map((item) => item.id === provider.id ? { ...item, estado: item.estado === 1 ? 0 : 1 } : item));
          }
        },
        error: (error: { error?: { message?: string; mensaje?: string } }) => {
          this.providerFeedback.set(error.error?.mensaje ?? error.error?.message ?? '');
          this.providerFeedbackError.set(true);
        },
      });
  }

  protected statusLabel(status: number): string {
    return status === 1 ? 'Activo' : 'Inactivo';
  }

  protected providerCode(id: number): string {
    return String(id).padStart(5, '0');
  }

  protected formatRegistrationDate(value?: string): string {
    if (!value) return '—';
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? '—'
      : new Intl.DateTimeFormat('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(date);
  }

  protected providerCount(): number {
    return this.providers().length;
  }

  protected activeProviderCount(): number {
    return this.providers().filter((provider) => provider.estado === 1).length;
  }

  protected inactiveProviderCount(): number {
    return this.providers().filter((provider) => provider.estado !== 1).length;
  }

  private loadUsers(): void {
    this.usersLoading.set(true);
    this.administrationService
      .listUsers()
      .pipe(finalize(() => this.usersLoading.set(false)))
      .subscribe({
        next: (response) => this.users.set(response[0] ?? []),
        error: () => this.users.set([]),
      });
  }

  private firstResponse(response: BackendMessage[][]): BackendMessage | undefined {
    return response?.[0]?.[0];
  }
}
