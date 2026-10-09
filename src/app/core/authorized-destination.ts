import { AuthenticatedUser } from './models/auth.models';

export function authorizedDestination(user: AuthenticatedUser | null): string | null {
  const routes = [
    ['read-compra', '/caja/pedidos'], ['read-venta', '/caja/envios'], ['read-camara', '/camara-maduracion'],
    ['read-caja', '/caja-chica'], ['read-dashboard', '/dashboard'],
  ];
  return routes.find(([permission]) => user?.permissions?.includes(permission))?.[1]
    ?? (user?.roles?.includes('admin') ? '/administracion' : null);
}
