import { ReportColumn, ReportPage } from '../../../core/services/operations.service';

const plainDashes = (text: string) => text.replace(/[—–]/g, '-');

export function reportValue(value: unknown, type: string): string {
  if (value === null || value === undefined || value === '') return 'Sin registrar';
  if (type === 'dinero') return new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' }).format(Number(value));
  if (type === 'numero') return new Intl.NumberFormat('es-PE').format(Number(value));
  if (type === 'fecha') {
    const text = String(value);
    return text.slice(0, 10).split('-').reverse().join('/') + (text.length > 10 ? ' ' + text.slice(11, 16) : '');
  }
  return plainDashes(String(value));
}
export async function buildReportPdf(report: ReportPage, title: string, filters: string) {
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  pdf.setProperties({ title: plainDashes(title), author: 'Florencia', creator: 'Florencia' });
  let logo: Uint8Array | null = null;
  try {
    const response = await fetch('/logo-frutas.png');
    if (response.ok) logo = new Uint8Array(await response.arrayBuffer());
  } catch {
    logo = null;
  }
  const margin = 12;
  const width = pdf.internal.pageSize.getWidth() - margin * 2;
  const bottom = pdf.internal.pageSize.getHeight() - 18;
  const lineHeight = 3.6;
  let y = 0;
  const heading = () => {
    pdf.setTextColor(94, 114, 84); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(18);
    if (logo) pdf.addImage(logo, 'PNG', margin, 8, 16, 16);
    pdf.text('Florencia', logo ? margin + 20 : margin, 17);
    pdf.setTextColor(30, 38, 27); pdf.setFontSize(13); pdf.text(plainDashes(title), logo ? margin + 20 : margin, 25);
    pdf.setFont('helvetica', 'normal'); pdf.setFontSize(8); pdf.setTextColor(87, 105, 78);
    const lines = pdf.splitTextToSize(plainDashes(filters), width) as string[];
    pdf.text(lines, margin, 31);
    y = 34 + lines.length * lineHeight;
    y += 3;
  };
  const newPage = () => { pdf.addPage(); heading(); };
  const paragraph = (text: string, bold = false) => {
    pdf.setFont('helvetica', bold ? 'bold' : 'normal'); pdf.setFontSize(bold ? 10 : 8);
    const lines = pdf.splitTextToSize(plainDashes(text), width) as string[];
    for (const line of lines) {
      if (y + 6 > bottom) newPage();
      pdf.setTextColor(bold ? 173 : 87, bold ? 81 : 105, bold ? 55 : 78);
      pdf.setFont('helvetica', bold ? 'bold' : 'normal'); pdf.setFontSize(bold ? 10 : 8);
      pdf.text(line, margin, y + 4); y += 5;
    }
    y += 3;
  };
  const table = (columns: ReportColumn[], rows: Record<string, unknown>[], caption?: string, reserve = 0) => {
    const weights = columns.map(column => ['motivo', 'descripcion', 'lote'].includes(column.clave) ? 2.4 : column.clave === 'codigo' ? 2.8 : column.clave === 'fecha' ? 1.4 : ['contacto', 'responsable', 'categoria', 'fruta'].includes(column.clave) ? 1.6 : column.tipo === 'numero' ? .7 : 1);
    const totalWeight = weights.reduce((sum, value) => sum + value, 0);
    const widths = weights.map(weight => width * weight / totalWeight);
    const tableHeading = () => {
      if (caption) paragraph(caption, true);
      pdf.setFont('helvetica', 'bold'); pdf.setFontSize(8);
      const labels = columns.map((column, index) => pdf.splitTextToSize(plainDashes(column.titulo), widths[index] - 4) as string[]);
      const height = Math.max(9, ...labels.map(lines => lines.length * lineHeight + 4));
      pdf.setFillColor(237, 240, 234); pdf.rect(margin, y, width, height, 'F');
      pdf.setTextColor(51, 64, 46);
      let x = margin;
      labels.forEach((lines, index) => { pdf.text(lines, x + 2, y + 4.5); x += widths[index]; });
      y += height;
    };
    pdf.setFont('helvetica', 'normal'); pdf.setFontSize(8);
    const rowHeight = rows.reduce((total, row) => total + Math.max(8, ...columns.map((column, index) => {
      const lines = column.clave === 'codigo' ? 1 : pdf.splitTextToSize(reportValue(row[column.clave], column.tipo), widths[index] - 4).length;
      return lines * lineHeight + 4;
    })), 0);
    const blockHeight = rowHeight + 14 + (caption ? 11 : 0) + reserve;
    if (y + 35 > bottom || (blockHeight < bottom - 45 && y + blockHeight > bottom)) newPage();
    tableHeading();
    for (const row of rows) {
      pdf.setFont('helvetica', 'normal'); pdf.setFontSize(8);
      const cells = columns.map((column, index) => {
        const text = reportValue(row[column.clave], column.tipo);
        return column.clave === 'codigo' ? [text] : pdf.splitTextToSize(text, widths[index] - 4) as string[];
      });
      let offset = 0;
      const count = Math.max(...cells.map(lines => lines.length));
      while (offset < count) {
        let available = Math.floor((bottom - y - 4) / lineHeight);
        if (available < 1) { newPage(); tableHeading(); available = Math.floor((bottom - y - 4) / lineHeight); }
        const take = Math.min(available, count - offset);
        const height = Math.max(8, take * lineHeight + 4);
        pdf.setFont('helvetica', 'normal'); pdf.setFontSize(8);
        pdf.setTextColor(51, 64, 46); pdf.setDrawColor(214, 221, 209);
        let x = margin;
        cells.forEach((lines, index) => {
          const part = lines.slice(offset, offset + take);
          if (part.length) {
            const textWidth = columns[index].clave === 'codigo' ? pdf.getTextWidth(part[0]) : 0;
            pdf.setFontSize(textWidth > widths[index] - 4 ? Math.max(6, 8 * (widths[index] - 4) / textWidth) : 8);
            pdf.text(part, x + 2, y + 4.5);
            pdf.setFontSize(8);
          }
          x += widths[index];
        });
        pdf.line(margin, y + height, margin + width, y + height);
        y += height; offset += take;
      }
    }
    y += 5;
  };
  heading();
  if (report.data.length && report.columnas.length) table(report.columnas.filter(column => !['subtotal', 'costos'].includes(column.clave)), report.data);
  else paragraph('No hay registros para esta consulta.');
  const totals = [
    report.resumen.registros + ' registros',
    ...(report.resumen.cajas == null ? [] : [report.resumen.cajas + ' cajas']),
    ...(report.resumen.importe == null ? [] : [reportValue(report.resumen.importe, 'dinero')]),
  ].join(' · ');
  paragraph(totals, true);
  if (report.detalle_columnas?.length) {
    const purchase = report.filtros['tipo'] === 'compras';
    for (const row of report.data) {
      const caption = String(row['codigo']) + ' · ' + String(row['contacto'] ?? 'Sin registrar');
      const rows = (row['detalle'] ?? []) as Record<string, unknown>[];
      if (rows.length) table(report.detalle_columnas, rows, caption, 12);
      else { paragraph(caption, true); paragraph(purchase ? 'Precios sin registrar.' : 'Origen no registrado para este envío histórico.'); }
      if (purchase) paragraph('Subtotal registrado: ' + reportValue(row['subtotal'], 'dinero') + ' · Costos adicionales: ' + reportValue(row['costos'], 'dinero') + ' · Total: ' + reportValue(row['importe'], 'dinero'));
      else paragraph('Importe comercial: ' + reportValue(row['importe'], 'dinero') + '. Los movimientos incluyen salidas y devoluciones por lote.');
    }
  }
  const pages = pdf.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    pdf.setPage(page); pdf.setFont('helvetica', 'normal'); pdf.setFontSize(8); pdf.setTextColor(87, 105, 78);
    pdf.text('Generado: ' + plainDashes(report.generado) + ' · Hora de Lima', margin, bottom + 9);
    pdf.text(page + ' / ' + pages, margin + width, bottom + 9, { align: 'right' });
  }
  return pdf;
}
export async function downloadReportPdf(report: ReportPage, title: string, filters: string): Promise<void> {
  const pdf = await buildReportPdf(report, title, filters);
  pdf.save('florencia-' + String(report.filtros['tipo']) + '.pdf');
}
