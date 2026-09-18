import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'login' },
  {
    path: 'login',
    loadComponent: () => import('./features/auth/login/login').then((component) => component.Login),
  },
  {
    path: '',
    loadComponent: () =>
      import('./layout/admin-layout/admin-layout').then((component) => component.AdminLayout),
    children: [
      {
        path: 'caja',
        pathMatch: 'full',
        redirectTo: 'caja/pedidos',
      },
      {
        path: 'caja/pedidos/nuevo',
        loadComponent: () =>
          import('./features/cash/new-order/new-order-page').then(
            (component) => component.NewOrderPage,
          ),
      },
      { path: 'caja/envios/nuevo', loadComponent: () => import('./features/cash/new-shipment/new-shipment-page').then((component) => component.NewShipmentPage) },
      {
        path: 'caja/pedidos',
        pathMatch: 'full',
        loadComponent: () =>
          import('./features/cash/orders/orders-page').then((component) => component.OrdersPage),
      },
      {
        path: 'camara-maduracion',
        loadComponent: () =>
          import('./features/maturation-chamber/maturation-chamber-page/maturation-chamber-page').then(
            (component) => component.MaturationChamberPageComponent 
          ),
      },
      {
        path: 'caja-chica',
        loadComponent: () =>
          import('./features/petty-cash/petty-cash-page').then(
            (component) => component.PettyCashPage,
          ),
      },
      {
        path: 'dashboard',
        loadComponent: () =>
          import('./features/dashboard/dashboard-page/dashboard-page').then(
            (component) => component.DashboardPage,
          ),
      },
      {
        path: 'administracion',
        loadComponent: () =>
          import('./features/administration/administration-page').then(
            (component) => component.AdministrationPage,
          ),
      },
    ],
  },
  { path: '**', redirectTo: 'login' },
];
