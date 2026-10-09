import { NumericInput } from '../../../core/numeric-input';
import { operationError } from '../../../core/services/operations.service';
import { FormFeedback } from '../../../core/form-feedback';
import { LoadingLayout } from '../../../core/components/loading-layout/loading-layout';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, ViewChild, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { EMPTY, Observable, Subject, finalize, of, switchMap, takeUntil, tap } from 'rxjs';

import { NewOrderService, OrderFruit } from '../new-order/new-order.service';
import { AdministrationService, ClientRecord } from '../../administration/administration.service';
import { MaturationChamberService, MaturationLot, MaturationLotDetail, MaturationStockLot, MaturationStats } from '../../maturation-chamber/maturation-chamber';
import { ToastService } from '../../../core/services/toast.service';
import { NewShipmentService, ShipmentPayload } from './new-shipment.service';
import { ShipmentPdfService } from './shipment-pdf.service';
import { ShipmentReceipt } from './shipment-pdf';

interface ShipmentItem { id: number; fruitId: number; fruit: string; category: string; quantity: number; unitPrice: number; }
type ShipmentField = 'client'|'date'|'freight'|'stowage'|'fruit'|'price'|'items';

@Component({selector:'app-new-shipment-page',standalone:true,imports:[NumericInput,FormFeedback,ReactiveFormsModule, LoadingLayout],templateUrl:'./new-shipment-page.html',styleUrl:'./new-shipment-page.scss',changeDetection:ChangeDetectionStrategy.OnPush})
export class NewShipmentPage {
  private readonly formBuilder=inject(FormBuilder); private readonly router=inject(Router); private readonly newOrderService=inject(NewOrderService); private readonly administrationService=inject(AdministrationService); private readonly maturationChamberService=inject(MaturationChamberService); private readonly newShipmentService=inject(NewShipmentService); private readonly toastService=inject(ToastService);
  private nextItemId=0;
  private readonly shipmentPdf=inject(ShipmentPdfService);
  private receipt:ShipmentReceipt|null=null;
  private receiptUrl:string|null=null;
  protected readonly pdfState=signal<'generating'|'ready'|'error'|null>(null);
  @ViewChild('shipmentSuccessDialog',{static:true}) private successDialog?:ElementRef<HTMLDialogElement>;
  protected readonly successDialogOpen=signal(false);
  private readonly destroyRef=inject(DestroyRef);
  private readonly stockReload=new Subject<void>();
  protected readonly stockQualities=signal<Record<number,MaturationLotDetail|'error'|undefined>>({});
  protected readonly stockStats=signal<MaturationStats|null>(null);
  protected readonly stockStatsLoading=signal(true);
  protected readonly stockStatsError=signal(false);
  protected readonly quantityMessages=signal<Record<number,string>>({});
  protected readonly fruits=signal<OrderFruit[]>([]); protected readonly fruitsLoading=signal(true); protected readonly fruitsLoadError=signal(false);
  protected readonly clients=signal<ClientRecord[]>([]); protected readonly clientsLoading=signal(true); protected readonly clientsLoadError=signal(false);
  protected readonly stockLots=signal<MaturationLot[]>([]); protected readonly stockLoading=signal(true); protected readonly stockLoadError=signal(false);
  protected readonly stockPage=signal(1);
  protected readonly stockPages=computed(()=>Array.from({length:Math.ceil(this.stockLots().length/5)},(_,index)=>index+1));
  protected readonly pagedStockLots=computed(()=>this.stockLots().slice((this.stockPage()-1)*5,this.stockPage()*5));
  protected goToStockPage(page:number):void { if(page>=1&&page<=this.stockPages().length)this.stockPage.set(page); }
  protected readonly today=this.getLocalDateValue(); protected readonly items=signal<ShipmentItem[]>([]);
  protected readonly rowPriceInputs=signal<Record<number,string>>({});
  protected readonly freightAmount=signal(0); protected readonly stowageAmount=signal(0);
  protected readonly saving=signal(false);
  protected readonly verifyingStock=signal(false);
  protected readonly errors=signal<Partial<Record<ShipmentField,string>>>({});
  protected readonly hasValidationErrors=computed(()=>Object.keys(this.errors()).length>0);
  protected readonly form=this.formBuilder.nonNullable.group({client:'',date:this.today,freight:'0.00',stowage:'0.00',fruit:'',category:'A',price:''});
  protected readonly totalBoxes=computed(()=>this.items().reduce((total,item)=>total+item.quantity,0));
  protected readonly subtotal=computed(()=>this.items().reduce((total,item)=>total+item.quantity*item.unitPrice,0));
  protected readonly total=computed(()=>this.subtotal()+this.freightAmount()+this.stowageAmount());
  constructor() {
    this.loadFruits(); this.loadClients(); this.loadStock(); this.loadStockStats();
    this.restorePendingShipment();
    this.destroyRef.onDestroy(()=>{if(this.receiptUrl)this.shipmentPdf.release(this.receiptUrl);});
  }
  private restorePendingShipment():void {
    try {
      const payload=this.newShipmentService.pendingPayload();
      if(!payload)return;
      this.form.patchValue({client:String(payload.id_cliente),date:payload.fecha_envio,
        freight:payload.costo_flete.toFixed(2),stowage:payload.costo_estiba.toFixed(2)});
      this.freightAmount.set(payload.costo_flete);
      this.stowageAmount.set(payload.costo_estiba);
      this.items.set(payload.detalles.map(item=>({id:++this.nextItemId,
        fruitId:item.id_fruta,fruit:'',category:item.categoria,
        quantity:item.cantidad_cajas,unitPrice:item.precio_por_caja})));
      this.rowPriceInputs.set(Object.fromEntries(this.items().map(item=>[item.id,item.unitPrice.toFixed(2)])));
      this.toastService.info('Hay un envío sin confirmar. Pulsa Guardar envío para recuperar su resultado.');
    } catch(error) {
      this.toastService.error(error instanceof Error?error.message:'No se pudo recuperar el envío pendiente.');
    }
  }
  protected loadStockStats():void {
    this.stockStatsLoading.set(true);
    this.stockStatsError.set(false);
    this.maturationChamberService.getStats().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next:stats=>{ this.stockStats.set(stats); this.stockStatsLoading.set(false); },
      error:error=>{ this.stockStats.set(null); this.stockStatsError.set(true); this.stockStatsLoading.set(false); },
    });
  }
  protected loadFruits():void { this.fruitsLoading.set(true); this.fruitsLoadError.set(false); this.newOrderService.listOrderFruits().pipe(finalize(()=>this.fruitsLoading.set(false))).subscribe({next:(fruits)=>{this.fruits.set(fruits);this.items.update(items=>items.map(item=>({...item,fruit:fruits.find(fruit=>fruit.id===item.fruitId)?.descripcion??item.fruit})));},error:()=>{this.fruits.set([]); this.fruitsLoadError.set(true);}}); }
  protected loadClients():void { this.clientsLoading.set(true); this.clientsLoadError.set(false); this.administrationService.listClients().pipe(finalize(()=>this.clientsLoading.set(false))).subscribe({next:(response)=>this.clients.set((response?.[0]??[]).filter(client=>Number(client.estado)!==0)),error:()=>{this.clients.set([]);this.clientsLoadError.set(true);}}); }
  protected loadStock():void {
    this.stockReload.next();
    this.stockLoading.set(true);
    this.stockLoadError.set(false);
    this.stockQualities.set({});
    this.maturationChamberService.getStockLots().pipe(
      takeUntil(this.stockReload),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next:lots=>this.setStock(lots),
      error:error=>{
        this.stockLots.set([]);
        this.stockLoading.set(false);
        this.stockLoadError.set(true);
      },
    });
  }
  private setStock(lots:MaturationStockLot[]):void {
    this.stockQualities.set(Object.fromEntries(lots.map(lot=>[lot.id,lot])));
    this.stockLots.set(lots);
    this.stockPage.set(Math.min(this.stockPage(),Math.max(1,Math.ceil(lots.length/5))));
    this.stockLoadError.set(false);
    this.stockLoading.set(false);
  }
  protected retryStockQuality(_id:number):void {
    if(!this.saving())this.loadStock();
  }
  protected add():void {
    if (this.saving()) return;
    const v=this.form.getRawValue(); const selectedFruit=this.fruits().find(fruit=>String(fruit.id)===v.fruit||fruit.descripcion===v.fruit); const unitPrice=Number(v.price);
    const nextErrors:Partial<Record<ShipmentField,string>>={};
    if (!selectedFruit) nextErrors.fruit=this.fruitsLoadError()?'No se pudieron cargar las frutas. Reintenta la consulta.':this.fruits().length?'Selecciona una fruta.':'No hay frutas disponibles para agregar.';
    if (!Number.isFinite(unitPrice)||!(unitPrice>0)||unitPrice>999999||!/^\d+(?:\.\d{1,2})?$/.test(v.price)) nextErrors.price='Ingresa un precio mayor que cero y hasta 999999, con dos decimales como máximo.';
    if (selectedFruit) {
      const available=this.availableStock(selectedFruit.descripcion,v.category);
      const selected=this.items().filter(item=>item.fruitId===selectedFruit.id&&item.category===v.category).reduce((sum,item)=>sum+item.quantity,0);
      if (this.items().some(item=>item.fruitId!==selectedFruit.id)) nextErrors.fruit='Registra una sola fruta por envío. Puedes incluir sus calidades A, B y C.';
      else if (available===null) nextErrors.fruit='Espera a que se verifique el stock de esta fruta o reintenta la consulta de Cámara.';
      else if (selected>=available) nextErrors.fruit=`No quedan cajas de ${selectedFruit.descripcion} de calidad ${v.category} para agregar a este envío.`;
      else if (this.items().some(item=>item.fruitId===selectedFruit.id&&item.category===v.category&&item.unitPrice!==unitPrice)) nextErrors.price='Esta calidad ya está agregada. Modifica su precio en la fila existente.';
    }
    if (Object.keys(nextErrors).length) { this.setErrors(nextErrors); this.focusFirstInvalid(['shipment-fruit','shipment-price']); return; }
    const existing=this.items().find(item=>item.fruitId===selectedFruit!.id&&item.category===v.category);
    if (existing) this.changeQuantity(existing.id,1);
    else { const id=++this.nextItemId; this.items.update(items=>[...items,{id,fruitId:selectedFruit!.id,fruit:selectedFruit!.descripcion,category:v.category,quantity:1,unitPrice}]); this.rowPriceInputs.update(values=>({...values,[id]:this.formatAmount(unitPrice)})); }
    this.form.markAsDirty();
    this.form.patchValue({fruit:'',category:'A',price:''}); this.clearErrors('fruit','price','items');
  }
  protected remove(id:number):void { if(this.saving())return; this.items.update(items=>items.filter(item=>item.id!==id)); this.rowPriceInputs.update(values=>{const next={...values}; delete next[id]; return next;}); this.quantityMessages.update(values=>{const next={...values};delete next[id];return next;});this.clearErrors('items'); }
  private normalizeFruit(value:string):string { return value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase(); }
  private availableStock(fruit:string,category:string):number|null {
    if (this.stockLoading()||this.stockLoadError()||!['A','B','C'].includes(category)) return null;
    let total=0;
    for (const lot of this.stockLots().filter(lot=>this.normalizeFruit(lot.fruta)===this.normalizeFruit(fruit))) {
      const quality=this.stockQualities()[lot.id];
      if (!quality || quality==='error') return null;
      total+=category==='A'?quality.tipoA:category==='B'?quality.tipoB:quality.tipoC;
    }
    return Math.max(0,Math.floor(total));
  }
  protected maxQuantity(item:ShipmentItem):number|null {
    const available=this.availableStock(item.fruit,item.category);
    if(available===null)return null;
    return Math.max(0,available-this.items().filter(other=>other.id!==item.id&&other.fruitId===item.fruitId&&other.category===item.category).reduce((sum,other)=>sum+other.quantity,0));
  }
  private setQuantity(id:number,requested:number):number {
    const item=this.items().find(item=>item.id===id);
    if(!item)return 1;
    if(this.saving())return item.quantity;
    const max=this.maxQuantity(item);
    if(max===null||max<1) { this.quantityMessages.update(current=>({...current,[id]:max===null?'No se pudo verificar el stock. Reintenta la consulta de Cámara.':'No hay stock para esta calidad. Elimina esta fila.'}));return item.quantity; }
    const quantity=Math.max(1,Math.min(999999,max,requested));
    this.quantityMessages.update(current=>({...current,[id]:requested>max?`Solo puedes enviar hasta ${this.quantity(max)} cajas de esta calidad.`:''}));
    this.items.update(items=>items.map(item=>item.id===id?{...item,quantity}:item));this.clearErrors('items');return quantity;
  }
  protected changeQuantity(id:number,delta:number):void { const item=this.items().find(item=>item.id===id);if(item)this.setQuantity(id,item.quantity+delta); }
  protected changeQuantityInput(id:number,event:Event):void { const input=event.target as HTMLInputElement; const digits=input.value; if(!/^\d{1,6}$/.test(digits)||Number(digits)<1){this.quantityMessages.update(values=>({...values,[id]:'Ingresa una cantidad entera entre 1 y 999999 cajas.'}));return;} input.value=String(this.setQuantity(id,Math.max(1,Number(digits)))); }
  protected normalizeQuantityInput(id:number,event:Event):void { this.changeQuantityInput(id,event); }
  protected changePrice(id:number,event:Event):void { if(this.saving())return; const input=event.target as HTMLInputElement; const formattedValue=this.formatMoneyChange(input.value); input.value=formattedValue; input.setSelectionRange(formattedValue.length,formattedValue.length); this.rowPriceInputs.update(values=>({...values,[id]:formattedValue})); const unitPrice=Number(formattedValue); if(unitPrice>0)this.items.update(items=>items.map(item=>item.id===id?{...item,unitPrice}:item)); }
  protected formatRowPriceBlur(id:number,event:Event):void { if(this.saving())return; const input=event.target as HTMLInputElement; const normalizedValue=this.normalizeMoneyValue(input.value); input.value=normalizedValue; this.rowPriceInputs.update(values=>({...values,[id]:normalizedValue})); const unitPrice=Number(normalizedValue); if(unitPrice>0)this.items.update(items=>items.map(item=>item.id===id?{...item,unitPrice}:item)); }
  protected back():void { if(this.saving())return; void this.router.navigate(['/caja/envios']); }
  protected save():void {
    if (this.saving() || this.pdfState()==='generating') return;
    if(Object.values(this.quantityMessages()).some(message=>message.startsWith('Ingresa una cantidad'))){this.setErrors({items:'Revisa las cantidades marcadas antes de guardar el envío.'});return;}
    const value=this.form.getRawValue();
    const clientId=Number(value.client);
    const payload:ShipmentPayload={
      id_cliente:Number.isInteger(clientId)&&clientId>0?clientId:null,
      fecha_envio:value.date,
      cantidad_total_cajas:this.totalBoxes(),
      costo_flete:this.freightAmount(),
      costo_estiba:this.stowageAmount(),
      subtotal:Number(this.subtotal().toFixed(2)),
      total:Number(this.total().toFixed(2)),
      detalles:this.items().map(item=>({
        id_fruta:item.fruitId,
        categoria:item.category,
        cantidad_cajas:item.quantity,
        precio_por_caja:Number(item.unitPrice.toFixed(2)),
        subtotal:Number(this.itemTotal(item).toFixed(2)),
      })),
    };
    const errors=this.validateForSave(value,payload);
    if (Object.keys(errors).length) {
      this.setErrors(errors);
      this.focusFirstInvalid(['shipment-client','shipment-date','shipment-freight','shipment-stowage','shipment-fruit']);
      return;
    }
    this.errors.set({});
    const receiptTab=this.shipmentPdf.reserveTab();
    let receiptHandedOff=false;
    const receiptItems=this.items().map(item=>({...item}));
    const receiptClient=this.clients().find(client=>Number(client.id_clie)===payload.id_cliente)?.nombre_clie??`Cliente ${payload.id_cliente}`;
    this.saving.set(true);
    this.verifyingStock.set(true);
    this.stockReload.next();
    const stock:Observable<MaturationStockLot[]|null>=this.newShipmentService.isRetry(payload)?of(null):this.maturationChamberService.getStockLots();
    stock.pipe(
      tap(lots=>{if(lots)this.setStock(lots);}),
      switchMap(()=>{
        const freshErrors=this.validateForSave(value,payload);
        if(Object.keys(freshErrors).length){this.setErrors(freshErrors);return EMPTY;}
        this.verifyingStock.set(false);
        return this.newShipmentService.createShipment(payload);
      }),
      finalize(()=>{this.saving.set(false);this.verifyingStock.set(false);if(!receiptHandedOff)this.shipmentPdf.close(receiptTab);}),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next:(response)=>{
        if (response.error !== undefined && Number(response.error)!==0) {
          this.toastService.error(String(response.mensa??response.mensaje??'No se pudo guardar el envío.'));
          this.loadStock();this.loadStockStats();
          return;
        }
        if(response.estado===0||(response.version??1)>1){
          this.form.markAsPristine();this.items.set([]);this.rowPriceInputs.set({});this.quantityMessages.set({});
          this.toastService.info('Este envío ya estaba registrado y tuvo cambios. Consulta su detalle en Envíos.');
          this.loadStock();this.loadStockStats();
          return;
        }
        if(this.receiptUrl){this.shipmentPdf.release(this.receiptUrl);this.receiptUrl=null;}
        this.receipt={code:response.codigoVenta!,client:receiptClient,date:payload.fecha_envio,generatedAt:new Date().toISOString(),items:receiptItems,freight:payload.costo_flete,stowage:payload.costo_estiba};
        receiptHandedOff=true;
        void this.prepareReceipt(receiptTab);
        this.form.markAsPristine();this.items.set([]);this.rowPriceInputs.set({});this.quantityMessages.set({});
        this.form.patchValue({freight:'0.00',stowage:'0.00',fruit:'',category:'A',price:''});this.freightAmount.set(0);this.stowageAmount.set(0);
        this.loadStock();this.loadStockStats();
        this.successDialogOpen.set(true);
        this.successDialog?.nativeElement.showModal();
      },
      error:error=>{
        if(this.verifyingStock())this.setErrors({items:'No se pudo comprobar el stock actualizado. Reintenta la consulta antes de guardar.'});
        else this.toastService.error(operationError(error, 'No se pudo confirmar el envío. Reintenta el registro para conocer el resultado.'));
      },
    });
  }
  protected closeSuccessDialog(event?:Event):void {
    event?.preventDefault();
    this.successDialog?.nativeElement.close();
    this.successDialogOpen.set(false);
    document.getElementById('shipment-client')?.focus();
  }
  private async prepareReceipt(tab:Window|null):Promise<void> {
    if(!this.receipt)return;
    this.pdfState.set('generating');
    try {
      const url=await this.shipmentPdf.create(this.receipt);
      if(this.destroyRef.destroyed){this.shipmentPdf.release(url);this.shipmentPdf.close(tab);return;}
      this.receiptUrl=url;this.pdfState.set('ready');
      if(!this.shipmentPdf.open(url,tab))this.toastService.info('El envío se guardó. Usa «Abrir PDF» para ver su resumen.');
    } catch {
      this.shipmentPdf.close(tab);
      if(!this.destroyRef.destroyed){this.pdfState.set('error');this.toastService.info('El envío se guardó, pero no se pudo generar el PDF. Puedes reintentarlo sin registrar otra venta.');}
    }
  }
  protected openReceipt():void {
    if(this.pdfState()==='generating')return;
    if(this.receiptUrl){if(!this.shipmentPdf.open(this.receiptUrl))this.toastService.info('Permite abrir pestañas para ver el PDF. También puedes descargarlo.');}
    else if(this.receipt)void this.prepareReceipt(this.shipmentPdf.reserveTab());
  }
  protected downloadReceipt():void {
    if(!this.receiptUrl||!this.receipt)return;
    const link=document.createElement('a');link.href=this.receiptUrl;link.download=`Envio-${this.receipt.code}.pdf`;link.click();
  }
  protected addedBoxesLabel(value:number):string { return `${value} ${value===1?'caja agregada':'cajas agregadas'}`; }
  protected errorFor(field:ShipmentField):string|undefined { return this.errors()[field]; }
  protected money(value:number):string { return new Intl.NumberFormat('es-PE',{style:'currency',currency:'PEN'}).format(value); }
  protected quantity(value:number):string { return new Intl.NumberFormat('es-PE',{maximumFractionDigits:2}).format(value); }
  protected itemTotal(item:ShipmentItem):number{return item.quantity*item.unitPrice;}
  protected rowPriceInput(id:number,unitPrice:number):string{return this.rowPriceInputs()[id]??this.formatAmount(unitPrice);}
  protected cost(field:'freight'|'stowage'):number{return field==='freight'?this.freightAmount():this.stowageAmount();}
  protected formatPriceInput(event:Event):void { const input=event.target as HTMLInputElement; const formattedValue=this.formatMoneyChange(input.value); input.value=formattedValue; input.setSelectionRange(formattedValue.length,formattedValue.length); this.form.controls.price.setValue(formattedValue,{emitEvent:false}); }
  protected formatPriceBlur(event:Event):void { const input=event.target as HTMLInputElement; const normalizedValue=this.normalizeMoneyValue(input.value); input.value=normalizedValue; this.form.controls.price.setValue(normalizedValue,{emitEvent:false}); this.clearErrors('price'); }
  protected formatFreightInput(event:Event):void { const input=event.target as HTMLInputElement; const formattedValue=this.formatMoneyChange(input.value); input.value=formattedValue; input.setSelectionRange(formattedValue.length,formattedValue.length); this.form.controls.freight.setValue(formattedValue,{emitEvent:false}); this.freightAmount.set(Number(formattedValue)||0); }
  protected formatFreightBlur(event:Event):void { const input=event.target as HTMLInputElement; const normalizedValue=this.normalizeMoneyValue(input.value); input.value=normalizedValue; this.form.controls.freight.setValue(normalizedValue,{emitEvent:false}); this.freightAmount.set(Number(normalizedValue)||0); this.clearErrors('freight'); }
  protected formatStowageInput(event:Event):void { const input=event.target as HTMLInputElement; const formattedValue=this.formatMoneyChange(input.value); input.value=formattedValue; input.setSelectionRange(formattedValue.length,formattedValue.length); this.form.controls.stowage.setValue(formattedValue,{emitEvent:false}); this.stowageAmount.set(Number(formattedValue)||0); }
  protected formatStowageBlur(event:Event):void { const input=event.target as HTMLInputElement; const normalizedValue=this.normalizeMoneyValue(input.value); input.value=normalizedValue; this.form.controls.stowage.setValue(normalizedValue,{emitEvent:false}); this.stowageAmount.set(Number(normalizedValue)||0); this.clearErrors('stowage'); }
  private formatMoneyChange(value:string):string { if(!/^[\d.]*$/.test(value)||(value.match(/\./g)?.length??0)>1)return value; const digits=value.replace(/\D/g,''); if(digits.length<=2)return digits; return (Number(digits)/100).toFixed(2); }
  private normalizeMoneyValue(value:string):string { if(!value)return ''; const amount=Number(value); return Number.isFinite(amount)&&amount>=0?amount.toFixed(2):value; }
  private formatAmount(value:number):string{return value>0?value.toFixed(2):'';}
  private validateForSave(value:{client:string;date:string;freight:string;stowage:string;fruit:string;category:string;price:string},payload:ShipmentPayload):Partial<Record<ShipmentField,string>> {
    const errors:Partial<Record<ShipmentField,string>>={};
    if (!payload.id_cliente || (!this.newShipmentService.isRetry(payload)&&!this.clients().some(client=>Number(client.id_clie)===payload.id_cliente))) errors.client=this.clientsLoadError()?'No se pudieron cargar los clientes. Reintenta la consulta.':this.clients().length?'Selecciona un cliente.':'No hay clientes disponibles para registrar un envío.';
    if (!value.date) errors.date='Selecciona la fecha de envío.';
    if (!payload.detalles.length) errors.items='Agrega al menos una fruta al envío.';
    if(value.date>this.today)errors.date='La fecha de envío no puede ser futura.';
    if(value.freight.trim()!==''&&(!/^\d+(?:\.\d{1,2})?$/.test(value.freight)||Number(value.freight)>999999999))errors.freight='Ingresa el flete entre 0 y 999999999, con hasta dos decimales.';
    if(value.stowage.trim()!==''&&(!/^\d+(?:\.\d{1,2})?$/.test(value.stowage)||Number(value.stowage)>999999999))errors.stowage='Ingresa la estiba entre 0 y 999999999, con hasta dos decimales.';
    if(new Set(payload.detalles.map(item=>item.id_fruta)).size>1)errors.items='Registra una sola fruta por envío.';
    const retry=this.newShipmentService.isRetry(payload);
    for(const item of this.items()){
      const max=this.maxQuantity(item);
      if(!retry&&max===null)errors.items='No se pudo verificar el stock de la fruta. Reintenta la consulta de Cámara.';
      else if(!Number.isInteger(item.quantity)||item.quantity<1||(!retry&&max!==null&&item.quantity>max))errors.items=`Stock insuficiente para ${item.fruit}, calidad ${item.category}. Disponible: ${max} cajas para esta fila. Ajusta la cantidad.`;
      const price=Number(this.rowPriceInput(item.id,item.unitPrice));
      if(!Number.isFinite(price)||price<=0||price>999999||!/^\d+(?:\.\d{1,2})?$/.test(this.rowPriceInput(item.id,item.unitPrice)))errors.items=`Revisa el precio de ${item.fruit}, calidad ${item.category}: debe ser mayor que cero y hasta 999999, con hasta dos decimales.`;
    }
    return errors;
  }
  private setErrors(errors:Partial<Record<ShipmentField,string>>):void { this.errors.update(current=>({...current,...errors})); }
  protected clearErrors(...fields:ShipmentField[]):void { this.errors.update(current=>{const next={...current}; fields.forEach(field=>delete next[field]); return next;}); }
  private focusFirstInvalid(ids:string[]):void { requestAnimationFrame(()=>{const target=ids.map(id=>document.getElementById(id)).find((element):element is HTMLElement=>element instanceof HTMLElement&&element.getAttribute('aria-invalid')==='true')??(this.errorFor('items')?document.getElementById('shipment-fruit'):null); target?.focus();}); }
  private getLocalDateValue(date=new Date()):string { const year=date.getFullYear(); const month=String(date.getMonth()+1).padStart(2,'0'); const day=String(date.getDate()).padStart(2,'0'); return `${year}-${month}-${day}`; }
}
