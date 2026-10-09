<?php

namespace Tests\Feature;

use App\Services\VentaManager;
use Illuminate\Support\Facades\DB;
use Illuminate\Pagination\Paginator;

class VentaPaginationTest extends VentaTraceabilityTest
{
    public function test_muestra_cinco_envios_por_pagina_y_resume_todos_los_filtrados(): void
    {
        for ($numero = 1; $numero <= 6; $numero++) {
            DB::table('venta')->insert([
                'codigo_venta' => 'V-'.$numero,
                'id_clie' => 1,
                'cant_ven' => 1,
                'total_ven' => 10,
                'cost_flete' => 0,
                'cost_estiva' => 0,
                'estado' => 1,
                'fecha_registro' => $numero === 6
                    ? '2026-10-08 00:00:00'
                    : '2026-10-08 12:00:00',
            ]);
        }

        $manager = app(VentaManager::class);
        $filtros = ['estado' => 1, 'desde' => '2026-10-08'];
        $primera = $manager->listar($filtros);
        $this->assertCount(5, $primera['data']);
        $this->assertSame(5, $primera['per_page']);
        $this->assertSame(6, $primera['total']);
        $this->assertSame(2, $primera['last_page']);
        $this->assertSame('V-6', $primera['data'][0]->codigo_venta);
        $this->assertSame('ENV-000006', $primera['data'][0]->numero_envio);
        $this->assertEquals(6, $primera['resumen']->cajas);

        Paginator::currentPageResolver(fn () => 2);
        try {
            $segunda = $manager->listar($filtros);
            $this->assertCount(1, $segunda['data']);
            $this->assertSame(2, $segunda['current_page']);
            $this->assertSame('V-1', $segunda['data'][0]->codigo_venta);
            $this->assertEquals(6, $segunda['resumen']->cajas);
        } finally {
            Paginator::currentPageResolver(fn () => 1);
        }

        $busqueda = $manager->listar(['buscar' => 'ENV-000006']);
        $this->assertSame(1, $busqueda['total']);
        $this->assertSame('V-6', $busqueda['data'][0]->codigo_venta);
    }
}
