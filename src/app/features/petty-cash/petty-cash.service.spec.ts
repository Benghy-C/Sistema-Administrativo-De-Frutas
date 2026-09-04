import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { PettyCashService } from './petty-cash.service';

describe('PettyCashService', () => {
  let service: PettyCashService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(PettyCashService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('consulta los gastos del día completo con el contrato del backend', () => {
    service.listExpenses('2026-09-04').subscribe((expenses) => {
      expect(expenses).toEqual([{ id: 4, dateTime: '2026-09-04 10:30:00', description: 'Almuerzo', amount: 25.5 }]);
    });

    const request = http.expectOne('/api/cajachica/show');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ s_fecha_ini: '2026-09-04 00:00:00', s_fecha_fin: '2026-09-04 23:59:59.999999' });
    request.flush([[{ id: 4, descri: 'Almuerzo', monto: '25.50', fecha_regi: '2026-09-04 10:30:00' }]]);
  });

  it('registra un gasto y expone la respuesta interna del backend', () => {
    const expense = { s_monto: 25.5, s_desc: 'Almuerzo', s_id_user: 7, s_fecha: '2026-09-04 10:30:00' };
    service.createExpense(expense).subscribe((response) => expect(response.error).toBe(0));

    const request = http.expectOne('/api/cajachica/store');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(expense);
    request.flush([[{ mensa: 'Compra chica registrado correctamente', error: 0, numid: 0 }]]);
  });
});
