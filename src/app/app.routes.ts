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
        path: 'caja/pedidos',
        loadComponent: () =>
          import('./features/cash/orders/orders-page').then((component) => component.OrdersPage),
      },
    ],
  },
  { path: '**', redirectTo: 'login' },
];
