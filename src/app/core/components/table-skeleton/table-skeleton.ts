import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

@Component({
  selector: 'app-table-skeleton',
  standalone: true,
  templateUrl: './table-skeleton.html',
  styleUrl: './table-skeleton.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TableSkeleton {
  readonly columns = input(5);
  readonly rows = input(5);
  readonly label = input('Cargando información');
  readonly footer = input(false);
  readonly mobileCards = input(false);

  protected readonly rowItems = computed(() => Array.from({ length: Math.max(1, this.rows()) }));
  protected readonly columnItems = computed(() =>
    Array.from({ length: Math.max(1, this.columns()) }),
  );
}
