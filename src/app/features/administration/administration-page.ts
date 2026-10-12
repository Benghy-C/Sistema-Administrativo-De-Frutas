import { contactRequired, trimmedRequired, confirmDiscard } from '../../core/form-validation';
import { FormFeedback } from '../../core/form-feedback';
import { ActivityHistory } from './activity-history';
import { LoadingLayout } from '../../core/components/loading-layout/loading-layout';
import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, OnInit, signal, ViewChild } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs';
import { bindRouteTabs } from '../../core/route-tabs';

import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { operationError } from '../../core/services/operations.service';

import {
  AdministrationService,
  BackendMessage,
  ClientRecord,
  ProviderRecord,
  UserRecord,
  RoleRecord,
} from './administration.service';

type AdministrationTab = 'providers' | 'clients' | 'users' | 'history';
type ProviderField = 'nombre' | 'cel' | 'telefono' | 'correo' | 'descripcion';
type ProviderRegistrationDateError = 'incomplete' | 'future' | null;
type ClientField = 'nombre' | 'cel' | 'telefono' | 'correo' | 'descripcion';
type UserField = 'nombre' | 'correo' | 'identificador' | 'rol';
type CreatedRecord = 'provider' | 'client' | 'user';

@Component({
  selector: 'app-administration-page',
  standalone: true,
  imports: [FormFeedback, ReactiveFormsModule, LoadingLayout, ActivityHistory],
  templateUrl: './administration-page.html',
  styleUrls: ['./administration-page.scss', './administration-layout.scss', '../../core/styles/list-density.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdministrationPage implements OnInit {
  @ViewChild('providerDialog') private providerDialog?: ElementRef<HTMLElement>;
  @ViewChild('clientDialog') private clientDialog?: ElementRef<HTMLElement>;
  @ViewChild('clientDetailDialog') private clientDetailDialog?: ElementRef<HTMLElement>;
  @ViewChild('providerDetailDialog') private providerDetailDialog?: ElementRef<HTMLElement>;
  @ViewChild('providerStatusDialog') private providerStatusDialog?: ElementRef<HTMLElement>;
  @ViewChild('clientStatusDialog') private clientStatusDialog?: ElementRef<HTMLElement>;
  @ViewChild('userDialog') private userDialog?: ElementRef<HTMLElement>;
  @ViewChild('userStatusDialog') private userStatusDialog?: ElementRef<HTMLElement>;
  @ViewChild('userResetDialog') private userResetDialog?: ElementRef<HTMLElement>;
  @ViewChild('registrationSuccessDialog') private registrationSuccessDialog?: ElementRef<HTMLElement>;

  private readonly formBuilder = inject(FormBuilder);
  private readonly document = inject(DOCUMENT);
  private readonly administrationService = inject(AdministrationService);
  private readonly authService = inject(AuthService);
  private readonly toastService = inject(ToastService);

  protected readonly activeTab = signal<AdministrationTab>('providers');
  protected readonly providerDialogOpen = signal(false);
  protected readonly clientDialogOpen = signal(false);
  protected readonly editingClientId = signal<number | null>(null);
  protected readonly statusClient = signal<ClientRecord | null>(null);
  protected readonly clientStatusUpdating = signal(false);
  protected readonly clientStatusMessage = signal('');
  protected readonly clientStatusError = signal(false);
  protected readonly userDialogOpen = signal(false);
  protected readonly resetPasswordUser = signal<UserRecord | null>(null);
  protected readonly loading = signal(false);
  protected readonly providersLoading = signal(true);
  protected readonly providersLoadError = signal(false);
  protected readonly usersLoading = signal(false);
  protected readonly usersLoadError = signal(false);
  protected readonly clientsLoading = signal(false);
  protected readonly clientsLoadError = signal(false);
  protected readonly responseMessage = signal('');
  protected readonly responseError = signal(false);
  protected readonly users = signal<UserRecord[]>([]);
  protected readonly clients = signal<ClientRecord[]>([]);
  protected readonly providerSearch = signal('');
  protected readonly providerStatus = signal<'Todos' | 'Activos' | 'Inactivos'>('Todos');
  protected readonly providerRegistrationUntil = signal('');
  protected readonly providerPeriodError = computed(() => !!this.providerRegistrationDate() && !!this.providerRegistrationUntil() && this.providerRegistrationDate() > this.providerRegistrationUntil());
  protected readonly providerRegistrationDate = signal('');
  protected readonly providerRegistrationDateError = signal<ProviderRegistrationDateError>(null);
  protected readonly providerRegistrationDateErrorMessage = computed(() => {
    const error = this.providerRegistrationDateError();
    if (error === 'incomplete') return 'Completa la fecha de inscripción.';
    if (error === 'future') return 'La fecha de inscripción no puede ser futura.';
    return '';
  });
  protected readonly clientStatus = signal<'Todos' | 'Activos' | 'Inactivos'>('Todos');
  protected readonly clientRegistrationUntil = signal('');
  protected readonly clientPeriodError = computed(() => !!this.clientRegistrationDate() && !!this.clientRegistrationUntil() && this.clientRegistrationDate() > this.clientRegistrationUntil());
  protected readonly clientRegistrationDate = signal('');
  protected readonly clientRegistrationDateError = signal<ProviderRegistrationDateError>(null);
  protected readonly clientRegistrationDateErrorMessage = computed(() => {
    const error = this.clientRegistrationDateError();
    if (error === 'incomplete') return 'Completa la fecha de inscripción.';
    if (error === 'future') return 'La fecha de inscripción no puede ser futura.';
    return '';
  });
  protected readonly today = this.getLocalDateValue();
  protected readonly selectedClient = signal<ClientRecord | null>(null);
  protected readonly selectedProvider = signal<ProviderRecord | null>(null);
  protected readonly statusProvider = signal<ProviderRecord | null>(null);
  protected readonly providerStatusUpdating = signal(false);
  protected readonly providerStatusMessage = signal('');
  protected readonly providerStatusError = signal(false);
  protected readonly providerPage = signal(1);
  protected readonly clientSearch = signal('');
  protected readonly clientPage = signal(1);
  protected readonly editingProviderId = signal<number | null>(null);
  protected readonly userSearch = signal('');
  protected readonly userPage = signal(1);
  protected readonly editingUserId = signal<number | null>(null);
  protected readonly showPassword = signal(false);
  protected readonly passwordChangeOpen = signal(false);
  protected readonly passwordChangeLoading = signal(false);
  protected readonly passwordChangeMessage = signal('');
  protected readonly passwordChangeError = signal(false);
  protected readonly statusUser = signal<UserRecord | null>(null);
  protected readonly userStatusUpdating = signal(false);
  protected readonly userStatusMessage = signal('');
  protected readonly userStatusError = signal(false);
  protected readonly registrationSuccess = signal<CreatedRecord | null>(null);
  protected readonly userEditSuccess = signal('');
  private originalUserValues: { nombre: string; correo: string; identificador: string; rol: number } | null = null;
  private readonly editingUserEmail = signal('');
  private readonly providerPageSize = 5;
  private readonly clientPageSize = 5;
  private readonly userPageSize = 5;
  private clientDetailTrigger: HTMLElement | null = null;
  private providerDetailTrigger: HTMLElement | null = null;
  private providerDialogTrigger: HTMLElement | null = null;
  private clientDialogTrigger: HTMLElement | null = null;
  private providerStatusTrigger: HTMLElement | null = null;
  private userDialogTrigger: HTMLElement | null = null;
  private userStatusTrigger: HTMLElement | null = null;

  protected readonly providerForm = this.formBuilder.nonNullable.group({
    nombre: ['', [trimmedRequired, Validators.maxLength(255)]],
    cel: ['', [Validators.pattern(/^\d{9}$/)]],
    telefono: ['', [Validators.minLength(6), Validators.maxLength(15), Validators.pattern(/^\d+$/)]],
    correo: ['', [Validators.email, Validators.maxLength(255)]],
    descripcion: ['', [Validators.maxLength(1000)]],
  }, { validators: contactRequired });

  protected readonly clientForm = this.formBuilder.nonNullable.group({
    nombre: ['', [trimmedRequired, Validators.maxLength(255)]],
    cel: ['', [Validators.pattern(/^\d{9}$/)]],
    telefono: ['', [Validators.minLength(6), Validators.maxLength(15), Validators.pattern(/^\d+$/)]],
    correo: ['', [Validators.email, Validators.maxLength(255)]],
    descripcion: ['', [Validators.maxLength(1000)]],
  }, { validators: contactRequired });

  protected readonly userForm = this.formBuilder.nonNullable.group({
    rol: [0, [Validators.required, Validators.min(1)]],
    nombre: ['', [trimmedRequired, Validators.maxLength(255)]],
    correo: ['', [Validators.required, Validators.email, Validators.maxLength(255)]],
    identificador: ['', [Validators.required, Validators.pattern(/^\d{8}$/)]],
    password: ['', [Validators.minLength(8), Validators.maxLength(4096)]],
    passwordConfirmation: [''],
  });

  protected readonly providers = signal<ProviderRecord[]>([]);
  protected readonly roles = signal<RoleRecord[]>([]);
  protected readonly rolesLoading = signal(false);
  protected readonly rolesError = signal(false);
  protected readonly editingUserRoles = signal<RoleRecord[]>([]);

  protected loadRoles(): void {
    this.rolesLoading.set(true);
    this.rolesError.set(false);
    this.administrationService.listRoles().pipe(finalize(() => this.rolesLoading.set(false))).subscribe({
      next: (roles) => { this.roles.set(roles); this.rolesError.set(roles.length === 0); },
      error: () => this.rolesError.set(true),
    });
  }

  protected roleLabel(name: string): string {
    return ({ admin: 'Administrador', viewer: 'Consulta', 'colaborador-1': 'Colaborador' } as Record<string, string>)[name] ?? name;
  }

  protected readonly filteredClients = computed(() => {
    const search = this.clientSearch().trim().toLowerCase();
    const status = this.clientStatus();
    return this.clients().filter(client => {
      const matchesSearch = !search || [this.providerCode(client.id_clie), client.nombre_clie, client.cel, client.telefono, client.correo]
        .some(value => String(value ?? '').toLowerCase().includes(search));
      const matchesStatus = status === 'Todos' || (status === 'Activos' ? (client.estado ?? 1) === 1 : (client.estado ?? 1) !== 1);
      const date = client.fecha_inscripcion?.slice(0, 10) ?? '';
      const matchesDate = !this.clientPeriodError() && !this.clientRegistrationDateError()
        && (!this.clientRegistrationDate() || (!!date && date >= this.clientRegistrationDate()))
        && (!this.clientRegistrationUntil() || (!!date && date <= this.clientRegistrationUntil()));
      return matchesSearch && matchesStatus && matchesDate;
    });
  });

  protected readonly clientTotalPages = computed(() => Math.max(1, Math.ceil(this.filteredClients().length / this.clientPageSize)));
  protected readonly clientPageNumbers = computed(() => Array.from({ length: this.clientTotalPages() }, (_, index) => index + 1));
  protected readonly visibleClients = computed(() => {
    const page = Math.min(this.clientPage(), this.clientTotalPages());
    const start = (page - 1) * this.clientPageSize;
    return this.filteredClients().slice(start, start + this.clientPageSize);
  });

  protected readonly filteredUsers = computed(() => {
    const search = this.userSearch().trim().toLowerCase();
    return this.users().filter((user) => {
      const matchesSearch = !search || [user.name, user.email, user.identificador].some((value) => (value ?? '').toLowerCase().includes(search));
      return matchesSearch;
    });
  });

  protected readonly userTotalPages = computed(() => Math.max(1, Math.ceil(this.filteredUsers().length / this.userPageSize)));
  protected readonly userPageNumbers = computed(() => Array.from({ length: this.userTotalPages() }, (_, index) => index + 1));
  protected readonly visibleUsers = computed(() => {
    const page = Math.min(this.userPage(), this.userTotalPages());
    const start = (page - 1) * this.userPageSize;
    return this.filteredUsers().slice(start, start + this.userPageSize);
  });

  private readonly navigateTab: (tab: AdministrationTab) => Promise<boolean>;

  constructor() {
    this.navigateTab = bindRouteTabs('/administracion', {
      proveedores: 'providers', clientes: 'clients', usuarios: 'users', historial: 'history',
    }, this.activeTab, tab => this.applyTab(tab));
  }

  ngOnInit(): void {
    this.loadProviders();
  }

  protected readonly filteredProviders = computed(() => {
    const search = this.providerSearch().trim().toLowerCase();
    const status = this.providerStatus();
    return this.providers().filter((provider) => {
      const matchesSearch = !search || [this.providerCode(provider.id), provider.nombre, provider.cel, provider.telefono, provider.correo]
        .some((value) => value.toLowerCase().includes(search));
      const matchesStatus = status === 'Todos' || (status === 'Activos' ? provider.estado === 1 : provider.estado !== 1);
      const date = provider.fecha_inscripcion?.slice(0, 10) ?? '';
      const matchesDate = !this.providerPeriodError()
        && (!this.providerRegistrationDate() || (!!date && date >= this.providerRegistrationDate()))
        && (!this.providerRegistrationUntil() || (!!date && date <= this.providerRegistrationUntil()));
      return matchesSearch && matchesStatus && matchesDate;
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

  protected openProviderDialog(trigger?: EventTarget | null): void {
    this.providerDialogTrigger = this.triggerFrom(trigger);
    this.providerForm.reset();
    this.responseMessage.set('');
    this.responseError.set(false);
    this.editingProviderId.set(null);
    this.providerDialogOpen.set(true);
    setTimeout(() => this.focusDialog(this.providerDialog, 'input:not([disabled])'));
  }

  protected openProviderEditor(provider: ProviderRecord, trigger?: EventTarget | null): void {
    this.providerDialogTrigger = this.triggerFrom(trigger);
    this.responseMessage.set('');
    this.responseError.set(false);
    this.editingProviderId.set(provider.id);
    this.providerForm.reset({
      nombre: provider.nombre ?? '',
      cel: provider.cel ?? '',
      telefono: provider.telefono ?? '',
      correo: provider.correo ?? '',
      descripcion: provider.descripcion ?? '',
    });
    this.providerDialogOpen.set(true);
    setTimeout(() => this.focusDialog(this.providerDialog, 'input:not([disabled])'));
  }

  protected async closeProviderDialog(): Promise<void> {
    if ((this.providerForm.dirty) && !(await confirmDiscard(true))) return;
    if (!this.loading()) {
      this.providerDialogOpen.set(false);
      this.editingProviderId.set(null);
      setTimeout(() => this.providerDialogTrigger?.focus());
    }
  }

  protected openClientDialog(trigger?: EventTarget | null): void {
    this.clientDialogTrigger = this.triggerFrom(trigger);
    this.responseMessage.set('');
    this.responseError.set(false);
    this.editingClientId.set(null);
    this.clientForm.reset();
    this.clientDialogOpen.set(true);
    setTimeout(() => this.focusDialog(this.clientDialog, 'input:not([disabled])'));
  }

  protected openClientEditor(client: ClientRecord, trigger?: EventTarget | null): void {
    this.clientDialogTrigger = this.triggerFrom(trigger);
    this.responseMessage.set('');
    this.responseError.set(false);
    this.editingClientId.set(client.id_clie);
    this.clientForm.reset({
      nombre: client.nombre_clie,
      cel: client.cel || '',
      telefono: client.telefono || '',
      correo: client.correo || '',
      descripcion: client.descripcion || '',
    });
    this.clientDialogOpen.set(true);
    setTimeout(() => this.focusDialog(this.clientDialog, 'input:not([disabled])'));
  }

  protected openClientStatusEditor(client: ClientRecord): void {
    this.statusClient.set(client);
    this.clientStatusMessage.set('');
    this.clientStatusError.set(false);
    setTimeout(() => this.focusDialog(this.clientStatusDialog, '.dialog-close'));
  }

  protected closeClientStatusEditor(): void {
    if (!this.clientStatusUpdating()) {
      this.statusClient.set(null);
    }
  }

  protected toggleClientStatus(): void {
    const client = this.statusClient();
    if (!client) return;
    this.clientStatusUpdating.set(true);
    this.clientStatusMessage.set('');
    this.clientStatusError.set(false);

    this.administrationService
      .changeClientStatus(client.id_clie)
      .pipe(finalize(() => this.clientStatusUpdating.set(false)))
      .subscribe({
        next: (response: any) => {
          const result = response[0]?.[0];
          this.clientStatusError.set(String(result?.error ?? '') !== '0');
          this.clientStatusMessage.set(result?.mensa || 'Estado actualizado correctamente.');
          if (String(result?.error ?? '') === '0') {
            this.loadClients();
            setTimeout(() => this.closeClientStatusEditor(), 1500);
          }
        },
        error: () => {
          this.clientStatusError.set(true);
          this.clientStatusMessage.set('Ocurrió un error al intentar actualizar el estado.');
        },
      });
  }

  protected async closeClientDialog(): Promise<void> {
    if ((this.clientForm.dirty) && !(await confirmDiscard(true))) return;
    if (!this.loading()) {
      this.clientDialogOpen.set(false);
      setTimeout(() => this.clientDialogTrigger?.focus());
    }
  }

  protected closeRegistrationSuccess(): void {
    this.userEditSuccess.set('');
    this.registrationSuccess.set(null);
    setTimeout(() => this.focusActiveTabAction());
  }

  protected setTab(tab: AdministrationTab, moveFocus = false): void {
    void this.navigateTab(tab).then(navigated => {
      if (navigated && moveFocus) setTimeout(() => this.focusTab(tab));
    });
  }

  private applyTab(tab: AdministrationTab): void {
    this.selectedProvider.set(null);
    this.selectedClient.set(null);
    this.responseMessage.set('');
    this.responseError.set(false);
    if (tab === 'users' && !this.users().length) {
      this.loadUsers();
    }
    if (tab === 'clients' && !this.clients().length) {
      this.loadClients();
    }
  }

  protected handleTabKeydown(event: KeyboardEvent): void {
    const tabs: AdministrationTab[] = ['providers', 'clients', 'users', 'history'];
    const currentIndex = tabs.indexOf(this.activeTab());
    let nextIndex: number | null = null;

    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') nextIndex = (currentIndex + 1) % tabs.length;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
    if (event.key === 'Home') nextIndex = 0;
    if (event.key === 'End') nextIndex = tabs.length - 1;
    if (nextIndex === null) return;

    event.preventDefault();
    this.setTab(tabs[nextIndex], true);
  }

  protected openUserDialog(user?: UserRecord, trigger?: EventTarget | null): void {
    this.userEditSuccess.set('');
    const assignedRoles = user?.roles ?? [];
    this.editingUserRoles.set(assignedRoles);
    const selectedRole = assignedRoles.find(role => role.name === 'admin')
      ?? assignedRoles.find(role => role.name === 'colaborador-1') ?? assignedRoles[0];
    this.userDialogTrigger = this.triggerFrom(trigger);
    this.responseMessage.set('');
    this.responseError.set(false);
    this.editingUserId.set(user?.id ?? null);
    this.editingUserEmail.set(user?.email ?? '');
    this.showPassword.set(false);
    this.passwordChangeOpen.set(false);
    this.passwordChangeLoading.set(false);
    this.passwordChangeMessage.set('');
    this.passwordChangeError.set(false);
    this.userForm.reset({
      rol: selectedRole?.id ?? 0,
      nombre: user?.name ?? '',
      correo: user?.email ?? '',
      identificador: user?.identificador ?? '',
      password: '',
      passwordConfirmation: '',
    });
    this.userDialogOpen.set(true);
    this.originalUserValues = this.userForm.getRawValue();
    this.loadRoles();
    setTimeout(() => this.focusDialog(this.userDialog));
  }

  protected async closeUserDialog(): Promise<void> {
    if ((this.userForm.dirty) && !(await confirmDiscard(true))) return;
    if (!this.loading() && !this.passwordChangeLoading()) {
      this.showPassword.set(false);
      this.passwordChangeOpen.set(false);
      this.passwordChangeLoading.set(false);
      this.passwordChangeMessage.set('');
      this.passwordChangeError.set(false);
      this.userDialogOpen.set(false);
      setTimeout(() => this.userDialogTrigger?.focus());
    }
  }

  protected togglePasswordVisibility(): void {
    this.showPassword.update((visible) => !visible);
  }

  protected openPasswordChange(): void {
    if (this.loading() || this.passwordChangeLoading()) return;
    this.passwordChangeOpen.set(true);
    this.showPassword.set(false);
    this.passwordChangeMessage.set('');
    this.passwordChangeError.set(false);
    this.userForm.controls.password.reset('');
    this.userForm.controls.passwordConfirmation.reset('');
    setTimeout(() => this.focusDialog(this.userDialog, '[data-password-input]'));
  }

  protected cancelPasswordChange(): void {
    if (this.passwordChangeLoading()) return;
    this.passwordChangeOpen.set(false);
    this.showPassword.set(false);
    this.passwordChangeMessage.set('');
    this.passwordChangeError.set(false);
    this.userForm.controls.password.reset('');
    this.userForm.controls.passwordConfirmation.reset('');
    setTimeout(() => this.focusDialog(this.userDialog, '[data-user-name-input]'));
  }

  protected passwordChangeInvalid(): boolean {
    const password = this.userForm.controls.password;
    const confirmation = this.userForm.controls.passwordConfirmation;
    return password.invalid || !password.value.trim() || password.value !== confirmation.value;
  }

  protected passwordChangeHasError(): boolean {
    const password = this.userForm.controls.password;
    const confirmation = this.userForm.controls.passwordConfirmation;
    return (password.touched || confirmation.touched) && this.passwordChangeInvalid();
  }

  protected changeUserPassword(): void {
    const userId = this.editingUserId();
    if (!userId || this.passwordChangeLoading()) return;

    if (this.passwordChangeInvalid()) {
      this.userForm.controls.password.markAsTouched();
      this.userForm.controls.passwordConfirmation.markAsTouched();
      return;
    }

    this.passwordChangeLoading.set(true);
    this.passwordChangeMessage.set('');
    this.passwordChangeError.set(false);
    this.administrationService
      .changeUserPassword({ s_id_user: userId, s_password: this.userForm.controls.password.value, s_password_confirmation: this.userForm.controls.passwordConfirmation.value })
      .pipe(finalize(() => this.passwordChangeLoading.set(false)))
      .subscribe({
        next: (response) => {
          const result = this.firstResponse(response);
          if (String(result?.error ?? '') !== '0') {
            this.passwordChangeMessage.set(result?.mensaje ?? result?.mensa ?? 'No se pudo actualizar la contraseña.');
            this.passwordChangeError.set(true);
            return;
          }

          this.passwordChangeOpen.set(false);
          this.showPassword.set(false);
          this.passwordChangeMessage.set('');
          this.passwordChangeError.set(false);
          this.userForm.controls.password.reset('');
          this.userForm.controls.passwordConfirmation.reset('');
          this.toastService.success('Contraseña actualizada correctamente.');
        },
        error: (error: { error?: { message?: string; mensaje?: string } }) => {
          this.passwordChangeMessage.set(operationError(error, 'No se pudo actualizar la contraseña.'));
          this.passwordChangeError.set(true);
        },
      });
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

  protected loadClients(): void {
    this.clientsLoading.set(true);
    this.clientsLoadError.set(false);
    this.administrationService
      .listClients()
      .pipe(finalize(() => this.clientsLoading.set(false)))
      .subscribe({
        next: (response) => {
          this.clients.set(response?.[0] ?? []);
          this.clientPage.set(1);
        },
        error: () => {
          this.clients.set([]);
          this.clientsLoadError.set(true);
        },
      });
  }

  protected setProviderSearch(event: Event): void {
    this.providerSearch.set((event.target as HTMLInputElement).value);
    this.providerPage.set(1);
  }

  protected setClientSearch(event: Event): void {
    this.clientSearch.set((event.target as HTMLInputElement).value);
    this.clientPage.set(1);
  }

  protected setProviderStatus(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    if (value === 'Activos' || value === 'Inactivos' || value === 'Todos') {
      this.providerStatus.set(value);
      this.providerPage.set(1);
    }
  }

  protected setProviderRegistrationDate(event: Event): void {
    const input = event.target as HTMLInputElement;

    if (!input.value || !input.validity.valid || input.value > this.today) {
      this.providerRegistrationDate.set('');
      this.providerRegistrationDateError.set(input.value > this.today ? 'future' : input.validity.badInput ? 'incomplete' : null);
      this.providerPage.set(1);
      return;
    }

    this.providerRegistrationDateError.set(null);
    this.providerRegistrationDate.set(input.value);
    this.providerPage.set(1);
  }

  protected validateProviderRegistrationDate(event: Event): void {
    const input = event.target as HTMLInputElement;

    if (!input.value && !input.validity.badInput) {
      this.providerRegistrationDateError.set(null);
      return;
    }

    const isFuture = input.value > this.today;
    if (input.validity.badInput || isFuture) {
      input.value = '';
      this.providerRegistrationDate.set('');
      this.providerRegistrationDateError.set(isFuture ? 'future' : 'incomplete');
      this.providerPage.set(1);
    }
  }

  protected setClientStatus(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    if (value === 'Activos' || value === 'Inactivos' || value === 'Todos') {
      this.clientStatus.set(value);
      this.clientPage.set(1);
    }
  }

  protected setClientRegistrationDate(event: Event): void {
    const input = event.target as HTMLInputElement;

    if (!input.value || !input.validity.valid || input.value > this.today) {
      this.clientRegistrationDate.set('');
      this.clientRegistrationDateError.set(input.value > this.today ? 'future' : input.validity.badInput ? 'incomplete' : null);
      this.clientPage.set(1);
      return;
    }

    this.clientRegistrationDateError.set(null);
    this.clientRegistrationDate.set(input.value);
    this.clientPage.set(1);
  }

  protected validateClientRegistrationDate(event: Event): void {
    const input = event.target as HTMLInputElement;

    if (!input.value && !input.validity.badInput) {
      this.clientRegistrationDateError.set(null);
      return;
    }

    const isFuture = input.value > this.today;
    if (input.validity.badInput || isFuture) {
      input.value = '';
      this.clientRegistrationDate.set('');
      this.clientRegistrationDateError.set(isFuture ? 'future' : 'incomplete');
      this.clientPage.set(1);
    }
  }

  protected setUserSearch(event: Event): void {
    this.userSearch.set((event.target as HTMLInputElement).value);
    this.userPage.set(1);
  }

  protected sanitizeUserDni(event: Event): void {
    const input = event.target as HTMLInputElement;
    const dni = input.value;

    if (input.value !== dni) {
      input.value = dni;
    }

    this.userForm.controls.identificador.setValue(dni, { emitEvent: false });
  }

  protected sanitizeProviderPhone(event: Event, field: 'cel' | 'telefono'): void {
    const input = event.target as HTMLInputElement;
    const maxLength = field === 'cel' ? 9 : 15;
    const phone = input.value;

    if (input.value !== phone) {
      input.value = phone;
    }

    this.providerForm.controls[field].setValue(phone, { emitEvent: false });
  }

  protected sanitizeClientPhone(event: Event, field: 'cel' | 'telefono'): void {
    const input = event.target as HTMLInputElement;
    const maxLength = field === 'cel' ? 9 : 15;
    const phone = input.value;
    if (input.value !== phone) input.value = phone;
    this.clientForm.controls[field].setValue(phone, { emitEvent: false });
  }

  protected clearUserFilters(): void {
    this.userSearch.set('');
    this.userPage.set(1);
  }

  protected setProviderUntil(event: Event): void {
    this.providerRegistrationUntil.set((event.target as HTMLInputElement).value);
    this.providerPage.set(1);
  }
  protected clearProviderFilters(): void {
    this.providerRegistrationUntil.set('');
    this.providerSearch.set('');
    this.providerStatus.set('Todos');
    this.providerRegistrationDate.set('');
    this.providerRegistrationDateError.set(null);
    this.providerPage.set(1);
  }

  protected setClientUntil(event: Event): void {
    this.clientRegistrationUntil.set((event.target as HTMLInputElement).value);
    this.clientPage.set(1);
  }
  protected clearClientFilters(): void {
    this.clientRegistrationUntil.set('');
    this.clientSearch.set('');
    this.clientStatus.set('Todos');
    this.clientRegistrationDate.set('');
    this.clientRegistrationDateError.set(null);
    this.clientPage.set(1);
  }

  private getLocalDateValue(date = new Date()): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  protected openClientDetails(client: ClientRecord, trigger: EventTarget | null): void {
    this.clientDetailTrigger = trigger instanceof HTMLElement ? trigger : null;
    this.selectedClient.set(client);
    setTimeout(() => this.focusDialog(this.clientDetailDialog, '[data-detail-close]'));
  }

  protected closeClientDetails(): void {
    this.selectedClient.set(null);
    setTimeout(() => this.clientDetailTrigger?.focus());
  }

  protected handleClientDetailKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.closeClientDetails();
      return;
    }
    if (event.key !== 'Tab') return;
    const dialog = this.clientDetailDialog?.nativeElement;
    if (dialog) this.trapFocus(event, dialog);
  }

  protected openProviderDetails(provider: ProviderRecord, trigger: EventTarget | null): void {
    this.providerDetailTrigger = trigger instanceof HTMLElement ? trigger : null;
    this.selectedProvider.set(provider);
    setTimeout(() => this.focusProviderDetailDialog());
  }

  protected closeProviderDetails(): void {
    this.selectedProvider.set(null);
    setTimeout(() => this.providerDetailTrigger?.focus());
  }

  protected handleProviderDetailKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.closeProviderDetails();
      return;
    }

    if (event.key !== 'Tab') return;

    const dialog = this.providerDetailDialog?.nativeElement;
    if (!dialog) return;

    const focusableElements = Array.from(
      dialog.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ),
    );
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

  private focusProviderDetailDialog(): void {
    this.providerDetailDialog?.nativeElement.querySelector<HTMLButtonElement>('[data-detail-close]')?.focus();
  }

  private focusDialog(dialog?: ElementRef<HTMLElement>, selector = '[data-dialog-close]'): void {
    dialog?.nativeElement.querySelector<HTMLElement>(selector)?.focus();
  }

  protected openProviderStatusEditor(provider: ProviderRecord, trigger?: EventTarget | null): void {
    this.providerStatusTrigger = this.triggerFrom(trigger);
    this.statusProvider.set(provider);
    this.providerStatusMessage.set('');
    this.providerStatusError.set(false);
    setTimeout(() => this.focusDialog(this.providerStatusDialog, '.dialog-close'));
  }

  protected openUserStatusEditor(user: UserRecord, trigger?: EventTarget | null): void {
    this.userStatusTrigger = this.triggerFrom(trigger);
    this.statusUser.set(user);
    this.userStatusMessage.set('');
    this.userStatusError.set(false);
    setTimeout(() => this.focusDialog(this.userStatusDialog));
  }

  protected closeUserStatusEditor(): void {
    if (!this.userStatusUpdating()) {
      this.statusUser.set(null);
      setTimeout(() => this.userStatusTrigger?.focus());
    }
  }

  protected openUserPasswordResetDialog(user: UserRecord, trigger?: EventTarget | null): void {
    this.userStatusTrigger = this.triggerFrom(trigger);
    this.resetPasswordUser.set(user);
    this.userStatusMessage.set('');
    this.userStatusError.set(false);
    this.userForm.controls.password.reset('');
    this.userForm.controls.passwordConfirmation.reset('');
    this.showPassword.set(false);
    setTimeout(() => this.focusDialog(this.userResetDialog, '[data-password-input]'));
  }

  protected async closeUserPasswordResetDialog(): Promise<void> {
    if ((this.userForm.controls.password.dirty || this.userForm.controls.passwordConfirmation.dirty) && !(await confirmDiscard(true))) return;
    if (!this.userStatusUpdating()) {
      this.resetPasswordUser.set(null);
      this.userForm.controls.password.reset('');
      this.userForm.controls.passwordConfirmation.reset('');
      this.showPassword.set(false);
      setTimeout(() => this.userStatusTrigger?.focus());
    }
  }

  protected confirmUserPasswordReset(): void {
    const user = this.resetPasswordUser();
    if (!user || this.userStatusUpdating()) return;
    if (this.passwordChangeInvalid()) {
      this.userForm.controls.password.markAsTouched();
      this.userForm.controls.passwordConfirmation.markAsTouched();
      return;
    }
    this.userStatusUpdating.set(true);
    this.userStatusMessage.set('');
    this.userStatusError.set(false);

    this.administrationService
      .changeUserPassword({
        s_id_user: user.id,
        s_password: this.userForm.controls.password.value,
        s_password_confirmation: this.userForm.controls.passwordConfirmation.value,
      })
      .pipe(finalize(() => this.userStatusUpdating.set(false)))
      .subscribe({
        next: (response: any) => {
          const result = response[0]?.[0];
          this.userStatusError.set(String(result?.error ?? '') !== '0');
          this.userStatusMessage.set(result?.mensaje ?? result?.mensa ?? 'Contraseña restablecida correctamente.');
          if (String(result?.error ?? '') === '0') {
            this.userForm.controls.password.reset('');
            this.userForm.controls.passwordConfirmation.reset('');
            this.showPassword.set(false);
            setTimeout(() => this.closeUserPasswordResetDialog(), 2000);
          }
        },
        error: (error) => {
          this.userStatusError.set(true);
          this.userStatusMessage.set(operationError(error));
        },
      });
  }

  protected handleUserDialogKeydown(event: KeyboardEvent, dialog: 'form' | 'status' | 'reset'): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      if (dialog === 'form') this.closeUserDialog();
      else if (dialog === 'status') this.closeUserStatusEditor();
      else if (dialog === 'reset') this.closeUserPasswordResetDialog();
      return;
    }
    if (event.key !== 'Tab') return;

    const element = dialog === 'form' ? this.userDialog?.nativeElement : (dialog === 'status' ? this.userStatusDialog?.nativeElement : this.userResetDialog?.nativeElement);
    if (!element) return;
    const focusable = Array.from(element.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'));
    const first = focusable[0];
    const last = focusable.at(-1);
    if (!first || !last) return;
    if (event.shiftKey && this.document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && this.document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  protected handleStandardDialogKeydown(event: KeyboardEvent, dialog: 'provider' | 'client' | 'provider-status' | 'client-status' | 'registration'): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      if (dialog === 'provider') this.closeProviderDialog();
      if (dialog === 'client') this.closeClientDialog();
      if (dialog === 'provider-status') this.closeProviderStatusEditor();
      if (dialog === 'client-status') this.closeClientStatusEditor();
      if (dialog === 'registration') this.closeRegistrationSuccess();
      return;
    }

    if (event.key !== 'Tab') return;

    const element = this.dialogElement(dialog);
    if (!element) return;
    this.trapFocus(event, element);
  }

  protected toggleUserStatus(): void {
    const user = this.statusUser();
    if (!user || this.userStatusUpdating()) return;

    this.userStatusUpdating.set(true);
    this.userStatusMessage.set('');
    this.userStatusError.set(false);
    this.administrationService
      .changeUserStatus(user.id)
      .pipe(finalize(() => this.userStatusUpdating.set(false)))
      .subscribe({
        next: (response) => {
          const result = this.firstResponse(response);
          if (String(result?.error ?? '') !== '0') {
            this.userStatusMessage.set(result?.mensaje ?? result?.mensa ?? 'No se pudo actualizar el estado del usuario.');
            this.userStatusError.set(true);
            return;
          }

          const nextStatus = user.estado === 1 ? 0 : 1;
          this.users.update((users) => users.map((item) =>
            item.id === user.id ? { ...item, estado: nextStatus } : item,
          ));
          this.dismissUserStatusEditor();
          this.toastService.success(`Usuario ${user.name || user.email || user.id} ${nextStatus === 1 ? 'activado' : 'inactivado'} correctamente.`);
        },
        error: (error: { error?: { message?: string; mensaje?: string } }) => {
          this.userStatusMessage.set(operationError(error, 'No se pudo actualizar el estado del usuario.'));
          this.userStatusError.set(true);
        },
      });
  }

  protected closeProviderStatusEditor(): void {
    if (!this.providerStatusUpdating()) {
      this.statusProvider.set(null);
      setTimeout(() => this.providerStatusTrigger?.focus());
    }
  }

  protected toggleProviderStatus(): void {
    const provider = this.statusProvider();
    if (!provider || this.providerStatusUpdating()) return;

    this.providerStatusUpdating.set(true);
    this.providerStatusMessage.set('');
    this.providerStatusError.set(false);
    this.administrationService
      .changeProviderStatus(provider.id)
      .pipe(finalize(() => this.providerStatusUpdating.set(false)))
      .subscribe({
        next: (response) => {
          const result = this.firstResponse(response);
          const hasError = String(result?.error ?? '') !== '0';
          if (hasError) {
            this.providerStatusMessage.set(result?.mensaje ?? result?.mensa ?? 'No se pudo actualizar el estado del proveedor.');
            this.providerStatusError.set(true);
            return;
          }

          const nextStatus = provider.estado === 1 ? 0 : 1;
          this.providers.update((providers) => providers.map((item) =>
            item.id === provider.id ? { ...item, estado: nextStatus } : item,
          ));
          this.dismissProviderStatusEditor();
          this.toastService.success(`Proveedor ${provider.nombre || this.providerCode(provider.id)} ${nextStatus === 1 ? 'activado' : 'inactivado'} correctamente.`);
        },
        error: (error: { error?: { message?: string; mensaje?: string } }) => {
          this.providerStatusMessage.set(operationError(error, 'No se pudo actualizar el estado del proveedor.'));
          this.providerStatusError.set(true);
        },
      });
  }

  protected goToProviderPage(page: number): void {
    if (page >= 1 && page <= this.providerTotalPages()) {
      this.providerPage.set(page);
    }
  }

  protected goToClientPage(page: number): void {
    if (page >= 1 && page <= this.clientTotalPages()) this.clientPage.set(page);
  }

  protected goToUserPage(page: number): void {
    if (page >= 1 && page <= this.userTotalPages()) this.userPage.set(page);
  }

  protected submitProvider(): void {
    if (this.loading()) return;
    if (this.providerForm.invalid) {
      this.providerForm.markAllAsTouched();
      this.responseError.set(true);
      this.responseMessage.set(this.providerForm.hasError('contact') ? 'Ingresa al menos un celular o un correo de contacto.' : 'Revisa los campos marcados.');
      return;
    }

    const value = this.providerForm.getRawValue();
    const duplicate = this.providers().find(record => record.id !== this.editingProviderId()
      && ((value.cel.trim() && record.cel === value.cel.trim())
        || (value.correo.trim() && record.correo?.toLocaleLowerCase('es-PE') === value.correo.trim().toLocaleLowerCase('es-PE'))));
    if (duplicate && !window.confirm('Ya hay otro contacto con ese celular o correo. Revisa los datos antes de continuar. ¿Quieres guardarlo de todas formas?')) return;
    this.loading.set(true);
    this.responseMessage.set('');
    this.responseError.set(false);

    const payload = {
        s_nombre: value.nombre.trim(),
        s_cel: value.cel.trim(),
        s_telefono: value.telefono.trim(),
        s_correo: value.correo.trim(),
        s_descripcion: value.descripcion.trim(),
      };
    const editingProviderId = this.editingProviderId();
    const request = editingProviderId === null
      ? this.administrationService.createProvider(payload)
      : this.administrationService.updateProvider({ ...payload, s_id: editingProviderId });

    request
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (response) => {
          const result = this.firstResponse(response);
          this.responseMessage.set(result?.mensaje ?? result?.mensa ?? '');
          this.responseError.set(String(result?.error ?? '') !== '0');
          if (String(result?.error ?? '') === '0') {
            this.providerForm.reset();
            this.providerDialogOpen.set(false);
            this.editingProviderId.set(null);
            this.responseMessage.set('');
            if (editingProviderId === null) this.showRegistrationSuccess('provider');
            else this.toastService.success('Proveedor actualizado.');
            this.loadProviders();
          }
        },
        error: (error: { error?: { message?: string; mensaje?: string } }) => {
          this.responseMessage.set(operationError(error));
          this.responseError.set(true);
        },
      });
  }

  protected submitClient(): void {
    if (this.loading()) return;
    if (this.clientForm.invalid) {
      this.clientForm.markAllAsTouched();
      this.responseError.set(true);
      this.responseMessage.set(this.clientForm.hasError('contact') ? 'Ingresa al menos un celular o un correo de contacto.' : 'Revisa los campos marcados.');
      return;
    }
    const value = this.clientForm.getRawValue();
    const duplicate = this.clients().find(record => record.id_clie !== this.editingClientId()
      && ((value.cel.trim() && record.cel === value.cel.trim())
        || (value.correo.trim() && record.correo?.toLocaleLowerCase('es-PE') === value.correo.trim().toLocaleLowerCase('es-PE'))));
    if (duplicate && !window.confirm('Ya hay otro contacto con ese celular o correo. Revisa los datos antes de continuar. ¿Quieres guardarlo de todas formas?')) return;
    this.loading.set(true);
    this.responseMessage.set('');
    this.responseError.set(false);
    const payload = {
      s_nombre: value.nombre.trim(),
      s_cel: value.cel.trim(),
      s_telefono: value.telefono.trim(),
      s_correo: value.correo.trim(),
      s_descripcion: value.descripcion.trim(),
    };
    
    const request$ = this.editingClientId()
      ? this.administrationService.updateClient({ ...payload, s_id: this.editingClientId()! })
      : this.administrationService.createClient(payload);

    request$.pipe(finalize(() => this.loading.set(false))).subscribe({
      next: (response) => {
        const result = this.firstResponse(response);
        this.responseMessage.set(result?.mensaje ?? result?.mensa ?? 'Operación exitosa.');
        this.responseError.set(String(result?.error ?? '') !== '0');
        if (String(result?.error ?? '') === '0') {
          this.clientForm.reset();
          this.clientDialogOpen.set(false);
          this.responseMessage.set('');
          if (!this.editingClientId()) {
            this.showRegistrationSuccess('client');
          } else { this.toastService.success('Cliente actualizado.'); }
          this.loadClients();
        }
      },
      error: (error: { error?: { message?: string; mensaje?: string } }) => {
        this.responseMessage.set(operationError(error));
        this.responseError.set(true);
      }
    });
  }

  protected statusLabel(status: number): string {
    return status === 1 ? 'Activo' : 'Inactivo';
  }

  protected providerCode(id: number): string {
    return String(id).padStart(5, '0');
  }

  protected formatRegistrationDate(value?: string | null): string {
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

  protected clientCount(): number {
    return this.clients().length;
  }

  protected activeClientCount(): number {
    return this.clients().filter((client) => (client.estado ?? 1) === 1).length;
  }

  protected inactiveClientCount(): number {
    return this.clients().filter((client) => (client.estado ?? 1) !== 1).length;
  }

  protected providerFieldInvalid(field: ProviderField): boolean {
    const control = this.providerForm.controls[field];
    return control.invalid && control.touched;
  }

  protected clientFieldInvalid(field: ClientField): boolean {
    const control = this.clientForm.controls[field];
    return control.invalid && control.touched;
  }

  protected clientSubmitDisabled(): boolean {
    return this.loading();
  }

  protected providerSubmitDisabled(): boolean {
    return this.loading();
  }

  protected userFieldInvalid(field: UserField): boolean {
    const control = this.userForm.controls[field];
    return control.invalid && control.touched;
  }

  protected userPasswordMissing(): boolean {
    const password = this.userForm.controls.password;
    return !this.editingUserId() && password.touched && (password.invalid || !password.value.trim());
  }

  protected userSubmitDisabled(): boolean {
    return this.loading() || this.rolesLoading() || this.rolesError() || this.userForm.invalid
      || (!!this.editingUserId() && this.userForm.pristine)
      || (!this.editingUserId() && !this.userForm.controls.password.value.trim());
  }

  protected submitUser(): void {
    if (this.loading() || (this.editingUserId() && this.userForm.pristine)) return;
    if (this.rolesLoading() || this.rolesError() || !this.roles().some(role => role.id === this.userForm.controls.rol.value)) return;
    if (this.userForm.invalid || (!this.editingUserId() && !this.userForm.controls.password.value.trim())) {
      this.userForm.markAllAsTouched();
      return;
    }
    const value = this.userForm.getRawValue();
    const isNewUser = this.editingUserId() === null;
    if (isNewUser && value.password !== value.passwordConfirmation) {
      this.responseError.set(true);
      this.responseMessage.set('Las contraseñas no coinciden.');
      this.userForm.controls.passwordConfirmation.markAsTouched();
      return;
    }
    if (this.users().some(user => user.id !== this.editingUserId() && user.identificador === value.identificador.trim())) {
      this.responseError.set(true);
      this.responseMessage.set('Ya existe un usuario con ese DNI.');
      return;
    }
    this.loading.set(true);
    this.responseMessage.set('');
    this.responseError.set(false);
    const request = isNewUser
      ? this.administrationService.createUser({
        s_nombre: value.nombre.trim(),
        s_email: value.correo.trim(),
        s_password: value.password,
        s_password_confirmation: value.passwordConfirmation,
        s_documento: value.identificador.trim(),
        s_id_rol: value.rol,
      })
      : this.administrationService.updateUser({ s_id: this.editingUserId()!, s_nombre: value.nombre.trim(), s_email: value.correo.trim(), s_documento: value.identificador.trim(), s_id_rol: value.rol });
    request.pipe(finalize(() => this.loading.set(false))).subscribe({
      next: (response) => {
        const result = this.firstResponse(response);
        this.responseMessage.set(result?.mensaje ?? result?.mensa ?? '');
        this.responseError.set(String(result?.error ?? '') !== '0');
        if (String(result?.error ?? '') === '0') {
          const currentUser = this.authService.currentUser();
          const editedId = this.editingUserId();
          const matchesCurrentUser = Boolean(currentUser && editedId !== null &&
            ((currentUser.id !== undefined && currentUser.id === editedId) ||
              (!!currentUser.email && currentUser.email === this.editingUserEmail())));
          if (matchesCurrentUser) {
            this.authService.updateCurrentUser({ name: value.nombre.trim(), email: value.correo.trim() });
          }
          if (isNewUser) {
            this.userForm.reset();
            this.userDialogOpen.set(false);
            this.responseMessage.set('');
            this.showRegistrationSuccess('user');
          } else {
            const original = this.originalUserValues;
            const changes: string[] = [];
            if (original?.nombre.trim() !== value.nombre.trim()) changes.push('el nombre');
            if (original?.correo.trim() !== value.correo.trim()) changes.push('el correo electrónico');
            if (original?.identificador.trim() !== value.identificador.trim()) changes.push('el DNI');
            if (original?.rol !== value.rol) changes.push('el rol');
            const changedText = changes.length > 1
              ? `${changes.slice(0, -1).join(', ')} y ${changes[changes.length - 1]}` : changes[0];
            this.userEditSuccess.set(changedText
              ? `${changes.length > 1 ? 'Se actualizaron' : 'Se actualizó'} ${changedText} de ${value.nombre.trim()}.`
              : `Los datos de ${value.nombre.trim()} se guardaron correctamente.`);
            this.userDialogOpen.set(false);
            this.editingUserId.set(null);
            this.userForm.reset();
            this.responseMessage.set('');
            this.showRegistrationSuccess('user');
          }
          this.loadUsers();
        }
      },
      error: (error: { error?: { message?: string; mensaje?: string } }) => {
        this.responseMessage.set(operationError(error));
        this.responseError.set(true);
      },
    });
  }

  protected loadUsers(): void {
    this.usersLoading.set(true);
    this.usersLoadError.set(false);
    this.administrationService
      .listUsers()
      .pipe(finalize(() => this.usersLoading.set(false)))
      .subscribe({
        next: (response) => {
          this.users.set((response[0] ?? []).map((user) => ({ ...user, estado: Number(user.estado) === 1 ? 1 : 0 })));
          this.userPage.set(1);
        },
        error: () => { this.users.set([]); this.usersLoadError.set(true); },
      });
  }

  private dialogElement(dialog: 'provider' | 'client' | 'provider-status' | 'client-status' | 'registration'): HTMLElement | undefined {
    if (dialog === 'provider') return this.providerDialog?.nativeElement;
    if (dialog === 'client') return this.clientDialog?.nativeElement;
    if (dialog === 'provider-status') return this.providerStatusDialog?.nativeElement;
    if (dialog === 'client-status') return this.clientStatusDialog?.nativeElement;
    return this.registrationSuccessDialog?.nativeElement;
  }

  private trapFocus(event: KeyboardEvent, element: HTMLElement): void {
    const focusable = Array.from(element.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'));
    const first = focusable[0];
    const last = focusable.at(-1);
    if (!first || !last) return;
    if (event.shiftKey && this.document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && this.document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  private dismissProviderStatusEditor(): void {
    this.statusProvider.set(null);
    setTimeout(() => this.providerStatusTrigger?.focus());
  }

  private dismissUserStatusEditor(): void {
    this.statusUser.set(null);
    setTimeout(() => this.userStatusTrigger?.focus());
  }

  private showRegistrationSuccess(record: CreatedRecord): void {
    if (record !== 'user' || this.editingUserId() !== null) this.userEditSuccess.set('');
    this.registrationSuccess.set(record);
    setTimeout(() => this.focusDialog(this.registrationSuccessDialog, 'button'));
  }

  private focusTab(tab: AdministrationTab): void {
    this.document.querySelector<HTMLElement>(`[data-administration-tab="${tab}"]`)?.focus();
  }

  private focusActiveTabAction(): void {
    this.document.querySelector<HTMLButtonElement>('.administration-page .new-order-button')?.focus();
  }

  private triggerFrom(trigger?: EventTarget | null): HTMLElement | null {
    if (trigger instanceof HTMLElement) return trigger;
    return this.document.activeElement instanceof HTMLElement ? this.document.activeElement : null;
  }

  private firstResponse(response: BackendMessage[][]): BackendMessage | undefined {
    return response?.[0]?.[0];
  }
}
