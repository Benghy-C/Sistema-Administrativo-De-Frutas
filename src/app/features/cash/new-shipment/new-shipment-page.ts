import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';

import { NewOrderService, OrderFruit } from '../new-order/new-order.service';
import { AdministrationService, ClientRecord } from '../../administration/administration.service';
import { ToastService } from '../../../core/services/toast.service';
import { NewShipmentService, ShipmentPayload } from './new-shipment.service';

interface ShipmentItem { id: number; fruitId: number; fruit: string; category: string; quantity: number; unitPrice: number; }

@Component({selector:'app-new-shipment-page',standalone:true,imports:[ReactiveFormsModule],templateUrl:'./new-shipment-page.html',styleUrl:'./new-shipment-page.scss',changeDetection:ChangeDetectionStrategy.OnPush})
export class NewShipmentPage {
  private readonly formBuilder=inject(FormBuilder); private readonly router=inject(Router); private readonly newOrderService=inject(NewOrderService); private readonly administrationService=inject(AdministrationService); private readonly newShipmentService=inject(NewShipmentService); private readonly toastService=inject(ToastService);
  private nextItemId=0;
  protected readonly fruits=signal<OrderFruit[]>([]); protected readonly fruitsLoading=signal(true); protected readonly fruitsLoadError=signal(false);
  protected readonly clients=signal<ClientRecord[]>([]); protected readonly clientsLoading=signal(true); protected readonly clientsLoadError=signal(false);
  protected readonly today=this.getLocalDateValue(); protected readonly items=signal<ShipmentItem[]>([]);
  protected readonly rowPriceInputs=signal<Record<number,string>>({});
  protected readonly freightAmount=signal(0); protected readonly stowageAmount=signal(0);
  protected readonly saving=signal(false);
  protected readonly form=this.formBuilder.nonNullable.group({client:'',date:this.today,freight:'',stowage:'',fruit:'',category:'A',price:''});
  protected readonly totalBoxes=computed(()=>this.items().reduce((total,item)=>total+item.quantity,0));
  protected readonly subtotal=computed(()=>this.items().reduce((total,item)=>total+item.quantity*item.unitPrice,0));
  protected readonly total=computed(()=>this.subtotal()+this.freightAmount()+this.stowageAmount());
  constructor() { this.loadFruits(); this.loadClients(); }
  protected loadFruits():void { this.fruitsLoading.set(true); this.fruitsLoadError.set(false); this.newOrderService.listOrderFruits().pipe(finalize(()=>this.fruitsLoading.set(false))).subscribe({next:(fruits)=>this.fruits.set(fruits),error:()=>{this.fruits.set([]); this.fruitsLoadError.set(true);}}); }
  protected loadClients():void { this.clientsLoading.set(true); this.clientsLoadError.set(false); this.administrationService.listClients().pipe(finalize(()=>this.clientsLoading.set(false))).subscribe({next:(response)=>this.clients.set(response?.[0]??[]),error:()=>{this.clients.set([]);this.clientsLoadError.set(true);}}); }
  protected add():void { const v=this.form.getRawValue(); const selectedFruit=this.fruits().find(fruit=>String(fruit.id)===v.fruit||fruit.descripcion===v.fruit); const unitPrice=Number(v.price); if(!selectedFruit||unitPrice<=0)return; const id=++this.nextItemId; this.items.update(items=>[...items,{id,fruitId:selectedFruit.id,fruit:selectedFruit.descripcion,category:v.category,quantity:1,unitPrice}]); this.rowPriceInputs.update(values=>({...values,[id]:this.formatAmount(unitPrice)})); this.form.patchValue({fruit:'',category:'A',price:''}); }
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
    if (!payload.id_cliente || !payload.detalles.length || this.saving()) {
      this.toastService.error('Selecciona un cliente y agrega al menos una fruta antes de guardar el envío.');
      return;
    }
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
  protected money(value:number):string { return new Intl.NumberFormat('es-PE',{style:'currency',currency:'PEN'}).format(value); }
  protected itemTotal(item:ShipmentItem):number{return item.quantity*item.unitPrice;}
  protected rowPriceInput(id:number,unitPrice:number):string{return this.rowPriceInputs()[id]??this.formatAmount(unitPrice);}
  protected cost(field:'freight'|'stowage'):number{return field==='freight'?this.freightAmount():this.stowageAmount();}
  protected formatPriceInput(event:Event):void { const input=event.target as HTMLInputElement; const formattedValue=this.formatMoneyChange(input.value); input.value=formattedValue; input.setSelectionRange(formattedValue.length,formattedValue.length); this.form.controls.price.setValue(formattedValue,{emitEvent:false}); }
  protected formatPriceBlur(event:Event):void { const input=event.target as HTMLInputElement; const normalizedValue=this.normalizeMoneyValue(input.value); input.value=normalizedValue; this.form.controls.price.setValue(normalizedValue,{emitEvent:false}); }
  protected formatFreightInput(event:Event):void { const input=event.target as HTMLInputElement; const formattedValue=this.formatMoneyChange(input.value); input.value=formattedValue; input.setSelectionRange(formattedValue.length,formattedValue.length); this.form.controls.freight.setValue(formattedValue,{emitEvent:false}); this.freightAmount.set(Number(formattedValue)||0); }
  protected formatFreightBlur(event:Event):void { const input=event.target as HTMLInputElement; const normalizedValue=this.normalizeMoneyValue(input.value); input.value=normalizedValue; this.form.controls.freight.setValue(normalizedValue,{emitEvent:false}); this.freightAmount.set(Number(normalizedValue)||0); }
  protected formatStowageInput(event:Event):void { const input=event.target as HTMLInputElement; const formattedValue=this.formatMoneyChange(input.value); input.value=formattedValue; input.setSelectionRange(formattedValue.length,formattedValue.length); this.form.controls.stowage.setValue(formattedValue,{emitEvent:false}); this.stowageAmount.set(Number(formattedValue)||0); }
  protected formatStowageBlur(event:Event):void { const input=event.target as HTMLInputElement; const normalizedValue=this.normalizeMoneyValue(input.value); input.value=normalizedValue; this.form.controls.stowage.setValue(normalizedValue,{emitEvent:false}); this.stowageAmount.set(Number(normalizedValue)||0); }
  private formatMoneyChange(value:string):string { const digits=value.replace(/\D/g,''); if(digits.length<=2)return digits; return (Number(digits)/100).toFixed(2); }
  private normalizeMoneyValue(value:string):string { if(!value)return ''; const amount=Number(value); return Number.isFinite(amount)?amount.toFixed(2):''; }
  private formatAmount(value:number):string{return value>0?value.toFixed(2):'';}
  private getLocalDateValue(date=new Date()):string { const year=date.getFullYear(); const month=String(date.getMonth()+1).padStart(2,'0'); const day=String(date.getDate()).padStart(2,'0'); return `${year}-${month}-${day}`; }
}
