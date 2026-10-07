import { Injectable } from '@angular/core';

export interface InitialOrders {
  date: string;
  rows: unknown[];
}

@Injectable({ providedIn: 'root' })
export class InitialOrdersService {
  private snapshot: { token: string; data: InitialOrders; savedAt: number } | null = null;

  save(token: string, data: InitialOrders): void {
    this.snapshot = { token, data, savedAt: Date.now() };
  }

  take(token: string | null, state: number, start: string, end: string): unknown[] | null {
    const snapshot = this.snapshot;
    this.snapshot = null;
    if (!snapshot || snapshot.token !== token || Date.now() - snapshot.savedAt > 5000
      || state !== 0 || start !== snapshot.data.date || end !== snapshot.data.date) return null;
    return snapshot.data.rows;
  }

  clear(): void {
    this.snapshot = null;
  }
}
