import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { vi } from 'vitest';
import { OperationsService } from '../../core/services/operations.service';
import { CategoryManager } from './category-manager';

describe('Gestión de categorías', () => {
  const service = { saveCategory: vi.fn() };
  beforeEach(() => {
    service.saveCategory.mockReset();
    TestBed.configureTestingModule({ imports: [CategoryManager], providers: [{ provide: OperationsService, useValue: service }] });
  });

  it('edita la categoría existente y conserva el estado mientras se guarda', () => {
    const response = new Subject<unknown>();
    service.saveCategory.mockReturnValue(response);
    const fixture = TestBed.createComponent(CategoryManager);
    fixture.detectChanges();
    const page = fixture.componentInstance as any;
    page.edit({ id: 7, nombre: 'Transporte', activa: false });
    page.form.patchValue({ nombre: ' Transporte local ' });
    page.save();
    page.save();
    expect(service.saveCategory).toHaveBeenCalledExactlyOnceWith({ id: 7, nombre: 'Transporte local', activa: false });
    const event = new Event('cancel', { cancelable: true });
    page.close(event);
    expect(event.defaultPrevented).toBe(true);
    expect(page.editing()).toBe(7);
    response.next({});
    response.complete();
    expect(page.editing()).toBeNull();
    expect(page.saving()).toBe(false);
    expect(page.success()).toBe('Categoría guardada.');
  });

  it('conserva la edición y libera el formulario si falla el guardado', () => {
    const response = new Subject<unknown>();
    service.saveCategory.mockReturnValue(response);
    const page = TestBed.createComponent(CategoryManager).componentInstance as any;
    page.edit({ id: 7, nombre: 'Transporte', activa: true });
    page.save();
    response.error(new Error('No disponible'));
    expect(page.saving()).toBe(false);
    expect(page.editing()).toBe(7);
    expect(page.form.getRawValue().nombre).toBe('Transporte');
    expect(page.error()).not.toBe('');
  });
});
