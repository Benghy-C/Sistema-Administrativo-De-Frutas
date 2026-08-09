import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

@Component({
  selector: 'app-summary-skeleton',
  standalone: true,
  templateUrl: './summary-skeleton.html',
  styleUrl: './summary-skeleton.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SummarySkeleton {
  readonly items = input(3);
  readonly label = input('Cargando resumen');
  readonly labelWidths = input<readonly string[]>([]);

  protected readonly itemList = computed(() => Array.from({ length: Math.max(1, this.items()) }));

  protected labelWidth(index: number): string {
    return this.labelWidths()[index] ?? '5.5rem';
  }
}
