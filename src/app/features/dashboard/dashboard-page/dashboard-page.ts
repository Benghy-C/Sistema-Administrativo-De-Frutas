import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Chart, ChartConfiguration, ChartData, registerables } from 'chart.js';
import { BaseChartDirective } from 'ng2-charts';
import { finalize, Subject, takeUntil } from 'rxjs';
import { Indicators, limaDateTime, operationError, OperationsService } from '../../../core/services/operations.service';
import { LoadingLayout } from '../../../core/components/loading-layout/loading-layout';
import { Reports } from '../reports/reports';
import { bindRouteTabs } from '../../../core/route-tabs';

Chart.register(...registerables);
const colors = ['#5e7254', '#b99370', '#ad5137', '#896d53', '#dce3d8'];
const options = {
  responsive: true, maintainAspectRatio: false, animation: false as const,
  plugins: {
    legend: { display: false },
    tooltip: { backgroundColor: '#33402e', padding: 12, boxPadding: 6 },
  },
};
const axes = {
  x: { grid: { display: false }, ticks: { color: '#57694e' } },
  y: { beginAtZero: true, ticks: { color: '#57694e' }, grid: { color: '#edf0ea' } },
};
@Component({
  selector: 'app-dashboard-page',
  imports: [BaseChartDirective, ReactiveFormsModule, LoadingLayout, Reports],
  templateUrl: './dashboard-page.html',
  styleUrls: ['./dashboard-page.scss', '../../../core/styles/operations.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardPage {
  private readonly service = inject(OperationsService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly reload = new Subject<void>();
  protected readonly today = limaDateTime().slice(0, 10);
  protected readonly filters = inject(FormBuilder).nonNullable.group({
    desde: this.today.slice(0, 8) + '01', hasta: this.today,
  });
  protected readonly tab = signal<'indicadores' | 'reportes'>('indicadores');
  protected readonly data = signal<Indicators | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly hiddenSeries = signal<Record<string, boolean>>({});
  protected toggleSeries(group: string, index: number): void {
    const key = group + index;
    this.hiddenSeries.update(current => ({ ...current, [key]: !current[key] }));
  }
  protected readonly barOptions: ChartConfiguration<'bar'>['options'] = { ...options, scales: axes };
  protected readonly roundOptions: ChartConfiguration<'doughnut'>['options'] = { ...options, cutout: '68%' };
  protected readonly lossOptions: ChartConfiguration<'bar'>['options'] = {
    ...options,
    scales: {
      x: { ...axes.x, stacked: true },
      y: { ...axes.y, stacked: true, ticks: { color: '#57694e', precision: 0 }, title: { display: true, text: 'Cajas perdidas', color: '#57694e' } },
    },
    plugins: {
      ...options.plugins,
      tooltip: {
        ...options.plugins.tooltip,
        mode: 'index', intersect: false,
        callbacks: {
          label: item => `${item.dataset.label}: ${item.parsed.y ?? 0} cajas`,
          footer: items => `Total: ${items.reduce((total, item) => total + (item.parsed.y ?? 0), 0)} cajas`,
        },
      },
    },
  };
  protected readonly losses = computed<ChartData<'bar', number[]>>(() => ({
    labels: this.data()?.meses.map(row => row.mes) ?? [],
    datasets: (['A', 'B', 'C'] as const).map((quality, index) => ({
      hidden: !!this.hiddenSeries()['losses' + index],
      label: 'Calidad ' + quality, backgroundColor: colors[index], maxBarThickness: 64,
      data: this.data()?.meses.map(row => Number(row.perdidas_calidad?.[quality] ?? 0)) ?? [],
    })),
  }));
  protected readonly hasLossBreakdown = computed(() => this.data()?.meses.every(row => row.perdidas_calidad != null) ?? false);
  protected readonly money = (value: number) => new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' }).format(value);
  protected readonly number = (value: number) => new Intl.NumberFormat('es-PE').format(value);
  protected readonly monthly = computed<ChartData<'bar', number[]>>(() => ({
    labels: this.data()?.meses.map(row => row.mes) ?? [],
    datasets: ['compras', 'envios', 'gastos'].map((key, index) => ({
      hidden: !!this.hiddenSeries()['monthly' + index],
      label: ['Compras', 'Envíos', 'Gastos'][index], backgroundColor: colors[index], borderRadius: 4,
      data: this.data()?.meses.map(row => Number(row[key as 'compras' | 'envios' | 'gastos'])) ?? [],
    })),
  }));
  protected readonly quality = computed<ChartData<'doughnut', number[]>>(() => ({
    labels: ['Calidad A', 'Calidad B', 'Calidad C'],
    datasets: [{ data: Object.values(this.data()?.calidades ?? {}).map(Number), backgroundColor: colors.slice(0, 3), borderColor: '#fff', borderWidth: 4 }],
  }));
  protected readonly suppliers = computed<ChartData<'bar', number[]>>(() => ({
    labels: this.data()?.proveedores.map(row => row.contacto) ?? [],
    datasets: [{ label: 'Cajas recibidas', data: this.data()?.proveedores.map(row => Number(row.cajas)) ?? [], backgroundColor: colors[0], borderRadius: 4 }],
  }));
  protected readonly expenses = computed<ChartData<'doughnut', number[]>>(() => ({
    labels: this.data()?.categorias.map(row => row.categoria) ?? [],
    datasets: [{ data: this.data()?.categorias.map(row => Number(row.importe)) ?? [], backgroundColor: colors, borderColor: '#fff', borderWidth: 4 }],
  }));
  protected readonly qualities = computed(() => Object.entries(this.data()?.calidades ?? {}).map(([name, boxes]) => ({ name, boxes: Number(boxes) })));
  protected readonly qualityTotal = computed(() => this.qualities().reduce((total, row) => total + row.boxes, 0));
  protected readonly selectTab: (tab: 'indicadores' | 'reportes') => Promise<boolean>;
  constructor() {
    this.selectTab = bindRouteTabs('/dashboard', {
      indicadores: 'indicadores', reportes: 'reportes',
    }, this.tab);
    this.load();
  }
  protected load(): void {
    const values = this.filters.getRawValue();
    if (!values.desde || !values.hasta || values.desde > values.hasta) {
      this.error.set(!values.desde ? 'Indica la fecha de inicio.' : !values.hasta ? 'Indica la fecha de fin.' : 'La fecha de inicio no puede ser posterior a la fecha de fin.'); return;
    }
    const months = (Number(values.hasta.slice(0, 4)) - Number(values.desde.slice(0, 4))) * 12 + Number(values.hasta.slice(5, 7)) - Number(values.desde.slice(5, 7));
    if (months > 119) { this.error.set('Consulta un período de hasta 10 años.'); return; }
    this.reload.next(); this.loading.set(true); this.error.set('');
    this.service.indicators(values).pipe(
      takeUntil(this.reload), takeUntilDestroyed(this.destroyRef), finalize(() => this.loading.set(false)),
    ).subscribe({ next: data => this.data.set(data), error: error => { this.data.set(null); this.error.set(operationError(error)); } });
  }
}
