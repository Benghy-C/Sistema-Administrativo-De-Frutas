<?php

namespace Tests\Feature;

use App\Http\Controllers\VentaController;
use App\Services\VentaManager;
use App\Services\VentaWriter;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class VentaReturnValidationTest extends VentaTraceabilityTest
{
    private function solicitud(array $datos): Request
    {
        $request = Request::create('/api/venta/1/devolver', 'POST', array_replace([
            'operacion' => (string) Str::uuid(),
            'version' => 1,
            'motivo' => 'Cancelación del cliente.',
        ], $datos));
        $request->setUserResolver(fn () => (object) ['id' => 1]);

        return $request;
    }

    public function test_cancelar_sin_cajas_devueltas_no_exige_confirmacion_fisica(): void
    {
        $id = app(VentaWriter::class)->crear($this->datos(), 1)[0]['numid'];
        $response = app(VentaController::class)->cancelar(
            $this->solicitud([]), $id, app(VentaManager::class)
        );
        $this->assertSame(200, $response->getStatusCode());
        $this->assertDatabaseHas('venta', ['pk_venta' => $id, 'estado' => 0]);
        $this->assertSame(1, DB::table('camara_refigeracion')->sum('cantb'));
    }

    public function test_devolucion_vacia_se_rechaza_con_un_mensaje_claro(): void
    {
        try {
            app(VentaController::class)->devolver(
                $this->solicitud(['devolucion_confirmada' => true]),
                1,
                app(VentaManager::class)
            );
            $this->fail('Debió exigir cajas devueltas.');
        } catch (ValidationException $error) {
            $this->assertSame(
                'Indica al menos una caja que regresó a cámara.',
                $error->errors()['devoluciones'][0]
            );
            $this->assertArrayNotHasKey('devolucion_confirmada', $error->errors());
            $this->assertDatabaseCount('venta_operaciones', 0);
        }
    }

    public function test_devolucion_real_exige_confirmacion_en_espanol(): void
    {
        try {
            app(VentaController::class)->devolver(
                $this->solicitud(['devoluciones' => [['id' => 1, 'cantidad' => 1]]]),
                1,
                app(VentaManager::class)
            );
            $this->fail('Debió exigir confirmación física.');
        } catch (ValidationException $error) {
            $this->assertSame(
                'Confirma que las cajas regresaron físicamente a cámara.',
                $error->errors()['devolucion_confirmada'][0]
            );
            $this->assertDatabaseCount('venta_operaciones', 0);
        }
    }
}
