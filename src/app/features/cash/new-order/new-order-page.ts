import { NumericInput } from '../../../core/numeric-input';
import { decimalAmount, confirmDiscard } from '../../../core/form-validation';
import { operationError } from '../../../core/services/operations.service';
import { FormFeedback } from '../../../core/form-feedback';
import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, signal, ViewChild } from '@angular/core';
import { AbstractControl, ReactiveFormsModule, FormBuilder, ValidationErrors, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { finalize } from 'rxjs';

import { ToastService } from '../../../core/services/toast.service';
import { OrderDetail } from '../orders/order.models';
import { OrderEditorSkeleton } from '../../../core/components/order-editor-skeleton/order-editor-skeleton';
import { CreateOrderRequest, NewOrderService, OrderFruit, OrderProvider, UpdateOrderRequest } from './new-order.service';

interface ProductOption {
  id: number;
  name: string;
  price: number;
}

interface OrderProduct extends ProductOption {
  quantity: number;
  qualityA?: number;
  qualityB?: number;
  qualityC?: number;
  priceA?: number;
  priceB?: number;
  priceC?: number;
}

interface QualityInputs {
  a: string;
  b: string;
  c: string;
  priceA: string;
  priceB: string;
  priceC: string;
}

type QualityKey = keyof QualityInputs;

type OrderField = 'provider' | 'date' | 'fruit' | 'extraCost' | 'observations';

@Component({
  selector: 'app-new-order-page',
  standalone: true,
  imports: [NumericInput, FormFeedback, ReactiveFormsModule, OrderEditorSkeleton],
  templateUrl: './new-order-page.html',
  styleUrl: './new-order-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NewOrderPage {
  @ViewChild('qualityDialog') private qualityDialog?: ElementRef<HTMLElement>;
  @ViewChild('orderSuccessDialog') private orderSuccessDialog?: ElementRef<HTMLElement>;

  private readonly formBuilder = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly editorId = inject(ActivatedRoute).snapshot.paramMap.get('id');
  private readonly newOrderService = inject(NewOrderService);
  private readonly toastService = inject(ToastService);
  private purchaseCode: string | null = null;
  private readonly currencyFormatter = new Intl.NumberFormat('es-PE', {
    style: 'currency',
    currency: 'PEN',
  });

  protected readonly providers = signal<OrderProvider[]>([]);
  protected readonly providersLoading = signal(true);
  protected readonly providersLoadError = signal(false);
  protected readonly providerSearch = signal('');
  protected readonly providerPickerOpen = signal(false);
  protected readonly providerActiveIndex = signal(-1);
  protected readonly fruits = signal<OrderFruit[]>([]);
  protected readonly fruitsLoading = signal(true);
  protected readonly fruitsLoadError = signal(false);
  protected readonly today = this.getLocalDateValue();
  protected readonly orderProducts = signal<OrderProduct[]>([]);
  protected readonly rowPriceInputs = signal<Record<number, string>>({});
  protected readonly qualityDialogProduct = signal<OrderProduct | null>(null);
  protected readonly qualityInputs = signal<QualityInputs>({ a: '', b: '', c: '', priceA: '', priceB: '', priceC: '' });
  protected readonly singleBoxQuality = signal<QualityKey | null>(null);
  protected readonly message = signal('');
  protected readonly qualityAttempted = signal(false);
  protected readonly quantityErrors = signal<Record<number, boolean>>({});
  protected readonly savingOrder = signal(false);
  protected readonly orderSuccessDialogOpen = signal(false);
  protected readonly editingOrder = signal<OrderDetail | null>(null);
  protected readonly editLoadError = signal(false);
  protected readonly editorLoading = signal(false);
  protected readonly showOrderValidation = signal(false);
  protected readonly orderForm = this.formBuilder.nonNullable.group({
    provider: ['', Validators.required],
    date: [this.today, [Validators.required, (control) => this.validateOrderDate(control)]],
    observations: ['', Validators.maxLength(5000)],
    extraCost: ['', [decimalAmount(999999999.99)]],
    fruit: ['', Validators.required],
  });
  protected readonly extraCostAmount = signal(0);
  private qualityDialogTrigger: HTMLElement | null = null;

  protected readonly filteredProviders = computed(() => {
    const query = this.providerSearch().trim().toLocaleLowerCase('es-PE');
    return query
      ? this.providers().filter((provider) => provider.nombre.toLocaleLowerCase('es-PE').includes(query))
      : this.providers();
  });

  protected productSubtotal(product: OrderProduct): number {
    return ((product.qualityA ?? 0) * (product.priceA ?? 0))
         + ((product.qualityB ?? 0) * (product.priceB ?? 0))
         + ((product.qualityC ?? 0) * (product.priceC ?? 0));
  }

  protected readonly subtotal = computed(() =>
    this.orderProducts().reduce((total, product) => total + this.productSubtotal(product), 0),
  );
  protected readonly productCount = computed(() =>
    this.orderProducts().reduce((total, product) => total + product.quantity, 0),
  );
  protected readonly total = computed(() => this.subtotal() + this.extraCostAmount());
  protected readonly qualityValues = computed(() => ({
    a: this.toQualityNumber(this.qualityInputs().a),
    b: this.toQualityNumber(this.qualityInputs().b),
    c: this.toQualityNumber(this.qualityInputs().c),
  }));
  protected readonly qualityFieldsValid = computed(() => Object.values(this.qualityValues()).every((value) => value !== null));
  protected readonly distributedQuantity = computed(() => {
    const values = this.qualityValues();
    return (values.a ?? 0) + (values.b ?? 0) + (values.c ?? 0);
  });
  protected readonly pendingQuantity = computed(() => (this.qualityDialogProduct()?.quantity ?? 0) - this.distributedQuantity());
  protected readonly qualityDistributionValid = computed(() =>
    this.qualityFieldsValid()
    && this.qualityDialogProduct() !== null
    && this.distributedQuantity() === this.qualityDialogProduct()!.quantity,
  );
  protected readonly isSingleBoxQuality = computed(() => this.qualityDialogProduct()?.quantity === 1);
  protected readonly isEditing = computed(() => this.editorId !== null || this.editingOrder() !== null);

  constructor() {
    const navigation = this.router.getCurrentNavigation();
    const state = navigation?.extras.state ?? history.state;
    const editingOrder = state?.['editingOrder'] as OrderDetail | undefined;
    if (editingOrder) this.editingOrder.set(editingOrder);
    if (this.editorId !== null) {
      this.loadEditor();
      return;
    }
    this.loadProviders();
    this.loadFruits();
  }

  protected loadEditor(): void {
    const id = Number(this.editorId);
    if (!Number.isSafeInteger(id) || id <= 0) {
      this.editLoadError.set(true);
      this.message.set('El número de pedido no es válido.');
      return;
    }
    this.editorLoading.set(true);
    this.editLoadError.set(false);
    this.newOrderService.loadEditor(id).pipe(finalize(() => this.editorLoading.set(false))).subscribe({
      next: ({ providers, fruits, order }) => {
        this.providers.set(providers);
        this.fruits.set(fruits);
        this.editingOrder.set(order);
        this.providersLoading.set(false);
        this.fruitsLoading.set(false);
        this.hydrateEditingOrder();
      },
      error: () => {
        this.editLoadError.set(true);
        this.message.set('No se pudo cargar el pedido. Intenta nuevamente.');
      },
    });
  }

  protected fieldInvalid(field: OrderField): boolean {
    const control = this.orderForm.controls[field];
    return control.invalid && (control.touched || this.showOrderValidation());
  }

  protected hasProductsError(): boolean {
    return this.showOrderValidation() && !this.orderProducts().length;
  }

  protected productActionLabel(): string {
    return this.isEditing() ? 'Actualizar fruta' : 'Agregar fruta';
  }

  protected loadProviders(): void {
    this.providersLoading.set(true);
    this.providersLoadError.set(false);
    this.newOrderService
      .listActiveProviders()
      .pipe(finalize(() => {
        this.providersLoading.set(false);
        this.hydrateEditingOrder();
      }))
      .subscribe({
        next: (providers) => {
          this.providers.set(providers);
          this.hydrateEditingOrder();
        },
        error: () => {
          this.providers.set([]);
          this.providersLoadError.set(true);
          this.toastService.error('No se pudieron cargar los proveedores. Puedes reintentar.');
        },
      });
  }

  protected openProviderPicker(): void {
    this.providerPickerOpen.set(true);
  }

  protected filterProviders(event: Event): void {
    this.providerSearch.set((event.target as HTMLInputElement).value);
    this.orderForm.controls.provider.setValue('');
    this.providerActiveIndex.set(-1);
    this.providerPickerOpen.set(true);
  }

  protected handleProviderKeydown(event: KeyboardEvent): void {
    const providers = this.filteredProviders();
    if (event.key === 'Escape') {
      event.preventDefault();
      this.closeProviderPicker();
      return;
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp' && event.key !== 'Enter') return;

    if (event.key === 'Enter') {
      const provider = providers[this.providerActiveIndex()];
      if (!this.providerPickerOpen() || !provider) return;
      event.preventDefault();
      this.selectProvider(provider);
      return;
    }

    event.preventDefault();
    this.providerPickerOpen.set(true);
    if (!providers.length) return;
    const currentIndex = this.providerActiveIndex();
    const direction = event.key === 'ArrowDown' ? 1 : -1;
    const nextIndex = currentIndex === -1
      ? (direction === 1 ? 0 : providers.length - 1)
      : (currentIndex + direction + providers.length) % providers.length;
    this.providerActiveIndex.set(nextIndex);
  }

  protected selectProvider(provider: OrderProvider): void {
    this.orderForm.controls.provider.setValue(String(provider.id));
    this.orderForm.controls.provider.markAsTouched();
    this.providerSearch.set(provider.nombre);
    this.providerActiveIndex.set(-1);
    this.providerPickerOpen.set(false);
  }

  protected providerIsSelected(provider: OrderProvider): boolean {
    return this.orderForm.controls.provider.value === String(provider.id);
  }

  protected closeProviderPicker(event?: FocusEvent): void {
    const nextTarget = event?.relatedTarget;
    if (nextTarget instanceof Node && (event?.currentTarget as HTMLElement).contains(nextTarget)) return;

    const selectedProvider = this.providers().find((provider) => provider.id === Number(this.orderForm.controls.provider.value));
    this.providerSearch.set(selectedProvider?.nombre ?? '');
    this.providerActiveIndex.set(-1);
    this.providerPickerOpen.set(false);
  }

  protected loadFruits(): void {
    this.fruitsLoading.set(true);
    this.fruitsLoadError.set(false);
    this.newOrderService
      .listOrderFruits()
      .pipe(finalize(() => {
        this.fruitsLoading.set(false);
        this.hydrateEditingOrder();
      }))
      .subscribe({
        next: (fruits) => {
          this.fruits.set(fruits);
          this.hydrateEditingOrder();
        },
        error: () => {
          this.fruits.set([]);
          this.fruitsLoadError.set(true);
          this.toastService.error('No se pudo cargar la fruta. Puedes reintentar.');
        },
      });
  }

  protected addProduct(): void {
    const fruitId = Number(this.orderForm.controls.fruit.value);
    const fruit = this.fruits().find((item) => item.id === fruitId);
    if (!fruit) {
      this.orderForm.controls.fruit.markAsTouched();
      this.message.set('Selecciona el plátano antes de agregarlo al pedido.');
      return;
    }
    this.orderForm.markAsDirty();
    const product: ProductOption = { id: fruit.id, name: fruit.descripcion, price: 0 };

    if (this.isEditing() && this.orderProducts().length) {
      this.orderProducts.update((items) => {
        const currentProduct = items[0];
        return [{ ...currentProduct, ...product }];
      });
      this.message.set('');
      return;
    }

    this.orderProducts.update((items) => {
      const existing = items.find((item) => item.id === product.id);
      if (existing) {
        return items.map((item) => item.id === product.id ? { ...item, quantity: Math.min(999999, item.quantity + 1) } : item);
      }
      return [...items, { ...product, quantity: 1 }];
    });
    this.message.set('');
  }

  protected formatExtraCostInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const formattedValue = this.formatMoneyChange(input.value);
    input.value = formattedValue;
    input.setSelectionRange(formattedValue.length, formattedValue.length);
    this.orderForm.controls.extraCost.setValue(formattedValue, { emitEvent: false });
    this.extraCostAmount.set(Number(formattedValue) || 0);
  }

  protected formatExtraCostBlur(event: Event): void {
    const input = event.target as HTMLInputElement;
    const normalizedValue = this.normalizeMoneyValue(input.value);
    input.value = normalizedValue;
    this.orderForm.controls.extraCost.setValue(normalizedValue, { emitEvent: false });
    this.extraCostAmount.set(Number(normalizedValue) || 0);
  }

  protected changeQuantity(id: number, delta: number): void {
    this.orderForm.markAsDirty();
    this.message.set('Cambiaste la cantidad de cajas. Revisa la distribución por calidad.');
    this.orderProducts.update((items) =>
      items
        .map((item) => item.id === id ? { ...item, quantity: Math.min(999999, item.quantity + delta) } : item)
        .filter((item) => item.quantity > 0),
    );
  }

  protected changeQuantityInput(id: number, event: Event): void {
    const input = event.target as HTMLInputElement;
    const digits = input.value;
    if (!/^\d{1,6}$/.test(digits) || Number(digits) < 1) {
      this.quantityErrors.update(values => ({ ...values, [id]: true }));
      this.message.set('Ingresa una cantidad entera entre 1 y 999999 cajas.');
      return;
    }
    this.quantityErrors.update(values => ({ ...values, [id]: false }));
    this.orderForm.markAsDirty();

    this.orderProducts.update((items) => items.map((item) =>
      item.id === id ? { ...item, quantity: Math.max(1, Number(digits)) } : item,
    ));
  }

  protected normalizeQuantityInput(id: number, event: Event): void {
    const input = event.target as HTMLInputElement;
    const item = this.orderProducts().find((product) => product.id === id);
    if (!/^\d{1,6}$/.test(input.value) || Number(input.value) < 1) {
      this.quantityErrors.update(values => ({ ...values, [id]: true }));
      return;
    }
    const quantity = Number(input.value);
    this.quantityErrors.update(values => ({ ...values, [id]: false }));
    input.value = String(quantity);
    this.orderProducts.update((items) => items.map((product) =>
      product.id === id ? { ...product, quantity } : product,
    ));
  }

  protected removeProduct(id: number): void {
    this.orderForm.markAsDirty();
    this.orderProducts.update((items) => items.filter((item) => item.id !== id));
    this.rowPriceInputs.update((values) => {
      const next = { ...values };
      delete next[id];
      return next;
    });
  }

  protected clearProducts(): void {
    this.orderProducts.set([]);
    this.quantityErrors.set({});
    this.rowPriceInputs.set({});
  }

  protected openQualityDialog(product: OrderProduct, trigger?: EventTarget | null): void {
    this.qualityDialogTrigger = trigger instanceof HTMLElement ? trigger : null;
    const initialValue = product.quantity === 1 ? '' : '0';
    this.qualityAttempted.set(false);
    this.qualityDialogProduct.set(product);
    this.qualityInputs.set({
      a: product.qualityA?.toString() ?? initialValue,
      b: product.qualityB?.toString() ?? initialValue,
      c: product.qualityC?.toString() ?? initialValue,
      priceA: product.priceA == null ? '' : product.priceA.toFixed(2),
      priceB: product.priceB == null ? '' : product.priceB.toFixed(2),
      priceC: product.priceC == null ? '' : product.priceC.toFixed(2),
    });
    this.singleBoxQuality.set(product.quantity === 1 ? this.getSingleBoxQuality(product) : null);
    setTimeout(() => this.focusDialog(this.qualityDialog));
  }

  protected closeQualityDialog(): void {
    this.qualityDialogProduct.set(null);
    this.singleBoxQuality.set(null);
    setTimeout(() => this.qualityDialogTrigger?.focus());
  }

  protected handleQualityDialogKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.closeQualityDialog();
      return;
    }

    if (event.key !== 'Tab') return;

    const dialog = this.qualityDialog?.nativeElement;
    if (!dialog) return;

    const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(
      'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
    ));
    const first = focusable[0];
    const last = focusable.at(-1);
    if (!first || !last) return;

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  protected selectQualityInput(event: FocusEvent): void {
    (event.target as HTMLInputElement).select();
  }

  protected changeQualityInput(quality: QualityKey, event: Event): void {
    const input = event.target as HTMLInputElement;
    const value = input.value.replace(/^0+(?=\d)/, '');
    input.value = value;
    this.qualityInputs.update((values) => ({ ...values, [quality]: value }));
  }

  protected blurQualityInput(quality: QualityKey, event: FocusEvent): void {
    const input = event.target as HTMLInputElement;
    if (!input.value) input.value = '0';
    this.changeQualityInput(quality, event);
  }

  protected changeQualityPriceInput(qualityPriceKey: keyof QualityInputs, event: Event): void {
    const input = event.target as HTMLInputElement;
    const formattedValue = this.formatMoneyChange(input.value);
    input.value = formattedValue;
    input.setSelectionRange(formattedValue.length, formattedValue.length);
    this.qualityInputs.update((values) => ({ ...values, [qualityPriceKey]: formattedValue }));
  }

  protected blurQualityPriceInput(qualityPriceKey: keyof QualityInputs, event: Event): void {
    const input = event.target as HTMLInputElement;
    const normalizedValue = this.normalizeMoneyValue(input.value);
    input.value = normalizedValue;
    this.qualityInputs.update((values) => ({ ...values, [qualityPriceKey]: normalizedValue }));
  }

  protected selectSingleBoxQuality(quality: QualityKey): void {
    this.qualityAttempted.set(false);
    this.singleBoxQuality.set(quality);
    this.qualityInputs.set({
      a: quality === 'a' ? '1' : '0',
      b: quality === 'b' ? '1' : '0',
      c: quality === 'c' ? '1' : '0',
      priceA: '',
      priceB: '',
      priceC: '',
    });
  }

  protected qualityPriceError(quality: 'A' | 'B' | 'C'): string {
    const values = this.qualityInputs();
    const count = this.qualityValues()[quality.toLowerCase() as 'a' | 'b' | 'c'];
    if (!count || !this.qualityAttempted()) return '';
    const price = values[`price${quality}`];
    if (!price.trim()) return `Ingresa el precio por caja de la calidad ${quality}.`;
    return /^\d+(?:\.\d{1,2})?$/.test(price) && Number(price) <= 999999999.99
      ? '' : 'Ingresa un precio válido.';
  }

  protected confirmQualityDistribution(): void {
    this.qualityAttempted.set(true);
    if (['A', 'B', 'C'].some(quality => this.qualityPriceError(quality as 'A' | 'B' | 'C'))) return;
    const product = this.qualityDialogProduct();
    const values = this.qualityValues();
    const { a: qualityA, b: qualityB, c: qualityC } = values;
    const { priceA, priceB, priceC } = this.qualityInputs();
    if (!product || !this.qualityDistributionValid() || qualityA === null || qualityB === null || qualityC === null) return;

    this.orderProducts.update((items) => items.map((item) => item.id === product.id ? {
      ...item,
      qualityA,
      qualityB,
      qualityC,
      priceA: priceA.trim() === '' ? undefined : Number(priceA),
      priceB: priceB.trim() === '' ? undefined : Number(priceB),
      priceC: priceC.trim() === '' ? undefined : Number(priceC),
    } : item));
    this.orderForm.markAsDirty();
    this.closeQualityDialog();
  }

  protected hasQualityDistribution(product: OrderProduct): boolean {
    return product.qualityA !== undefined || product.qualityB !== undefined || product.qualityC !== undefined;
  }

  protected productQualityIsValid(product: OrderProduct): boolean {
    return Number.isInteger(product.qualityA)
      && Number.isInteger(product.qualityB)
      && Number.isInteger(product.qualityC)
      && product.qualityA! >= 0
      && product.qualityB! >= 0
      && product.qualityC! >= 0
      && product.qualityA! + product.qualityB! + product.qualityC! === product.quantity;
  }

  protected hasInvalidQualityDistributions(): boolean {
    return this.orderProducts().some((product) => !this.productQualityIsValid(product));
  }

  protected saveOrder(): void {
    if (this.savingOrder() || this.editorLoading() || this.editLoadError() || (this.isEditing() && !this.editingOrder())) return;
    if (this.orderProducts().some(product => this.quantityErrors()[product.id])) {
      this.message.set('Corrige la cantidad de cajas marcada antes de guardar.'); return;
    }
    this.showOrderValidation.set(true);
    this.orderForm.markAllAsTouched();
    if (this.orderForm.invalid || !this.orderProducts().length || this.hasInvalidQualityDistributions()) {
      this.message.set(this.hasInvalidQualityDistributions()
        ? 'Distribuye las calidades A, B y C de cada fruta antes de guardar el pedido.'
        : 'Revisa los campos marcados y agrega al menos una fruta al pedido.');
      return;
    }
    if (this.orderProducts().some(product =>
      ((product.qualityA ?? 0) > 0 && product.priceA == null)
      || ((product.qualityB ?? 0) > 0 && product.priceB == null)
      || ((product.qualityC ?? 0) > 0 && product.priceC == null))) {
      this.message.set('Registra los precios pendientes de las calidades con cajas antes de guardar.');
      return;
    }
    if (!Number.isFinite(this.total()) || this.total() > 999999999.99) {
      this.message.set('El total del pedido no puede superar S/ 999999999.99. Revisa las cantidades y los precios.');
      return;
    }
    this.savingOrder.set(true);
    this.message.set('');
    const order = this.editingOrder();
    const request = order
      ? this.newOrderService.updateOrder(this.buildUpdateRequest(order))
      : this.newOrderService.createOrder(this.buildPurchaseRequest());
    request
      .pipe(finalize(() => this.savingOrder.set(false)))
      .subscribe({
        next: (response) => {
          if (response.error !== 0) {
            const errorMessage = response.mensa || `No se pudo ${order ? 'actualizar' : 'registrar'} el pedido. Verifica la información e inténtalo nuevamente.`;
            this.message.set(errorMessage);
            this.toastService.error(errorMessage);
            return;
          }

          this.orderForm.markAsPristine();
          if (!order) this.resetOrder();
          this.orderSuccessDialogOpen.set(true);
          setTimeout(() => this.focusDialog(this.orderSuccessDialog, '.order-success-dialog__confirm'));
        },
        error: (error) => {
          const errorMessage = operationError(error, 'No se pudo confirmar el pedido. Conserva los datos y reintenta el registro.');
          this.message.set(errorMessage);
          this.toastService.error(errorMessage);
        },
      });
  }

  protected async cancel(): Promise<void> {
    if (await confirmDiscard(this.orderForm.dirty || (!this.isEditing() && this.orderProducts().length > 0))) {
      this.orderForm.markAsPristine();
      this.orderProducts.set([]);
      void this.router.navigate(['/caja/pedidos']);
    }
  }

  protected goToOrders(): void {
    this.orderForm.markAsPristine();
    this.orderSuccessDialogOpen.set(false);
    void this.router.navigate(['/caja/pedidos']);
  }

  protected formatCurrency(value: number): string {
    return this.currencyFormatter.format(value);
  }

  protected formatBoxes(quantity: number): string {
    return `${quantity} ${quantity === 1 ? 'caja' : 'cajas'}`;
  }

  protected formatAmount(value: number): string {
    return value > 0 ? value.toFixed(2) : '';
  }

  protected rowPriceInput(id: number, price: number): string {
    return this.rowPriceInputs()[id] ?? this.formatAmount(price);
  }

  private getLocalDateValue(date = new Date()): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  private focusDialog(dialog?: ElementRef<HTMLElement>, selector = 'button:not([disabled])'): void {
    dialog?.nativeElement.querySelector<HTMLElement>(selector)?.focus();
  }

  private validateOrderDate(control: AbstractControl<string>): ValidationErrors | null {
    return control.value && control.value > this.today ? { futureDate: true } : null;
  }

  private resetOrder(): void {
    this.purchaseCode = null;
    this.orderForm.reset({
      provider: '',
      date: this.today,
      observations: '',
      extraCost: '',
      fruit: '',
    });
    this.orderProducts.set([]);
    this.quantityErrors.set({});
    this.rowPriceInputs.set({});
    this.extraCostAmount.set(0);
    this.providerSearch.set('');
    this.providerPickerOpen.set(false);
    this.closeQualityDialog();
    this.message.set('');
    this.showOrderValidation.set(false);
  }

  private formatMoneyChange(value: string): string {
    if (!/^[\d.]*$/.test(value) || (value.match(/\./g)?.length ?? 0) > 1) return value;
    const digits = value.replace(/\D/g, '');
    if (digits.length <= 2) return digits;
    return (Number(digits) / 100).toFixed(2);
  }

  private normalizeMoneyValue(value: string): string {
    if (!value) return '';
    const amount = Number(value);
    return Number.isFinite(amount) && amount >= 0 ? amount.toFixed(2) : value;
  }

  private toQualityNumber(value: string): number | null {
    if (!/^\d+$/.test(value)) return null;
    const quantity = Number(value);
    return Number.isSafeInteger(quantity) && quantity >= 0 && quantity <= 999999 ? quantity : null;
  }

  private getSingleBoxQuality(product: OrderProduct): QualityKey | null {
    if (product.qualityA === 1 && product.qualityB === 0 && product.qualityC === 0) return 'a';
    if (product.qualityA === 0 && product.qualityB === 1 && product.qualityC === 0) return 'b';
    if (product.qualityA === 0 && product.qualityB === 0 && product.qualityC === 1) return 'c';
    return null;
  }

  private buildPurchaseRequest(): CreateOrderRequest {
    const product = this.orderProducts()[0];
    return {
      s_codigo: this.purchaseCode ??= this.buildPurchaseCode(this.orderForm.controls.date.value),
      s_id_provedor: Number(this.orderForm.controls.provider.value),
      s_fecha: this.orderForm.controls.date.value,
      s_observacion: this.orderForm.controls.observations.value.trim() || 'Sin observaciones',
      s_total: this.total(),
      s_cost_adi: this.extraCostAmount(),
      s_id_fru: product.id,
      s_cantidad: product.quantity,
      s_subtotal: this.productSubtotal(product),
      s_cantA: product.qualityA!,
      s_cantB: product.qualityB!,
      s_cantC: product.qualityC!,
      s_precioA: product.priceA,
      s_precioB: product.priceB,
      s_precioC: product.priceC,
    };
  }

  private buildUpdateRequest(order: OrderDetail): UpdateOrderRequest {
    return {
      ...this.buildPurchaseRequest(),
      s_id_compra: order.id,
      s_estado: order.status === 'Completado' ? 1 : 0,
      s_codigo: order.code,
    };
  }

  private hydrateEditingOrder(): void {
    const order = this.editingOrder();
    if (!order || this.providersLoading() || this.fruitsLoading()) return;
    if (order.items.length !== 1) {
      this.editLoadError.set(true);
      this.message.set('Este pedido tiene más de una fruta y el servicio actual solo permite editar una.');
      return;
    }

    const item = order.items[0];
    const provider = this.providers().find((candidate) => this.normalize(candidate.nombre) === this.normalize(order.provider));
    const fruit = this.fruits().find((candidate) => this.normalize(candidate.descripcion) === this.normalize(item.fruit));
    if (!provider || !fruit) {
      this.editLoadError.set(true);
      this.message.set('No se pudo relacionar el proveedor o la fruta del pedido con los registros actuales.');
      return;
    }

    this.orderForm.patchValue({
      provider: String(provider.id),
      date: order.date,
      observations: order.observations === 'Sin observaciones' ? '' : order.observations,
      extraCost: this.formatAmount(order.extraCost),
      fruit: String(fruit.id),
    });
    this.providerSearch.set(provider.nombre);
    this.extraCostAmount.set(order.extraCost);
    this.orderProducts.set([{
      id: fruit.id,
      name: fruit.descripcion,
      price: item.unitPrice ?? 0,
      quantity: item.quantity,
      qualityA: item.qualityA,
      qualityB: item.qualityB,
      qualityC: item.qualityC,
      priceA: item.priceA ?? undefined,
      priceB: item.priceB ?? undefined,
      priceC: item.priceC ?? undefined,
    }]);
    this.rowPriceInputs.set({ [fruit.id]: item.unitPrice == null ? '' : this.formatAmount(item.unitPrice) });
    this.editLoadError.set(false);
  }

  private normalize(value: string): string {
    return value
      .trim()
      .toLocaleLowerCase('es-PE')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }

  private buildPurchaseCode(orderDate: string): string {
    const compactDate = orderDate.replaceAll('-', '').slice(-6);
    const now = new Date();
    const time = [now.getHours(), now.getMinutes(), now.getSeconds()]
      .map((value) => String(value).padStart(2, '0'))
      .join('');

    return `C-${compactDate}-${time}`;
  }
}
