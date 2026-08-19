import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MaturationChamberService, MaturationLot, MaturationStats, Proveedor } from '../maturation-chamber';

@Component({
  selector: 'app-maturation-chamber-page',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './maturation-chamber-page.html',
  styleUrls: ['./maturation-chamber-page.scss']
})
export class MaturationChamberPageComponent implements OnInit {
  stats: MaturationStats | null = null;
  lots: MaturationLot[] = [];
  proveedores: Proveedor[] = [];
  
  filtros = {
    buscar: '',
    fecha: '',
    proveedor: ''
  };

  private maturationService = inject(MaturationChamberService);
  private cdr = inject(ChangeDetectorRef);

  ngOnInit(): void {
    this.cargarEstadisticas();
    this.cargarLotes();
    this.cargarProveedores();
  }

  cargarEstadisticas(): void {
    this.maturationService.getStats().subscribe({
      next: (data) => {
        this.stats = data;
        this.cdr.detectChanges();
      },
      error: (err) => console.error('Error cargando estadísticas', err)
    });
  }

  cargarLotes(): void {
    this.maturationService.getLots(this.filtros).subscribe({
      next: (data) => {
        this.lots = data;
        this.cdr.detectChanges();
      },
      error: (err) => console.error('Error cargando lotes', err)
    });
  }

  cargarProveedores(): void {
    this.maturationService.getProveedores().subscribe({
      next: (data) => {
        this.proveedores = data;
        this.cdr.detectChanges();
      },
      error: (err) => console.error('Error cargando proveedores', err)
    });
  }

  limpiarFiltros(): void {
    this.filtros = { buscar: '', fecha: '', proveedor: '' };
    this.cargarLotes();
  }
}