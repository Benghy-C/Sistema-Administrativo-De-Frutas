import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, signal, ViewChild } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';

import { AuthService } from '../../../core/services/auth.service';
import { SummarySkeleton } from '../../../core/components/summary-skeleton/summary-skeleton';
import { TableSkeleton } from '../../../core/components/table-skeleton/table-skeleton';
import { ToastService } from '../../../core/services/toast.service';
import { Order, OrderDetail, OrderSortField, OrderStatus, SortDirection } from './order.models';
import { OrderListFilters, OrdersService } from './orders.service';
import { ShipmentList } from '../shipments/shipment-list';

type StatusFilter = OrderStatus | 'Todos';
type CashSection = 'orders' | 'shipments';
interface ShipmentItem { fruit: string; category: string; quantity: number; unitPrice: number; }
interface OrderFilters { startDate: string; endDate: string; status: StatusFilter; }

@Component({
  selector: 'app-orders-page',
  standalone: true,
  imports: [ReactiveFormsModule, SummarySkeleton, TableSkeleton, ShipmentList],
  templateUrl: './orders-page.html',
  styleUrl: './orders-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrdersPage {
  @ViewChild('orderDetailDialog') private orderDetailDialog?: ElementRef<HTMLElement>;
  @ViewChild('orderStatusDialog') private orderStatusDialog?: ElementRef<HTMLElement>;

  private readonly formBuilder = inject(FormBuilder);
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);
  private readonly ordersService = inject(OrdersService);
  protected readonly authService = inject(AuthService);
  private readonly toastService = inject(ToastService);
  private readonly pageSize = 5;
  private detailRequestId = 0;
  private detailTrigger: HTMLElement | null = null;
  private statusDialogTrigger: HTMLElement | null = null;
  protected readonly today = this.getLocalDateValue();
  private readonly providerCollator = new Intl.Collator('es', {
    sensitivity: 'base',
    numeric: true,
  });
  private readonly currencyFormatter = new Intl.NumberFormat('es-PE', {
    style: 'currency',
    currency: 'PEN',
  });
  private readonly dateFormatter = new Intl.DateTimeFormat('es-PE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'UTC',
  });

  protected readonly currentPage = signal(1);
  protected readonly activeSection = signal<CashSection>('orders');
  protected readonly orders = signal<Order[]>([]);
  protected readonly ordersLoading = signal(true);
  protected readonly ordersLoadError = signal(false);
  protected readonly selectedOrder = signal<Order | null>(null);
  protected readonly selectedOrderDetail = signal<Order | null>(null);
  protected readonly orderDetail = signal<OrderDetail | null>(null);
  protected readonly detailLoading = signal(false);
  protected readonly detailLoadError = signal(false);
  protected readonly statusChanging = signal(false);
  protected readonly newShipmentOpen = signal(false);
  protected readonly shipmentItems = signal<ShipmentItem[]>([]);
  protected readonly sortField = signal<OrderSortField>('date');
  protected readonly sortDirection = signal<SortDirection>('desc');
  protected readonly filterForm = this.formBuilder.nonNullable.group({
    startDate: this.today,
    endDate: this.today,
    status: 'Todos' as StatusFilter,
  });
  protected readonly codeSearchForm = this.formBuilder.nonNullable.group({ code: '' });
  protected readonly dateRangeInvalid = signal(false);
  protected readonly shipmentForm = this.formBuilder.nonNullable.group({
    client: '', date: this.today, boxes: '', freight: '', stowage: '', fruit: '', category: 'A', price: '',
  });
  protected readonly shipmentSubtotal = computed(() => this.shipmentItems().reduce((total, item) => total + item.quantity * item.unitPrice, 0));
  protected readonly shipmentTotal = computed(() => this.shipmentSubtotal() + Number(this.shipmentForm.controls.freight.value || 0) + Number(this.shipmentForm.controls.stowage.value || 0));

  private readonly appliedFilters = signal<OrderFilters>({
    startDate: this.today,
    endDate: this.today,
    status: 'Todos',
  });
  private readonly appliedCode = signal('');

  protected readonly canChangeOrderStatus = computed(() => this.authService.hasPermission('delete-compra'));

  protected readonly filteredOrders = computed(() => {
    const filters = this.appliedFilters();
    const code = this.normalize(this.appliedCode());

    return this.orders().filter((order) => {
      const matchesCode = !code || this.normalize(order.code).includes(code);
      const matchesStartDate = !filters.startDate || order.date >= filters.startDate;
      const matchesEndDate = !filters.endDate || order.date <= filters.endDate;
      const matchesStatus = filters.status === 'Todos' || order.status === filters.status;

      return matchesCode && matchesStartDate && matchesEndDate && matchesStatus;
    });
  });

  protected readonly totalOrders = computed(() => this.filteredOrders().length);
  protected readonly completedOrders = computed(
    () => this.filteredOrders().filter((order) => order.status === 'Completado').length,
  );
  protected readonly cancelledOrders = computed(
    () => this.filteredOrders().filter((order) => order.status === 'Anulado').length,
  );

  protected readonly sortedOrders = computed(() => {
    const field = this.sortField();
    const direction = this.sortDirection() === 'asc' ? 1 : -1;

    return [...this.filteredOrders()].sort((first, second) => {
      let comparison = 0;

      if (field === 'provider') {
        comparison = this.providerCollator.compare(first.provider, second.provider);
      } else if (field === 'total') {
        comparison = first.total - second.total;
      } else {
        comparison = first.date.localeCompare(second.date);
      }

      return (comparison === 0 ? first.id - second.id : comparison) * direction;
    });
  });

  protected readonly totalPages = computed(() =>
    Math.max(1, Math.ceil(this.sortedOrders().length / this.pageSize)),
  );

  protected readonly pageNumbers = computed(() =>
    Array.from({ length: this.totalPages() }, (_, index) => index + 1),
  );

  protected readonly visibleOrders = computed(() => {
    const safePage = Math.min(this.currentPage(), this.totalPages());
    const start = (safePage - 1) * this.pageSize;
    return this.sortedOrders().slice(start, start + this.pageSize);
  });

  protected readonly filtersActive = computed(() => {
    const filters = this.appliedFilters();
    return Boolean(this.appliedCode() || filters.startDate || filters.endDate || filters.status !== 'Todos');
  });

  protected readonly searchOrStatusFiltersActive = computed(() => {
    return Boolean(this.appliedCode() || this.appliedFilters().status !== 'Todos');
  });

  protected readonly selectedDateRange = computed(() => this.appliedFilters());
  protected readonly hasDateRange = computed(() => {
    const { startDate, endDate } = this.selectedDateRange();
    return Boolean(startDate || endDate);
  });
  protected readonly resultsLabel = computed(() => {
    const total = this.filteredOrders().length;
    return `${total} ${total === 1 ? 'resultado' : 'resultados'}`;
  });

  protected readonly emptyStateTitle = computed(() => {
    if (this.searchOrStatusFiltersActive()) {
      return 'No encontramos pedidos';
    }

    const { startDate, endDate } = this.selectedDateRange();
    if (startDate && endDate && startDate === endDate) {
      return startDate === this.today
        ? 'No hay pedidos registrados para hoy'
        : 'No hay pedidos para la fecha seleccionada';
    }

    if (startDate || endDate) return 'No hay pedidos en el rango seleccionado';

    return 'Aún no hay pedidos registrados';
  });

  protected readonly emptyStateDescription = computed(() => {
    if (this.searchOrStatusFiltersActive()) {
      return 'Prueba con otro código o estado.';
    }

    const { startDate, endDate } = this.selectedDateRange();
    if (startDate && endDate && startDate === endDate) {
      return startDate === this.today
        ? 'Los pedidos que se registren hoy aparecerán en esta lista.'
        : 'Selecciona otra fecha o limpia los filtros para ampliar la búsqueda.';
    }

    if (startDate || endDate) return 'Prueba con un rango de fechas diferente o restablece el filtro.';

    return 'Cuando se registre el primer pedido, aparecerá en esta lista.';
  });

  constructor() {
    if (this.router.url.startsWith('/caja/envios')) this.activeSection.set('shipments');
    if (this.authService.hasPermission('read-compra')) this.loadOrders();
    else this.ordersLoading.set(false);
  }

  protected loadOrders(filters: OrderFilters = this.appliedFilters()): void {
    this.ordersLoading.set(true);
    this.ordersLoadError.set(false);
    this.ordersService
      .listOrders(this.toBackendFilters(filters))
      .pipe(finalize(() => this.ordersLoading.set(false)))
      .subscribe({
        next: (orders) => {
          this.orders.set(orders);
          this.resetPage();
        },
        error: () => {
          this.orders.set([]);
          this.ordersLoadError.set(true);
        },
      });
  }

  protected resetPage(): void {
    this.currentPage.set(1);
  }

  protected setSort(field: OrderSortField): void {
    if (this.sortField() === field) {
      this.sortDirection.update((direction) => (direction === 'asc' ? 'desc' : 'asc'));
    } else {
      this.sortField.set(field);
      this.sortDirection.set(field === 'provider' ? 'asc' : 'desc');
    }

    this.resetPage();
  }

  protected setMobileSort(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    const [field, direction] = value.split('-');
    const validField = field === 'date' || field === 'provider' || field === 'total';
    const validDirection = direction === 'asc' || direction === 'desc';

    if (validField && validDirection) {
      this.sortField.set(field);
      this.sortDirection.set(direction);
      this.resetPage();
    }
  }

  protected sortAriaValue(field: OrderSortField): 'ascending' | 'descending' | null {
    if (this.sortField() !== field) {
      return null;
    }

    return this.sortDirection() === 'asc' ? 'ascending' : 'descending';
  }

  protected sortActionLabel(field: OrderSortField, label: string): string {
    if (this.sortField() !== field) {
      return `Ordenar por ${label}`;
    }

    const nextDirection = this.sortDirection() === 'asc' ? 'descendente' : 'ascendente';
    return `Ordenar por ${label} en orden ${nextDirection}`;
  }

  protected onFilterDateChange(): void {
    const { startDate, endDate } = this.filterForm.getRawValue();
    this.dateRangeInvalid.set(Boolean(startDate && endDate && startDate > endDate));
  }

  protected onFilterDateInput(field: 'startDate' | 'endDate', event: Event): void {
    const input = event.target as HTMLInputElement;
    const { startDate, endDate } = this.filterForm.getRawValue();
    let value = input.value;

    if (field === 'startDate') {
      const maximum = endDate && endDate < this.today ? endDate : this.today;
      if (value && value > maximum) value = maximum;
    } else {
      if (value && value > this.today) value = this.today;
      if (value && startDate && value < startDate) value = startDate;
    }

    if (value !== input.value) input.value = value;
    this.filterForm.controls[field].setValue(value, { emitEvent: false });
    this.onFilterDateChange();
  }

  protected applyFilters(): void {
    const filters = this.filterForm.getRawValue();
    const invalidRange = Boolean(filters.startDate && filters.endDate && filters.startDate > filters.endDate);
    this.dateRangeInvalid.set(invalidRange);
    if (invalidRange) return;

    this.appliedFilters.set(filters);
    this.loadOrders(filters);
    this.resetPage();
  }

  protected applyCodeSearch(): void {
    this.appliedCode.set(this.codeSearchForm.controls.code.value);
    this.resetPage();
  }

  protected clearFilters(): void {
    const filters: OrderFilters = {
      startDate: this.today,
      endDate: this.today,
      status: 'Todos',
    };
    this.filterForm.reset(filters);
    this.codeSearchForm.reset({ code: '' });
    this.dateRangeInvalid.set(false);
    this.appliedFilters.set(filters);
    this.appliedCode.set('');
    this.loadOrders(filters);
    this.resetPage();
  }

  protected openNewOrder(): void {
    void this.router.navigate(['/caja/pedidos/nuevo']);
  }

  protected editOrder(order: Order): void {
    void this.router.navigate(['/caja/pedidos', order.id, 'editar']);
  }

  protected openNewShipment(): void { void this.router.navigate(['/caja/envios/nuevo']); }

  protected closeNewShipment(): void { this.newShipmentOpen.set(false); this.shipmentItems.set([]); this.shipmentForm.reset({ client: '', date: this.today, boxes: '', freight: '', stowage: '', fruit: '', category: 'A', price: '' }); }

  protected addShipmentItem(): void {
    const value = this.shipmentForm.getRawValue();
    const quantity = Number(value.boxes);
    const unitPrice = Number(value.price);
    if (!value.fruit.trim() || !Number.isFinite(quantity) || quantity <= 0 || !Number.isFinite(unitPrice) || unitPrice <= 0) return;
    this.shipmentItems.update((items) => [...items, { fruit: value.fruit.trim(), category: value.category, quantity, unitPrice }]);
    this.shipmentForm.patchValue({ fruit: '', boxes: '', price: '', category: 'A' });
  }

  protected removeShipmentItem(index: number): void { this.shipmentItems.update((items) => items.filter((_, itemIndex) => itemIndex !== index)); }

  protected shipmentItemSubtotal(item: ShipmentItem): number { return item.quantity * item.unitPrice; }

  protected shipmentCost(field: 'freight' | 'stowage'): number { return Number(this.shipmentForm.controls[field].value || 0); }

  protected openOrderDetail(order: Order, trigger: EventTarget | null): void {
    if (this.detailLoading()) return;

    const requestId = ++this.detailRequestId;
    this.detailTrigger = trigger instanceof HTMLElement ? trigger : null;
    this.selectedOrderDetail.set(order);
    this.orderDetail.set(null);
    this.detailLoadError.set(false);
    this.detailLoading.set(true);
    setTimeout(() => this.focusDetailDialog());
    this.ordersService
      .getOrderDetail(order.id)
      .pipe(finalize(() => {
        if (requestId === this.detailRequestId) this.detailLoading.set(false);
      }))
      .subscribe({
        next: (detail) => {
          if (requestId === this.detailRequestId) this.orderDetail.set(detail);
        },
        error: () => {
          if (requestId === this.detailRequestId) this.detailLoadError.set(true);
        },
      });
  }

  protected closeOrderDetail(): void {
    ++this.detailRequestId;
    this.detailLoading.set(false);
    this.selectedOrderDetail.set(null);
    this.orderDetail.set(null);
    this.detailLoadError.set(false);
    setTimeout(() => this.detailTrigger?.focus());
  }

  protected handleOrderDetailKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.closeOrderDetail();
      return;
    }

    if (event.key !== 'Tab') return;

    const dialog = this.orderDetailDialog?.nativeElement;
    if (!dialog) return;

    const focusableElements = Array.from(
      dialog.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ),
    );
    const first = focusableElements[0];
    const last = focusableElements.at(-1);
    if (!first || !last) return;

    if (event.shiftKey && this.document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && this.document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  protected selectSection(section: CashSection): void {
    if (!this.authService.hasPermission(section === 'orders' ? 'read-compra' : 'read-venta')) return;
    void this.router.navigate([section === 'orders' ? '/caja/pedidos' : '/caja/envios']);
  }

  protected openStatusDialog(order: Order, trigger?: EventTarget | null): void {
    if (!this.canChangeOrderStatus()) {
      this.toastService.error('No se pudo identificar al usuario autenticado para actualizar la compra.');
      return;
    }
    this.statusDialogTrigger = trigger instanceof HTMLElement ? trigger : null;
    this.selectedOrder.set(order);
    setTimeout(() => this.orderStatusDialog?.nativeElement.querySelector<HTMLElement>('[data-status-dialog-close]')?.focus());
  }

  protected closeStatusDialog(): void {
    if (!this.statusChanging()) {
      this.selectedOrder.set(null);
      setTimeout(() => this.statusDialogTrigger?.focus());
    }
  }

  protected handleStatusDialogKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.closeStatusDialog();
      return;
    }

    if (event.key !== 'Tab') return;

    const dialog = this.orderStatusDialog?.nativeElement;
    if (!dialog) return;

    const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(
      'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
    ));
    const first = focusable[0];
    const last = focusable.at(-1);
    if (!first || !last) return;

    if (event.shiftKey && this.document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && this.document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  protected confirmStatusChange(): void {
    const order = this.selectedOrder();
    const userId = this.authService.currentUser()?.id;
    if (!order || !Number.isFinite(userId) || this.statusChanging()) return;

    this.statusChanging.set(true);
    const nextStatus: OrderStatus = order.status === 'Completado' ? 'Anulado' : 'Completado';
    this.ordersService
      .changeOrderStatus(order.id, nextStatus === 'Anulado' ? 0 : 1)
      .pipe(finalize(() => this.statusChanging.set(false)))
      .subscribe({
        next: (response) => {
          if (response.error !== undefined && Number(response.error) !== 0) {
            this.toastService.error(String(response.mensa ?? 'No se pudo actualizar el estado de la compra.'));
            return;
          }

          this.orders.update((orders) => orders.map((item) => item.id === order.id ? { ...item, status: nextStatus } : item));
          this.selectedOrder.set(null);
          setTimeout(() => this.statusDialogTrigger?.focus());
          this.toastService.success(String(response.mensa ?? `Compra ${order.code} ${nextStatus === 'Anulado' ? 'anulada' : 'reactivada'} correctamente.`));
        },
        error: (error) => this.toastService.error(
          error.error?.errors?.compra?.[0]
            ?? 'No se pudo actualizar el estado de la compra. Inténtalo nuevamente.',
        ),
      });
  }

  protected statusActionLabel(order: Order): string {
    return order.status === 'Completado' ? 'Anular compra' : 'Reactivar compra';
  }

  protected isActiveOrder(order: Order): boolean {
    return order.status === 'Completado';
  }

  protected goToPage(page: number): void {
    if (page >= 1 && page <= this.totalPages()) {
      this.currentPage.set(page);
    }
  }

  protected formatCurrency(value: number): string {
    return this.currencyFormatter.format(value);
  }

  protected formatExtraCost(value: number): string {
    return value === 0 ? 'Sin costos extra' : this.formatCurrency(value);
  }

  protected formatDate(value: string): string {
    return this.dateFormatter.format(new Date(`${value}T00:00:00Z`));
  }

  protected statusClass(status: OrderStatus): string {
    return `status status--${status.toLowerCase()}`;
  }

  private normalize(value: string): string {
    return value
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .trim()
      .toLowerCase();
  }

  private toBackendFilters(filters: OrderFilters): OrderListFilters {
    const status = filters.status === 'Completado' ? 1 : filters.status === 'Anulado' ? 2 : 0;

    return {
      s_estado: status,
      s_fechaDesde: filters.startDate,
      s_fechaHasta: filters.endDate,
    };
  }

  private focusDetailDialog(): void {
    this.orderDetailDialog?.nativeElement.querySelector<HTMLButtonElement>('[data-detail-close]')?.focus();
  }

  private getLocalDateValue(date = new Date()): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
  }
}
