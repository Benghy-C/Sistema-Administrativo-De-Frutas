import { AfterViewInit, DestroyRef, Directive, ElementRef, inject, input } from '@angular/core';

@Directive({ selector: 'input[numericInput]', standalone: true })
export class NumericInput implements AfterViewInit {
  readonly numericInput = input<'integer' | 'decimal'>('integer');
  private readonly element = inject<ElementRef<HTMLInputElement>>(ElementRef);
  private readonly destroyRef = inject(DestroyRef);

  ngAfterViewInit(): void {
    const field = this.element.nativeElement;
    let previous = field.value;
    const valid = (value: string) => this.numericInput() === 'decimal' ? /^\d*(?:\.\d*)?$/.test(value) : /^\d*$/.test(value);
    const remember = () => { previous = field.value; };
    const before = (event: InputEvent) => {
      remember();
      if (event.data && !valid(event.data)) event.preventDefault();
    };
    const keydown = (event: KeyboardEvent) => {
      remember();
      if (!event.ctrlKey && !event.metaKey && !event.altKey && event.key.length === 1 && !valid(event.key)) event.preventDefault();
    };
    const paste = (event: ClipboardEvent) => {
      remember();
      if (!valid(event.clipboardData?.getData('text') ?? '')) event.preventDefault();
    };
    const input = (event: Event) => {
      if (valid(field.value)) { previous = field.value; return; }
      field.value = previous;
      event.stopImmediatePropagation();
    };
    field.addEventListener('beforeinput', before);
    field.addEventListener('keydown', keydown);
    field.addEventListener('paste', paste);
    field.addEventListener('input', input, true);
    this.destroyRef.onDestroy(() => {
      field.removeEventListener('beforeinput', before);
      field.removeEventListener('keydown', keydown);
      field.removeEventListener('paste', paste);
      field.removeEventListener('input', input, true);
    });
  }
}
