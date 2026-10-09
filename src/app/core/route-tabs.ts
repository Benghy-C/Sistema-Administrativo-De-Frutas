import { UnsavedChanges } from './unsaved-changes';
import { DestroyRef, inject, WritableSignal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, CanActivateFn, Router } from '@angular/router';

export function sectionGuard(base: string, sections: readonly string[]): CanActivateFn {
  return route => sections.includes(route.paramMap.get('section') ?? '')
    || inject(Router).createUrlTree([base, sections[0]]);
}

export function bindRouteTabs<T extends string>(
  base: string,
  sections: Record<string, T>,
  selected: WritableSignal<T>,
  changed?: (tab: T) => void,
): (tab: T) => Promise<boolean> {
  const router = inject(Router);
  const unsaved = inject(UnsavedChanges);
  const route = inject(ActivatedRoute);
  route.paramMap.pipe(takeUntilDestroyed(inject(DestroyRef))).subscribe(params => {
    const tab = sections[params.get('section') ?? ''] ?? Object.values(sections)[0];
    const previous = selected();
    selected.set(tab);
    if (tab !== previous) changed?.(tab);
  });
  return async tab => {
    if (tab !== selected() && !(await unsaved.confirm())) return Promise.resolve(false);
    const section = Object.keys(sections).find(key => sections[key] === tab);
    return router.navigate([base, section]);
  };
}
