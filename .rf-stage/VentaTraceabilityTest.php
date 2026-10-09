<?php

namespace Tests\Feature;

use App\Services\VentaWriter;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\ValidationException;
use Tests\TestCase;

class VentaTraceabilityTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        Schema::create('clientes', function (Blueprint $table) {
            $table->increments('id');
            $table->string('nombres')->default('Cliente');
            $table->integer('estado');
        });
        Schema::create('fruta', function (Blueprint $table) {
            $table->increments('id');
            $table->string('descripcion')->default('Plátano');
            $table->integer('estado');
        });
        Schema::create('compra', function (Blueprint $table) {
            $table->increments('id');
            $table->string('codigo_compra')->default('C-PRUEBA');
            $table->date('fecha');
            $table->integer('estado');
        });
        Schema::create('camara_refigeracion', function (Blueprint $table) {
            $table->bigIncrements('id_camara');
            $table->integer('id_compra');
            $table->integer('id_fruta');
            $table->integer('canta');
            $table->integer('cantb');
            $table->integer('cantc');
        });
        Schema::create('venta', function (Blueprint $table) {
            $table->increments('pk_venta');
            $table->string('codigo_venta');
            $table->integer('id_clie');
            $table->integer('cant_ven');
            $table->decimal('total_ven', 16, 2);
            $table->decimal('cost_flete', 16, 2);
            $table->decimal('cost_estiva', 16, 2);
            $table->integer('estado');
            $table->timestamp('fecha_registro');
        });
        Schema::create('venta_detalle', function (Blueprint $table) {
            $table->increments('pk_ventadeta');
            $table->integer('venta_id');
            $table->integer('futra_id');
            foreach (['a', 'b', 'c'] as $calidad) {
                $table->integer('cant'.$calidad);
                $table->decimal('preci'.$calidad, 16, 2);
            }
            $table->decimal('subtotal', 16, 2);
            $table->integer('estadodeta');
            $table->timestamp('fecha_registrodet');
        });
        (require database_path('migrations/2026_10_08_180000_create_shipment_traceability.php'))->up();
        (require database_path('migrations/2026_10_08_190000_create_shipment_operations.php'))->up();
        DB::table('clientes')->insert(['id' => 1, 'estado' => 1]);
        DB::table('fruta')->insert(['id' => 1, 'estado' => 1]);
        DB::table('compra')->insert([
            ['id' => 1, 'fecha' => '2026-10-07', 'estado' => 1],
            ['id' => 2, 'fecha' => '2026-09-07', 'estado' => 1],
        ]);
        DB::table('camara_refigeracion')->insert([
            ['id_camara' => 1, 'id_compra' => 1, 'id_fruta' => 1,
                'canta' => 4, 'cantb' => 2, 'cantc' => 4],
            ['id_camara' => 2, 'id_compra' => 2, 'id_fruta' => 1,
                'canta' => 4, 'cantb' => 3, 'cantc' => 19],
        ]);
    }

    protected function datos(): array
    {
        return [
            's_codigo' => 'V-PRUEBA',
            's_idClie' => 1,
            's_cantiVen' => 4,
            's_totalVen' => '33.00',
            's_flete' => 13,
            's_estiva' => 4,
            's_fecha' => '2026-10-01',
            's_id_fru' => 1,
            's_subtotal' => 16,
            's_cantA' => 0,
            's_cantB' => 4,
            's_cantC' => 0,
            's_precioA' => 0,
            's_precioB' => 4,
            's_precioC' => 0,
        ];
    }

    public function test_guarda_fecha_y_lotes_reales_en_orden_fifo(): void
    {
        app(VentaWriter::class)->crear($this->datos(), 1);
        $this->assertDatabaseHas('venta', ['fecha_registro' => '2026-10-01']);
        $this->assertDatabaseHas('venta_lotes', [
            'camara_id' => 2, 'calidad' => 'B', 'cantidad' => 3,
        ]);
        $this->assertDatabaseHas('venta_lotes', [
            'camara_id' => 1, 'calidad' => 'B', 'cantidad' => 1,
        ]);
        $this->assertSame(1, DB::table('camara_refigeracion')->sum('cantb'));
    }

    public function test_reintento_confirma_el_mismo_envio_sin_consumir_mas_cajas(): void
    {
        $writer = app(VentaWriter::class);
        $primera = $writer->crear($this->datos(), 1);
        $segunda = $writer->crear($this->datos(), 1);
        $this->assertSame($primera[0]['numid'], $segunda[0]['numid']);
        $this->assertTrue($segunda[0]['reintento']);
        $this->assertDatabaseCount('venta', 1);
        $this->assertDatabaseCount('venta_lotes', 2);
        $this->assertSame(1, DB::table('camara_refigeracion')->sum('cantb'));
    }

    public function test_codigo_no_puede_reutilizarse_con_otros_datos_o_usuario(): void
    {
        $writer = app(VentaWriter::class);
        $writer->crear($this->datos(), 1);
        foreach ([[$this->datos(), 2],
            [array_replace($this->datos(), ['s_fecha' => '2026-10-02']), 1]] as [$datos, $usuario]) {
            try {
                $writer->crear($datos, $usuario);
                $this->fail('Debió rechazar el código utilizado.');
            } catch (ValidationException $error) {
                $this->assertStringContainsString('otro envío', $error->getMessage());
            }
        }
        $this->assertDatabaseCount('venta', 1);
    }

    public function test_stock_insuficiente_no_deja_cabecera_detalle_ni_confirmacion(): void
    {
        DB::table('camara_refigeracion')->update(['cantb' => 0]);
        try {
            app(VentaWriter::class)->crear($this->datos(), 1);
            $this->fail('Debió rechazar el stock insuficiente.');
        } catch (ValidationException) {
            $this->assertDatabaseCount('venta', 0);
            $this->assertDatabaseCount('venta_detalle', 0);
            $this->assertDatabaseCount('venta_confirmaciones', 0);
        }
    }

    public function test_fallo_en_confirmacion_revierte_cabecera_detalle_y_stock(): void
    {
        DB::unprepared(
            "CREATE TRIGGER impedir_confirmacion BEFORE INSERT ON venta_confirmaciones ".
            "BEGIN SELECT RAISE(ABORT, 'Fallo de prueba'); END"
        );
        try {
            app(VentaWriter::class)->crear($this->datos(), 1);
            $this->fail('Debió fallar la confirmación.');
        } catch (\Illuminate\Database\QueryException) {
            $this->assertDatabaseCount('venta', 0);
            $this->assertDatabaseCount('venta_detalle', 0);
            $this->assertDatabaseCount('venta_lotes', 0);
            $this->assertSame(5, DB::table('camara_refigeracion')->sum('cantb'));
        }
    }

    public function test_rechaza_cliente_inactivo_e_importes_inconsistentes(): void
    {
        foreach ([['s_totalVen' => '1.00'], ['s_precioB' => 0]] as $cambio) {
            try {
                app(VentaWriter::class)->crear(array_replace($this->datos(), $cambio), 1);
                $this->fail('Debió rechazar los importes.');
            } catch (ValidationException) {
                $this->assertDatabaseCount('venta', 0);
            }
        }
        DB::table('clientes')->update(['estado' => 0]);
        $this->expectException(ValidationException::class);
        app(VentaWriter::class)->crear($this->datos(), 1);
    }
}
