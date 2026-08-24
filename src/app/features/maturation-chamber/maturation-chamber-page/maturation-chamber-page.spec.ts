import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { MaturationChamberPageComponent } from './maturation-chamber-page';

describe('MaturationChamberPageComponent', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MaturationChamberPageComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function createPage() {
    const fixture = TestBed.createComponent(MaturationChamberPageComponent);
    fixture.detectChanges();
    http.expectOne('/api/camara/index').flush([[
      { id: 1, codigo: 'C-260820-001', provedor: 'Frutas del Norte', fruta: 'Plátano', cantidad: 12, fecha: '2026-08-20 10:30:00', estado: 1 },
      { id: 2, codigo: 'C-260819-001', provedor: 'Mercados Rosa', fruta: 'Palta', cantidad: 8, fecha: '2026-08-19 08:00:00', estado: 0 },
    ]]);
    http.expectOne('/api/camara/cantidades').flush([[{ cantidada: 12, cantidadb: 6, cantidadc: 2, totallotes: 2 }]]);
    http.expectOne('/api/provedor/index').flush([[{ id: 1, nombre: 'Frutas del Norte', estado: 1 }]]);
    fixture.detectChanges();
    return fixture;
  }

  it('muestra los datos reales de cámara y filtra los lotes localmente', () => {
    const fixture = createPage();
    expect(fixture.nativeElement.querySelectorAll('tbody tr')).toHaveLength(2);
    expect(fixture.nativeElement.textContent).toContain('20');
    expect(fixture.nativeElement.textContent).toContain('LOT-0001');
    expect(fixture.nativeElement.querySelector('th.actions-column')?.textContent.trim()).toBe('Acciones');
    expect(fixture.nativeElement.querySelector('.actions-cell .order-action')?.disabled).toBe(false);

    const search = fixture.nativeElement.querySelector('input[type="search"]') as HTMLInputElement;
    search.value = 'palta';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('tbody tr')).toHaveLength(1);
    expect(fixture.nativeElement.textContent).toContain('Mercados Rosa');
  });

  it('solicita y muestra el detalle al pulsar el ojo', () => {
    const fixture = createPage();
    (fixture.nativeElement.querySelector('.actions-cell .order-action') as HTMLButtonElement).click();

    const request = http.expectOne('/api/camara/one-lote');
    expect(request.request.body).toEqual({ p_id_lote: 1 });
    request.flush([[{ id: 1, codigo: 'C-260820-001', cantidad: 12, fruta: 'Plátano', tipoa: 8, tipob: 3, tipoc: 1, fecha: '2026-08-20 10:30:00' }]]);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.lot-detail-dialog')?.textContent).toContain('Distribución por categoría');
    expect(fixture.nativeElement.querySelector('.lot-detail-dialog')?.textContent).toContain('Plátano');
  });
});
