import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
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
export class AdministrationPage {
  private readonly formBuilder = inject(FormBuilder);
  private readonly administrationService = inject(AdministrationService);

  protected readonly activeTab = signal<AdministrationTab>('providers');
  protected readonly providerDialogOpen = signal(false);
  protected readonly loading = signal(false);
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

  // Estos son los proveedores que ya aparecen en el dump recibido. El backend aún no expone un endpoint de listado.
  protected readonly providers = signal<ProviderRecord[]>([
    { id: 1, nombre: 'PEPITO S.A.C', cel: '977422034', telefono: '0044343434', correo: 'markotito@gmil', descripcion: '', estado: 1 },
    { id: 2, nombre: '', cel: '977422034', telefono: '0044343434', correo: 'markotito@gmil', descripcion: '', estado: 1 },
    { id: 3, nombre: 'ROSA SAC', cel: '977422034', telefono: '0044343434', correo: 'markotito@gmil', descripcion: '', estado: 1 },
    { id: 4, nombre: 'CARLOS SAC', cel: '977422034', telefono: '0044343434', correo: 'markotito@gmil', descripcion: 'TIENDA', estado: 1 },
    { id: 6, nombre: 'MERCADOS ROSA', cel: '977422034', telefono: '0044343434', correo: 'markotito@gmil', descripcion: 'TIENDA', estado: 1 },
    { id: 7, nombre: 'Frutos del norte', cel: '964941008', telefono: '0031231424', correo: 'mtito@gmail.com', descripcion: 'super mayorista', estado: 1 },
  ]);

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
          }
        },
        error: (error: { error?: { message?: string; mensaje?: string } }) => {
          this.responseMessage.set(error.error?.mensaje ?? error.error?.message ?? '');
          this.responseError.set(true);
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
