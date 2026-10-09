import { describe, expect, it, vi } from 'vitest';
import { ReportPage } from '../../../core/services/operations.service';
import { buildReportPdf } from './report-pdf';

function report(): ReportPage {
  return {
    data: [{ codigo: 'C-001', contacto: 'Proveedor', cajas: 4, importe: 53, subtotal: 48, costos: 5,
      detalle: [{ fruta: 'Platano', calidad: 'A', cajas: 4, precio: 12, subtotal: 48 }, { fruta: 'Platano', calidad: 'B', cajas: 0, precio: null, subtotal: null }] }],
    columnas: [{ clave: 'codigo', titulo: 'Pedido', tipo: 'texto' }, { clave: 'importe', titulo: 'Total', tipo: 'dinero' }],
    detalle_columnas: [{ clave: 'calidad', titulo: 'Calidad', tipo: 'texto' }, { clave: 'precio', titulo: 'Precio por caja', tipo: 'dinero' }],
    current_page: 1, last_page: 1, total: 1, resumen: { registros: 1, cajas: 4, importe: 53 },
    nota: '', filtros: { tipo: 'compras' }, generado: '2026-10-09 12:00:00',
  };
}

describe('Exportación PDF de reportes', () => {
  it('incluye precios desconocidos, costos, totales, filtros y generación', async () => {
    const pdf = await buildReportPdf(report(), 'Reporte de compras', 'Proveedor: Ejemplo');
    const output = pdf.output();
    for (const text of ['C-001', 'Sin registrar', 'Costos adicionales', '53.00', 'Proveedor: Ejemplo', 'Generado:']) expect(output).toContain(text);
  });

  it('incluye el logo, mantiene el pedido completo y usa guiones simples', async () => {
    const data = report();
    data.data[0]['codigo'] = 'C-261008-182527';
    data.nota = 'Los importes corresponden a los registros y estados seleccionados.';
    const logo = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNYG2gOAALkATY5bHQrAAAAAElFTkSuQmCC'), character => character.charCodeAt(0));
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, arrayBuffer: async () => logo.buffer }));
    try {
      const output = (await buildReportPdf(data, 'Reporte de compras', 'Período: 01/10/2026 — 09/10/2026')).output();
      expect(output).toContain('/Subtype /Image');
      expect(output).toContain('C-261008-182527');
      expect(output).toContain('01/10/2026 - 09/10/2026');
      expect(output).not.toContain('Unidades:');
      expect(output).not.toContain('Los importes corresponden');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('incluye varios lotes y el origen desconocido de envíos históricos', async () => {
    const data = report();
    data.filtros = { tipo: 'envios' };
    data.detalle_columnas = [{ clave: 'lote', titulo: 'Lote', tipo: 'texto' }, { clave: 'cajas', titulo: 'Salidas', tipo: 'numero' }];
    data.data = [{ codigo: 'ENV-000001', contacto: 'Cliente', importe: 53, detalle: [{ lote: 'LOT-0024', cajas: 2 }, { lote: 'LOT-0025', cajas: 2 }] }, { codigo: 'ENV-000002', contacto: 'Cliente', importe: 53, detalle: [] }];
    const output = (await buildReportPdf(data, 'Reporte de envios', 'Todas las fechas')).output();
    expect(output).toContain('LOT-0024');
    expect(output).toContain('LOT-0025');
    expect(output).toContain('Origen no registrado');
  });

  it('continúa textos de una misma fila en varias páginas sin perder su final', async () => {
    const data = report();
    data.detalle_columnas = [];
    data.columnas = [{ clave: 'descripcion', titulo: 'Descripción', tipo: 'texto' }];
    data.data = [{ descripcion: 'Detalle extenso '.repeat(3000) + 'FINAL_DEL_REGISTRO' }];
    const pdf = await buildReportPdf(data, 'Reporte', 'Todas las fechas');
    expect(pdf.getNumberOfPages()).toBeGreaterThan(1);
    expect(pdf.output()).toContain('FINAL_DEL_REGISTRO');
  });
});
