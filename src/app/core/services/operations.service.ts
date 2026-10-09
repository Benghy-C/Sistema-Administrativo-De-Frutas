import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';

export interface ExpenseCategory { id: number; nombre: string; activa: boolean; }
export interface ActivityRecord {
  id: number; entidad: string; registro_id: number; accion: string;
  responsable: string | null; usuario_id: number; created_at: string;
  motivo: string | null; antes: unknown; despues: unknown;
}
export interface Page<T> {
  data: T[]; current_page: number; last_page: number; total: number;
}
export interface ReportColumn { clave: string; titulo: string; tipo: string; }
export interface ReportPage extends Page<Record<string, unknown>> {
  columnas: ReportColumn[];
  resumen: { registros: number; cajas: number | null; importe: number | null };
  nota: string; generado: string; filtros: Record<string, unknown>;
  detalle_columnas?: ReportColumn[];
  filtros_descripcion?: string;
}
export interface Indicators {
  periodo: { desde: string; hasta: string };
  totales: { compras: number; envios: number; perdidas: number; gastos: number };
  meses: { mes: string; compras: number; envios: number; perdidas: number; gastos: number; perdidas_calidad?: { A: number; B: number; C: number } }[];
  calidades: { A: number; B: number; C: number };
  proveedores: { contacto: string; cajas: number; importe: number }[];
  categorias: { categoria: string; importe: number }[];
  nota: string;
}
export function pageNumbers(current: number, last: number): number[] {
  return [...new Set([1, ...Array.from({ length: 5 }, (_, index) => current - 2 + index), last])]
    .filter(page => page >= 1 && page <= last).sort((a, b) => a - b);
}
export function limaDateTime(): string {
  const parts = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date());
  const part = (name: string) => parts.find(item => item.type === name)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}T${part('hour')}:${part('minute')}`;
}
export function operationError(error: any, fallback = 'No se pudo completar la operación. Inténtalo nuevamente.'): string {
  const status = error?.status;
  if (status === 401) return 'Tu sesión terminó. Vuelve a iniciar sesión para continuar.';
  if (status === 403) return 'No tienes permiso para realizar esta acción.';
  if (status === 404) return 'El registro ya no está disponible. Actualiza la consulta.';
  if (status === 429) return 'Hay demasiados intentos seguidos. Espera un minuto y vuelve a intentarlo.';
  if (status === 0 || status >= 500) return fallback;
  if (status === 422 || status === 409) {
    const errors = error?.error?.errors;
    const messages = errors && typeof errors === 'object'
      ? Object.values(errors).flat().filter((message): message is string => typeof message === 'string') : [];
    if (messages.length) return messages.join(' ');
    return error?.error?.mensaje ?? error?.error?.message ?? fallback;
  }
  if (error instanceof Error && !('status' in error) && !/http|sql|exception/i.test(error.message)) return error.message;
  return fallback;
}
export function queryParams(values: Record<string, unknown>): HttpParams {
  let params = new HttpParams();
  for (const [key, value] of Object.entries(values)) {
    if (value !== '' && value !== null && value !== undefined) params = params.set(key, String(value));
  }
  return params;
}
@Injectable({ providedIn: 'root' })
export class OperationsService {
  private readonly http = inject(HttpClient);
  categories() { return this.http.get<ExpenseCategory[]>('/api/categorias-gasto'); }
  saveCategory(category: { id?: number; nombre: string; activa: boolean }) {
    return this.http.post<{ id: number; mensaje: string }>('/api/categorias-gasto', category);
  }
  history(filters: Record<string, unknown>) {
    return this.http.get<Page<ActivityRecord>>('/api/historial', { params: queryParams(filters) });
  }
  indicators(filters: Record<string, unknown>) {
    return this.http.get<Indicators>('/api/indicadores', { params: queryParams(filters) });
  }
  report(filters: Record<string, unknown>) {
    return this.http.get<ReportPage>('/api/reportes', { params: queryParams(filters) });
  }
  reportCatalogs() {
    return this.http.get<{ proveedores: { id: number; nombre: string }[]; clientes: { id: number; nombre: string }[]; categorias: { id: number; nombre: string }[] }>('/api/reportes/catalogos');
  }
  csv(filters: Record<string, unknown>) {
    return this.http.get('/api/reportes', { params: queryParams({ ...filters, formato: 'csv' }), responseType: 'blob' });
  }
}
