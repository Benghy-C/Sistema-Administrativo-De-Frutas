import { DestroyRef, Injectable, inject } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';
import { confirmDiscard } from './form-validation';

@Injectable({ providedIn: 'root' })
export class UnsavedChanges {
  private readonly sources = new Set<() => boolean>();

  constructor() {
    const listener = (event: BeforeUnloadEvent) => {
      if (!this.dirty()) return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', listener);
    inject(DestroyRef).onDestroy(() => window.removeEventListener('beforeunload', listener));
  }

  register(source: () => boolean): () => void {
    this.sources.add(source);
    return () => this.sources.delete(source);
  }

  dirty(): boolean { return [...this.sources].some(source => source()); }
  confirm(): boolean | Promise<boolean> { return confirmDiscard(this.dirty()); }
}

export const unsavedChangesGuard: CanDeactivateFn<unknown> = (_component, _route, _state, next) => next?.url === '/login' || inject(UnsavedChanges).confirm();
