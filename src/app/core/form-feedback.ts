import { AfterViewInit, DestroyRef, Directive, ElementRef, inject, Renderer2 } from '@angular/core';
import { FormGroupDirective } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { fieldMessage } from './form-validation';
import { UnsavedChanges } from './unsaved-changes';

let feedbackSequence = 0;

@Directive({ selector: 'form[formGroup]', standalone: true })
export class FormFeedback implements AfterViewInit {
  private readonly form = inject(FormGroupDirective);
  private readonly host = inject<ElementRef<HTMLFormElement>>(ElementRef);
  private readonly renderer = inject(Renderer2);
  private readonly destroyRef = inject(DestroyRef);
  private readonly unsaved = inject(UnsavedChanges);
  private readonly nodes = new Map<HTMLElement, HTMLElement>();
  private readonly customFeedback = new WeakSet<HTMLElement>();

  ngAfterViewInit(): void {
    this.host.nativeElement.querySelectorAll<HTMLElement>('[formControlName][aria-invalid]').forEach(input => this.customFeedback.add(input));
    if (this.host.nativeElement.hasAttribute('data-protect-changes')) {
      this.destroyRef.onDestroy(this.unsaved.register(() => this.form.form.dirty && (!this.host.nativeElement.closest('dialog') || this.host.nativeElement.closest('dialog')!.open)));
    }
    this.form.form.events.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.refresh());
    this.form.ngSubmit.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.form.form.markAllAsTouched();
      this.refresh();
      requestAnimationFrame(() => this.host.nativeElement.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
    });
    this.destroyRef.onDestroy(() => this.nodes.forEach(node => node.remove()));
  }

  private refresh(): void {
    for (const input of this.host.nativeElement.querySelectorAll<HTMLElement>('[formControlName]')) {
      if (this.customFeedback.has(input)) continue;
      const name = input.getAttribute('formControlName')!;
      const control = this.form.form.get(name);
      if (!control) continue;
      const invalid = control.invalid && control.touched;
      const label = input.closest('label') ?? input.closest('.field');
      const existing = label?.querySelector('.field-error, .form-field-error, .error-text, .validation-error');
      if (existing && !existing.hasAttribute('data-form-feedback')) continue;
      this.renderer.setAttribute(input, 'aria-invalid', String(invalid));
      let node = this.nodes.get(input);
      if (!invalid) {
        if (node) this.renderer.setProperty(node, 'textContent', '');
        continue;
      }
      if (!node) {
        node = this.renderer.createElement('small') as HTMLElement;
        node.id = `form-feedback-${++feedbackSequence}`;
        node.setAttribute('data-form-feedback', '');
        node.className = 'field-error form-feedback';
        this.renderer.setStyle(node, 'display', 'block');
        this.renderer.setStyle(node, 'color', '#983e29');
        this.renderer.setStyle(node, 'margin-top', '0.375rem');
        this.renderer.appendChild(label ?? input.parentElement, node);
        this.nodes.set(input, node);
        const description = input.getAttribute('aria-describedby') ?? '';
        this.renderer.setAttribute(input, 'aria-describedby', `${description} ${node.id}`.trim());
      }
      const title = label?.querySelector('span')?.textContent?.replace(/\*|\(opcional\)/g, '').trim()
        || input.getAttribute('aria-label') || 'este campo';
      this.renderer.setProperty(node, 'textContent', fieldMessage(control, title.toLocaleLowerCase('es-PE')));
    }
  }
}
