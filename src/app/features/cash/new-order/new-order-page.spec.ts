import { provideRouter } from '@angular/router';
import { TestBed } from '@angular/core/testing';

import { NewOrderPage } from './new-order-page';

describe('NewOrderPage', () => {
  async function createPage() {
    await TestBed.configureTestingModule({
      imports: [NewOrderPage],
      providers: [provideRouter([])],
    }).compileComponents();

    const fixture = TestBed.createComponent(NewOrderPage);
    fixture.detectChanges();
    return fixture;
  }

  it('debe normalizar un precio decimal con punto', async () => {
    const fixture = await createPage();
    const input = fixture.nativeElement.querySelector('input[formControlName="price"]') as HTMLInputElement;

    input.value = '23.00';
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('blur'));
    fixture.detectChanges();

    expect(input.value).toBe('23.00');
  });

  it('debe normalizar un precio decimal con coma', async () => {
    const fixture = await createPage();
    const input = fixture.nativeElement.querySelector('input[formControlName="price"]') as HTMLInputElement;

    input.value = '230,00';
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('blur'));
    fixture.detectChanges();

    expect(input.value).toBe('230.00');
  });

  it('debe interpretar la entrada compacta como céntimos', async () => {
    const fixture = await createPage();
    const input = fixture.nativeElement.querySelector('input[formControlName="price"]') as HTMLInputElement;

    input.value = '2134';
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('blur'));
    fixture.detectChanges();

    expect(input.value).toBe('21.34');
  });

  it('debe mantener uno o dos dígitos sin punto durante la escritura', async () => {
    const fixture = await createPage();
    const input = fixture.nativeElement.querySelector('input[formControlName="price"]') as HTMLInputElement;

    input.value = '1';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(input.value).toBe('1');

    input.value += '2';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(input.value).toBe('12');
  });

  it('debe insertar el punto desde el tercer dígito', async () => {
    const fixture = await createPage();
    const input = fixture.nativeElement.querySelector('input[formControlName="price"]') as HTMLInputElement;

    for (const digit of '123') {
      input.value += digit;
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    }

    expect(input.value).toBe('1.23');
  });

  it('debe normalizar uno o dos dígitos a dos decimales al perder foco', async () => {
    const fixture = await createPage();
    const input = fixture.nativeElement.querySelector('input[formControlName="price"]') as HTMLInputElement;

    input.value = '12';
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('blur'));
    fixture.detectChanges();

    expect(input.value).toBe('12.00');
  });

  it('debe eliminar caracteres que no sean dígitos', async () => {
    const fixture = await createPage();
    const input = fixture.nativeElement.querySelector('input[formControlName="price"]') as HTMLInputElement;

    input.value = 'S/ 23a00';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(input.value).toBe('23.00');
  });

  it('debe permitir escribir directamente la cantidad de cajas', async () => {
    const fixture = await createPage();
    const price = fixture.nativeElement.querySelector('input[formControlName="price"]') as HTMLInputElement;
    price.value = '12500';
    price.dispatchEvent(new Event('input'));
    fixture.nativeElement.querySelector('.secondary-button').click();
    fixture.detectChanges();

    const quantity = fixture.nativeElement.querySelector('.quantity-input') as HTMLInputElement;
    quantity.value = '50';
    quantity.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(quantity.value).toBe('50');
    expect(fixture.nativeElement.textContent).toContain('6,250.00');
  });

  it('debe mantener la edición y borrado del precio dentro de la fila', async () => {
    const fixture = await createPage();
    const price = fixture.nativeElement.querySelector('input[formControlName="price"]') as HTMLInputElement;
    price.value = '12000';
    price.dispatchEvent(new Event('input'));
    fixture.nativeElement.querySelector('.secondary-button').click();
    fixture.detectChanges();

    const rowPrice = fixture.nativeElement.querySelector('.row-price') as HTMLInputElement;
    rowPrice.value = '12';
    rowPrice.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(rowPrice.value).toBe('12');

    rowPrice.dispatchEvent(new Event('blur'));
    fixture.detectChanges();
    expect(rowPrice.value).toBe('12.00');
  });
});
