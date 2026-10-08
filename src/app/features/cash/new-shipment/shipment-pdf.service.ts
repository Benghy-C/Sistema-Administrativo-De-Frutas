import { Injectable } from '@angular/core';
import { createShipmentPdf, ShipmentReceipt } from './shipment-pdf';

@Injectable({ providedIn: 'root' })
export class ShipmentPdfService {
  reserveTab(): Window | null {
    try {
      const tab = window.open('about:blank', '_blank');
      if (tab) {
        tab.opener = null;
        tab.document.title = 'Preparando resumen de envío | Florencia';
        const message = tab.document.createElement('p');
        message.textContent =
          'Florencia · Preparando el resumen de envío. Se abrirá cuando el registro sea confirmado.';
        message.style.cssText = 'font:16px/1.6 system-ui;color:#52634a;margin:48px;max-width:600px';
        tab.document.body.append(message);
      }
      return tab;
    } catch {
      return null;
    }
  }

  async create(receipt: ShipmentReceipt): Promise<string> {
    const buffer = await createShipmentPdf(receipt);
    return URL.createObjectURL(new Blob([buffer], { type: 'application/pdf' }));
  }

  open(url: string, tab: Window | null = null): boolean {
    try {
      const target = tab && !tab.closed ? tab : this.reserveTab();
      if (!target) return false;
      target.location.replace(url);
      return true;
    } catch {
      this.close(tab);
      return false;
    }
  }

  close(tab: Window | null): void {
    try {
      if (tab && !tab.closed) tab.close();
    } catch {
      /* Already closed by the browser. */
    }
  }
  release(url: string): void {
    URL.revokeObjectURL(url);
  }
}
