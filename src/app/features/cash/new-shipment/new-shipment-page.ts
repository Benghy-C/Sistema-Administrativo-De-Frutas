import { LoadingLayout } from '../../../core/components/loading-layout/loading-layout';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Subject, catchError, finalize, from, map, mergeMap, of, switchMap, takeUntil, tap } from 'rxjs';

import { NewOrderService, OrderFruit } from '../new-order/new-order.service';
import { AdministrationService, ClientRecord } from '../../administration/administration.service';
import { MaturationChamberService, MaturationLot, MaturationLotDetail, MaturationStats } from '../../maturation-chamber/maturation-chamber';
import { ToastService } from '../../../core/services/toast.service';
import { NewShipmentService, ShipmentPayload } from './new-shipment.service';

interface ShipmentItem { id: number; fruitId: number; fruit: string; category: string; quantity: number; unitPrice: number; }
type ShipmentField = 'client'|'date'|'freight'|'stowage'|'fruit'|'price'|'items';

@Component({selector:'app-new-shipment-page',standalone:true,imports:[ReactiveFormsModule, LoadingLayout],templateUrl:'./new-shipment-page.html',styleUrl:'./new-shipment-page.scss',changeDetection:ChangeDetectionStrategy.OnPush})
export class NewShipmentPage {
  private readonly formBuilder=inject(FormBuilder); private readonly router=inject(Router); private readonly newOrderService=inject(NewOrderService); private readonly administrationService=inject(AdministrationService); private readonly maturationChamberService=inject(MaturationChamberService); private readonly newShipmentService=inject(NewShipmentService); private readonly toastService=inject(ToastService);
  private nextItemId=0;
  private readonly destroyRef=inject(DestroyRef);
  private readonly stockReload=new Subject<void>();
  protected readonly stockQualities=signal<Record<number,MaturationLotDetail|'error'|undefined>>({});
  protected readonly stockStats=signal<MaturationStats|null>(null);
  protected readonly stockStatsLoading=signal(true);
  protected readonly stockStatsError=signal(false);
  protected readonly fruits=signal<OrderFruit[]>([]); protected readonly fruitsLoading=signal(true); protected readonly fruitsLoadError=signal(false);
  protected readonly clients=signal<ClientRecord[]>([]); protected readonly clientsLoading=signal(true); protected readonly clientsLoadError=signal(false);
  protected readonly stockLots=signal<MaturationLot[]>([]); protected readonly stockLoading=signal(true); protected readonly stockLoadError=signal(false);
  protected readonly today=this.getLocalDateValue(); protected readonly items=signal<ShipmentItem[]>([]);
  protected readonly rowPriceInputs=signal<Record<number,string>>({});
  protected readonly freightAmount=signal(0); protected readonly stowageAmount=signal(0);
  protected readonly saving=signal(false);
  protected readonly errors=signal<Partial<Record<ShipmentField,string>>>({});
  protected readonly hasValidationErrors=computed(()=>Object.keys(this.errors()).length>0);
  protected readonly form=this.formBuilder.nonNullable.group({client:'',date:this.today,freight:'',stowage:'',fruit:'',category:'A',price:''});
  protected readonly totalBoxes=computed(()=>this.items().reduce((total,item)=>total+item.quantity,0));
  protected readonly subtotal=computed(()=>this.items().reduce((total,item)=>total+item.quantity*item.unitPrice,0));
  protected readonly total=computed(()=>this.subtotal()+this.freightAmount()+this.stowageAmount());
  constructor() { this.loadFruits(); this.loadClients(); this.loadStock(); this.loadStockStats(); }
  protected loadStockStats():void {
    this.stockStatsLoading.set(true);
    this.stockStatsError.set(false);
    this.maturationChamberService.getStats().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next:stats=>{ this.stockStats.set(stats); this.stockStatsLoading.set(false); },
      error:()=>{ this.stockStats.set(null); this.stockStatsError.set(true); this.stockStatsLoading.set(false); },
    });
  }
  protected loadFruits():void { this.fruitsLoading.set(true); this.fruitsLoadError.set(false); this.newOrderService.listOrderFruits().pipe(finalize(()=>this.fruitsLoading.set(false))).subscribe({next:(fruits)=>this.fruits.set(fruits),error:()=>{this.fruits.set([]); this.fruitsLoadError.set(true);}}); }
  protected loadClients():void { this.clientsLoading.set(true); this.clientsLoadError.set(false); this.administrationService.listClients().pipe(finalize(()=>this.clientsLoading.set(false))).subscribe({next:(response)=>this.clients.set(response?.[0]??[]),error:()=>{this.clients.set([]);this.clientsLoadError.set(true);}}); }
  protected loadStock():void {
    this.stockReload.next();
    this.stockLoading.set(true);
    this.stockLoadError.set(false);
    this.stockQualities.set({});
    this.maturationChamberService.getLots().pipe(
      tap(lots=>{ this.stockLots.set(lots); this.stockLoading.set(false); }),
      switchMap(lots=>from(lots).pipe(mergeMap(lot=>this.stockQualityRequest(lot.id),4))),
      takeUntil(this.stockReload),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next:({id,quality})=>this.stockQualities.update(current=>({...current,[id]:quality})),
      error:()=>{ this.stockLots.set([]); this.stockLoading.set(false); this.stockLoadError.set(true); },
    });
  }
  protected retryStockQuality(id:number):void {
    this.stockQualities.update(current=>({...current,[id]:undefined}));
    this.stockQualityRequest(id).pipe(takeUntil(this.stockReload),takeUntilDestroyed(this.destroyRef))
      .subscribe(({quality})=>this.stockQualities.update(current=>({...current,[id]:quality})));
  }
  private stockQualityRequest(id:number) {
    return this.maturationChamberService.getLotDetail(id).pipe(
      map(quality=>({id,quality:quality as MaturationLotDetail|'error'})),
      catchError(()=>of({id,quality:'error' as const})),
    );
  }
  protected add():void {
    const v=this.form.getRawValue(); const selectedFruit=this.fruits().find(fruit=>String(fruit.id)===v.fruit||fruit.descripcion===v.fruit); const unitPrice=Number(v.price);
    const nextErrors:Partial<Record<ShipmentField,string>>={};
    if (!selectedFruit) nextErrors.fruit=this.fruitsLoadError()?'No se pudieron cargar las frutas. Reintenta la consulta.':this.fruits().length?'Selecciona una fruta.':'No hay frutas disponibles para agregar.';
    if (!(unitPrice>0)) nextErrors.price='Ingresa un precio mayor que cero.';
    if (Object.keys(nextErrors).length) { this.setErrors(nextErrors); this.focusFirstInvalid(['shipment-fruit','shipment-price']); return; }
    const id=++this.nextItemId; this.items.update(items=>[...items,{id,fruitId:selectedFruit!.id,fruit:selectedFruit!.descripcion,category:v.category,quantity:1,unitPrice}]); this.rowPriceInputs.update(values=>({...values,[id]:this.formatAmount(unitPrice)})); this.form.patchValue({fruit:'',category:'A',price:''}); this.clearErrors('fruit','price','items');
  }
  protected remove(id:number):void { this.items.update(items=>items.filter(item=>item.id!==id)); this.rowPriceInputs.update(values=>{const next={...values}; delete next[id]; return next;}); }
  protected changeQuantity(id:number,delta:number):void { this.items.update(items=>items.map(item=>item.id===id?{...item,quantity:Math.max(1,item.quantity+delta)}:item)); }
  protected changeQuantityInput(id:number,event:Event):void { const input=event.target as HTMLInputElement; const digits=input.value.replace(/\D/g,'').slice(0,6); input.value=digits; if(!digits)return; this.items.update(items=>items.map(item=>item.id===id?{...item,quantity:Math.max(1,Number(digits))}:item)); }
  protected normalizeQuantityInput(id:number,event:Event):void { const input=event.target as HTMLInputElement; const item=this.items().find(current=>current.id===id); const quantity=Math.max(1,Math.min(999999,Number.parseInt(input.value,10)||item?.quantity||1)); input.value=String(quantity); this.items.update(items=>items.map(current=>current.id===id?{...current,quantity}:current)); }
  protected changePrice(id:number,event:Event):void { const input=event.target as HTMLInputElement; const formattedValue=this.formatMoneyChange(input.value); input.value=formattedValue; input.setSelectionRange(formattedValue.length,formattedValue.length); this.rowPriceInputs.update(values=>({...values,[id]:formattedValue})); const unitPrice=Number(formattedValue); if(unitPrice>0)this.items.update(items=>items.map(item=>item.id===id?{...item,unitPrice}:item)); }
  protected formatRowPriceBlur(id:number,event:Event):void { const input=event.target as HTMLInputElement; const normalizedValue=this.normalizeMoneyValue(input.value); input.value=normalizedValue; this.rowPriceInputs.update(values=>({...values,[id]:normalizedValue})); const unitPrice=Number(normalizedValue); if(unitPrice>0)this.items.update(items=>items.map(item=>item.id===id?{...item,unitPrice}:item)); }
  protected back():void { void this.router.navigate(['/caja/pedidos']); }
  protected save():void {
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
    console.log('Payload de nuevo envío:',payload);
    if (this.saving()) return;
    const errors=this.validateForSave(value,payload);
    if (Object.keys(errors).length) {
      this.setErrors(errors);
      this.focusFirstInvalid(['shipment-client','shipment-date','shipment-freight','shipment-stowage','shipment-fruit']);
      return;
    }
    this.errors.set({});
    this.saving.set(true);
    this.newShipmentService.createShipment(payload).pipe(finalize(()=>this.saving.set(false))).subscribe({
      next:(response)=>{
        if (response.error !== undefined && Number(response.error)!==0) {
          this.toastService.error(String(response.mensa??response.mensaje??'No se pudo guardar el envío.'));
          return;
        }
        this.toastService.success(String(response.mensa??response.mensaje??'Envío guardado correctamente.'));
      },
      error:()=>this.toastService.error('No se pudo guardar el envío. Inténtalo nuevamente.'),
    });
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
  private formatMoneyChange(value:string):string { const digits=value.replace(/\D/g,''); if(digits.length<=2)return digits; return (Number(digits)/100).toFixed(2); }
  private normalizeMoneyValue(value:string):string { if(!value)return ''; const amount=Number(value); return Number.isFinite(amount)?amount.toFixed(2):''; }
  private formatAmount(value:number):string{return value>0?value.toFixed(2):'';}
  private validateForSave(value:{client:string;date:string;freight:string;stowage:string;fruit:string;category:string;price:string},payload:ShipmentPayload):Partial<Record<ShipmentField,string>> {
    const errors:Partial<Record<ShipmentField,string>>={};
    if (!payload.id_cliente) errors.client=this.clientsLoadError()?'No se pudieron cargar los clientes. Reintenta la consulta.':this.clients().length?'Selecciona un cliente.':'No hay clientes disponibles para registrar un envío.';
    if (!value.date) errors.date='Selecciona la fecha de envío.';
    if (value.freight.trim()==='') errors.freight='Ingresa el costo de flete, incluso si es cero.';
    if (value.stowage.trim()==='') errors.stowage='Ingresa el costo de estiba, incluso si es cero.';
    if (!payload.detalles.length) errors.items='Agrega al menos una fruta al envío.';
    return errors;
  }
  private setErrors(errors:Partial<Record<ShipmentField,string>>):void { this.errors.update(current=>({...current,...errors})); }
  protected clearErrors(...fields:ShipmentField[]):void { this.errors.update(current=>{const next={...current}; fields.forEach(field=>delete next[field]); return next;}); }
  private focusFirstInvalid(ids:string[]):void { requestAnimationFrame(()=>{const target=ids.map(id=>document.getElementById(id)).find((element):element is HTMLElement=>element instanceof HTMLElement&&element.getAttribute('aria-invalid')==='true')??(this.errorFor('items')?document.getElementById('shipment-fruit'):null); target?.focus();}); }
  private getLocalDateValue(date=new Date()):string { const year=date.getFullYear(); const month=String(date.getMonth()+1).padStart(2,'0'); const day=String(date.getDate()).padStart(2,'0'); return `${year}-${month}-${day}`; }
}
