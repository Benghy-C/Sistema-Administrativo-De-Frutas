export type OrderStatus = 'Completado' | 'Anulado';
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

export interface OrderDetailItem {
  fruit: string;
  quantity: number;
  unitPrice: number;
  qualityA: number;
  qualityB: number;
  qualityC: number;
  priceA?: number;
  priceB?: number;
  priceC?: number;
}

export interface OrderDetail extends Order {
  extraCost: number;
  observations: string;
  items: OrderDetailItem[];
}
