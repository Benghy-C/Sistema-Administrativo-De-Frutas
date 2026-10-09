<?php

namespace Tests\Feature;

use App\Http\Controllers\CamaraController;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class CamaraStockTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        Schema::create('proveedores', function (Blueprint $table) {
            $table->increments('id');
            $table->string('nombre');
        });
        Schema::create('fruta', function (Blueprint $table) {
            $table->increments('id');
            $table->string('descripcion');
        });
        Schema::create('compra', function (Blueprint $table) {
            $table->increments('id');
            $table->integer('id_proveedor');
            $table->string('codigo_compra');
            $table->date('fecha');
            $table->integer('estado');
        });
        Schema::create('camara_refigeracion', function (Blueprint $table) {
            $table->increments('id_camara');
            $table->integer('id_compra');
            $table->integer('id_fruta');
            $table->integer('cantidad_camara');
            $table->integer('canta')->nullable();
            $table->integer('cantb')->nullable();
            $table->integer('cantc')->nullable();
        });
        DB::table('proveedores')->insert(['id' => 1, 'nombre' => 'Frutas del Sur']);
        DB::table('fruta')->insert(['id' => 1, 'descripcion' => 'Plátano']);
        DB::table('compra')->insert([
            'id' => 24,
            'id_proveedor' => 1,
            'codigo_compra' => 'C-261006-163515',
            'fecha' => '2026-10-06',
            'estado' => 1,
        ]);
        DB::table('camara_refigeracion')->insert([
            'id_compra' => 24,
            'id_fruta' => 1,
            'cantidad_camara' => 65,
            'canta' => 8,
            'cantb' => 18,
            'cantc' => 34,
        ]);
    }

    private function comprobarSaldo(int $cantidad): void
    {
        $controller = app(CamaraController::class);
        $lista = $controller->index()->getData(true)[0];
        $detalle = $controller->listarOneLote(Request::create(
            '/api/camara/one-lote', 'POST', ['p_id_lote' => 24]
        ))->getData(true)[0][0];
        $resumen = $controller->listarCantidades()->getData(true)[0][0];

        $this->assertEquals($cantidad, $lista[0]['cantidad']);
        $this->assertEquals($cantidad, $detalle['cantidad']);
        $this->assertEquals(65, $detalle['cantidad_original']);
        $this->assertEquals(
            $cantidad,
            $resumen['cantidada'] + $resumen['cantidadb'] + $resumen['cantidadc']
        );
        $this->assertDatabaseHas('camara_refigeracion', ['cantidad_camara' => 65]);
    }

    public function test_lista_detalle_y_resumen_muestran_el_saldo_disponible(): void
    {
        $this->comprobarSaldo(60);
        DB::table('camara_refigeracion')->decrement('cantb', 4);
        $this->comprobarSaldo(56);
        DB::table('camara_refigeracion')->increment('cantb', 2);
        $this->comprobarSaldo(58);
    }

    public function test_pedidos_anulados_no_se_cuentan_como_stock_activo(): void
    {
        DB::table('compra')->where('id', 24)->update(['estado' => 0]);
        $controller = app(CamaraController::class);
        $this->assertSame([], $controller->index()->getData(true)[0]);
        $resumen = $controller->listarCantidades()->getData(true)[0][0];
        $this->assertEquals(0, $resumen['totallotes']);
        $this->assertEquals(0, $resumen['cantidada']);
        $this->assertEquals(0, $resumen['cantidadb']);
        $this->assertEquals(0, $resumen['cantidadc']);
    }
}
