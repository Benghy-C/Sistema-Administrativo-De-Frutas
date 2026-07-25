export type OrderStatus = 'Completado' | 'Cancelado';
export type OrderSortField = 'date' | 'provider' | 'total';
export type SortDirection = 'asc' | 'desc';

export interface Order {
  id: number;
  code: string;
  date: string;
  provider: string;
  total: number;
  status: OrderStatus;
}
