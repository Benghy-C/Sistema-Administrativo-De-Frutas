import { Injectable } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class InitialEditorService {
  private snapshot: { token: string; id: number; data: unknown; savedAt: number } | null = null;
  save(token: string, id: number, data: unknown): void {
    this.snapshot = { token, id, data, savedAt: Date.now() };
  }
  take(token: string | null, id: number): unknown | null {
    const snapshot = this.snapshot;
    this.snapshot = null;
    return snapshot && snapshot.token === token && snapshot.id === id && Date.now() - snapshot.savedAt <= 5000
      ? snapshot.data : null;
  }
  clear(): void { this.snapshot = null; }
}
