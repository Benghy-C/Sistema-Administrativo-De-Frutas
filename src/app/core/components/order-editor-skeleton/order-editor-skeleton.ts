import { Component, ChangeDetectionStrategy } from '@angular/core';
import { LoadingLayout } from '../loading-layout/loading-layout';

@Component({
  selector: 'app-order-editor-skeleton',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LoadingLayout],
  template: `<app-loading-layout variant="order" part="editor" label="Cargando información del pedido" />`,
})
export class OrderEditorSkeleton {}
