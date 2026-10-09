import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { AdministrationService } from './administration.service';

describe('AdministrationService', () => {
  let service: AdministrationService;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [AdministrationService, provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(AdministrationService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpTesting.verify());

  it('envía el rol seleccionado junto con los datos de la nueva cuenta', () => {
    const payload = { s_nombre: 'Prueba', s_email: 'test@example.invalid', s_password: 'Password-123', s_password_confirmation: 'Password-123', s_documento: '12345678', s_id_rol: 2 };
    service.createUser(payload).subscribe();
    const request = httpTesting.expectOne('/api/auth/make/user');
    expect(request.request.body).toEqual(payload);
    request.flush([[{ mensaje: 'Usuario registrado correctamente', error: 0 }]]);
  });

  it('debe enviar el usuario al endpoint de cambio de estado', () => {
    service.changeUserStatus(2).subscribe();

    const request = httpTesting.expectOne('/api/auth/cambiar-estado/user');

    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ s_id_user: 2 });
    request.flush([[{ mensa: 'Estado actualizado correctamente', error: 0, numid: 2 }]]);
  });

  it('debe enviar la nueva contraseña al endpoint específico', () => {
    const data = {
      s_id_user: 2,
      s_password: 'nuevaClave8',
      s_password_confirmation: 'nuevaClave8',
    };
    service.changeUserPassword(data).subscribe();

    const request = httpTesting.expectOne('/api/auth/cambiar-contra/user');

    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(data);
    request.flush([[{ mensa: 'Contraseña actualizada correctamente', error: 0, numid: 2 }]]);
  });

  it('debe listar clientes desde el endpoint disponible', () => {
    service.listClients().subscribe();

    const request = httpTesting.expectOne('/api/cliente/listar');

    expect(request.request.method).toBe('GET');
    request.flush([[{ id_clie: 1, nombre_clie: 'Cliente de prueba' }]]);
  });

  it('debe enviar la edición de proveedor al endpoint correspondiente', () => {
    const payload = { s_id: 4, s_nombre: 'Proveedor', s_cel: '999999999', s_telefono: '999999999', s_correo: 'proveedor@correo.com', s_descripcion: 'Descripción' };
    service.updateProvider(payload).subscribe();

    const request = httpTesting.expectOne('/api/provedor/update');

    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(payload);
    request.flush([[{ mensa: 'Proveedor actualizado correctamente', error: 0, numid: 4 }]]);
  });
});
