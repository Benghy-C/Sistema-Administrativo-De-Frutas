import { Routes } from '@angular/router';
import { authGuard } from './core/auth.guard';
import { loginGuard } from './core/login.guard';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'login' },
  {
    path: 'login',
    canActivate: [loginGuard],
    loadComponent: () => import('./features/auth/login/login').then((component) => component.Login),
  },
  {
    path: '',
    loadComponent: () =>
      import('./layout/admin-layout/admin-layout').then((component) => component.AdminLayout),
    canActivateChild: [authGuard],
    children: [
      {
        path: 'caja',
        pathMatch: 'full',
        redirectTo: 'caja/pedidos',
      },
      {
        path: 'caja/pedidos/:id/editar',
        data: { permission: 'update-compra' },
        loadComponent: () => import('./features/cash/new-order/new-order-page').then((component) => component.NewOrderPage),
      },
      {
        path: 'caja/pedidos/nuevo',
        data: { permission: 'create-compra' },
        loadComponent: () =>
          import('./features/cash/new-order/new-order-page').then(
            (component) => component.NewOrderPage,
          ),
      },
      { path: 'caja/envios/nuevo', data: { permission: 'create-venta' }, loadComponent: () => import('./features/cash/new-shipment/new-shipment-page').then((component) => component.NewShipmentPage) },
      { path: 'caja/envios', data: { permission: 'read-venta' }, loadComponent: () => import('./features/cash/orders/orders-page').then(component => component.OrdersPage) },
      {
        path: 'caja/pedidos',
        data: { permission: 'read-compra' },
        pathMatch: 'full',
        loadComponent: () =>
          import('./features/cash/orders/orders-page').then((component) => component.OrdersPage),
      },
      {
        path: 'camara-maduracion',
        data: { permission: 'read-camara' },
        loadComponent: () =>
          import('./features/maturation-chamber/maturation-chamber-page/maturation-chamber-page').then(
            (component) => component.MaturationChamberPageComponent 
          ),
      },
      {
        path: 'caja-chica',
        data: { permission: 'read-caja' },
        loadComponent: () =>
          import('./features/petty-cash/petty-cash-page').then(
            (component) => component.PettyCashPage,
          ),
      },
      {
        path: 'dashboard',
        data: { permission: 'read-dashboard' },
        loadComponent: () =>
          import('./features/dashboard/dashboard-page/dashboard-page').then(
            (component) => component.DashboardPage,
          ),
      },
      {
        path: 'administracion',
        data: { admin: true },
        loadComponent: () =>
          import('./features/administration/administration-page').then(
            (component) => component.AdministrationPage,
          ),
      },
    ],
  },
  { path: '**', redirectTo: 'login' },
];
