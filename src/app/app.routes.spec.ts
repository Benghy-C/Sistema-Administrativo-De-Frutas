import { Location } from '@angular/common';
import { provideLocationMocks } from '@angular/common/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { NavigationEnd, provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { EMPTY, filter, firstValueFrom, of } from 'rxjs';
import { routes } from './app.routes';
import { AuthService } from './core/services/auth.service';
import { OperationsService } from './core/services/operations.service';
import { AdministrationPage } from './features/administration/administration-page';
import { DashboardPage } from './features/dashboard/dashboard-page/dashboard-page';
import { MaturationChamberPageComponent } from './features/maturation-chamber/maturation-chamber-page/maturation-chamber-page';
import { OrdersPage } from './features/cash/orders/orders-page';

describe('Rutas de las pestañas', () => {
  const auth = {
    ensureSession: () => of(true), isAdmin: () => true, hasPermission: () => true,
    currentUser: () => ({ id: 1, name: 'Operador' }), accessToken: 'test',
  };
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([{ path: '', canActivateChild: routes[2].canActivateChild, children: routes[2].children }]), provideLocationMocks(), provideHttpClient(), provideHttpClientTesting(),
        { provide: AuthService, useValue: auth },
        { provide: OperationsService, useValue: {
          indicators: () => EMPTY, history: () => EMPTY, report: () => EMPTY,
          reportCatalogs: () => EMPTY,
        } },
      ],
    });
  });

  function clearRequests() {
    for (const request of TestBed.inject(HttpTestingController).match(() => true)) {
      if (!request.cancelled) request.flush([[]]);
    }
  }

  it('abre directamente cada sección de Administración y mantiene su estado en la URL', async () => {
    const harness = await RouterTestingHarness.create();
    for (const [section, tab] of Object.entries({ proveedores: 'providers', clientes: 'clients', usuarios: 'users', historial: 'history' })) {
      const page = await harness.navigateByUrl('/administracion/' + section, AdministrationPage);
      expect((page as any).activeTab()).toBe(tab);
      expect(harness.routeNativeElement?.querySelector('[aria-selected="true"]')?.textContent?.trim()).toBe(
        { providers: 'Proveedores', clients: 'Clientes', users: 'Usuarios', history: 'Historial' }[tab],
      );
      clearRequests();
    }
    TestBed.inject(HttpTestingController).verify();
  }, 15000);

  it('sincroniza clic, Atrás y Adelante sin recrear Administración', async () => {
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl('/administracion/proveedores', AdministrationPage);
    TestBed.inject(Router).setUpLocationChangeListener();
    clearRequests();
    const clicked = firstValueFrom(TestBed.inject(Router).events.pipe(filter(event => event instanceof NavigationEnd)));
    harness.routeNativeElement?.querySelector<HTMLButtonElement>('#administration-clients-tab')?.click();
    await clicked;
    expect(TestBed.inject(Router).url).toBe('/administracion/clientes');
    expect((page as any).activeTab()).toBe('clients');
    clearRequests();
    const location = TestBed.inject(Location);
    const back = firstValueFrom(TestBed.inject(Router).events.pipe(filter(event => event instanceof NavigationEnd)));
    location.back(); await back;
    expect((page as any).activeTab()).toBe('providers');
    const forward = firstValueFrom(TestBed.inject(Router).events.pipe(filter(event => event instanceof NavigationEnd)));
    location.forward(); await forward;
    expect((page as any).activeTab()).toBe('clients');
    clearRequests();
  });

  it('abre Cámara y Dashboard en la sección indicada y conserva las rutas de Caja', async () => {
    const harness = await RouterTestingHarness.create();
    const chamber = await harness.navigateByUrl('/camara-maduracion/perdidas', MaturationChamberPageComponent);
    expect((chamber as any).activeSection()).toBe('losses'); clearRequests();
    const lots = await harness.navigateByUrl('/camara-maduracion/lotes', MaturationChamberPageComponent);
    expect((lots as any).activeSection()).toBe('lots'); clearRequests();
    const dashboard = await harness.navigateByUrl('/dashboard/reportes', DashboardPage);
    expect((dashboard as any).tab()).toBe('reportes'); clearRequests();
    const indicators = await harness.navigateByUrl('/dashboard/indicadores', DashboardPage);
    expect((indicators as any).tab()).toBe('indicadores'); clearRequests();
    const cash = await harness.navigateByUrl('/caja/pedidos', OrdersPage); clearRequests();
    (cash as any).selectSection('shipments');
    await firstValueFrom(TestBed.inject(Router).events.pipe(filter(event => event instanceof NavigationEnd)));
    expect(TestBed.inject(Router).url).toBe('/caja/envios'); clearRequests();
  });

  it('redirige entradas generales y secciones desconocidas a sus pestañas predeterminadas', async () => {
    const harness = await RouterTestingHarness.create();
    for (const [base, section] of [['administracion', 'proveedores'], ['camara-maduracion', 'lotes'], ['dashboard', 'indicadores']]) {
      for (const suffix of ['', '/inexistente']) {
        await harness.navigateByUrl('/' + base + suffix);
        expect(TestBed.inject(Router).url).toBe('/' + base + '/' + section);
        clearRequests();
      }
    }
  });

  it('mantiene la restricción de administrador en enlaces directos', async () => {
    TestBed.overrideProvider(AuthService, { useValue: { ...auth, isAdmin: () => false } });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/administracion/historial');
    expect(TestBed.inject(Router).url).toBe('/caja/pedidos'); clearRequests();
  });
});
