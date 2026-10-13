import { NumericInput } from '../../../core/numeric-input';
import { decimalAmount, wholeBoxes, trimmedRequired, confirmDiscard } from '../../../core/form-validation';
import { limaDateTime } from '../../../core/services/operations.service';
import { FormFeedback } from '../../../core/form-feedback';
import { HttpErrorResponse } from '@angular/common/http';
import { afterRenderEffect, Component, computed, DestroyRef, ElementRef, inject, signal, ChangeDetectionStrategy, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Subject, finalize, takeUntil } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { TableSkeleton } from '../../../core/components/table-skeleton/table-skeleton';
import { AdministrationService, ClientRecord } from '../../administration/administration.service';
import { SaleRequest } from '../new-shipment/new-shipment.service';
import { ShipmentAction, ShipmentChange, ShipmentDetail, ShipmentPage, ShipmentsService } from './shipments.service';
import { formatShipmentNumber } from './shipment-number';
import { ShipmentPdfService } from '../new-shipment/shipment-pdf.service';
import { ShipmentReceipt } from '../new-shipment/shipment-pdf';

@Component({
  selector: 'app-shipment-list',
  imports: [NumericInput, FormFeedback, ReactiveFormsModule, TableSkeleton],
  templateUrl: './shipment-list.html',
  styleUrls: ['../orders/orders-page.scss', './shipment-list.scss', './shipment-result.scss', '../../../core/styles/select-fields.scss', '../../../core/styles/list-density.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ShipmentList {
  private readonly service = inject(ShipmentsService);
  private readonly pdf = inject(ShipmentPdfService);
  private pdfUrl: string | null = null;
  protected readonly pdfBusy = signal(false);
  protected readonly pdfMessage = signal('');
  private readonly auth = inject(AuthService);
  private readonly administration = inject(AdministrationService);
  private readonly builder = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly reload = new Subject<void>();
  private readonly detailReload = new Subject<void>();
  protected readonly page = signal<ShipmentPage | null>(null);
  protected readonly pageNumbers = computed(() =>
    Array.from({ length: this.page()?.last_page ?? 0 }, (_, index) => index + 1),
  );
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly detail = signal<ShipmentDetail | null>(null);
  protected readonly detailSubtotal = computed(() =>
    this.detail()?.detalles.reduce((total, row) => total + Number(row.subtotal), 0) ?? 0,
  );
  protected readonly dialogOpen = signal(false);
  private readonly dialog = viewChild<ElementRef<HTMLDialogElement>>('shipmentDetailDialog');
  protected readonly detailLoading = signal(false);
  protected readonly detailError = signal('');
  protected readonly action = signal<ShipmentAction | null>(null);
  protected readonly saving = signal(false);
  protected readonly actionError = signal('');
  protected readonly result = signal<{ id: number; code: string; title: string; message: string } | null>(null);
  protected readonly pending = signal(false);
  protected readonly clients = signal<ClientRecord[]>([]);
  protected readonly qualities = ['A', 'B', 'C'] as const;
  protected readonly shipmentNumber = formatShipmentNumber;
  protected readonly canEdit = computed(() => this.auth.hasPermission('update-venta'));
  protected readonly canCancel = computed(() => this.auth.hasPermission('delete-venta'));
  protected readonly filters = this.builder.nonNullable.group({ buscar: '', desde: '', hasta: '', estado: '' });
  protected readonly edit = this.builder.nonNullable.group({
    client: ['', Validators.required],
    date: ['', [Validators.required, control => control.value > limaDateTime().slice(0, 10) ? { futureDate: true } : null]],
    freight: [0, [Validators.required, decimalAmount(999999999)]],
    stowage: [0, [Validators.required, decimalAmount(999999999)]],
    A: [0, wholeBoxes], B: [0, wholeBoxes], C: [0, wholeBoxes],
    priceA: [0, decimalAmount(999999)], priceB: [0, decimalAmount(999999)], priceC: [0, decimalAmount(999999)],
    reason: ['', [trimmedRequired, Validators.minLength(3), Validators.maxLength(500)]], returnConfirmed: false, outboundConfirmed: false,
  });
  protected readonly returns = signal<Record<number, number>>({});
  protected readonly returnLots = computed(() => this.detail()?.lotes.filter(lot => lot.cantidad > lot.devuelta) ?? []);
  protected readonly returnedQuantity = computed(() =>
    Object.values(this.returns()).reduce((total, quantity) => total + quantity, 0),
  );
  protected readonly returnError = computed(() => {
    for (const [id, quantity] of Object.entries(this.returns())) {
      const lot = this.returnLots().find(lot => lot.id === Number(id));
      if (!lot || !Number.isInteger(quantity) || quantity < 0 || quantity > lot.cantidad - lot.devuelta) {
        return lot ? `Indica cajas enteras entre 0 y ${lot.cantidad - lot.devuelta} para este lote.` : 'El lote ya no está disponible. Actualiza el detalle del envío.';
      }
    }
    return this.action() === 'devolver' && this.returnedQuantity() === 0
      ? 'Indica al menos una caja devuelta para registrar la devolución.' : '';
  });
  private readonly currency = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' });

  constructor() {
    this.destroyRef.onDestroy(() => this.releasePdf());
    afterRenderEffect(() => {
      const dialog = this.dialog()?.nativeElement;
      if (!dialog) return;
      if (this.dialogOpen() && !dialog.open) dialog.showModal();
      if (!this.dialogOpen() && dialog.open) dialog.close();
      if (this.result() && dialog.open) {
        dialog.querySelector<HTMLButtonElement>('[data-result-primary]')?.focus();
      }
    });
    this.load();
    try {
      const pending = this.service.pending();
      if (pending) { this.pending.set(true); this.open(pending.id); }
    } catch (error) { this.error.set(this.message(error)); }
  }

  protected load(page = 1): void {
    const filters = this.filters.getRawValue();
    if (filters.desde && filters.hasta && filters.desde > filters.hasta) {
      this.error.set('La fecha de inicio no puede ser posterior a la fecha de fin.');
      return;
    }
    this.reload.next(); this.loading.set(true); this.error.set('');
    this.service.list({ ...filters, page }).pipe(
      takeUntil(this.reload), takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loading.set(false)),
    ).subscribe({ next: page => this.page.set(page), error: error => this.error.set(this.message(error)) });
  }

  protected clear(): void {
    this.filters.reset({ buscar: '', desde: '', hasta: '', estado: '' }); this.load();
  }

  protected open(id: number): void {
    if (this.saving()) return;
    this.result.set(null);
    this.releasePdf();
    this.pdfMessage.set('');
    this.dialogOpen.set(true);
    this.detailReload.next(); this.detail.set(null); this.action.set(null);
    this.detailLoading.set(true); this.detailError.set(''); this.actionError.set('');
    this.service.detail(id).pipe(
      takeUntil(this.detailReload), takeUntilDestroyed(this.destroyRef),
      finalize(() => this.detailLoading.set(false)),
    ).subscribe({ next: detail => this.detail.set(detail), error: error => this.detailError.set(this.message(error)) });
  }

  protected async cancelAction(): Promise<void> {
    if (this.saving() || this.pending() || !(await confirmDiscard(this.edit.dirty || this.returnedQuantity() > 0))) return;
    this.edit.markAsPristine();
    this.action.set(null);
  }

  protected async closeDetail(event?: Event): Promise<void> {
    event?.preventDefault();
    if (this.saving()) return;
    if (this.action() && !(await confirmDiscard(this.edit.dirty || this.returnedQuantity() > 0))) return;
    this.releasePdf();
    this.detailReload.next();
    this.dialogOpen.set(false);
    this.result.set(null);
    this.detail.set(null);
    this.action.set(null);
    this.detailError.set('');
  }

  protected async exportPdf(download = false): Promise<void> {
    const detail = this.detail();
    if (!detail || this.pdfBusy() || this.saving() || this.pending()) return;
    const tab = download ? null : this.pdf.reserveTab();
    this.pdfBusy.set(true);
    this.pdfMessage.set('');
    const receipt: ShipmentReceipt = {
      code: detail.venta.numero_envio ?? formatShipmentNumber(detail.venta.pk_venta),
      client: detail.venta.cliente ?? 'Cliente sin registro',
      date: detail.venta.fecha_registro.slice(0, 10),
      generatedAt: new Date().toISOString(),
      status: detail.venta.estado === 0 ? 'Cancelado' : 'Registrado',
      subtotal: this.detailSubtotal(),
      total: Number(detail.venta.total_ven),
      freight: Number(detail.venta.cost_flete),
      stowage: Number(detail.venta.cost_estiva),
      items: detail.detalles.flatMap(row => [
        { fruit: row.fruta, category: 'A', quantity: Number(row.canta), unitPrice: row.precia === null ? null : Number(row.precia) },
        { fruit: row.fruta, category: 'B', quantity: Number(row.cantb), unitPrice: row.precib === null ? null : Number(row.precib) },
        { fruit: row.fruta, category: 'C', quantity: Number(row.cantc), unitPrice: row.precic === null ? null : Number(row.precic) },
      ].filter(item => item.quantity > 0)),
    };
    try {
      const url = this.pdfUrl ?? await this.pdf.create(receipt);
      if (this.destroyRef.destroyed || this.detail() !== detail) {
        this.pdf.release(url);
        this.pdf.close(tab);
        return;
      }
      this.pdfUrl = url;
      if (download) {
        const link = document.createElement('a');
        link.href = url;
        link.download = `${receipt.code}.pdf`;
        link.click();
      } else if (!this.pdf.open(url, tab)) {
        this.pdfMessage.set('El navegador bloqueó la pestaña. Puedes descargar el PDF.');
      }
    } catch {
      this.pdf.close(tab);
      if (!this.destroyRef.destroyed && this.detail() === detail) {
        this.pdfMessage.set('No se pudo generar el PDF. Vuelve a intentarlo.');
      }
    } finally {
      if (!this.destroyRef.destroyed) this.pdfBusy.set(false);
    }
  }

  private releasePdf(): void {
    if (this.pdfUrl) this.pdf.release(this.pdfUrl);
    this.pdfUrl = null;
  }

  protected begin(action: ShipmentAction): void {
    const detail = this.detail(); const row = detail?.detalles[0];
    if (!detail || !row || this.pending()) return;
    this.edit.reset({
      client: String(detail.venta.id_clie), date: detail.venta.fecha_registro.slice(0, 10),
      freight: Number(detail.venta.cost_flete), stowage: Number(detail.venta.cost_estiva),
      A: row.canta, B: row.cantb, C: row.cantc,
      priceA: Number(row.precia), priceB: Number(row.precib), priceC: Number(row.precic),
      reason: '', returnConfirmed: false, outboundConfirmed: false,
    });
    this.returns.set({}); this.actionError.set(''); this.action.set(action);
    if (action === 'rectificar') {
      this.administration.listClients().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: response => this.clients.set(response[0] ?? []),
        error: error => this.actionError.set(this.message(error)),
      });
    }
  }

  protected setReturn(id: number, event: Event): void {
    this.edit.markAsDirty();
    const input = event.target as HTMLInputElement;
    const value = Number(input.value);
    this.returns.update(values => ({ ...values, [id]: value }));
    this.actionError.set('');
  }

  protected save(): void {
    const detail = this.detail(); const action = this.action();
    if (!detail || !action || this.saving()) return;
    if (this.returnError()) {
      this.actionError.set(this.returnError());
      return;
    }
    const value = this.edit.getRawValue();
    const returns = Object.entries(this.returns()).filter(([, quantity]) => quantity !== 0)
      .map(([id, cantidad]) => ({ id: Number(id), cantidad }));
    if (value.reason.trim().length < 3 || value.reason.trim().length > 500) { this.edit.controls.reason.markAsTouched(); this.actionError.set('Escribe un motivo breve que explique el cambio.'); return; }
    if (returns.length && !value.returnConfirmed) {
      this.actionError.set('Confirma que las cajas indicadas regresaron a cámara.'); return;
    }
    const data: ShipmentChange = { operacion: crypto.randomUUID(), version: detail.version, motivo: value.reason.trim() };
    if (returns.length) { data.devoluciones = returns; data.devolucion_confirmada = true; }
    if (action === 'rectificar') {
      this.edit.markAllAsTouched();
      if (this.edit.invalid) { this.actionError.set('Revisa los campos marcados antes de rectificar el envío.'); return; }
      if (!this.clients().some(client => client.id_clie === Number(value.client) && client.estado !== 0)) {
        this.actionError.set('Selecciona un cliente activo.'); return;
      }
      if (value.A + value.B + value.C < 1) { this.actionError.set('El envío debe incluir al menos una caja.'); return; }
      for (const quality of this.qualities) {
        if (value[quality] > 0 && (!value[`price${quality}`] || value[`price${quality}`] <= 0)) {
          this.actionError.set(`Ingresa un precio mayor que cero para la calidad ${quality}.`); return;
        }
      }
      const row = detail.detalles[0];
      const subtotal = Math.round((value.A * value.priceA + value.B * value.priceB + value.C * value.priceC) * 100) / 100;
      const request: SaleRequest = {
        s_codigo: detail.venta.codigo_venta, s_idClie: Number(value.client),
        s_fecha: value.date, s_id_fru: row.futra_id,
        s_cantiVen: value.A + value.B + value.C,
        s_subtotal: subtotal, s_totalVen: (subtotal + value.freight + value.stowage).toFixed(2),
        s_flete: value.freight, s_estiva: value.stowage,
        s_cantA: value.A, s_cantB: value.B, s_cantC: value.C,
        s_precioA: value.priceA, s_precioB: value.priceB, s_precioC: value.priceC,
      };
      data.envio = request; data.salida_confirmada = value.outboundConfirmed;
    }
    this.submit(detail.venta.pk_venta, action, data);
  }

  protected retry(): void {
    try {
      const pending = this.service.pending();
      if (pending) this.submit(pending.id, pending.action, pending.data);
    } catch (error) { this.actionError.set(this.message(error)); }
  }

  private submit(id: number, action: ShipmentAction, data: ShipmentChange): void {
    if (this.saving()) return;
    this.saving.set(true); this.actionError.set('');
    try {
      this.service.change(id, action, data).pipe(
        takeUntilDestroyed(this.destroyRef), finalize(() => this.saving.set(false)),
      ).subscribe({
        next: () => {
          const code = this.detail()?.venta.numero_envio ?? formatShipmentNumber(id);
          const titles: Record<ShipmentAction, string> = {
            rectificar: 'Envío rectificado correctamente',
            cancelar: 'Envío cancelado correctamente',
            devolver: 'Devolución registrada correctamente',
          };
          const messages: Record<ShipmentAction, string> = {
            rectificar: `Los cambios del envío ${code} se guardaron correctamente.`,
            cancelar: `El envío ${code} quedó cancelado. Puedes consultar su información y su historial.`,
            devolver: `La devolución del envío ${code} se guardó y las cajas regresaron a sus lotes de origen.`,
          };
          this.saving.set(false);
          this.pending.set(false);
          this.action.set(null);
          this.edit.markAsPristine();
          this.result.set({ id, code, title: titles[action], message: messages[action] });
          this.load(this.page()?.current_page ?? 1);
        },
        error: error => { this.pending.set(!!this.service.pending()); this.actionError.set(this.message(error)); },
      });
    } catch (error) { this.saving.set(false); this.actionError.set(this.message(error)); }
  }

  protected money(value: number | string | null): string {
    return value === null ? 'Sin precio registrado' : this.currency.format(Number(value));
  }

  protected historyAction(action: string): string {
    const labels: Record<string, string> = {
      registrar: 'Envío registrado',
      rectificar: 'Envío rectificado',
      cancelar: 'Envío cancelado',
      devolver: 'Devolución registrada',
    };
    return labels[action] ?? action;
  }

  protected historyDate(value: string): string {
    return value.replace(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}:\d{2})(?::\d{2})?/, '$3/$2/$1 · $4');
  }

  private message(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 409) return 'Otra persona modificó este envío. Actualiza el detalle antes de continuar.';
      if (error.status === 403) return 'No tienes permiso para realizar esta acción.';
      if (error.status === 404) return 'No se encontró el envío. Actualiza la lista.';
      const errors = error.error?.errors;
      if (error.status === 422 && errors) return Object.values(errors).flat().join(' ');
      if (error.error?.message && [409, 422].includes(error.status)) return error.error.message;
      return 'No se pudo confirmar la respuesta. Reintenta la consulta o el cambio pendiente.';
    }
    return error instanceof Error ? error.message : 'No se pudo completar la operación.';
  }
}
