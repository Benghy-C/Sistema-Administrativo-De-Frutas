import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { finalize, startWith } from 'rxjs';

import { NewOrderService, OrderProvider } from './new-order.service';

interface ProductOption {
  id: number;
  name: string;
  price: number;
}

interface OrderProduct extends ProductOption {
  quantity: number;
}

type OrderField = 'provider' | 'date' | 'price' | 'extraCost';

@Component({
  selector: 'app-new-order-page',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './new-order-page.html',
  styleUrl: './new-order-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NewOrderPage {
  private readonly formBuilder = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly newOrderService = inject(NewOrderService);
  private readonly currencyFormatter = new Intl.NumberFormat('es-PE', {
    style: 'currency',
    currency: 'PEN',
  });

  protected readonly providers = signal<OrderProvider[]>([]);
  protected readonly providersLoading = signal(true);
  protected readonly providersLoadError = signal(false);
  protected readonly today = this.getLocalDateValue();
  protected readonly products: readonly ProductOption[] = [{ id: 1, name: 'Plátano', price: 0 }];
  protected readonly orderProducts = signal<OrderProduct[]>([]);
  protected readonly rowPriceInputs = signal<Record<number, string>>({});
  protected readonly message = signal('');
  protected readonly showOrderValidation = signal(false);
  protected readonly orderForm = this.formBuilder.nonNullable.group({
    provider: ['', Validators.required],
    date: [this.today, Validators.required],
    observations: [''],
    extraCost: [0, [Validators.min(0)]],
    price: ['', [Validators.required, Validators.min(0.01)]],
  });
  protected readonly extraCostValue = toSignal(
    this.orderForm.controls.extraCost.valueChanges.pipe(
      startWith(this.orderForm.controls.extraCost.value),
    ),
    { initialValue: 0 },
  );

  protected readonly subtotal = computed(() =>
    this.orderProducts().reduce((total, product) => total + product.price * product.quantity, 0),
  );
  protected readonly productCount = computed(() =>
    this.orderProducts().reduce((total, product) => total + product.quantity, 0),
  );
  protected readonly total = computed(() => this.subtotal() + (this.extraCostValue() || 0));

  constructor() {
    this.loadProviders();
  }

  protected fieldInvalid(field: OrderField): boolean {
    const control = this.orderForm.controls[field];
    return control.invalid && (control.touched || this.showOrderValidation());
  }

  protected hasProductsError(): boolean {
    return this.showOrderValidation() && !this.orderProducts().length;
  }

  protected loadProviders(): void {
    this.providersLoading.set(true);
    this.providersLoadError.set(false);
    this.newOrderService
      .listActiveProviders()
      .pipe(finalize(() => this.providersLoading.set(false)))
      .subscribe({
        next: (providers) => this.providers.set(providers),
        error: () => {
          this.providers.set([]);
          this.providersLoadError.set(true);
        },
      });
  }

  protected addProduct(): void {
    const product = this.products[0];
    const price = Number(this.orderForm.controls.price.value);
    if (!price || price <= 0) {
      this.orderForm.controls.price.markAsTouched();
      this.message.set('Ingresa un precio válido por caja antes de agregar el plátano.');
      return;
    }

    this.orderProducts.update((items) => {
      const existing = items.find((item) => item.id === product.id);
      if (existing) {
        return items.map((item) => item.id === product.id ? { ...item, price, quantity: item.quantity + 1 } : item);
      }
      return [...items, { ...product, price, quantity: 1 }];
    });
    this.rowPriceInputs.update((values) => ({ ...values, [product.id]: this.formatAmount(price) }));
    this.message.set('');
  }

  protected changePrice(id: number, event: Event): void {
    const input = event.target as HTMLInputElement;
    const formattedValue = this.formatMoneyChange(input.value);
    input.value = formattedValue;
    input.setSelectionRange(formattedValue.length, formattedValue.length);
    this.rowPriceInputs.update((values) => ({ ...values, [id]: formattedValue }));
    const price = Number(formattedValue);
    if (price > 0) {
      this.orderProducts.update((items) => items.map((item) => item.id === id ? { ...item, price } : item));
    }
  }

  protected formatMoneyInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const formattedValue = this.formatMoneyChange(input.value);
    input.value = formattedValue;
    input.setSelectionRange(formattedValue.length, formattedValue.length);
    this.orderForm.controls.price.setValue(formattedValue, { emitEvent: false });
  }

  protected formatMoneyBlur(event: Event): void {
    const input = event.target as HTMLInputElement;
    const normalizedValue = this.normalizeMoneyValue(input.value);
    input.value = normalizedValue;
    this.orderForm.controls.price.setValue(normalizedValue, { emitEvent: false });
  }

  protected formatRowPriceBlur(id: number, event: Event): void {
    const input = event.target as HTMLInputElement;
    const normalizedValue = this.normalizeMoneyValue(input.value);
    input.value = normalizedValue;
    this.rowPriceInputs.update((values) => ({ ...values, [id]: normalizedValue }));
    const price = Number(normalizedValue);
    if (price > 0) {
      this.orderProducts.update((items) => items.map((item) => item.id === id ? { ...item, price } : item));
    }
  }

  protected changeQuantity(id: number, delta: number): void {
    this.orderProducts.update((items) =>
      items
        .map((item) => item.id === id ? { ...item, quantity: item.quantity + delta } : item)
        .filter((item) => item.quantity > 0),
    );
  }

  protected changeQuantityInput(id: number, event: Event): void {
    const input = event.target as HTMLInputElement;
    const digits = input.value.replace(/\D/g, '').slice(0, 6);
    input.value = digits;
    if (!digits) return;

    this.orderProducts.update((items) => items.map((item) =>
      item.id === id ? { ...item, quantity: Math.max(1, Number(digits)) } : item,
    ));
  }

  protected normalizeQuantityInput(id: number, event: Event): void {
    const input = event.target as HTMLInputElement;
    const item = this.orderProducts().find((product) => product.id === id);
    const quantity = Math.max(1, Math.min(999999, Number.parseInt(input.value, 10) || item?.quantity || 1));
    input.value = String(quantity);
    this.orderProducts.update((items) => items.map((product) =>
      product.id === id ? { ...product, quantity } : product,
    ));
  }

  protected removeProduct(id: number): void {
    this.orderProducts.update((items) => items.filter((item) => item.id !== id));
    this.rowPriceInputs.update((values) => {
      const next = { ...values };
      delete next[id];
      return next;
    });
  }

  protected clearProducts(): void {
    this.orderProducts.set([]);
    this.rowPriceInputs.set({});
  }

  protected saveOrder(): void {
    this.showOrderValidation.set(true);
    this.orderForm.markAllAsTouched();
    if (this.orderForm.invalid || !this.orderProducts().length) {
      this.message.set('Revisa los campos marcados y agrega al menos una fruta al pedido.');
      return;
    }
    this.message.set('El pedido está listo para registrarse cuando se conecte el servicio de compras.');
  }

  protected cancel(): void {
    void this.router.navigate(['/caja/pedidos']);
  }

  protected formatCurrency(value: number): string {
    return this.currencyFormatter.format(value);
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

  private formatMoneyChange(value: string): string {
    const digits = value.replace(/\D/g, '');
    if (digits.length <= 2) return digits;
    return (Number(digits) / 100).toFixed(2);
  }

  private normalizeMoneyValue(value: string): string {
    if (!value) return '';
    const amount = Number(value);
    return Number.isFinite(amount) ? amount.toFixed(2) : '';
  }
}
