import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { readRequestInterceptor } from './read-request.interceptor';
import { AuthService } from './services/auth.service';
import { ReadRequestCache } from './services/read-request-cache.service';

describe('Lecturas de API', () => {
  let http: HttpClient;
  let requests: HttpTestingController;
  let auth: { accessToken: string | null };
  const options = () => ({ headers: { Authorization: `Bearer ${auth.accessToken}` } });

  beforeEach(() => {
    auth = { accessToken: 'sesion-de-prueba' };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([readRequestInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: auth },
      ],
    });
    http = TestBed.inject(HttpClient);
    requests = TestBed.inject(HttpTestingController);
  });
  afterEach(() => {
    requests.verify();
    vi.restoreAllMocks();
  });

  it('comparte lecturas simultáneas, pero vuelve a consultar los pedidos al terminarlas', () => {
    const received: unknown[] = [];
    http
      .post('/api/compra/index', { s_estado: 0 }, options())
      .subscribe((value) => received.push(value));
    http
      .post('/api/compra/index', { s_estado: 0 }, options())
      .subscribe((value) => received.push(value));
    requests.expectOne('/api/compra/index').flush([[{ id: 24 }]]);
    expect(received).toHaveLength(2);
    http.post('/api/compra/index', { s_estado: 0 }, options()).subscribe();
    requests.expectOne('/api/compra/index').flush([[]]);
  });

  it('reutiliza catálogos recientes y los vuelve a pedir después de veinte segundos', () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(1000);
    http.get('/api/provedor/index', options()).subscribe();
    requests.expectOne('/api/provedor/index').flush([[{ id: 1 }]]);
    http.get('/api/provedor/index', options()).subscribe();
    requests.expectNone('/api/provedor/index');
    now.mockReturnValue(21_001);
    http.get('/api/provedor/index', options()).subscribe();
    requests.expectOne('/api/provedor/index').flush([[]]);
  });

  it('descarta los catálogos después de una modificación', () => {
    http.get('/api/provedor/index', options()).subscribe();
    requests.expectOne('/api/provedor/index').flush([[]]);
    http.post('/api/provedor/update', { s_id: 1 }, options()).subscribe();
    requests.expectOne('/api/provedor/update').flush([[{ error: 0 }]]);
    http.get('/api/provedor/index', options()).subscribe();
    requests.expectOne('/api/provedor/index').flush([[]]);
  });

  it('no comparte respuestas entre sesiones y permite reintentar una lectura fallida', () => {
    http.get('/api/cliente/listar', options()).subscribe();
    requests.expectOne('/api/cliente/listar').flush([[]]);
    auth.accessToken = 'otra-sesion';
    http.get('/api/cliente/listar', options()).subscribe({ error: () => undefined });
    requests.expectOne('/api/cliente/listar').flush({}, { status: 500, statusText: 'Error' });
    http.get('/api/cliente/listar', options()).subscribe();
    requests.expectOne('/api/cliente/listar').flush([[]]);
    TestBed.inject(ReadRequestCache).setSession(null);
    http.get('/api/cliente/listar', options()).subscribe();
    requests.expectOne('/api/cliente/listar').flush([[]]);
  });

  it('una lectura anterior a una modificación no repuebla la caché', () => {
    http.get('/api/provedor/index', options()).subscribe();
    const old = requests.expectOne('/api/provedor/index');
    http.post('/api/provedor/update', {}, options()).subscribe();
    requests.expectOne('/api/provedor/update').flush([[{ error: 0 }]]);
    old.flush([[{ id: 1 }]]);
    http.get('/api/provedor/index', options()).subscribe();
    requests.expectOne('/api/provedor/index').flush([[{ id: 2 }]]);
  });
});
