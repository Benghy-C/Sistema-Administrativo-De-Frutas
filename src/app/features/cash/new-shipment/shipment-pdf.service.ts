import { Injectable } from '@angular/core';
import { createShipmentPdf, ShipmentReceipt } from './shipment-pdf';
import { shipmentPdfLoadingContent, shipmentPdfLoadingStyles } from './shipment-pdf-loading';

@Injectable({ providedIn: 'root' })
export class ShipmentPdfService {
  reserveTab(): Window | null {
    try {
      const tab = window.open('about:blank', '_blank');
      if (tab) {
        tab.opener = null;
        tab.document.title = 'Preparando PDF | Florencia';
        tab.document.documentElement.lang = 'es';
        const viewport = tab.document.createElement('meta');
        viewport.name = 'viewport';
        viewport.content = 'width=device-width, initial-scale=1';
        const styles = tab.document.createElement('style');
        styles.textContent = shipmentPdfLoadingStyles;
        tab.document.head.append(viewport, styles);
        tab.document.body.innerHTML = shipmentPdfLoadingContent;
        const logo = tab.document.querySelector('img');
        if (logo) logo.src = new URL('logo-frutas.png', document.baseURI).href;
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
