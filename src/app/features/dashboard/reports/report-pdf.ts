import { ReportPage } from '../../../core/services/operations.service';

export function reportValue(value: unknown, type: string): string {
  if (value === null || value === undefined || value === '') return 'Sin registrar';
  if (type === 'dinero') return new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' }).format(Number(value));
  if (type === 'numero') return new Intl.NumberFormat('es-PE').format(Number(value));
  if (type === 'fecha') {
    const text = String(value);
    return text.slice(0, 10).split('-').reverse().join('/') + (text.length > 10 ? ' ' + text.slice(11, 16) : '');
  }
  return String(value);
}
export async function buildReportPdf(report: ReportPage, title: string, filters: string) {
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const margin = 12;
  const width = pdf.internal.pageSize.getWidth() - margin * 2;
  const bottom = pdf.internal.pageSize.getHeight() - 14;
  const weights = report.columnas.map(column => ['motivo', 'descripcion'].includes(column.clave) ? 2.4 : ['contacto', 'responsable', 'categoria'].includes(column.clave) ? 1.6 : 1);
  const weightTotal = weights.reduce((a, b) => a + b, 0);
  const widths = weights.map(value => width * value / weightTotal);
  let y = 0;
  const heading = () => {
    pdf.setTextColor(94, 114, 84); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(18);
    pdf.text('Florencia', margin, 17);
    pdf.setTextColor(30, 38, 27); pdf.setFontSize(13); pdf.text(title, margin, 25);
    pdf.setFont('helvetica', 'normal'); pdf.setFontSize(8); pdf.setTextColor(87, 105, 78);
    const lines = pdf.splitTextToSize(filters, width);
    pdf.text(lines, margin, 31);
    y = 34 + lines.length * 3.5;
    pdf.setFillColor(237, 240, 234); pdf.rect(margin, y, width, 10, 'F');
    let x = margin;
    pdf.setFont('helvetica', 'bold'); pdf.setFontSize(7.5); pdf.setTextColor(51, 64, 46);
    report.columnas.forEach((column, i) => {
      pdf.text(pdf.splitTextToSize(column.titulo, widths[i] - 3), x + 1.5, y + 4);
      x += widths[i];
    });
    y += 10;
  };
  heading();
  pdf.setFontSize(7.5);
  for (const row of report.data) {
    pdf.setFont('helvetica', 'normal');
    const cells = report.columnas.map((column, i) =>
      pdf.splitTextToSize(reportValue(row[column.clave], column.tipo), widths[i] - 3) as string[],
    );
    const height = Math.max(9, ...cells.map(lines => lines.length * 3.4 + 4));
    if (y + height > bottom - 12) { pdf.addPage(); heading(); }
    let x = margin;
    pdf.setFont('helvetica', 'normal'); pdf.setTextColor(51, 64, 46); pdf.setDrawColor(214, 221, 209);
    cells.forEach((lines, i) => { pdf.text(lines, x + 1.5, y + 4.5); x += widths[i]; });
    pdf.line(margin, y + height, margin + width, y + height);
    y += height;
  }
  const totals = [
    report.resumen.registros + ' registros',
    ...(report.resumen.cajas == null ? [] : [report.resumen.cajas + ' cajas']),
    ...(report.resumen.importe == null ? [] : [reportValue(report.resumen.importe, 'dinero')]),
  ].join(' · ');
  const note = pdf.splitTextToSize(report.nota, width);
  if (y + note.length * 3.5 + 17 > bottom) { pdf.addPage(); heading(); }
  pdf.setFont('helvetica', 'bold'); pdf.setTextColor(173, 81, 55); pdf.setFontSize(10);
  pdf.text(totals, margin, y + 8);
  pdf.setFont('helvetica', 'normal'); pdf.setTextColor(87, 105, 78); pdf.setFontSize(8);
  pdf.text(note, margin, y + 14);
  const pages = pdf.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    pdf.setPage(page); pdf.setFontSize(8); pdf.setTextColor(87, 105, 78);
    pdf.text('Generado: ' + report.generado + ' · Hora de Lima', margin, bottom + 5);
    pdf.text(page + ' / ' + pages, margin + width, bottom + 5, { align: 'right' });
  }
  return pdf;
}

export async function downloadReportPdf(report: ReportPage, title: string, filters: string): Promise<void> {
  const pdf = await buildReportPdf(report, title, filters);
  pdf.save('florencia-' + String(report.filtros['tipo']) + '.pdf');
}