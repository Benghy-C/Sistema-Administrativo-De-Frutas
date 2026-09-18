import { Component } from '@angular/core';
import { BaseChartDirective } from 'ng2-charts';
import { ChartConfiguration, ChartData, ChartType } from 'chart.js';
import { Chart, registerables } from 'chart.js';

Chart.register(...registerables);

@Component({
  selector: 'app-dashboard-page',
  standalone: true,
  imports: [BaseChartDirective],
  templateUrl: './dashboard-page.html',
  styleUrl: './dashboard-page.scss',
})
export class DashboardPage {
  // Gráfico 1: Ventas por Mes (Barra)
  public barChartOptions: ChartConfiguration['options'] = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: true, position: 'bottom' },
      title: { display: true, text: 'Ventas vs Pérdidas por Mes (S/)' }
    }
  };
  public barChartType: ChartType = 'bar';
  public barChartData: ChartData<'bar'> = {
    labels: [ 'Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic' ],
    datasets: [
      { data: [ 15000, 18000, 14500, 22000, 25000, 21000, 30000, 35000, 28000, 26000, 29000, 38000 ], label: 'Ventas', backgroundColor: '#e28059' }, // brand-terracotta
      { data: [ 1200, 1500, 800, 1000, 1400, 900, 1100, 1300, 1600, 1200, 1000, 1500 ], label: 'Pérdidas', backgroundColor: '#e53e3e' }
    ]
  };

  // Gráfico 2: Top Productos/Calidad (Doughnut)
  public doughnutChartOptions: ChartConfiguration['options'] = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { position: 'right' },
      title: { display: true, text: 'Distribución de Calidad Vendida' }
    }
  };
  public doughnutChartType: ChartType = 'doughnut';
  public doughnutChartData: ChartData<'doughnut'> = {
    labels: [ 'Plátano Extra (Calidad A)', 'Plátano Primera (Calidad B)', 'Plátano Segunda (Calidad C)' ],
    datasets: [
      { data: [ 450, 300, 150 ], backgroundColor: ['#e28059', '#3e885b', '#e2e8f0'] } // brand-terracotta, green-deep, etc
    ]
  };

  // Gráfico 3: Rendimiento de Proveedores (Line)
  public lineChartOptions: ChartConfiguration['options'] = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { position: 'bottom' },
      title: { display: true, text: 'Cajas Proveídas - Últimos 6 meses' }
    }
  };
  public lineChartType: ChartType = 'line';
  public lineChartData: ChartData<'line'> = {
    labels: [ 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre' ],
    datasets: [
      { data: [ 120, 150, 180, 160, 200, 250 ], label: 'Proveedor A', borderColor: '#e28059', tension: 0.3 },
      { data: [ 90, 110, 140, 130, 170, 190 ], label: 'Proveedor B', borderColor: '#3e885b', tension: 0.3 }
    ]
  };

  // Gráfico 4: Gastos Operativos (Pie)
  public pieChartOptions: ChartConfiguration['options'] = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { position: 'right' },
      title: { display: true, text: 'Distribución de Gastos (Caja Chica)' }
    }
  };
  public pieChartType: ChartType = 'pie';
  public pieChartData: ChartData<'pie'> = {
    labels: [ 'Transporte', 'Alimentación', 'Mantenimiento', 'Otros' ],
    datasets: [
      { data: [ 45, 25, 20, 10 ], backgroundColor: ['#2d3748', '#3e885b', '#e28059', '#cbd5e1'] }
    ]
  };
}
