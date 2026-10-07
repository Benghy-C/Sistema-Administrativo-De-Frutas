import { ChangeDetectionStrategy, Component } from '@angular/core';
import { BaseChartDirective } from 'ng2-charts';
import { ChartConfiguration, ChartData, Plugin } from 'chart.js';
import { Chart, registerables } from 'chart.js';

Chart.register(...registerables);

const palette = { green: '#5e7254', terracotta: '#ad5137', sand: '#b99370', sandStroke: '#896d53', ink: '#33402e', muted: '#57694e', grid: '#edf0ea' };
const chartOptions = {
  responsive: true, maintainAspectRatio: false,
  animation: false as const,
  plugins: {
    legend: { display: false }, title: { display: false },
    tooltip: { backgroundColor: palette.ink, padding: 12, cornerRadius: 8, displayColors: true, boxPadding: 6 },
  },
};
const axes = {
  x: { grid: { display: false }, border: { display: false }, ticks: { color: palette.muted, font: { size: 11 } } },
  y: { beginAtZero: true, grid: { color: palette.grid }, border: { display: false }, ticks: { color: palette.muted, font: { size: 11 }, maxTicksLimit: 5 } },
};

@Component({
  selector: 'app-dashboard-page',
  standalone: true,
  imports: [BaseChartDirective],
  templateUrl: './dashboard-page.html',
  styleUrl: './dashboard-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardPage {
  // Gráfico 1: Ventas por Mes (Barra)
  public barChartOptions: ChartConfiguration<'bar'>['options'] = { ...chartOptions, scales: axes };
  public barChartType = 'bar' as const;
  public barChartData: ChartData<'bar', number[]> = {
    labels: [ 'Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic' ],
    datasets: [
      { data: [ 15000, 18000, 14500, 22000, 25000, 21000, 30000, 35000, 28000, 26000, 29000, 38000 ], label: 'Ventas', backgroundColor: palette.green, borderRadius: 4, maxBarThickness: 18 },
      { data: [ 1200, 1500, 800, 1000, 1400, 900, 1100, 1300, 1600, 1200, 1000, 1500 ], label: 'Pérdidas', backgroundColor: palette.terracotta, borderRadius: 4, maxBarThickness: 18 }
    ]
  };

  // Gráfico 2: Top Productos/Calidad (Doughnut)
  public doughnutChartOptions: ChartConfiguration<'doughnut'>['options'] = { ...chartOptions, cutout: '72%' };
  public doughnutChartType = 'doughnut' as const;
  public readonly doughnutPlugins: Plugin<'doughnut'>[] = [{
    id: 'quality-total',
    beforeDatasetsDraw: (chart) => {
      const { ctx, chartArea } = chart;
      const x = (chartArea.left + chartArea.right) / 2;
      const y = (chartArea.top + chartArea.bottom) / 2;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = palette.ink;
      ctx.font = '700 30px "Segoe UI", sans-serif';
      ctx.fillText(this.formatNumber(this.qualityTotal), x, y - 10);
      ctx.fillStyle = palette.muted;
      ctx.font = '12px "Segoe UI", sans-serif';
      ctx.fillText('cajas vendidas', x, y + 18);
      ctx.restore();
    },
  }];
  public doughnutChartData: ChartData<'doughnut'> = {
    labels: [ 'Plátano Extra (Calidad A)', 'Plátano Primera (Calidad B)', 'Plátano Segunda (Calidad C)' ],
    datasets: [
      { data: [ 450, 300, 150 ], backgroundColor: [palette.green, palette.terracotta, palette.sand], borderWidth: 4, borderColor: '#fff', hoverOffset: 4 }
    ]
  };

  // Gráfico 3: Rendimiento de Proveedores (Line)
  public lineChartOptions: ChartConfiguration<'line'>['options'] = { ...chartOptions, scales: axes };
  public lineChartType = 'line' as const;
  public lineChartData: ChartData<'line', number[]> = {
    labels: [ 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre' ],
    datasets: [
      { data: [ 120, 150, 180, 160, 200, 250 ], label: 'Proveedor A', borderColor: palette.green, backgroundColor: palette.green, tension: 0.3, borderWidth: 2, pointRadius: 3, pointHoverRadius: 5 },
      { data: [ 90, 110, 140, 130, 170, 190 ], label: 'Proveedor B', borderColor: palette.sandStroke, backgroundColor: palette.sand, tension: 0.3, borderWidth: 2, pointBorderWidth: 2, pointRadius: 3, pointStyle: 'rectRot', pointHoverRadius: 5 }
    ]
  };

  // Gráfico 4: Gastos Operativos (Pie)
  public pieChartOptions: ChartConfiguration<'pie'>['options'] = { ...chartOptions };
  public pieChartType = 'pie' as const;
  public pieChartData: ChartData<'pie'> = {
    labels: [ 'Transporte', 'Alimentación', 'Mantenimiento', 'Otros' ],
    datasets: [
      { data: [ 45, 25, 20, 10 ], backgroundColor: [palette.green, palette.terracotta, palette.sand, '#dce3d8'], borderWidth: 4, borderColor: '#fff', hoverOffset: 4 }
    ]
  };

  private readonly money = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN', maximumFractionDigits: 0 });
  private readonly number = new Intl.NumberFormat('es-PE');
  public formatMoney(value: number): string { return this.money.format(value); }
  public formatNumber(value: number): string { return this.number.format(value); }
  public get salesTotal(): number { return this.barChartData.datasets[0].data.reduce((sum, value) => sum + Number(value), 0); }
  public get lossTotal(): number { return this.barChartData.datasets[1].data.reduce((sum, value) => sum + Number(value), 0); }
  public get qualityTotal(): number { return this.doughnutChartData.datasets[0].data.reduce((sum, value) => sum + Number(value), 0); }
  public get suppliedTotal(): number { return this.lineChartData.datasets.reduce((sum, dataset) => sum + dataset.data.reduce((total, value) => total + Number(value), 0), 0); }
  public get monthlyRows() { return this.barChartData.labels!.map((label, index) => ({ label: String(label), sales: Number(this.barChartData.datasets[0].data[index]), losses: Number(this.barChartData.datasets[1].data[index]) })); }
  public get supplierRows() { return this.lineChartData.labels!.map((label, index) => ({ label: String(label), a: Number(this.lineChartData.datasets[0].data[index]), b: Number(this.lineChartData.datasets[1].data[index]) })); }
  public get qualityRows() { return this.doughnutChartData.labels!.map((label, index) => ({ label: String(label), value: Number(this.doughnutChartData.datasets[0].data[index]), percentage: Math.round(Number(this.doughnutChartData.datasets[0].data[index]) / this.qualityTotal * 100) })); }
  public get expenseRows() { return this.pieChartData.labels!.map((label, index) => ({ label: String(label), value: Number(this.pieChartData.datasets[0].data[index]) })); }
}
