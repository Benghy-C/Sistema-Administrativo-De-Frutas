import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { AdministrationPage } from './administration-page';

describe('AdministrationPage', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdministrationPage],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function createPage() {
    const fixture = TestBed.createComponent(AdministrationPage);
    fixture.detectChanges();
    http.expectOne('/api/provedor/index').flush([[]]);
    fixture.detectChanges();
    return fixture;
  }

  it('expone las secciones como pestañas accesibles', () => {
    const fixture = createPage();
    const tabs = fixture.nativeElement.querySelectorAll('[role="tab"]') as NodeListOf<HTMLButtonElement>;

    expect(fixture.nativeElement.querySelector('[role="tablist"]')).not.toBeNull();
    expect(tabs).toHaveLength(3);
    expect(tabs[0].getAttribute('aria-selected')).toBe('true');
    expect(tabs[0].getAttribute('aria-controls')).toBe('administration-providers-panel');
    expect(fixture.nativeElement.querySelector('[role="tabpanel"]')?.id).toBe('administration-providers-panel');
  });

  it('cambia de pestaña con flecha y carga sus clientes', () => {
    const fixture = createPage();
    const tabList = fixture.nativeElement.querySelector('[role="tablist"]') as HTMLElement;

    tabList.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    fixture.detectChanges();
    http.expectOne('/api/cliente/listar').flush([[]]);
    fixture.detectChanges();

    const selected = fixture.nativeElement.querySelector('[role="tab"][aria-selected="true"]') as HTMLButtonElement;
    expect(selected.textContent?.trim()).toBe('Clientes');
    expect(fixture.nativeElement.querySelector('[role="tabpanel"]')?.id).toBe('administration-clients-panel');
  });

  it('explica si la fecha de inscripción está incompleta o es futura', () => {
    const fixture = createPage();
    const component = fixture.componentInstance as any;

    component.providerRegistrationDateError.set('incomplete');
    expect(component.providerRegistrationDateErrorMessage()).toBe('Completa la fecha de inscripción.');

    component.providerRegistrationDateError.set('future');
    expect(component.providerRegistrationDateErrorMessage()).toBe('La fecha de inscripción no puede ser futura.');
  });
});
