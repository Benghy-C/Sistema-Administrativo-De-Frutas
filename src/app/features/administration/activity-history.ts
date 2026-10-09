import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { finalize, Subject, takeUntil } from 'rxjs';
import { TableSkeleton } from '../../core/components/table-skeleton/table-skeleton';
import { ActivityRecord, pageNumbers, operationError, OperationsService, Page } from '../../core/services/operations.service';

@Component({
  selector: 'app-activity-history',
  imports: [ReactiveFormsModule, TableSkeleton],
  templateUrl: './activity-history.html',
  styleUrls: ['../../core/styles/operations.scss', './activity-history.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ActivityHistory {
  private readonly service = inject(OperationsService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly reload = new Subject<void>();
  protected readonly filters = inject(FormBuilder).nonNullable.group({
    desde: '', hasta: '', entidad: '', accion: '', buscar: '',
  });
  private readonly applied = signal<Record<string, string>>({});
  protected readonly page = signal<Page<ActivityRecord> | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly selected = signal<ActivityRecord | null>(null);
  private readonly changeDialog = viewChild<ElementRef<HTMLDialogElement>>('changeDialog');
  protected readonly entities: Record<string, string> = {
    usuario: 'Usuarios', proveedores: 'Proveedores', clientes: 'Clientes',
    compra: 'Pedidos', venta: 'Envíos', perdida: 'Pérdidas',
    gasto: 'Caja chica', categoria_gasto: 'Categorías de gastos',
  };
  protected readonly actions: Record<string, string> = {
    registrar: 'Registro', actualizar: 'Edición', cambiar_estado: 'Cambio de estado',
    asignar_rol: 'Asignación de rol', restablecer_contraseña: 'Restablecimiento de contraseña',
    rectificar: 'Rectificación', cancelar: 'Cancelación', devolver: 'Devolución',
  };
  protected readonly entityOptions = Object.entries(this.entities);
  protected readonly actionOptions = Object.entries(this.actions);
  protected readonly pages = () => pageNumbers(this.page()?.current_page ?? 1, this.page()?.last_page ?? 1);
  protected readonly date = (value: string) => value.slice(0, 10).split('-').reverse().join('/') + ' ' + value.slice(11, 19);
  constructor() { this.load(); }
  protected load(page?: number): void {
    const filters = page == null ? this.filters.getRawValue() : this.applied();
    if (filters.desde && filters.hasta && filters.desde > filters.hasta) {
      this.error.set('Desde no puede ser posterior a Hasta.'); return;
    }
    if (filters.buscar.length > 100) { this.error.set('La búsqueda admite hasta 100 caracteres.'); return; }
    this.closeChanges();
    this.reload.next(); this.loading.set(true); this.error.set('');
    this.service.history({ ...filters, page: page ?? 1 }).pipe(
      takeUntil(this.reload), takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loading.set(false)),
    ).subscribe({ next: result => { this.page.set(result); this.applied.set(filters); }, error: error => { this.page.set(null); this.error.set(operationError(error)); } });
  }
  protected clear(): void { this.filters.reset({ desde: '', hasta: '', entidad: '', accion: '', buscar: '' }); this.load(); }
  private data(value: unknown): any {
    if (typeof value === 'string') { try { return JSON.parse(value); } catch { return {}; } }
    return value ?? {};
  }
  protected reference(record: ActivityRecord): string {
    const after = this.data(record.despues);
    const before = this.data(record.antes);
    const data = after.compra ?? after.venta ?? after;
    if (record.entidad === 'venta') return 'ENV-' + String(record.registro_id).padStart(6, '0');
    if (record.entidad === 'perdida') return 'PER-' + String(record.registro_id).padStart(6, '0');
    if (record.entidad === 'gasto') return 'GAS-' + String(record.registro_id).padStart(6, '0');
    return data.codigo_compra ?? before.compra?.codigo_compra ?? data.nombre ?? data.nombres ?? data.name ?? '#' + record.registro_id;
  }
  protected expenseDescription(record: ActivityRecord): string | null {
    if (record.entidad !== 'gasto') return null;
    for (const snapshot of [record.despues, record.antes]) {
      const data = this.data(snapshot);
      const description = data.descripcion ?? data.descripcion_gasto ?? data.s_desc;
      if (typeof description === 'string' && description.trim()) return description.trim();
    }
    return null;
  }
  protected originLot(record: ActivityRecord): string | null {
    if (record.entidad !== 'perdida') return null;
    const after = this.data(record.despues);
    const before = this.data(record.antes);
    const id = Number(after.camara_id ?? before.camara_id);
    return Number.isSafeInteger(id) && id > 0
      ? 'LOT-' + String(id).padStart(4, '0')
      : null;
  }
  protected isRegistration(record: ActivityRecord): boolean {
    return record.accion === 'registrar' && Object.keys(this.data(record.antes)).length === 0;
  }
  protected shipmentSummary(record: ActivityRecord) {
    if (record.entidad !== 'venta' || !this.isRegistration(record)) return null;
    const values = this.flatten(this.data(record.despues), '', record.entidad);
    const read = (...keys: string[]) => keys.map(key => values[key]).find(value => value !== undefined) ?? 'Sin registrar';
    const grouped = new Set([
      'Cajas del envío', 'Cajas de calidad A', 'Cajas de calidad B', 'Cajas de calidad C',
      'Precio por caja A', 'Precio por caja B', 'Precio por caja C',
      'Subtotal', 'Flete', 'Estiba', 'Total del envío',
    ]);
    return {
      boxes: read('s_cantiVen', 'cant_ven'),
      qualities: ['A', 'B', 'C'].map(quality => ({
        quality,
        boxes: read('s_cant' + quality, 'cant' + quality.toLowerCase()),
        price: read('s_precio' + quality, 'preci' + quality.toLowerCase()),
      })),
      costs: [
        { label: 'Subtotal', value: read('s_subtotal', 'subtotal') },
        { label: 'Flete', value: read('s_flete', 'cost_flete') },
        { label: 'Estiba', value: read('s_estiva', 'cost_estiva') },
      ],
      total: read('s_totalVen', 'total_ven'),
      date: read('s_fecha', 'fecha_registro'),
      other: this.changes(record).filter(change => !grouped.has(change.field)
        && !['Fecha y hora', 'Fecha de registro'].includes(change.field)
        && !(change.field === 'Motivo' && change.after === record.motivo))
        .map(change => ({ ...change, field: change.field === 'Fecha y hora' ? 'Fecha del envío' : change.field })),
    };
  }
  protected openChanges(record: ActivityRecord): void {
    this.selected.set(record);
    this.changeDialog()?.nativeElement.showModal();
  }
  protected closeChanges(): void {
    this.changeDialog()?.nativeElement.close();
    this.selected.set(null);
  }
  protected closeOnBackdrop(event: MouseEvent): void {
    const dialog = this.changeDialog()?.nativeElement;
    if (!dialog || event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right
      || event.clientY < bounds.top || event.clientY > bounds.bottom) {
      this.closeChanges();
    }
  }
  protected changes(record: ActivityRecord): { field: string; before: string; after: string }[] {
    const before = this.flatten(this.data(record.antes), '', record.entidad);
    const after = this.flatten(this.data(record.despues), '', record.entidad);
    return [...new Set([...Object.keys(before), ...Object.keys(after)])]
      .filter(key => before[key] !== after[key])
      .map(key => ({
        field: this.label(key),
        before: before[key] ?? 'Sin registrar',
        after: after[key] ?? 'Sin registrar',
      }));
  }
  private flatten(value: unknown, prefix = '', entity = ''): Record<string, string> {
    if (value == null || typeof value !== 'object') return {};
    const result: Record<string, string> = {};
    for (const [key, item] of Object.entries(value)) {
      if (/password|token|hash|operacion|historial|version|created_at|updated_at|trazabilidad/i.test(key)) continue;
      if (/^(id|pk_.+|.+_id|id_.+|s_id.*|usuid|estadodeta|fecha_registrodet)$/i.test(key)) continue;
      if (['codigo_venta', 's_codigo'].includes(key)) continue;
      const path = ['solicitud', 'venta', 'compra'].includes(key)
        ? prefix : prefix ? prefix + '.' + key : key;
      if (item && typeof item === 'object') Object.assign(result, this.flatten(item, path, entity));
      else if (this.labels[key]) result[path] = this.format(item, key, entity);
    }
    return result;
  }
  private format(value: unknown, key: string, entity: string): string {
    if (value == null || value === '') return 'Sin registrar';
    if (['estado', 'user_estado'].includes(key)) {
      if (entity === 'venta') return Number(value) === 1 ? 'Registrado' : 'Cancelado';
      if (entity === 'compra') return Number(value) === 1 ? 'Vigente' : 'Anulado';
      return Number(value) === 1 ? 'Activo' : 'Inactivo';
    }
    if (key === 'activa' || typeof value === 'boolean') return value ? 'Sí' : 'No';
    if (/precio|preci[abc]$|total|monto|cost_|flete|estiva|subtotal/i.test(key) && Number.isFinite(Number(value))) {
      return new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' }).format(Number(value));
    }
    if (/fecha/.test(key) && /^\d{4}-\d{2}-\d{2}/.test(String(value))) {
      const text = String(value);
      return text.slice(0, 10).split('-').reverse().join('/') + (text.length > 10 ? ' ' + text.slice(11, 16) : '');
    }
    return String(value);
  }
  private readonly labels: Record<string, string> = {
    nombre: 'Nombre', nombres: 'Nombre', name: 'Nombre', email: 'Correo', correo: 'Correo',
    estado: 'Estado', user_estado: 'Estado', activa: 'Categoría activa', codigo_compra: 'Número de pedido',
    descripcion: 'Descripción', s_desc: 'Descripción', s_monto: 'Monto',
    s_fecha: 'Fecha y hora', fecha: 'Fecha', fecha_registro: 'Fecha de registro',
    precio_total: 'Total', cantidad: 'Cajas', disponible: 'Cajas disponibles',
    canta: 'Cajas de calidad A', cantb: 'Cajas de calidad B', cantc: 'Cajas de calidad C',
    s_cantA: 'Cajas de calidad A', s_cantB: 'Cajas de calidad B', s_cantC: 'Cajas de calidad C',
    s_cantiVen: 'Cajas del envío', cant_ven: 'Cajas del envío', calidad: 'Calidad',
    precia: 'Precio por caja A', precib: 'Precio por caja B', precic: 'Precio por caja C',
    s_precioA: 'Precio por caja A', s_precioB: 'Precio por caja B', s_precioC: 'Precio por caja C',
    s_totalVen: 'Total del envío', total_ven: 'Total del envío',
    s_flete: 'Flete', cost_flete: 'Flete', s_estiva: 'Estiba', cost_estiva: 'Estiba',
    subtotal: 'Subtotal', s_subtotal: 'Subtotal', motivo: 'Motivo', roles: 'Roles',
    cel: 'Celular', telefono: 'Teléfono', identificador: 'DNI',
    observacion: 'Observaciones', cost_adici: 'Costos adicionales',
    devuelta: 'Cajas devueltas', nombre_fruta: 'Fruta', fruta: 'Fruta',
    proveedor: 'Proveedor', cliente: 'Cliente', lote: 'Lote', codigo_lote: 'Lote',
    codigo: 'Código', monto: 'Monto', descripcion_gasto: 'Descripción',
  };
  private label(key: string): string {
    const groups: Record<string, string> = { detalles: 'Fruta', lotes: 'Lote' };
    return key.split('.').map(part => this.labels[part] ?? groups[part]
      ?? (/^\d+$/.test(part) ? String(Number(part) + 1) : part)).join(' · ');
  }
}
