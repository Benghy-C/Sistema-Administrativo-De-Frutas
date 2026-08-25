import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';

interface ShipmentItem { fruit: string; category: string; quantity: number; unitPrice: number; }

@Component({selector:'app-new-shipment-page',standalone:true,imports:[ReactiveFormsModule],templateUrl:'./new-shipment-page.html',styleUrl:'./new-shipment-page.scss',changeDetection:ChangeDetectionStrategy.OnPush})
export class NewShipmentPage {
  private readonly formBuilder=inject(FormBuilder); private readonly router=inject(Router);
  protected readonly today=new Date().toISOString().slice(0,10); protected readonly items=signal<ShipmentItem[]>([]);
  protected readonly freightAmount=signal(0); protected readonly stowageAmount=signal(0);
  protected readonly form=this.formBuilder.nonNullable.group({client:'',date:this.today,freight:'',stowage:'',fruit:'',category:'A',quantity:'',price:''});
  protected readonly subtotal=computed(()=>this.items().reduce((total,item)=>total+item.quantity*item.unitPrice,0));
  protected readonly total=computed(()=>this.subtotal()+this.freightAmount()+this.stowageAmount());
  protected add():void { const v=this.form.getRawValue(); const quantity=Number(v.quantity),unitPrice=Number(v.price); if(!v.fruit.trim()||quantity<=0||unitPrice<=0)return; this.items.update(items=>[...items,{fruit:v.fruit.trim(),category:v.category,quantity,unitPrice}]); this.form.patchValue({fruit:'',category:'A',quantity:'',price:''}); }
  protected remove(index:number):void { this.items.update(items=>items.filter((_,i)=>i!==index)); }
  protected back():void { void this.router.navigate(['/caja/pedidos']); }
  protected money(value:number):string { return new Intl.NumberFormat('es-PE',{style:'currency',currency:'PEN'}).format(value); }
  protected itemTotal(item:ShipmentItem):number{return item.quantity*item.unitPrice;}
  protected cost(field:'freight'|'stowage'):number{return field==='freight'?this.freightAmount():this.stowageAmount();}
  protected formatPriceInput(event:Event):void { const input=event.target as HTMLInputElement; const formattedValue=this.formatMoneyChange(input.value); input.value=formattedValue; input.setSelectionRange(formattedValue.length,formattedValue.length); this.form.controls.price.setValue(formattedValue,{emitEvent:false}); }
  protected formatPriceBlur(event:Event):void { const input=event.target as HTMLInputElement; const normalizedValue=this.normalizeMoneyValue(input.value); input.value=normalizedValue; this.form.controls.price.setValue(normalizedValue,{emitEvent:false}); }
  protected formatFreightInput(event:Event):void { const input=event.target as HTMLInputElement; const formattedValue=this.formatMoneyChange(input.value); input.value=formattedValue; input.setSelectionRange(formattedValue.length,formattedValue.length); this.form.controls.freight.setValue(formattedValue,{emitEvent:false}); this.freightAmount.set(Number(formattedValue)||0); }
  protected formatFreightBlur(event:Event):void { const input=event.target as HTMLInputElement; const normalizedValue=this.normalizeMoneyValue(input.value); input.value=normalizedValue; this.form.controls.freight.setValue(normalizedValue,{emitEvent:false}); this.freightAmount.set(Number(normalizedValue)||0); }
  protected formatStowageInput(event:Event):void { const input=event.target as HTMLInputElement; const formattedValue=this.formatMoneyChange(input.value); input.value=formattedValue; input.setSelectionRange(formattedValue.length,formattedValue.length); this.form.controls.stowage.setValue(formattedValue,{emitEvent:false}); this.stowageAmount.set(Number(formattedValue)||0); }
  protected formatStowageBlur(event:Event):void { const input=event.target as HTMLInputElement; const normalizedValue=this.normalizeMoneyValue(input.value); input.value=normalizedValue; this.form.controls.stowage.setValue(normalizedValue,{emitEvent:false}); this.stowageAmount.set(Number(normalizedValue)||0); }
  private formatMoneyChange(value:string):string { const digits=value.replace(/\D/g,''); if(digits.length<=2)return digits; return (Number(digits)/100).toFixed(2); }
  private normalizeMoneyValue(value:string):string { if(!value)return ''; const amount=Number(value); return Number.isFinite(amount)?amount.toFixed(2):''; }
}
