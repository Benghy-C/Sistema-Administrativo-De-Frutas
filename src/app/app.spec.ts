import { TestBed } from '@angular/core/testing';
import { App } from './app';
import { NavigationCancel, NavigationEnd, Router, provideRouter } from '@angular/router';
import { DOCUMENT } from '@angular/common';
import { Subject } from 'rxjs';

describe('App', () => {
  const events = new Subject<NavigationCancel | NavigationEnd>();
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter([])],
    }).compileComponents();
    vi.spyOn(TestBed.inject(Router), 'events', 'get').mockReturnValue(events);
  });

  it('debe crear la aplicación', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('debe mostrar el contenedor de rutas', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('router-outlet')).toBeTruthy();
  });

  it('mantiene la carga durante una redirección y la retira cuando aparece la página', () => {
    const document = TestBed.inject(DOCUMENT);
    const loading = document.createElement('div');
    loading.id = 'app-startup';
    document.body.appendChild(loading);
    TestBed.createComponent(App);
    events.next(new NavigationCancel(1, '/caja/pedidos', 'Redirect'));
    expect(document.getElementById('app-startup')).toBe(loading);
    events.next(new NavigationEnd(2, '/login', '/login'));
    expect(document.getElementById('app-startup')).toBeNull();
  });
});
