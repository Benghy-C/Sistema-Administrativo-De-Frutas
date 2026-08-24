import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { MaturationChamberService } from './maturation-chamber';

describe('MaturationChamberService', () => {
  let service: MaturationChamberService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [MaturationChamberService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(MaturationChamberService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('normaliza los lotes del endpoint real de cámara', () => {
    let lots: unknown[] = [];
    service.getLots().subscribe((response) => (lots = response));

    const request = http.expectOne('/api/camara/index');
    expect(request.request.method).toBe('GET');
    request.flush([[
      { id: 8, codigo: 'C-260820-001', provedor: 'Frutas del Norte', fruta: 'Plátano', cantidad: '12.00', fecha: '2026-08-20 10:30:00', estado: 1 },
    ]]);

    expect(lots).toEqual([{
      id: 8,
      codigo: 'C-260820-001',
      proveedor: 'Frutas del Norte',
      fruta: 'Plátano',
      cantidad: 12,
      fecha: '2026-08-20 10:30:00',
      estado: 1,
    }]);
  });

  it('calcula el resumen desde las cantidades reales por calidad', () => {
    let stats: unknown;
    service.getStats().subscribe((response) => (stats = response));

    const request = http.expectOne('/api/camara/cantidades');
    expect(request.request.method).toBe('GET');
    request.flush([[{ cantidada: '8', cantidadb: '3', cantidadc: '1', totallotes: '4' }]]);

    expect(stats).toEqual({ lotesRegistrados: 4, totalCajas: 12, categoriaA: 8, categoriaB: 3, categoriaC: 1 });
  });

  it('obtiene el detalle de un lote con su distribución de calidad', () => {
    let detail: unknown;
    service.getLotDetail(8).subscribe((response) => (detail = response));

    const request = http.expectOne('/api/camara/one-lote');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ p_id_lote: 8 });
    request.flush([[{ id: 8, codigo: 'C-260820-001', cantidad: '12', fruta: 'Plátano', tipoa: '8', tipob: '3', tipoc: '1', fecha: '2026-08-20 10:30:00' }]]);

    expect(detail).toEqual({ id: 8, codigo: 'C-260820-001', cantidad: 12, fruta: 'Plátano', tipoA: 8, tipoB: 3, tipoC: 1, fecha: '2026-08-20 10:30:00' });
  });
});
