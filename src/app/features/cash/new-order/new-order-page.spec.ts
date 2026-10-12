import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { TestBed } from '@angular/core/testing';

import { NewOrderPage } from './new-order-page';

describe('NewOrderPage', () => {
  afterEach(() => vi.useRealTimers());

  it('rechaza un precio vacío y acepta cero explícito sin asignar costo a calidades sin cajas', async () => {
    const { fixture, http } = await createPage();
    const page = fixture.componentInstance as any;
    page.orderProducts.set([{ id: 1, name: 'Plátano', price: 0, quantity: 1 }]);
    page.openQualityDialog(page.orderProducts()[0]);
    page.selectSingleBoxQuality('a');
    page.confirmQualityDistribution();
    expect(page.qualityDialogProduct()).not.toBeNull();
    expect(page.qualityPriceError('A')).toBe('Ingresa el precio por caja de la calidad A.');
    page.qualityInputs.update((values: any) => ({ ...values, priceA: '0' }));
    page.confirmQualityDistribution();
    expect(page.qualityDialogProduct()).toBeNull();
    expect(page.orderProducts()[0].priceA).toBe(0);
    page.orderForm.patchValue({ provider: '1', fruit: '1' });
    page.saveOrder();
    const request = http.expectOne('/api/compra/store');
    expect(request.request.body.s_precioA).toBe(0);
    expect(request.request.body.s_total).toBe(0);
    request.flush([[{ error: 0, numid: 1 }]]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#order-success-dialog-title').textContent).toContain('Pedido registrado correctamente');
    expect(fixture.nativeElement.querySelector('#order-success-dialog-description').textContent).toContain('El lote se guardó automáticamente en la cámara de maduración');
    http.verify();
  });

  it('distingue la confirmación de edición del registro de un pedido', async () => {
    const { fixture, http } = await createPage();
    const page = fixture.componentInstance as any;
    page.editingOrder.set({ id: 12, code: 'C-261009-101408', date: '2026-10-09', provider: 'Proveedor', total: 1, status: 'Completado', items: [] });
    page.orderSuccessDialogOpen.set(true);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#order-success-dialog-title').textContent).toContain('Pedido actualizado correctamente');
    expect(fixture.nativeElement.querySelector('#order-success-dialog-description').textContent).toContain('Los cambios del pedido y su lote ya están guardados.');
    http.verify();
  });

  it('no convierte una cantidad negativa en una cantidad válida', async () => {
    const { fixture, http } = await createPage();
    const page = fixture.componentInstance as any;
    page.orderProducts.set([{ id: 1, name: 'Plátano', price: 1, quantity: 1, qualityA: 1, qualityB: 0, qualityC: 0, priceA: 1 }]);
    page.orderForm.patchValue({ provider: '1', fruit: '1' });
    const input = document.createElement('input'); input.value = '-2';
    page.changeQuantityInput(1, { target: input });
    page.normalizeQuantityInput(1, { target: input });
    page.saveOrder();
    expect(page.quantityErrors()[1]).toBe(true);
    http.expectNone('/api/compra/store');
    http.verify();
  });

  it('conserva el código tras un fallo y genera otro después de guardar', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 9, 9, 9, 18, 53));
    const { fixture, http } = await createPage();
    const component = fixture.componentInstance as any;
    const prepare = () => {
      component.orderForm.controls.provider.setValue('1');
      component.orderForm.controls.fruit.setValue('1');
      component.orderProducts.set([{
        id: 1, name: 'Plátano', price: 0, quantity: 1,
        qualityA: 1, qualityB: 0, qualityC: 0,
        priceA: 12, priceB: 0, priceC: 0,
      }]);
    };
    prepare();
    component.saveOrder();
    const first = http.expectOne('/api/compra/store');
    const code = first.request.body.s_codigo;
    expect(code).toMatch(/^C-\d{6}-\d{6}$/);
    expect(code.length).toBe(15);
    expect(code).toBe('C-261009-091853');
    expect(first.request.body.s_subtotal).toBe(12);
    first.flush({}, { status: 500, statusText: 'Server Error' });
    component.saveOrder();
    const retry = http.expectOne('/api/compra/store');
    expect(retry.request.body.s_codigo).toBe(code);
    retry.flush([[{ error: 0, numid: 1 }]]);
    vi.setSystemTime(new Date(2026, 9, 9, 9, 18, 54));
    prepare();
    component.saveOrder();
    const next = http.expectOne('/api/compra/store');
    expect(next.request.body.s_codigo).toBe('C-261009-091854');
    next.flush([[{ error: 0, numid: 2 }]]);
    http.verify();
  });
  async function createPage() {
    await TestBed.configureTestingModule({
      imports: [NewOrderPage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    const fixture = TestBed.createComponent(NewOrderPage);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne('/api/provedor/index').flush([[{ id: 1, nombre: 'Proveedor de prueba', estado: 1 }]]);
    http.expectOne('/api/fruta/listar').flush([[{ id: 1, descripcion: 'Plátano' }]]);
    fixture.detectChanges();
    return { fixture, http };
  }

  function setInputValue(input: HTMLInputElement, value: string): void {
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }

  it('clasifica una caja mediante una sola selección y guarda A=1, B=0, C=0', async () => {
    const { fixture, http } = await createPage();
    const component = fixture.componentInstance as any;
    component.orderProducts.set([{ id: 1, name: 'Plátano', price: 12, quantity: 1 }]);
    component.openQualityDialog(component.orderProducts()[0]);
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('.quality-choice--a') as HTMLButtonElement).click();
    fixture.detectChanges();
    component.qualityInputs.update((values: any) => ({ ...values, priceA: '12', priceB: '12', priceC: '12' }));
    (fixture.nativeElement.querySelector('.quality-confirm-button') as HTMLButtonElement).click();

    expect(component.orderProducts()[0]).toMatchObject({ qualityA: 1, qualityB: 0, qualityC: 0 });
    http.verify();
  });

  it('distribuye varias cajas entre A, B y C cuando la suma coincide', async () => {
    const { fixture, http } = await createPage();
    const component = fixture.componentInstance as any;
    component.orderProducts.set([{ id: 1, name: 'Plátano', price: 12, quantity: 5 }]);
    component.openQualityDialog(component.orderProducts()[0]);
    fixture.detectChanges();

    const inputs = fixture.nativeElement.querySelectorAll('.quality-field:not(.quality-field--price) input') as NodeListOf<HTMLInputElement>;
    setInputValue(inputs[0], '2');
    setInputValue(inputs[1], '2');
    setInputValue(inputs[2], '1');
    fixture.detectChanges();
    component.qualityInputs.update((values: any) => ({ ...values, priceA: '12', priceB: '12', priceC: '12' }));
    (fixture.nativeElement.querySelector('.quality-confirm-button') as HTMLButtonElement).click();

    expect(component.orderProducts()[0]).toMatchObject({ qualityA: 2, qualityB: 2, qualityC: 1 });
    http.verify();
  });

  it('permite reemplazar el cero y recupera la calidad vacía sin cambiar las otras cantidades', async () => {
    const { fixture, http } = await createPage();
    const component = fixture.componentInstance as any;
    component.orderProducts.set([{ id: 1, name: 'Plátano', price: 12, quantity: 3 }]);
    component.openQualityDialog(component.orderProducts()[0]);
    fixture.detectChanges();

    const inputs = fixture.nativeElement.querySelectorAll('.quality-field:not(.quality-field--price) input') as NodeListOf<HTMLInputElement>;
    inputs[0].dispatchEvent(new FocusEvent('focus'));
    expect(inputs[0].selectionStart).toBe(0);
    expect(inputs[0].selectionEnd).toBe(1);

    setInputValue(inputs[0], '02');
    setInputValue(inputs[1], '1');
    expect(inputs[0].value).toBe('2');
    expect(component.distributedQuantity()).toBe(3);
    expect(component.qualityDistributionValid()).toBe(true);

    setInputValue(inputs[0], '');
    inputs[0].dispatchEvent(new FocusEvent('blur'));
    expect(inputs[0].value).toBe('0');
    expect(component.qualityInputs()).toMatchObject({ a: '0', b: '1', c: '0' });
    expect(component.qualityDistributionValid()).toBe(false);
    http.verify();
  });

  it('bloquea la confirmación cuando la distribución no coincide con el total', async () => {
    const { fixture, http } = await createPage();
    const component = fixture.componentInstance as any;
    component.orderProducts.set([{ id: 1, name: 'Plátano', price: 12, quantity: 3 }]);
    component.openQualityDialog(component.orderProducts()[0]);
    fixture.detectChanges();

    const inputs = fixture.nativeElement.querySelectorAll('.quality-field:not(.quality-field--price) input') as NodeListOf<HTMLInputElement>;
    setInputValue(inputs[0], '1');
    setInputValue(inputs[1], '1');
    setInputValue(inputs[2], '0');
    fixture.detectChanges();

    const confirmButton = fixture.nativeElement.querySelector('.quality-confirm-button') as HTMLButtonElement;
    expect(confirmButton.disabled).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('La distribución debe sumar exactamente 3 cajas.');
    http.verify();
  });

  it('exige redistribuir la fruta cuando cambia la cantidad después de clasificarla', async () => {
    const { fixture, http } = await createPage();
    const component = fixture.componentInstance as any;
    component.orderProducts.set([{ id: 1, name: 'Plátano', price: 12, quantity: 1, qualityA: 1, qualityB: 0, qualityC: 0 }]);
    component.changeQuantity(1, 1);

    expect(component.productQualityIsValid(component.orderProducts()[0])).toBe(false);
    component.saveOrder();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Distribuye las calidades A, B y C de cada fruta antes de guardar el pedido.');
    http.verify();
  });

  it('inicia con la fecha de hoy, permite una fecha pasada y bloquea una fecha futura', async () => {
    const { fixture, http } = await createPage();
    const component = fixture.componentInstance as any;
    const dateInput = fixture.nativeElement.querySelector('input[type="date"]') as HTMLInputElement;

    expect(dateInput.value).toBe(component.today);
    expect(dateInput.max).toBe(component.today);

    component.orderForm.controls.date.setValue('2026-08-01');
    expect(component.orderForm.controls.date.valid).toBe(true);

    component.orderForm.controls.date.setValue('2999-01-01');
    expect(component.orderForm.controls.date.hasError('futureDate')).toBe(true);
    expect(component.orderForm.controls.date.invalid).toBe(true);
    http.verify();
  });

  it('filtra y selecciona un proveedor desde el buscador integrado', async () => {
    const { fixture, http } = await createPage();
    const component = fixture.componentInstance as any;
    const providerInput = fixture.nativeElement.querySelector('#order-provider') as HTMLInputElement;

    setInputValue(providerInput, 'prueba');
    fixture.detectChanges();

    expect(component.filteredProviders()).toHaveLength(1);
    (fixture.nativeElement.querySelector('.provider-option') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(component.orderForm.controls.provider.value).toBe('1');
    expect(providerInput.value).toBe('Proveedor de prueba');
    expect(component.providerPickerOpen()).toBe(false);
    http.verify();
  });

  it('permite seleccionar un proveedor con flechas y Enter, y cerrar con Escape', async () => {
    const { fixture, http } = await createPage();
    const component = fixture.componentInstance as any;
    component.providers.set([
      { id: 1, nombre: 'Frutas del Norte', estado: 1 },
      { id: 2, nombre: 'Frutas del Sur', estado: 1 },
    ]);
    const providerInput = fixture.nativeElement.querySelector('#order-provider') as HTMLInputElement;

    providerInput.dispatchEvent(new FocusEvent('focus'));
    providerInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    fixture.detectChanges();

    expect(providerInput.getAttribute('aria-activedescendant')).toBe('provider-option-1');
    expect(fixture.nativeElement.querySelector('#provider-results-status')?.textContent).toContain('2 proveedores disponibles');

    providerInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    fixture.detectChanges();

    expect(component.orderForm.controls.provider.value).toBe('1');
    expect(providerInput.value).toBe('Frutas del Norte');

    providerInput.dispatchEvent(new FocusEvent('focus'));
    providerInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();

    expect(component.providerPickerOpen()).toBe(false);
    http.verify();
  });

  it('aplica en costos extra la misma máscara monetaria que en precio por caja', async () => {
    const { fixture, http } = await createPage();
    const component = fixture.componentInstance as any;
    const priceInput = document.createElement('input');
    const extraCostInput = document.createElement('input');

    priceInput.value = '123';
    extraCostInput.value = '123';
    component.changeQualityPriceInput('priceA', { target: priceInput });
    component.formatExtraCostInput({ target: extraCostInput });

    expect(extraCostInput.value).toBe(priceInput.value);
    expect(component.orderForm.controls.extraCost.value).toBe(component.qualityInputs().priceA);
    expect(component.extraCostAmount()).toBe(1.23);

    priceInput.value = priceInput.value.slice(0, -1);
    extraCostInput.value = extraCostInput.value.slice(0, -1);
    component.changeQualityPriceInput('priceA', { target: priceInput });
    component.formatExtraCostInput({ target: extraCostInput });

    expect(extraCostInput.value).toBe(priceInput.value);
    http.verify();
  });
});
