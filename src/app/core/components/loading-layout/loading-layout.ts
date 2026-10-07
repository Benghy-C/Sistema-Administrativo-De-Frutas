import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { loadingParts } from '../../loading-layouts.generated';
import { restoreLoadingGeometry } from '../../loading-geometry';

@Component({
  selector: 'app-loading-layout',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div role="status" [attr.aria-label]="label()" aria-busy="true">
    <div [class]="'loading-surface loading-inline loading-page--' + variant()"
      aria-hidden="true" inert [innerHTML]="html()"></div>
  </div>`,
  styles: ':host { display: block; }',
})
export class LoadingLayout {
  readonly variant = input.required<keyof typeof loadingParts>();
  readonly part = input.required<string>();
  readonly label = input('Cargando información');
  private readonly sanitizer = inject(DomSanitizer);
  protected readonly html = computed(() => {
    const fragments: Readonly<Record<string, string>> = loadingParts[this.variant()];
    // These strings are generated exclusively from local, committed templates.
    // Never pass API responses or user content into this rendering path.
    return this.sanitizer.bypassSecurityTrustHtml(restoreLoadingGeometry(fragments[this.part()] ?? '', location.pathname));
  });
}
