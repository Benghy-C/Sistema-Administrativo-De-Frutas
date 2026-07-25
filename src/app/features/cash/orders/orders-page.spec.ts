import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { OrdersPage } from './orders-page';

describe('OrdersPage', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [OrdersPage],
      providers: [provideRouter([])],
    }).compileComponents();
  });

  it('debe mostrar los pedidos de muestra y su resumen', () => {
    const fixture = TestBed.createComponent(OrdersPage);
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    const summaryValues = Array.from(
      element.querySelectorAll<HTMLElement>('.summary-value'),
    ).map((value) => value.textContent?.trim());

    expect(element.querySelector('#orders-title')?.textContent).toContain('Pedidos');
    expect(element.querySelector('.summary-strip')).not.toBeNull();
    expect(summaryValues).toEqual(['10', '7', '3']);
    expect(element.querySelectorAll('tbody tr')).toHaveLength(5);
    expect(element.querySelector('.empty-state')).toBeNull();
  });

  it('debe mostrar las acciones previstas sin habilitar operaciones incompletas', () => {
    const fixture = TestBed.createComponent(OrdersPage);
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    const actionsHeader = Array.from(element.querySelectorAll('th')).find((header) =>
      header.textContent?.includes('Acciones'),
    );
    const desktopActions = element.querySelectorAll<HTMLButtonElement>(
      '.table-container .order-action',
    );

    expect(actionsHeader).toBeDefined();
    expect(desktopActions).toHaveLength(15);
    expect(Array.from(desktopActions).every((button) => button.disabled)).toBe(true);
  });

  it('debe mantener visible la paginación cuando solo existe una página', () => {
    const fixture = TestBed.createComponent(OrdersPage);
    fixture.detectChanges();

    const search = fixture.nativeElement.querySelector('input[type="search"]') as HTMLInputElement;
    search.value = 'PED-0001';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const pagination = fixture.nativeElement.querySelector('.pagination') as HTMLElement;
    const previousButton = pagination.querySelector('[aria-label="Página anterior"]') as HTMLButtonElement;
    const nextButton = pagination.querySelector('[aria-label="Página siguiente"]') as HTMLButtonElement;

    expect(pagination).not.toBeNull();
    expect(pagination.querySelectorAll('button')).toHaveLength(3);
    expect(previousButton.disabled).toBe(true);
    expect(nextButton.disabled).toBe(true);
  });

  it('debe iniciar sin una fecha seleccionada y permitir consultar fechas anteriores', () => {
    const fixture = TestBed.createComponent(OrdersPage);
    fixture.detectChanges();

    const dateInput = fixture.nativeElement.querySelector('input[type="date"]') as HTMLInputElement;

    expect(dateInput.value).toBe('');
    expect(dateInput.hasAttribute('min')).toBe(false);
  });

  it('debe mostrar la navegación de Caja y permitir crear un pedido', () => {
    const fixture = TestBed.createComponent(OrdersPage);
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    const tabs = element.querySelectorAll<HTMLButtonElement>('[role="tab"]');

    expect(tabs).toHaveLength(2);
    expect(tabs[0].textContent).toContain('Pedidos');
    expect(tabs[0].getAttribute('aria-selected')).toBe('true');
    expect(tabs[1].textContent).toContain('Envíos');
    expect(tabs[1].disabled).toBe(true);
    expect(tabs[1].getAttribute('aria-selected')).toBe('false');

    const newOrderButton = element.querySelector('.new-order-button') as HTMLButtonElement;

    expect(newOrderButton.textContent).toContain('Nuevo pedido');
    expect(newOrderButton.disabled).toBe(false);
  });

  it('debe mostrar únicamente los estados permitidos', () => {
    const fixture = TestBed.createComponent(OrdersPage);
    fixture.detectChanges();

    const options = Array.from(
      fixture.nativeElement.querySelectorAll(
        '.filter-field select option',
      ) as NodeListOf<HTMLOptionElement>,
    ).map((option) => option.value);

    expect(options).toEqual(['Todos', 'Completado', 'Cancelado']);
  });

  it('debe indicar únicamente la columna que ordena la tabla', () => {
    const fixture = TestBed.createComponent(OrdersPage);
    fixture.detectChanges();

    let sortedHeaders = fixture.nativeElement.querySelectorAll(
      'th[aria-sort]',
    ) as NodeListOf<HTMLElement>;

    expect(sortedHeaders).toHaveLength(1);
    expect(sortedHeaders[0].textContent).toContain('Fecha');
    expect(sortedHeaders[0].getAttribute('aria-sort')).toBe('descending');

    const sortButtons = fixture.nativeElement.querySelectorAll(
      '.sort-button',
    ) as NodeListOf<HTMLButtonElement>;
    sortButtons[1].click();
    fixture.detectChanges();

    sortedHeaders = fixture.nativeElement.querySelectorAll(
      'th[aria-sort]',
    ) as NodeListOf<HTMLElement>;

    expect(sortedHeaders).toHaveLength(1);
    expect(sortedHeaders[0].textContent).toContain('Proveedor');
    expect(sortedHeaders[0].getAttribute('aria-sort')).toBe('ascending');
  });

  it('debe mostrar el estado vacío cuando no existen coincidencias', () => {
    const fixture = TestBed.createComponent(OrdersPage);
    fixture.detectChanges();

    const search = fixture.nativeElement.querySelector('input[type="search"]') as HTMLInputElement;
    search.value = 'Proveedor inexistente';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.empty-state')?.textContent).toContain(
      'No encontramos pedidos',
    );
  });

  it('debe explicar el estado vacío según la fecha seleccionada', () => {
    const fixture = TestBed.createComponent(OrdersPage);
    fixture.detectChanges();

    const dateInput = fixture.nativeElement.querySelector('input[type="date"]') as HTMLInputElement;
    dateInput.value = '2026-01-15';
    dateInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.empty-state')?.textContent).toContain(
      'No hay pedidos para la fecha seleccionada',
    );
  });

  it('debe restaurar todos los pedidos después de limpiar los filtros', () => {
    const fixture = TestBed.createComponent(OrdersPage);
    fixture.detectChanges();

    const search = fixture.nativeElement.querySelector('input[type="search"]') as HTMLInputElement;
    search.value = 'Proveedor inexistente';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const clearButton = fixture.nativeElement.querySelector('.clear-button') as HTMLButtonElement;
    clearButton.click();
    fixture.detectChanges();

    expect(search.value).toBe('');
    expect(fixture.nativeElement.querySelectorAll('tbody tr')).toHaveLength(5);
  });
});
