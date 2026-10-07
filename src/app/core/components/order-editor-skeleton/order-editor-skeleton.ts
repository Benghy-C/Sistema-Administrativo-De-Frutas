import { Component, ChangeDetectionStrategy } from '@angular/core';

@Component({
  selector: 'app-order-editor-skeleton',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div class="editor-loading" role="status" aria-label="Cargando información del pedido" aria-busy="true">
    <div class="info"><span></span><div><i></i><i></i><i></i></div></div>
    <div class="body"><div><span></span><i></i><i></i></div><aside><span></span><i></i><i></i></aside></div>
  </div>`,
  styles: `
    .editor-loading { display: grid; gap: 1.25rem; }
    .info, .body > div, .body > aside { padding: 1.5rem; border: 1px solid #dce1d8; border-radius: 14px; background: #fff; }
    .info > div { display: flex; gap: 1.5rem; margin-top: 2rem; }
    span, i { display: block; border-radius: 5px; background: #edf0e9; }
    span { width: 12rem; height: 1.2rem; }
    i { height: 2.75rem; flex: 1; }
    .body { display: grid; grid-template-columns: 2fr 1fr; gap: 1.25rem; }
    .body i { margin-top: 2rem; }
    @media (max-width: 760px) { .body { grid-template-columns: 1fr; } .info > div { flex-direction: column; } .info i { flex: auto; } }
  `,
})
export class OrderEditorSkeleton {}
