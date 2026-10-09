<?php

namespace Tests\Feature;

use App\Services\VentaManager;
use App\Services\VentaWriter;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class VentaOperationsTest extends VentaTraceabilityTest
{
    private function operacion(): array
    {
        return ['operacion' => (string) Str::uuid(), 'version' => 1,
            'motivo' => 'Cambio solicitado por el cliente.'];
    }

    public function test_cancelar_sin_devolucion_no_inventa_existencias(): void
    {
        $id = app(VentaWriter::class)->crear($this->datos(), 1)[0]['numid'];
        $datos = $this->operacion();
        $manager = app(VentaManager::class);
        $manager->ejecutar($id, 'cancelar', $datos, 1);
        $manager->ejecutar($id, 'cancelar', $datos, 1);
        $this->assertDatabaseHas('venta', ['pk_venta' => $id, 'estado' => 0]);
        $this->assertSame(1, DB::table('camara_refigeracion')->sum('cantb'));
        $this->assertDatabaseCount('registro_actividad', 2);
    }

    public function test_devolucion_confirmada_restituye_cada_lote_una_sola_vez(): void
    {
        $id = app(VentaWriter::class)->crear($this->datos(), 1)[0]['numid'];
        $datos = $this->operacion();
        $datos['devoluciones'] = DB::table('venta_lotes')->get()->map(
            fn ($lote) => ['id' => $lote->id, 'cantidad' => $lote->cantidad]
        )->all();
        $manager = app(VentaManager::class);
        $manager->ejecutar($id, 'cancelar', $datos, 1);
        $manager->ejecutar($id, 'cancelar', $datos, 1);
        $this->assertSame(5, DB::table('camara_refigeracion')->sum('cantb'));
        $this->assertSame(4, DB::table('venta_lotes')->sum('devuelta'));
    }

    public function test_rectificacion_reduce_solo_las_cajas_devueltas(): void
    {
        $id = app(VentaWriter::class)->crear($this->datos(), 1)[0]['numid'];
        $asignacion = DB::table('venta_lotes')->where('camara_id', 1)->first();
        $datos = $this->operacion();
        $datos['envio'] = array_replace($this->datos(), [
            's_cantiVen' => 3, 's_cantB' => 3, 's_subtotal' => 12, 's_totalVen' => '29.00',
        ]);
        $datos['devoluciones'] = [['id' => $asignacion->id, 'cantidad' => 1]];
        app(VentaManager::class)->ejecutar($id, 'rectificar', $datos, 1);
        $this->assertSame(2, DB::table('camara_refigeracion')->sum('cantb'));
        $this->assertDatabaseHas('venta', ['pk_venta' => $id, 'cant_ven' => 3]);
    }

    public function test_rectificacion_rechaza_reducciones_sin_devolucion(): void
    {
        $id = app(VentaWriter::class)->crear($this->datos(), 1)[0]['numid'];
        $datos = $this->operacion();
        $datos['envio'] = array_replace($this->datos(), [
            's_cantiVen' => 3, 's_cantB' => 3, 's_subtotal' => 12, 's_totalVen' => '29.00',
        ]);
        try {
            app(VentaManager::class)->ejecutar($id, 'rectificar', $datos, 1);
            $this->fail('Debió exigir una devolución.');
        } catch (ValidationException) {
            $this->assertDatabaseHas('venta', ['pk_venta' => $id, 'cant_ven' => 4]);
            $this->assertSame(1, DB::table('camara_refigeracion')->sum('cantb'));
        }
    }

    public function test_rectificacion_agrega_salida_confirmada_y_conserva_trazabilidad(): void
    {
        $id = app(VentaWriter::class)->crear($this->datos(), 1)[0]['numid'];
        $datos = $this->operacion();
        $datos['salida_confirmada'] = true;
        $datos['envio'] = array_replace($this->datos(), [
            's_cantiVen' => 5, 's_cantB' => 5, 's_subtotal' => 20, 's_totalVen' => '37.00',
        ]);
        app(VentaManager::class)->ejecutar($id, 'rectificar', $datos, 1);
        $this->assertSame(0, DB::table('camara_refigeracion')->sum('cantb'));
        $this->assertDatabaseHas('venta_lotes', ['revision' => 2, 'cantidad' => 1]);
        $this->assertTrue(app(VentaWriter::class)->crear($this->datos(), 1)[0]['reintento']);
        $this->assertDatabaseHas('venta', ['pk_venta' => $id, 'cant_ven' => 5]);
    }

    public function test_version_obsoleta_y_devolucion_excesiva_no_modifican_stock(): void
    {
        $id = app(VentaWriter::class)->crear($this->datos(), 1)[0]['numid'];
        $manager = app(VentaManager::class);
        $manager->ejecutar($id, 'cancelar', $this->operacion(), 1);
        try {
            $manager->ejecutar($id, 'devolver', $this->operacion(), 1);
            $this->fail('Debió rechazar una versión obsoleta.');
        } catch (\Symfony\Component\HttpKernel\Exception\HttpException $error) {
            $this->assertSame(409, $error->getStatusCode());
        }
        $datos = array_replace($this->operacion(), ['version' => 2]);
        $datos['devoluciones'] = [['id' => DB::table('venta_lotes')->value('id'), 'cantidad' => 99]];
        try {
            $manager->ejecutar($id, 'devolver', $datos, 1);
            $this->fail('Debió rechazar la devolución excesiva.');
        } catch (ValidationException) {
            $this->assertSame(1, DB::table('camara_refigeracion')->sum('cantb'));
        }
    }
}
