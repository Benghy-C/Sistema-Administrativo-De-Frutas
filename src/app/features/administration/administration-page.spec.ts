import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { AdministrationPage } from './administration-page';

describe('AdministrationPage', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdministrationPage],
      providers: [provideHttpClient(), provideHttpClientTesting()],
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

  it('cambia de pestaña con flecha y carga sus clientes', () => {
    const fixture = createPage();
    const tabList = fixture.nativeElement.querySelector('[role="tablist"]') as HTMLElement;

    tabList.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    fixture.detectChanges();
    http.expectOne('/api/cliente/listar').flush([[]]);
    fixture.detectChanges();

    const selected = fixture.nativeElement.querySelector('[role="tab"][aria-selected="true"]') as HTMLButtonElement;
    expect(selected.textContent?.trim()).toBe('Clientes');
    expect(fixture.nativeElement.querySelector('[role="tabpanel"]')?.id).toBe('administration-clients-panel');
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
