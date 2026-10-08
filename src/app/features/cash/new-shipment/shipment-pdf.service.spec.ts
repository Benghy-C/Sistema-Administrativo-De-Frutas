import { TestBed } from '@angular/core/testing';
import { afterEach, vi } from 'vitest';
import { ShipmentPdfService } from './shipment-pdf.service';
import { createShipmentPdf } from './shipment-pdf';

describe('ShipmentPdfService', () => {
  afterEach(() => vi.restoreAllMocks());

  it('permite recuperar el documento cuando el navegador bloquea la pestaña', () => {
    const service = TestBed.inject(ShipmentPdfService);
    vi.spyOn(window, 'open').mockReturnValue(null);
    expect(service.reserveTab()).toBeNull();
    expect(service.open('blob:receipt')).toBe(false);
  });

  it('utiliza la pestaña reservada sin abrir otra después de la respuesta HTTP', () => {
    const service = TestBed.inject(ShipmentPdfService);
    const open = vi.spyOn(window, 'open');
    const replace = vi.fn();
    const tab = { closed: false, location: { replace } } as unknown as Window;
    expect(service.open('blob:receipt', tab)).toBe(true);
    expect(replace).toHaveBeenCalledWith('blob:receipt');
    expect(open).not.toHaveBeenCalled();
  });

  it('cierra la pestaña pendiente al cancelar el registro', () => {
    const close = vi.fn();
    TestBed.inject(ShipmentPdfService).close({ closed: false, close } as unknown as Window);
    expect(close).toHaveBeenCalledOnce();
  });

  it('produce un PDF real para el envío, con caracteres españoles', async () => {
    const buffer = await createShipmentPdf({
      code: 'V-PRUEBA',
      client: 'José Muñoz',
      date: '2026-10-08',
      generatedAt: '2026-10-08T20:00:00Z',
      items: [{ fruit: 'Plátano', category: 'A', quantity: 20, unitPrice: 12 }],
      freight: 45,
      stowage: 15,
    });
    expect(new TextDecoder().decode(buffer.slice(0, 5))).toBe('%PDF-');
    expect(buffer.byteLength).toBeGreaterThan(1500);
  });
});
