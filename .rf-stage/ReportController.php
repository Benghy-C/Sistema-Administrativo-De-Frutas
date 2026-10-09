<?php

namespace App\Http\Controllers;

use App\Services\OperationalReadService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ReportController extends Controller
{
    public function indicadores(Request $request, OperationalReadService $service)
    {
        return response()->json($service->indicadores($this->filtros($request)));
    }

    public function exportar(Request $request, string $tipo, OperationalReadService $service)
    {
        $permisos = ['compras' => 'read-compra', 'envios' => 'read-venta',
            'existencias' => 'read-camara', 'perdidas' => 'read-camara', 'gastos' => 'read-caja'];
        abort_unless(isset($permisos[$tipo]), 404);
        abort_unless(in_array($permisos[$tipo], $request->user()->apiAccess()['permissions'], true), 403);
        $filtros = $this->filtros($request);

        return response()->streamDownload(function () use ($tipo, $filtros, $service) {
            DB::transaction(function () use ($tipo, $filtros, $service) {
                if (DB::getDriverName() === 'pgsql') {
                    DB::statement('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
                }
                [$query, $columnas] = $service->reporte($tipo, $filtros);
                $archivo = fopen('php://output', 'w');
                fwrite($archivo, "\xEF\xBB\xBF");
                fputcsv($archivo, $columnas, ';', '"', '', "\r\n");
                $query->chunk(500, function ($filas) use ($archivo) {
                    foreach ($filas as $fila) {
                        $valores = array_map(function ($valor) {
                            if (is_string($valor) && preg_match('/^[\s]*[=+\-@]/u', $valor)) {
                                return "'".$valor;
                            }

                            return $valor;
                        }, array_values((array) $fila));
                        fputcsv($archivo, $valores, ';', '"', '', "\r\n");
                    }
                });
                fclose($archivo);
            });
        }, $tipo.'-'.$filtros['desde'].'-'.$filtros['hasta'].'.csv',
            ['Content-Type' => 'text/csv; charset=UTF-8', 'Cache-Control' => 'no-store']);
    }

    private function filtros(Request $request): array
    {
        return $request->validate([
            'desde' => 'required|date_format:Y-m-d',
            'hasta' => 'required|date_format:Y-m-d|after_or_equal:desde',
            'estado' => 'nullable|integer|in:0,1',
            'proveedor_id' => 'nullable|integer|min:1',
            'cliente_id' => 'nullable|integer|min:1',
            'categoria_id' => 'nullable|integer|min:1',
            'camara_id' => 'nullable|integer|min:1',
            'calidad' => 'nullable|in:A,B,C',
        ]);
    }
}
