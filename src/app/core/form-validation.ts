import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

export const trimmedRequired: ValidatorFn = control =>
  typeof control.value === 'string' && !control.value.trim() ? { required: true } : null;

export function decimalAmount(max: number, minimum = 0): ValidatorFn {
  return control => {
    if (control.value === '' || control.value === null || control.value === undefined) return null;
    const value = String(control.value);
    return /^\d+(?:\.\d{1,2})?$/.test(value) && Number(value) >= minimum && Number(value) <= max
      ? null : { amount: { max, minimum } };
  };
}

export const wholeBoxes: ValidatorFn = control => {
  if (control.value === '' || control.value === null) return { required: true };
  return /^\d+$/.test(String(control.value)) && Number(control.value) <= 999999
    ? null : { boxes: true };
};

export const contactRequired: ValidatorFn = control =>
  control.get('cel')?.value?.trim() || control.get('correo')?.value?.trim()
    ? null : { contact: true };

export function fieldMessage(control: AbstractControl, label: string): string {
  const errors: ValidationErrors = control.errors ?? {};
  if (errors['required']) return `Completa ${label}.`;
  if (errors['email']) return 'Ingresa un correo válido, por ejemplo nombre@correo.com.';
  if (errors['minlength']) return `Escribe al menos ${errors['minlength'].requiredLength} caracteres.`;
  if (errors['maxlength']) return `Puedes escribir hasta ${errors['maxlength'].requiredLength} caracteres.`;
  if (errors['boxes']) return 'Ingresa una cantidad válida de cajas.';
  if (errors['amount']) return 'Ingresa un importe válido.';
  if (errors['min']) return `El valor mínimo es ${errors['min'].min}.`;
  if (errors['max']) return `El valor máximo es ${errors['max'].max}.`;
  if (errors['futureDate']) return 'La fecha no puede ser futura.';
  if (errors['beforeEntry']) return 'La fecha de la pérdida no puede ser anterior al ingreso del lote.';
  if (errors['pattern']) {
    if (/celular/i.test(label)) return 'Ingresa un celular de 9 dígitos.';
    if (/dni/i.test(label)) return 'Ingresa un DNI de 8 dígitos.';
    if (/teléfono/i.test(label)) return 'Ingresa un teléfono de 6 a 15 dígitos.';
    return 'Revisa el formato de este campo.';
  }
  return '';
}

export { confirmDiscard } from './discard-dialog';
