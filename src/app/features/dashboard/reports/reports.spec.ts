import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { OperationsService } from '../../../core/services/operations.service';
import { Reports } from './reports';
import { reportValue } from './report-pdf';
import { vi } from 'vitest';

describe('Reportes filtrados', () => {
  const service = { report: vi.fn(), reportCatalogs: () => of({ proveedores: [], clientes: [], categorias: [] }) };
  beforeEach(() => {
    service.report.mockReturnValue(of({ data: [], total: 0, current_page: 1, last_page: 1, columnas: [], resumen: { registros: 0, cajas: 0, importe: 0 }, nota: '', filtros: {}, generado: '' }));
    TestBed.configureTestingModule({ imports: [Reports], providers: [{ provide: OperationsService, useValue: service }] });
  });
  it('consulta existencias actuales sin limitar por fecha de ingreso por defecto', () => {
    const page = TestBed.createComponent(Reports).componentInstance as any;
    page.filters.controls.tipo.setValue('existencias'); page.changeKind();
    expect(service.report).toHaveBeenLastCalledWith(expect.objectContaining({ tipo: 'existencias', desde: '', hasta: '' }));
  });
  it('pagina con los filtros de la consulta aplicada aunque el formulario se cambie', () => {
    const page = TestBed.createComponent(Reports).componentInstance as any;
    page.filters.controls.buscar.setValue('Otra búsqueda'); page.load(2);
    expect(service.report).toHaveBeenLastCalledWith(expect.objectContaining({ buscar: '', page: 2 }));
  });
  it('distingue un precio ausente de un precio explícitamente igual a cero', () => {
    expect(reportValue(null, 'dinero')).toBe('Sin registrar');
    expect(reportValue(0, 'dinero')).toContain('0.00');
  });
});
