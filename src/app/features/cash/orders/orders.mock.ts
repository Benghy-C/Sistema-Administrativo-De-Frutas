import { Order } from './order.models';

export const ORDERS_MOCK = [
  {
    id: 1,
    code: 'PED-0001',
    date: '2026-07-24',
    provider: 'Frutas del Valle S.A.C.',
    total: 1280,
    status: 'Completado',
  },
  {
    id: 2,
    code: 'PED-0002',
    date: '2026-07-23',
    provider: 'Agrícola San José',
    total: 865.5,
    status: 'Completado',
  },
  {
    id: 3,
    code: 'PED-0003',
    date: '2026-07-22',
    provider: 'Comercial La Huerta',
    total: 420,
    status: 'Cancelado',
  },
] satisfies readonly Order[];
