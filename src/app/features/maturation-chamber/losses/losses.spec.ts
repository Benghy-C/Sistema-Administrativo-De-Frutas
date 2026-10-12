import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { LossesService } from './losses.service';
import { LossRegister } from './loss-register';
import { LossList } from './loss-list';

describe('Pérdidas de cámara', () => {
  let http: HttpTestingController;
  let owner = 1;
  const request = {
    camara_id: 42, calidad: 'B' as const, cantidad: 3,
    fecha: '2026-10-01', motivo: 'Fruta deteriorada', operacion: '65472e7e-1079-48a7-8671-ae442739fb21',
  };
  beforeEach(async () => {
    owner = 1; localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [LossRegister, LossList],
      providers: [provideHttpClient(), provideHttpClientTesting(), {
        provide: AuthService, useValue: { currentUser: () => ({ id: owner }), isAdmin: () => true },
      }],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => { http.verify(); localStorage.clear(); });

  it('confirma la pérdida solo cuando el servidor termina el registro', () => {
    const fixture = TestBed.createComponent(LossRegister);
    fixture.componentRef.setInput('lot', { id: 42, proveedor: 'Proveedor' });
    fixture.componentRef.setInput('detail', { camaraId: 42, fecha: '2026-01-01', fruta: 'Plátano', tipoA: 8, tipoB: 4, tipoC: 0 });
    fixture.detectChanges();
    const page = fixture.componentInstance as any;
    const toast = vi.spyOn(TestBed.inject(ToastService), 'success');
    const saved = vi.fn();
    fixture.componentInstance.saved.subscribe(saved);
    page.form.patchValue({ quality: 'A', quantity: 2, reason: 'Fruta deteriorada' });
    page.save();
    expect(toast).not.toHaveBeenCalled();
    http.expectOne('/api/perdidas').flush({ id: 1, mensaje: 'Pérdida registrada.' });
    expect(toast).not.toHaveBeenCalled();
    expect(saved).toHaveBeenCalledWith(expect.objectContaining({ id: 1, cantidad: 2, calidad: 'A' }));
    expect(page.form.pristine).toBe(true);
  });

  it('conserva la misma operación después de un fallo de red y la recupera tras recargar', () => {
    const service = TestBed.inject(LossesService);
    service.create(request).subscribe({ error: () => undefined });
    http.expectOne('/api/perdidas').error(new ProgressEvent('error'));
    expect(service.pending()).toEqual(request);
    expect(() => service.create({ ...request, operacion: crypto.randomUUID() })).toThrow('sin confirmar');
    owner = 2;
    expect(service.pending()).toBeNull();
    owner = 1;
    service.create(service.pending()!).subscribe();
    const retry = http.expectOne('/api/perdidas');
    expect(retry.request.body).toEqual(request);
    retry.flush({ id: 5, mensaje: 'Pérdida registrada.' });
    expect(service.pending()).toBeNull();
  });

  it('libera el reintento al rechazar datos y no considera una respuesta incompleta como éxito', () => {
    const service = TestBed.inject(LossesService);
    service.create(request).subscribe({ error: () => undefined });
    http.expectOne('/api/perdidas').flush({ errors: { cantidad: ['Saldo insuficiente.'] } }, { status: 422, statusText: 'Invalid' });
    expect(service.pending()).toBeNull();
    service.create(request).subscribe({ error: () => undefined });
    http.expectOne('/api/perdidas').flush({ mensaje: 'Sin identificación' });
    expect(service.pending()).toEqual(request);
  });

  function register() {
    const fixture = TestBed.createComponent(LossRegister);
    fixture.componentRef.setInput('lot', { id: 7, codigo: 'C-007', proveedor: 'Proveedor', fruta: 'Plátano', cantidad: 20, fecha: '2026-10-01', estado: 1 });
    fixture.componentRef.setInput('detail', { id: 7, camaraId: 42, codigo: 'C-007', fruta: 'Plátano', cantidad: 20, tipoA: 0, tipoB: 18, tipoC: 2, fecha: '2026-10-01' });
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance as any };
  }

  it('rechaza una fecha anterior al ingreso sin enviar el registro', () => {
    const { component } = register();
    component.form.patchValue({ quality: 'B', quantity: 2, date: '2026-09-30', reason: 'Fruta deteriorada' });
    component.save();
    expect(component.error()).toContain('anterior al ingreso');
    http.expectNone('/api/perdidas');
  });

  it('rechaza cero, fracciones y exceso antes de enviar y utiliza el ID real de cámara', () => {
    const { component, fixture } = register();
    component.form.patchValue({ quality: 'B', date: '2026-10-01', reason: 'Fruta deteriorada' });
    fixture.detectChanges();
    for (const quantity of [0, 1.5, 19]) {
      component.form.patchValue({ quantity }); component.save();
      http.expectNone('/api/perdidas');
    }
    component.form.patchValue({ quantity: 3 }); component.save();
    expect(component.error()).toBe('');
    const post = http.expectOne('/api/perdidas');
    expect(post.request.body.camara_id).toBe(42);
    expect(post.request.body.cantidad).toBe(3);
    expect(post.request.body.calidad).toBe('B');
    expect(component.saving()).toBe(true);
    component.save(); http.expectNone('/api/perdidas');
    post.flush({ id: 1, mensaje: 'Pérdida registrada.' });
    expect(component.saving()).toBe(false);
  });

  it('recupera una pérdida pendiente aunque el stock mostrado ya haya bajado', () => {
    const service = TestBed.inject(LossesService);
    service.create(request).subscribe({ error: () => undefined });
    http.expectOne('/api/perdidas').error(new ProgressEvent('error'));
    const { component, fixture } = register();
    fixture.componentRef.setInput('detail', { id: 7, camaraId: 42, fruta: 'Plátano', cantidad: 0, tipoA: 0, tipoB: 0, tipoC: 0, fecha: '2026-10-01' });
    component.retry();
    const post = http.expectOne('/api/perdidas');
    expect(post.request.body).toEqual(request);
    post.flush({ id: 1, mensaje: 'Pérdida registrada.' });
  });

  it('mantiene resumen y tabla durante la carga inicial y al consultar otra página', () => {
    const fixture = TestBed.createComponent(LossList);
    fixture.detectChanges();
    const placeholders = () => fixture.nativeElement.querySelectorAll('app-loading-layout');
    expect(placeholders().length).toBe(2);
    expect(fixture.nativeElement.querySelector('.orders-list').textContent).toContain('Cargando registros');
    const page = { data: [], current_page: 1, last_page: 2, total: 7,
      resumen: { registros: 7, cajas: 21, a: 0, b: 21, c: 0 } };
    http.expectOne('/api/perdidas?page=1').flush(page);
    fixture.detectChanges();
    expect(placeholders().length).toBe(0);
    expect(fixture.nativeElement.querySelector('.loss-summary')).not.toBeNull();
    (fixture.componentInstance as any).load(2);
    fixture.detectChanges();
    expect(placeholders().length).toBe(2);
    http.expectOne('/api/perdidas?page=2').flush({ ...page, current_page: 2 });
    fixture.detectChanges();
    expect(placeholders().length).toBe(0);
    expect(fixture.nativeElement.querySelector('.orders-list').textContent).toContain('7 resultados');
  });

  it('combina filtros, muestra totales del período y pagina de cinco en cinco', () => {
    const fixture = TestBed.createComponent(LossList);
    const component = fixture.componentInstance as any;
    const page = { data: [], current_page: 1, last_page: 2, total: 7,
      resumen: { registros: 7, cajas: 21, a: 0, b: 21, c: 0 } };
    http.expectOne('/api/perdidas?page=1').flush(page);
    component.filters.patchValue({ buscar: 'LOT-0007', desde: '2026-10-01', hasta: '2026-10-08', calidad: 'B' });
    component.load(2);
    const get = http.expectOne(req => req.url === '/api/perdidas');
    expect(get.request.params.get('page')).toBe('2');
    expect(get.request.params.get('calidad')).toBe('B');
    expect(get.request.params.get('buscar')).toBe('LOT-0007');
    get.flush({ ...page, current_page: 2 });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Cajas perdidas');
    expect(fixture.nativeElement.textContent).toContain('21');
    component.filters.patchValue({ desde: '2026-10-09', hasta: '2026-10-01' });
    component.load(); http.expectNone(req => req.url === '/api/perdidas');
  });
});
