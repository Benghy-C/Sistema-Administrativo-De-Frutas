import { NavigationEnd, provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { filter, firstValueFrom } from 'rxjs';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { AdministrationPage } from './administration-page';

describe('AdministrationPage', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdministrationPage],
      providers: [provideRouter([{ path: 'administracion/:section', component: AdministrationPage }]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function createPage() {
    const fixture = TestBed.createComponent(AdministrationPage);
    fixture.detectChanges();
    http.expectOne('/api/provedor/index').flush([[]]);
    fixture.detectChanges();
    return fixture;
  }

  it('permite consultar el contacto del cliente sin abrir el editor y cerrar con Escape', () => {
    const fixture = createPage();
    const page = fixture.componentInstance as any;
    page.openClientDetails({ id_clie: 2, nombre_clie: 'Josep', cel: '987654321', correo: 'josep@correo.com', telefono: '01234567', descripcion: 'Entrega por la mañana', estado: 1 }, null);
    fixture.detectChanges();
    const dialog = fixture.nativeElement.querySelector('[aria-labelledby="client-detail-title"]') as HTMLElement;
    expect(dialog.textContent).toContain('987654321');
    expect(dialog.textContent).toContain('josep@correo.com');
    expect(dialog.textContent).toContain('Entrega por la mañana');
    expect(page.clientDialogOpen()).toBe(false);
    dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[aria-labelledby="client-detail-title"]')).toBeNull();
  });

  it('combina los filtros de clientes sin atribuir fechas a registros antiguos y conserva el resumen', () => {
    const fixture = createPage();
    const page = fixture.componentInstance as any;
    page.clients.set([
      { id_clie: 1, nombre_clie: 'Ana', estado: 1, fecha_inscripcion: '2026-10-08 12:00:00' },
      { id_clie: 2, nombre_clie: 'Luis', estado: 0, fecha_inscripcion: '2026-10-09 12:00:00' },
      { id_clie: 3, nombre_clie: 'Antiguo', estado: 1, fecha_inscripcion: null },
    ]);
    page.clientRegistrationDate.set('2026-10-08');
    page.clientRegistrationUntil.set('2026-10-09');
    page.clientStatus.set('Activos');
    expect(page.filteredClients().map((client: any) => client.nombre_clie)).toEqual(['Ana']);
    expect(page.clientCount()).toBe(3);
    expect(page.activeClientCount()).toBe(2);
    expect(page.inactiveClientCount()).toBe(1);
    page.clientRegistrationDate.set('2026-10-10');
    expect(page.clientPeriodError()).toBe(true);
    expect(page.filteredClients()).toEqual([]);
    page.clearClientFilters();
    expect(page.filteredClients()).toHaveLength(3);
    page.clients.set(Array.from({ length: 6 }, (_, index) => ({ id_clie: index + 1, nombre_clie: `Cliente ${index}`, estado: 1 })));
    expect(page.visibleClients()).toHaveLength(5);
    expect(page.clientTotalPages()).toBe(2);
  });

  it('incluye la confirmación de contraseña dentro de la cuadrícula del formulario', () => {
    const fixture = createPage();
    const page = fixture.componentInstance as any;
    page.openUserDialog();
    http.expectOne('/api/auth/roles').flush([{ id: 1, name: 'admin' }]);
    fixture.detectChanges();
    const input = fixture.nativeElement.querySelector('.user-dialog input[formControlName="passwordConfirmation"]') as HTMLInputElement;
    expect(input.closest('.form-grid')).not.toBeNull();
    expect(input.closest('label')?.classList.contains('form-grid__full')).toBe(true);
    page.userForm.patchValue({ password: 'Clave-segura-123', passwordConfirmation: 'Otra-clave-123' });
    page.userForm.controls.passwordConfirmation.markAsTouched();
    fixture.detectChanges();
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(fixture.nativeElement.querySelector('#new-password-confirmation-error').textContent).toContain('Las contraseñas no coinciden.');
  });

  it('coloca el foco en la nueva contraseña al abrir el restablecimiento', async () => {
    const fixture = createPage();
    const page = fixture.componentInstance as any;
    page.openUserPasswordResetDialog({ id: 9, name: 'Operador', identificador: '12345678' });
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(document.activeElement).toBe(fixture.nativeElement.querySelector('[data-password-input]'));
  });

  it('restablece con una contraseña elegida y evita repetir la petición mientras guarda', () => {
    const fixture = createPage();
    const page = fixture.componentInstance as any;
    page.openUserPasswordResetDialog({ id: 9, name: 'Operador', identificador: '12345678' });
    expect(page.userForm.controls.password.value).toBe('');
    page.userForm.patchValue({ password: 'Nueva-clave-123', passwordConfirmation: 'Nueva-clave-123' });
    page.confirmUserPasswordReset();
    page.confirmUserPasswordReset();
    const request = http.expectOne('/api/auth/cambiar-contra/user');
    expect(request.request.body).toEqual({ s_id_user: 9, s_password: 'Nueva-clave-123', s_password_confirmation: 'Nueva-clave-123' });
    request.flush([[{ error: 0, mensa: 'Contraseña actualizada.' }]]);
    expect(page.userForm.controls.password.value).toBe('');
    expect(page.userForm.controls.passwordConfirmation.value).toBe('');
    expect(page.userStatusError()).toBe(false);
  });

  it('rechaza confirmaciones distintas y conserva los datos cuando el servidor rechaza el cambio', () => {
    const fixture = createPage();
    const page = fixture.componentInstance as any;
    page.openUserPasswordResetDialog({ id: 9, name: 'Operador', identificador: '12345678' });
    page.userForm.patchValue({ password: 'Nueva-clave-123', passwordConfirmation: 'Otra-clave-123' });
    page.confirmUserPasswordReset();
    http.expectNone('/api/auth/cambiar-contra/user');
    page.userForm.controls.passwordConfirmation.setValue('Nueva-clave-123');
    page.confirmUserPasswordReset();
    http.expectOne('/api/auth/cambiar-contra/user').flush({ errors: { s_password: ['Las contraseñas no coinciden.'] } }, { status: 422, statusText: 'Unprocessable' });
    expect(page.userForm.controls.password.value).toBe('Nueva-clave-123');
    expect(page.userStatusMessage()).toBe('Las contraseñas no coinciden.');
    expect(page.userStatusError()).toBe(true);
    page.closeUserPasswordResetDialog();
    expect(page.userForm.controls.password.value).toBe('');
  });

  it('incluye ambos extremos del período de inscripción de proveedores', () => {
    const fixture = createPage();
    const page = fixture.componentInstance as any;
    page.providers.set([
      { id: 1, nombre: 'Inicio', estado: 1, fecha_inscripcion: '2026-10-01' },
      { id: 2, nombre: 'Fin', estado: 1, fecha_inscripcion: '2026-10-15' },
      { id: 3, nombre: 'Anterior', estado: 1, fecha_inscripcion: '2026-09-30' },
    ]);
    page.providerRegistrationDate.set('2026-10-01');
    page.providerRegistrationUntil.set('2026-10-15');
    expect(page.filteredProviders().map((provider: { id: number }) => provider.id)).toEqual([1, 2]);
    page.providerRegistrationUntil.set('2026-09-30');
    expect(page.providerPeriodError()).toBe(true);
  });
  it('carga los roles reales y exige seleccionarlos al crear una cuenta', () => {
    const fixture = createPage();
    const page = fixture.componentInstance as any;
    page.openUserDialog();
    http.expectOne('/api/auth/roles').flush([{ id: 2, name: 'viewer' }]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('select[formControlName="rol"]').textContent).toContain('Consulta');
    page.userForm.patchValue({ nombre: 'Prueba', correo: 'test@example.invalid', identificador: '12345678', password: 'Password-123' });
    expect(page.userSubmitDisabled()).toBe(true);
    page.userForm.controls.rol.setValue(2);
    expect(page.userSubmitDisabled()).toBe(false);
  });

  it('precarga el rol de una cuenta existente y permite corregir cuentas sin rol', () => {
    const fixture = createPage();
    const page = fixture.componentInstance as any;
    page.openUserDialog({ id: 4, name: 'Prueba', email: 'test@example.invalid', identificador: '12345678', estado: 1, roles: [{ id: 2, name: 'viewer' }] });
    http.expectOne('/api/auth/roles').flush([{ id: 2, name: 'viewer' }]);
    expect(page.userForm.controls.rol.value).toBe(2);
    page.openUserDialog({ id: 5, name: 'Otra', email: 'other@example.invalid', identificador: '12345678', estado: 1, roles: [] });
    http.expectOne('/api/auth/roles').flush([{ id: 2, name: 'viewer' }]);
    expect(page.userForm.controls.rol.value).toBe(0);
    expect(page.userSubmitDisabled()).toBe(true);
  });

  it('expone las secciones como pestañas accesibles', () => {
    const fixture = createPage();
    const tabs = fixture.nativeElement.querySelectorAll('[role="tab"]') as NodeListOf<HTMLButtonElement>;

    expect(fixture.nativeElement.querySelector('[role="tablist"]')).not.toBeNull();
    expect(tabs).toHaveLength(4);
    expect(tabs[0].getAttribute('aria-selected')).toBe('true');
    expect(tabs[0].getAttribute('aria-controls')).toBe('administration-providers-panel');
    expect(fixture.nativeElement.querySelector('[role="tabpanel"]')?.id).toBe('administration-providers-panel');
  });

  it('muestra Administrador aunque Consulta sea el primer rol recibido', () => {
    const fixture = createPage();
    const page = fixture.componentInstance as any;
    page.openUserDialog({ id: 1, name: 'Prueba', email: 'test@example.invalid', identificador: '12345678', estado: 1,
      roles: [{ id: 2, name: 'viewer' }, { id: 1, name: 'admin' }] });
    http.expectOne('/api/auth/roles').flush([{ id: 1, name: 'admin' }, { id: 2, name: 'viewer' }]);
    fixture.detectChanges();
    expect(page.userForm.controls.rol.value).toBe(1);
    expect(fixture.nativeElement.querySelector('select[formControlName="rol"]').selectedOptions[0].textContent).toContain('Administrador');
    expect(fixture.nativeElement.textContent).toContain('Esta cuenta tiene varios roles');
    expect(page.userSubmitDisabled()).toBe(true);
  });

  it('cierra la edición al guardar y evita solicitudes repetidas mientras espera', () => {
    const fixture = createPage();
    const page = fixture.componentInstance as any;
    page.openUserDialog({ id: 4, name: 'Anterior', email: 'test@example.invalid', identificador: '12345678', estado: 1,
      roles: [{ id: 2, name: 'viewer' }] });
    http.expectOne('/api/auth/roles').flush([{ id: 2, name: 'viewer' }]);
    page.userForm.controls.nombre.setValue('Actualizado');
    page.userForm.markAsDirty();
    page.submitUser();
    page.submitUser();
    const request = http.expectOne('/api/auth/update/user');
    expect(request.request.body.s_id_rol).toBe(2);
    request.flush([[{ mensaje: 'Usuario actualizado correctamente', error: 0 }]]);
    http.expectOne('/api/auth/listar-usuarios').flush([[]]);
    fixture.detectChanges();
    expect(page.userDialogOpen()).toBe(false);
    expect(page.editingUserId()).toBeNull();
    expect(page.registrationSuccess()).toBe('user');
    expect(fixture.nativeElement.querySelector('#registration-success-title').textContent).toContain('Cambios guardados correctamente');
    expect(fixture.nativeElement.querySelector('#registration-success-description').textContent).toContain('Se actualizó el nombre de Actualizado.');
    page.closeRegistrationSuccess();
    expect(page.userEditSuccess()).toBe('');
  });

  it('mantiene los datos y el formulario abierto si falla el guardado', () => {
    const fixture = createPage();
    const page = fixture.componentInstance as any;
    page.openUserDialog({ id: 4, name: 'Anterior', email: 'test@example.invalid', identificador: '12345678', estado: 1,
      roles: [{ id: 2, name: 'viewer' }] });
    http.expectOne('/api/auth/roles').flush([{ id: 2, name: 'viewer' }]);
    page.userForm.controls.nombre.setValue('Actualizado');
    page.userForm.markAsDirty();
    page.submitUser();
    http.expectOne('/api/auth/update/user').flush({ message: 'No se pudo guardar.' }, { status: 500, statusText: 'Error' });
    expect(page.userDialogOpen()).toBe(true);
    expect(page.userForm.controls.nombre.value).toBe('Actualizado');
    expect(page.loading()).toBe(false);
    expect(page.responseError()).toBe(true);
  });

  it('cambia de pestaña con flecha y carga sus clientes', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/administracion/proveedores', AdministrationPage);
    http.expectOne('/api/provedor/index').flush([[]]);
    const tabList = harness.routeNativeElement!.querySelector('[role="tablist"]') as HTMLElement;
    const navigation = firstValueFrom(TestBed.inject(Router).events.pipe(filter(event => event instanceof NavigationEnd)));

    tabList.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    await navigation;
    http.expectOne('/api/cliente/listar').flush([[]]);
    harness.detectChanges();

    const selected = harness.routeNativeElement!.querySelector('[role="tab"][aria-selected="true"]') as HTMLButtonElement;
    expect(selected.textContent?.trim()).toBe('Clientes');
    expect(harness.routeNativeElement!.querySelector('[role="tabpanel"]')?.id).toBe('administration-clients-panel');
  });

  it('explica si la fecha de inscripción está incompleta o es futura', () => {
    const fixture = createPage();
    const component = fixture.componentInstance as any;

    component.providerRegistrationDateError.set('incomplete');
    expect(component.providerRegistrationDateErrorMessage()).toBe('Completa la fecha de inscripción.');

    component.providerRegistrationDateError.set('future');
    expect(component.providerRegistrationDateErrorMessage()).toBe('La fecha de inscripción no puede ser futura.');
  });
});
