export interface ShipmentReceipt {
  code: string;
  client: string;
  date: string;
  generatedAt: string;
  items: { fruit: string; category: string; quantity: number; unitPrice: number | null }[];
  freight: number;
  stowage: number;
  status?: string;
  subtotal?: number;
  total?: number;
}

/** Text remains selectable; rows wrap and continue on A4 pages. */
export async function createShipmentPdf(receipt: ShipmentReceipt): Promise<ArrayBuffer> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ format: 'a4', unit: 'mm', compress: true });
  let logo: Uint8Array | null = null;
  try {
    const response = await fetch('/logo-frutas.png');
    if (response.ok) logo = new Uint8Array(await response.arrayBuffer());
  } catch {
    // A missing brand asset must not prevent access to the shipment document.
  }
  const green = '#5e7254';
  const terracotta = '#ad5137';
  const ink = '#263023';
  const muted = '#52634a';
  const text = (value: string) => value.replace(/[\u0000-\u001f\u007f]/g, ' ').normalize('NFC');
  const money = (value: number) => `S/ ${value.toFixed(2)}`;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(receipt.date)
    ? receipt.date.split('-').reverse().join('/')
    : receipt.date;
  const subtotal = receipt.subtotal ?? receipt.items.reduce((sum, item) => sum + item.quantity * (item.unitPrice ?? 0), 0);
  const boxes = receipt.items.reduce((sum, item) => sum + item.quantity, 0);
  let y = 0;
  doc.setProperties({
    title: `Envío ${text(receipt.code)} - Florencia`,
    subject: 'Resumen del envío registrado',
    author: 'Florencia',
  });
  function heading(continued = false) {
    if (logo) doc.addImage(logo, 'PNG', 14, 10, 30, 30, 'florencia-logo', 'FAST');
    doc.setFont('helvetica', 'bold').setFontSize(22).setTextColor(green);
    doc.text('Florencia', logo ? 47 : 18, 28);
    doc.setDrawColor(green).setLineWidth(0.5).line(18, 43, 192, 43);
    doc.setTextColor(ink).setFontSize(18);
    doc.text(continued ? 'Resumen de envío (continuación)' : 'Resumen de envío', 18, 56);
    doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(muted);
    const codeLines = doc.splitTextToSize(`N.º de envío: ${text(receipt.code)}`, 174) as string[];
    doc.text(codeLines, 18, 64);
    y = 75 + (codeLines.length - 1) * 4;
  }
  function ensureSpace(height: number) {
    if (y + height > 264) {
      doc.addPage();
      heading(true);
    }
  }
  function tableHeading() {
    ensureSpace(14);
    doc.setFillColor('#edf0eb').rect(18, y, 174, 10, 'F');
    doc.setFont('helvetica', 'bold').setFontSize(9).setTextColor(green);
    doc.text('Fruta', 21, y + 6.5);
    doc.text('Calidad', 88, y + 6.5);
    doc.text('Cajas', 124, y + 6.5, { align: 'right' });
    doc.text('Precio/caja', 157, y + 6.5, { align: 'right' });
    doc.text('Subtotal', 189, y + 6.5, { align: 'right' });
    y += 10;
  }
  heading();
  doc.setFont('helvetica', 'bold').setTextColor(green).text('Cliente', 18, y);
  y += 6;
  doc.setFont('helvetica', 'normal').setTextColor(ink).setFontSize(11);
  const clientLines = doc.splitTextToSize(text(receipt.client), 174) as string[];
  for (const line of clientLines) {
    ensureSpace(6);
    doc.text(line, 18, y);
    y += 5;
  }
  y += 3;
  ensureSpace(15);
  doc
    .setFontSize(10)
    .setTextColor(muted)
    .text(`Fecha de envío: ${text(date)}`, 18, y);
  y += 12;
  if (receipt.status) {
    doc.text(`Estado: ${text(receipt.status)}`, 18, y);
    y += 7;
  }
  tableHeading();
  for (const item of receipt.items) {
    doc.setFont('helvetica', 'normal').setFontSize(10);
    const lines = doc.splitTextToSize(text(item.fruit), 62) as string[];
    const rowHeight = Math.max(14, lines.length * 5 + 8);
    if (rowHeight <= 174 && y + rowHeight > 264) {
      doc.addPage();
      heading(true);
      tableHeading();
    }
    // Continue very long names without clipping or dropping their text.
    let offset = 0;
    while (offset < lines.length) {
      if (y + 14 > 264) {
        doc.addPage();
        heading(true);
        tableHeading();
      }
      const count = Math.max(1, Math.floor((264 - y - 8) / 5));
      const part = lines.slice(offset, offset + count);
      const height = Math.max(14, part.length * 5 + 8);
      doc.setFont('helvetica', 'normal').setFontSize(10).setTextColor(ink);
      doc.text(part, 21, y + 8);
      if (offset === 0) {
        doc.text(text(item.category), 94, y + 8, { align: 'center' });
        doc.text(String(item.quantity), 124, y + 8, { align: 'right' });
        doc.text(item.unitPrice === null ? 'Sin registro' : money(item.unitPrice), 157, y + 8, { align: 'right' });
        doc.text(item.unitPrice === null ? 'Sin registro' : money(item.quantity * item.unitPrice), 189, y + 8, { align: 'right' });
      }
      y += height;
      doc.setDrawColor('#d2d9ce').setLineWidth(0.2).line(18, y, 192, y);
      offset += part.length;
    }
  }
  y += 12;
  ensureSpace(59);
  doc.setFont('helvetica', 'bold').setFontSize(11).setTextColor(green);
  doc.text(`Total de cajas: ${boxes}`, 18, y);
  doc.setFont('helvetica', 'normal').setFontSize(10).setTextColor(ink);
  for (const [label, amount] of [
    ['Subtotal', subtotal],
    ['Flete', receipt.freight],
    ['Estiba', receipt.stowage],
  ] as const) {
    doc.text(label, 120, y);
    doc.text(money(amount), 189, y, { align: 'right' });
    y += 8;
  }
  doc.setFillColor('#f5eae6').roundedRect(115, y - 2, 77, 16, 2, 2, 'F');
  doc.setFont('helvetica', 'bold').setFontSize(12).setTextColor(terracotta);
  doc.text('TOTAL', 120, y + 8);
  doc.text(money(receipt.total ?? subtotal + receipt.freight + receipt.stowage), 187, y + 8, { align: 'right' });
  const generated = new Intl.DateTimeFormat('es-PE', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'America/Lima',
  }).format(new Date(receipt.generatedAt));
  for (let page = 1; page <= doc.getNumberOfPages(); page++) {
    doc.setPage(page).setFont('helvetica', 'normal').setFontSize(8).setTextColor(muted);
    doc.setDrawColor('#d2d9ce').line(18, 277, 192, 277);
    doc.text(`Emitido el ${generated}`, 18, 284);
    doc.text(`Página ${page} de ${doc.getNumberOfPages()}`, 192, 284, { align: 'right' });
  }
  return doc.output('arraybuffer');
}
