import { Injectable, signal } from '@angular/core';

export type ToastTone = 'success' | 'error' | 'info';

export interface ToastMessage {
  message: string;
  tone: ToastTone;
}

@Injectable({ providedIn: 'root' })
export class ToastService {
  private readonly currentToast = signal<ToastMessage | null>(null);
  private dismissTimer: ReturnType<typeof setTimeout> | undefined;

  readonly toast = this.currentToast.asReadonly();

  success(message: string): void {
    this.show(message, 'success');
  }

  error(message: string): void {
    this.show(message, 'error', 6000);
  }

  info(message: string): void {
    this.show(message, 'info');
  }

  dismiss(): void {
    if (this.dismissTimer) clearTimeout(this.dismissTimer);
    this.dismissTimer = undefined;
    this.currentToast.set(null);
  }

  private show(message: string, tone: ToastTone, duration = 4500): void {
    if (this.dismissTimer) clearTimeout(this.dismissTimer);
    this.currentToast.set({ message, tone });
    this.dismissTimer = setTimeout(() => this.dismiss(), duration);
  }
}
