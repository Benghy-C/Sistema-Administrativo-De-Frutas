import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';


import { NewShipmentPage } from './new-shipment-page';
import { ShipmentPdfService } from './shipment-pdf.service';
import { vi } from 'vitest';

describe('NewShipmentPage', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());
  let pdf: {reserveTab: ReturnType<typeof vi.fn>; create: ReturnType<typeof vi.fn>; open: ReturnType<typeof vi.fn>; close: ReturnType<typeof vi.fn>; release: ReturnType<typeof vi.fn>};
  async function createPage(loadQualities=true,loadStats=true) {
    pdf={reserveTab:vi.fn(()=>({closed:false})),create:vi.fn(async()=> 'blob:receipt-test'),open:vi.fn(()=>true),close:vi.fn(),release:vi.fn()};
    await TestBed.configureTestingModule({
      imports: [NewShipmentPage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), {provide:ShipmentPdfService,useValue:pdf}],
    }).compileComponents();

    const fixture = TestBed.createComponent(NewShipmentPage);
    fixture.detectChanges();
    // jsdom does not implement the browser's native dialog methods.
    const dialog=fixture.nativeElement.querySelector('.shipment-success-dialog') as HTMLDialogElement;
    Object.defineProperty(dialog,'showModal',{value:vi.fn(()=>dialog.open=true)});
    Object.defineProperty(dialog,'close',{value:vi.fn(()=>dialog.open=false)});
    TestBed.inject(HttpTestingController).expectOne('/api/fruta/listar').flush([[{ id: 1, descripcion: 'Plátano' }]]);
    TestBed.inject(HttpTestingController).expectOne('/api/cliente/listar').flush([[{ id_clie: 1, nombre_clie: 'Cliente de prueba' }]]);
    if (loadQualities) {
      TestBed.inject(HttpTestingController).expectOne('/api/camara/index').flush([[
        {id:1,codigo:'C-001',provedor:'Proveedor de prueba',fruta:'Plátano',cantidad:20,
          fecha:'2026-09-07',estado:1,tipoa:8,tipob:12,tipoc:0},
      ]]);
    }
    fixture.detectChanges();
    if (loadStats) {
      TestBed.inject(HttpTestingController).expectOne('/api/camara/cantidades').flush([[{cantidada:29,cantidadb:62,cantidadc:57,totallotes:3}]]);
    }
    return fixture;
  }

  it('pagina el detalle por lote de cinco en cinco sin cambiar los totales', async () => {
    const fixture = await createPage();
    const page = fixture.componentInstance as any;
    const lots = Array.from({ length: 12 }, (_, index) => ({ id: index + 1, codigo: 'LOT-' + (index + 1), fruta: 'Plátano', proveedor: 'Proveedor', cantidad: 1, tipoA: 1, tipoB: 0, tipoC: 0 }));
    page.setStock(lots); fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.stock-table tbody tr')).toHaveLength(5);
    fixture.nativeElement.querySelector('.stock-pagination [aria-label="Página 2"]').click(); fixture.detectChanges();
    expect(page.pagedStockLots().map((lot: any) => lot.id)).toEqual([6, 7, 8, 9, 10]);
    page.goToStockPage(3); fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.stock-table tbody tr')).toHaveLength(2);
    expect(page.stockLots()).toHaveLength(12);
    expect(fixture.nativeElement.querySelector('.stock-totals__item--a strong').textContent).toBe('29');
    page.setStock(lots.slice(0, 3)); fixture.detectChanges();
    expect(page.stockPage()).toBe(1);
    TestBed.inject(HttpTestingController).verify();
  });

  it('muestra los totales generales del servidor sin limitarlos a los lotes de la tabla', async () => {
    const fixture=await createPage();
    fixture.detectChanges();
    const summary=fixture.nativeElement.querySelector('.stock-totals');
    expect(summary.textContent).toContain('Todos los lotes y proveedores');
    expect(summary.querySelector('.stock-totals__item--a strong').textContent).toBe('29');
    expect(summary.querySelector('.stock-totals__item--b strong').textContent).toBe('62');
    expect(summary.querySelector('.stock-totals__item--c strong').textContent).toBe('57');
    TestBed.inject(HttpTestingController).verify();
  });

  it('no muestra ceros durante la carga y permite recuperar los totales tras un error', async () => {
    const fixture=await createPage(true,false);
    const http=TestBed.inject(HttpTestingController);
    expect(fixture.nativeElement.querySelector('.stock-totals').getAttribute('aria-busy')).toBe('true');
    expect(fixture.nativeElement.querySelector('.stock-totals__item strong').textContent).toBe('—');
    http.expectOne('/api/camara/cantidades').flush({}, {status:500,statusText:'Error'});
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.stock-totals__grid')).toBeNull();
    fixture.nativeElement.querySelector('.stock-totals__error button').click();
    http.expectOne('/api/camara/cantidades').flush([[{cantidada:0,cantidadb:0,cantidadc:0,totallotes:0}]]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.stock-totals__item strong').textContent).toBe('0');
    http.verify();
  });

  it('inicializa la fecha local en formato ISO para el formulario', async () => {
    const fixture = await createPage();
    const component = fixture.componentInstance as any;
    const dateInput = fixture.nativeElement.querySelector('input[type="date"]') as HTMLInputElement;

    expect(component.today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(component.form.controls.date.value).toBe(component.today);
    expect(dateInput.value).toBe(component.today);
  });

  it('muestra el stock de Cámara debajo del formulario de envío', async () => {
    const fixture = await createPage();

    expect(fixture.nativeElement.textContent).toContain('Stock de frutas en Cámara');
    expect(fixture.nativeElement.querySelector('.stock-table')?.textContent).toContain('C-001');
    expect(fixture.nativeElement.querySelector('.stock-table')?.textContent).toContain('20');
    const qualities=fixture.nativeElement.querySelector('.stock-qualities');
    expect(qualities.querySelector('.stock-quality--a').getAttribute('aria-label')).toBe('Calidad A: 8 cajas');
    expect(qualities.querySelector('.stock-quality--b').getAttribute('aria-label')).toBe('Calidad B: 12 cajas');
    expect(qualities.querySelector('.stock-quality--c').getAttribute('aria-label')).toBe('Calidad C: 0 cajas');
  });

  it('espera el stock completo y permite reintentar si falla la consulta', async () => {
    const fixture=await createPage(false);
    const http=TestBed.inject(HttpTestingController);
    expect((fixture.componentInstance as any).stockLoading()).toBe(true);
    expect(fixture.nativeElement.querySelector('.stock-table').textContent).not.toContain('C-001');
    http.expectNone('/api/camara/one-lote');
    http.expectOne('/api/camara/index').flush({}, {status:500,statusText:'Error'});
    fixture.detectChanges();
    expect((fixture.componentInstance as any).stockLoadError()).toBe(true);
    (fixture.componentInstance as any).loadStock();
    http.expectOne('/api/camara/index').flush([[
      {id:1,codigo:'C-001',tipoa:5,tipob:5,tipoc:10},
    ]]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.stock-quality--c').getAttribute('aria-label'))
      .toBe('Calidad C: 10 cajas');
    http.expectNone('/api/camara/one-lote');
    http.verify();
  });

  it('muestra todos los lotes con sus calidades en una sola respuesta', async () => {
    const fixture=await createPage();
    const http=TestBed.inject(HttpTestingController);
    (fixture.componentInstance as any).loadStock();
    http.expectOne('/api/camara/index').flush([[
      {id:1,codigo:'C-001',cantidad:20,tipoa:0,tipob:20,tipoc:0},
      {id:2,codigo:'C-002',cantidad:30,tipoa:30,tipob:0,tipoc:0},
    ]]);
    fixture.detectChanges();
    const rows=fixture.nativeElement.querySelectorAll('.stock-table tbody tr');
    expect(rows[0].querySelector('.stock-quality--b').getAttribute('aria-label'))
      .toBe('Calidad B: 20 cajas');
    expect(rows[1].querySelector('.stock-quality--a').getAttribute('aria-label'))
      .toBe('Calidad A: 30 cajas');
    http.expectNone('/api/camara/one-lote');
    http.verify();
  });

  it('mantiene la cantidad fuera de la cabecera y crea cada detalle con una caja', async () => {
    const fixture = await createPage();
    const component = fixture.componentInstance as any;

    expect(component.form.controls.quantity).toBeUndefined();
    expect(fixture.nativeElement.textContent).not.toContain('Cantidad de cajas');

    component.form.patchValue({ fruit: 'Plátano', category: 'A', price: '10' });
    component.add();
    fixture.detectChanges();

    expect(component.items()).toHaveLength(1);
    expect(component.items()[0]).toMatchObject({ fruit: 'Plátano', category: 'A', quantity: 1, unitPrice: 10 });
    expect(component.totalBoxes()).toBe(1);
    expect(fixture.nativeElement.textContent).toContain('1 caja agregada');
  });

  it('recalcula cantidad, subtotales y total desde cada fila', async () => {
    const fixture = await createPage();
    const component = fixture.componentInstance as any;

    component.items.set([
      { id: 1, fruitId: 1, fruit: 'Plátano', category: 'A', quantity: 34, unitPrice: 2.13 },
      { id: 2, fruitId: 1, fruit: 'Plátano', category: 'B', quantity: 20, unitPrice: 3 },
    ]);
    component.freightAmount.set(1.23);
    component.stowageAmount.set(1.23);
    component.stockQualities.set({1:{tipoA:100,tipoB:100,tipoC:100}});
    component.changeQuantity(2, 5);

    expect(component.totalBoxes()).toBe(59);
    expect(component.itemTotal(component.items()[1])).toBe(75);
    expect(component.subtotal()).toBeCloseTo(147.42);
    expect(component.total()).toBeCloseTo(149.88);
  });

  it('actualiza solo la fila editada desde el control de cantidad', async () => {
    const fixture = await createPage();
    const component = fixture.componentInstance as any;
    component.items.set([
      { id: 1, fruitId: 1, fruit: 'Plátano', category: 'A', quantity: 3, unitPrice: 10 },
      { id: 2, fruitId: 1, fruit: 'Plátano', category: 'C', quantity: 2, unitPrice: 8 },
    ]);
    const input = document.createElement('input');
    input.value = '45';

    component.changeQuantityInput(1, { target: input });

    expect(component.items()[0].quantity).toBe(8);
    expect(component.items()[1].quantity).toBe(2);
    expect(component.totalBoxes()).toBe(10);
  });

  it('actualiza el precio desde la fila y recalcula sus totales', async () => {
    const fixture = await createPage();
    const component = fixture.componentInstance as any;
    component.items.set([{ id: 1, fruitId: 1, fruit: 'Plátano', category: 'A', quantity: 4, unitPrice: 10 }]);
    const input = document.createElement('input');
    input.value = '1234';

    component.changePrice(1, { target: input });

    expect(input.value).toBe('12.34');
    expect(component.items()[0].unitPrice).toBe(12.34);
    expect(component.itemTotal(component.items()[0])).toBeCloseTo(49.36);
    expect(component.subtotal()).toBeCloseTo(49.36);
  });

  it('verifica el stock y envía cantidades y precios planos a venta/store', async () => {
    const fixture=await createPage();
    const component=fixture.componentInstance as any;
    const http=TestBed.inject(HttpTestingController);
    component.form.patchValue({client:'1',freight:'0',stowage:'0'});
    component.items.set([
      {id:1,fruitId:1,fruit:'Plátano',category:'A',quantity:5,unitPrice:12},
      {id:2,fruitId:1,fruit:'Plátano',category:'B',quantity:2,unitPrice:10},
    ]);
    component.save();
    http.expectNone('/api/venta/store');
    http.expectOne('/api/camara/index').flush([[{id:1,fruta:'Plátano',tipoa:8,tipob:12,tipoc:0}]]);
    const request=http.expectOne('/api/venta/store');
    expect(request.request.body).toEqual({
      s_codigo:expect.stringMatching(/^V-/),s_idClie:1,s_cantiVen:7,s_totalVen:'80.00',
      s_flete:0,s_estiva:0,s_fecha:component.today,s_id_fru:1,s_subtotal:80,
      s_cantA:5,s_cantB:2,s_cantC:0,s_precioA:12,s_precioB:10,s_precioC:0,
    });
    request.flush([[{error:0,numid:1,mensa:'Venta registrada correctamente'}]]);
    expect(component.items()).toEqual([]);
    expect(pdf.create).toHaveBeenCalledWith(expect.objectContaining({code:'ENV-000001',client:'Cliente de prueba',items:expect.arrayContaining([expect.objectContaining({category:'A',quantity:5})])}));
    await vi.waitFor(()=>expect(pdf.open).toHaveBeenCalledWith('blob:receipt-test',expect.anything()));
    expect(component.saving()).toBe(false);
    fixture.detectChanges();
    const dialog=fixture.nativeElement.querySelector('.shipment-success-dialog') as HTMLDialogElement;
    expect(dialog.open).toBe(true);
    expect(dialog.textContent).toContain('Envío guardado');
    component.closeSuccessDialog();
    expect(dialog.open).toBe(false);
    expect(component.successDialogOpen()).toBe(false);
    expect(component.form.controls.client.value).toBe('1');
    http.expectNone('/api/venta/store');
    http.expectOne('/api/camara/index').flush([[]]);
    http.expectOne('/api/camara/cantidades').flush([[{cantidada:3,cantidadb:10,cantidadc:0}]]);
    http.verify();
  });

  it('guarda los costos vacíos como cero y muestra el progreso solo en el modal', async () => {
    const fixture=await createPage();
    const component=fixture.componentInstance as any;
    const http=TestBed.inject(HttpTestingController);
    let resolvePdf!: (url: string) => void;
    pdf.create.mockReturnValueOnce(new Promise<string>(resolve=>resolvePdf=resolve));
    expect(component.form.controls.freight.value).toBe('0.00');
    expect(component.form.controls.stowage.value).toBe('0.00');
    component.form.patchValue({client:'1',freight:'',stowage:''});
    component.items.set([{id:1,fruitId:1,fruit:'Plátano',category:'A',quantity:1,unitPrice:12}]);
    component.save();
    http.expectOne('/api/camara/index').flush([[{id:1,fruta:'Plátano',tipoa:8,tipob:12,tipoc:0}]]);
    const request=http.expectOne('/api/venta/store');
    expect(request.request.body.s_flete).toBe(0);
    expect(request.request.body.s_estiva).toBe(0);
    request.flush([[{error:0,numid:1}]]);
    http.expectOne('/api/camara/index').flush([[]]);
    http.expectOne('/api/camara/cantidades').flush([[{}]]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.shipment-success-dialog').open).toBe(true);
    expect(fixture.nativeElement.querySelector('.shipment-success-dialog').textContent)
      .toContain('Preparando PDF…');
    expect(fixture.nativeElement.querySelector('.shipment-pdf-status')).toBeNull();
    expect(component.form.controls.freight.value).toBe('0.00');
    component.closeSuccessDialog();
    resolvePdf('blob:receipt-test');
    await vi.waitFor(()=>expect(component.pdfState()).toBe('ready'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.shipment-pdf-status').textContent)
      .toContain('Abrir PDF');
    http.expectNone('/api/venta/store');
    http.verify();
  });

  it('rechaza costos negativos o importes inválidos', async () => {
    const fixture=await createPage();
    const component=fixture.componentInstance as any;
    component.form.patchValue({client:'1',freight:'-1',stowage:'abc'});
    component.items.set([{id:1,fruitId:1,fruit:'Plátano',category:'A',quantity:1,unitPrice:12}]);
    component.save();
    expect(component.errorFor('freight')).toBe('Ingresa un importe válido para el flete.');
    expect(component.errorFor('stowage')).toBe('Ingresa un importe válido para la estiba.');
    TestBed.inject(HttpTestingController).expectNone('/api/venta/store');
  });

  it('limita 30 a 29 cajas, bloquea el botón + y combina calidades repetidas', async () => {
    const fixture=await createPage();const component=fixture.componentInstance as any;
    component.stockQualities.set({1:{tipoA:29,tipoB:12,tipoC:0}});
    component.form.patchValue({fruit:'1',category:'A',price:'12'});component.add();
    const input=document.createElement('input');input.value='30';
    component.changeQuantityInput(1,{target:input});fixture.detectChanges();
    expect(input.value).toBe('29');expect(component.totalBoxes()).toBe(29);
    expect(fixture.nativeElement.querySelector('.quantity-control button:last-child').disabled).toBe(true);
    expect(fixture.nativeElement.querySelector('.shipment-quantity-hint').textContent).toContain('29');
    component.form.patchValue({fruit:'1',category:'A',price:'12'});component.add();
    expect(component.items()).toHaveLength(1);expect(component.totalBoxes()).toBe(29);
  });

  it('detiene la venta si el stock disminuyó antes de guardar', async () => {
    const fixture=await createPage();const component=fixture.componentInstance as any;
    const http=TestBed.inject(HttpTestingController);
    component.form.patchValue({client:'1',freight:'0',stowage:'0'});
    component.items.set([{id:1,fruitId:1,fruit:'Plátano',category:'A',quantity:8,unitPrice:12}]);
    component.save();
    http.expectOne('/api/camara/index').flush([[{id:1,fruta:'Plátano',tipoa:3,tipob:12,tipoc:0}]]);
    http.expectNone('/api/venta/store');
    expect(component.errorFor('items')).toContain('Stock insuficiente');
    expect(pdf.create).not.toHaveBeenCalled();expect(pdf.close).toHaveBeenCalled();
    expect(component.items()[0].quantity).toBe(8);expect(component.saving()).toBe(false);
    http.verify();
  });

  it('no permite agregar una calidad cuyo stock aún no se pudo consultar', async () => {
    const fixture=await createPage(false);const component=fixture.componentInstance as any;
    component.form.patchValue({fruit:'1',category:'A',price:'12'});component.add();
    expect(component.items()).toEqual([]);expect(component.errorFor('fruit')).toContain('verifique');
    TestBed.inject(HttpTestingController).expectOne('/api/camara/index').flush({}, {status:500,statusText:'Error'});
    component.add();expect(component.items()).toEqual([]);
    TestBed.inject(HttpTestingController).verify();
  });

  it('no usa cajas de otra fruta ni los totales generales para aumentar el límite', async () => {
    const fixture=await createPage();const component=fixture.componentInstance as any;
    component.stockLots.update((lots:any[])=>[...lots,{id:2,fruta:'Mango'}]);
    component.stockQualities.update((qualities:any)=>({...qualities,2:{tipoA:100,tipoB:100,tipoC:100}}));
    component.form.patchValue({fruit:'1',category:'A',price:'12'});component.add();
    component.changeQuantity(1,100);
    expect(component.items()[0].quantity).toBe(8);
    component.fruits.update((fruits:any[])=>[...fruits,{id:2,descripcion:'Mango'}]);
    component.form.patchValue({fruit:'2',category:'A',price:'12'});component.add();
    expect(component.items()).toHaveLength(1);expect(component.errorFor('fruit')).toContain('una sola fruta');
  });

  it('bloquea el envío si no se puede comprobar el stock actualizado', async () => {
    const fixture=await createPage();const component=fixture.componentInstance as any;
    const http=TestBed.inject(HttpTestingController);
    component.form.patchValue({client:'1',freight:'0',stowage:'0'});
    component.items.set([{id:1,fruitId:1,fruit:'Plátano',category:'A',quantity:1,unitPrice:12}]);
    component.save();http.expectOne('/api/camara/index').flush({}, {status:500,statusText:'Error'});
    expect(component.errorFor('items')).toContain('stock actualizado');
    expect(component.saving()).toBe(false);http.expectNone('/api/venta/store');http.verify();
  });

  it('conserva el envío guardado y permite regenerar el PDF sin otra venta', async () => {
    const fixture=await createPage();const component=fixture.componentInstance as any;
    const http=TestBed.inject(HttpTestingController);
    pdf.create.mockRejectedValueOnce(new Error('PDF no disponible'));
    component.form.patchValue({client:'1',freight:'0',stowage:'0'});
    component.items.set([{id:1,fruitId:1,fruit:'Plátano',category:'A',quantity:1,unitPrice:12}]);
    component.save();
    http.expectOne('/api/camara/index').flush([[{id:1,fruta:'Plátano',tipoa:8,tipob:12,tipoc:0}]]);
    http.expectOne('/api/venta/store').flush([[{error:0,numid:1}]]);
    http.expectOne('/api/camara/index').flush([[]]);
    http.expectOne('/api/camara/cantidades').flush([[{}]]);
    await vi.waitFor(()=>expect(component.pdfState()).toBe('error'));
    expect(component.items()).toEqual([]);
    component.openReceipt();
    await vi.waitFor(()=>expect(component.pdfState()).toBe('ready'));
    expect(pdf.create).toHaveBeenCalledTimes(2);http.expectNone('/api/venta/store');http.verify();
  });

  it('no genera PDF cuando el backend rechaza la venta', async () => {
    const fixture=await createPage();const component=fixture.componentInstance as any;
    const http=TestBed.inject(HttpTestingController);
    component.form.patchValue({client:'1',freight:'0',stowage:'0'});
    component.items.set([{id:1,fruitId:1,fruit:'Plátano',category:'A',quantity:1,unitPrice:12}]);
    component.save();
    http.expectOne('/api/camara/index').flush([[{id:1,fruta:'Plátano',tipoa:8,tipob:12,tipoc:0}]]);
    http.expectOne('/api/venta/store').flush([[{error:101,mensa:'Venta rechazada'}]]);
    expect(pdf.create).not.toHaveBeenCalled();expect(pdf.close).toHaveBeenCalled();
    expect(component.successDialogOpen()).toBe(false);
    expect(component.items()).toHaveLength(1);
    http.expectOne('/api/camara/index').flush([[]]);http.expectOne('/api/camara/cantidades').flush([[{}]]);
    http.verify();
  });

  it('muestra errores visibles y no envía el formulario cuando faltan datos requeridos', async () => {
    const fixture = await createPage();
    const component = fixture.componentInstance as any;
    const http = TestBed.inject(HttpTestingController);

    component.save();
    fixture.detectChanges();

    expect(component.errorFor('client')).toBe('Selecciona un cliente.');
    expect(component.errorFor('freight')).toBeUndefined();
    expect(component.errorFor('stowage')).toBeUndefined();
    expect(component.errorFor('items')).toBe('Agrega al menos una fruta al envío.');
    expect(fixture.nativeElement.querySelector('#shipment-client')?.getAttribute('aria-invalid')).toBe('true');
    expect(fixture.nativeElement.querySelector('#shipment-items-error')?.textContent).toContain('Agrega al menos una fruta');
    expect(fixture.nativeElement.querySelector('#shipment-client-status')?.classList.contains('field-error')).toBe(true);
    expect(fixture.nativeElement.querySelector('.form-message')?.textContent).toContain('Revisa los campos marcados');
    http.expectNone('/api/venta/store');
    http.verify();
  });

  it('muestra un estado vacío cuando no hay clientes o frutas disponibles', async () => {
    const fixture = await createPage();
    const component = fixture.componentInstance as any;
    component.clients.set([]);
    component.fruits.set([]);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Aún no hay clientes registrados.');
    expect(fixture.nativeElement.textContent).toContain('Aún no hay frutas registradas.');
    expect(fixture.nativeElement.querySelector('#shipment-client')?.disabled).toBe(true);
    expect(fixture.nativeElement.querySelector('#shipment-fruit')?.disabled).toBe(true);
  });
});
