import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AuthService } from '../../core/services/auth.service';
import { PettyCashService } from './petty-cash.service';

describe('PettyCashService', () => {
  let service: PettyCashService;
  let http: HttpTestingController;
  const expense = { s_monto: 15, s_desc: 'Taxi documentos', s_fecha: '2026-10-01 10:30:00', categoria_id: 1, operacion: 'ce321e26-f63e-4b32-9642-55daf2a2804a' };
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(),
      { provide: AuthService, useValue: { currentUser: () => ({ id: 7 }) } }] });
    service = TestBed.inject(PettyCashService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => { http.verify(); localStorage.clear(); });
  it('consulta ambos extremos del período con categoría y descripción', () => {
    service.listExpenses({ desde: '2026-10-01', hasta: '2026-10-15', categoria_id: '1', buscar: 'Taxi' }).subscribe(rows => {
      expect(rows[0].category).toBe('Transporte'); expect(rows[0].amount).toBe(15);
    });
    const request = http.expectOne('/api/cajachica/show');
    expect(request.request.body).toEqual({ s_fecha_ini: '2026-10-01 00:00:00', s_fecha_fin: '2026-10-15 23:59:59.999999', categoria_id: 1, buscar: 'Taxi' });
    request.flush([[{ id: 1, descri: 'Taxi documentos', monto: '15', fecha_regi: expense.s_fecha, categoria: 'Transporte' }]]);
  });
  it('conserva la misma operación tras perder la respuesta y la recupera al recargar', () => {
    service.createExpense(expense).subscribe({ error: () => {} });
    http.expectOne('/api/cajachica/store').error(new ProgressEvent('error'));
    expect(service.pending()).toEqual(expense);
    expect(() => service.createExpense({ ...expense, s_monto: 20 })).toThrow('pendiente');
    TestBed.inject(PettyCashService).createExpense(service.pending()!).subscribe(response => expect(response.numid).toBe(9));
    const retry = http.expectOne('/api/cajachica/store');
    expect(retry.request.body).toEqual(expense);
    retry.flush([[[{ error: 0, numid: 9 }]]].flat());
    expect(service.pending()).toBeNull();
  });
  it('no interpreta una respuesta sin ID como confirmación', () => {
    service.createExpense(expense).subscribe({ error: error => expect(error.message).toContain('confirmación') });
    http.expectOne('/api/cajachica/store').flush([[{ error: 0, numid: 0 }]]);
    expect(service.pending()).toEqual(expense);
  });
  it('permite corregir un gasto rechazado por validación', () => {
    service.createExpense(expense).subscribe({ error: () => {} });
    http.expectOne('/api/cajachica/store').flush({ errors: { categoria_id: ['Inactiva'] } }, { status: 422, statusText: 'Unprocessable' });
    expect(service.pending()).toBeNull();
  });
});
