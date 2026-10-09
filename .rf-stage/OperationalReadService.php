<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;

class OperationalReadService
{
    public function indicadores(array $periodo): array
    {
        return DB::transaction(function () use ($periodo) {
            if (DB::getDriverName() === 'pgsql') {
                DB::statement('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
            }
            $compras = $this->periodo(DB::table('compra')->where('estado', 1), 'fecha', $periodo);
            $envios = $this->periodo(DB::table('venta')->where('estado', 1), 'fecha_registro', $periodo);
            $perdidas = $this->periodo(DB::table('perdidas'), 'fecha', $periodo);
            $gastos = $this->periodo(DB::table('cjchica'), 'fecha_registro', $periodo);
            $calidades = $this->periodo(DB::table('venta_detalle as d')
                ->join('venta as v', 'v.pk_venta', '=', 'd.venta_id')
                ->where('v.estado', 1), 'v.fecha_registro', $periodo)
                ->selectRaw('COALESCE(SUM(d.canta), 0) AS a, '.
                    'COALESCE(SUM(d.cantb), 0) AS b, COALESCE(SUM(d.cantc), 0) AS c')->first();
            $proveedores = $this->periodo(DB::table('compra_fruta as d')
                ->join('compra as co', 'co.id', '=', 'd.id_pedido')
                ->join('proveedores as p', 'p.id', '=', 'co.id_proveedor')
                ->where('co.estado', 1), 'co.fecha', $periodo)
                ->select('p.id', 'p.nombre')->selectRaw('SUM(d.cantidad) AS cajas')
                ->groupBy('p.id', 'p.nombre')->orderByDesc('cajas')->get();
            $categorias = $this->periodo(DB::table('cjchica as g')
                ->leftJoin('categorias_gasto as c', 'c.id', '=', 'g.categoria_id'),
                'g.fecha_registro', $periodo)
                ->select('c.id', 'c.nombre')->selectRaw('SUM(g.mmonto) AS monto')
                ->groupBy('c.id', 'c.nombre')->orderByDesc('monto')->get();
            $valorPerdidas = (clone $perdidas)->selectRaw(
                'COALESCE(SUM(cantidad * costo_unitario), 0) AS valor'
            )->value('valor');

            return [
                'periodo' => $periodo,
                'compras' => (float) (clone $compras)->sum('precio_total'),
                'envios' => (float) (clone $envios)->sum('total_ven'),
                'cajas_enviadas' => (int) (clone $envios)->sum('cant_ven'),
                'cajas_recibidas' => (int) $proveedores->sum('cajas'),
                'perdidas_cajas' => (int) (clone $perdidas)->sum('cantidad'),
                'perdidas_valor' => (float) $valorPerdidas,
                'perdidas_sin_precio' => (int) (clone $perdidas)->whereNull('costo_unitario')->sum('cantidad'),
                'gastos' => (float) (clone $gastos)->sum('mmonto'),
                'calidades' => $calidades,
                'proveedores' => $proveedores,
                'categorias' => $categorias,
                'mensual' => [
                    'compras' => $this->mensual($compras, 'fecha', 'precio_total'),
                    'envios' => $this->mensual($envios, 'fecha_registro', 'total_ven'),
                    'gastos' => $this->mensual($gastos, 'fecha_registro', 'mmonto'),
                    'perdidas' => $this->mensual($perdidas, 'fecha', 'cantidad'),
                ],
            ];
        });
    }

    public function reporte(string $tipo, array $filtros): array
    {
        [$query, $fecha, $columnas] = match ($tipo) {
            'compras' => [
                DB::table('compra as co')->join('proveedores as p', 'p.id', '=', 'co.id_proveedor')
                    ->join('compra_fruta as d', 'd.id_pedido', '=', 'co.id')
                    ->join('fruta as f', 'f.id', '=', 'd.id_fruta')
                    ->select('co.codigo_compra', 'co.fecha', 'p.nombre', 'f.descripcion',
                        'd.canta', 'd.cantb', 'd.cantc', 'd.precioa', 'd.preciob', 'd.precioc',
                        'co.cost_adici', 'co.precio_total', 'co.estado'),
                'co.fecha', ['Código', 'Fecha', 'Proveedor', 'Fruta', 'Cajas A', 'Cajas B', 'Cajas C',
                    'Precio A (S/)', 'Precio B (S/)', 'Precio C (S/)', 'Costos adicionales (S/)', 'Total (S/)', 'Estado'],
            ],
            'envios' => [
                DB::table('venta as v')->leftJoin('clientes as c', 'c.id', '=', 'v.id_clie')
                    ->join('venta_detalle as d', 'd.venta_id', '=', 'v.pk_venta')
                    ->join('fruta as f', 'f.id', '=', 'd.futra_id')
                    ->select('v.codigo_venta', 'v.fecha_registro', 'c.nombres', 'f.descripcion',
                        'd.canta', 'd.cantb', 'd.cantc', 'd.precia', 'd.precib', 'd.precic',
                        'v.cost_flete', 'v.cost_estiva', 'v.total_ven', 'v.estado'),
                'v.fecha_registro', ['Código', 'Fecha', 'Cliente', 'Fruta', 'Cajas A', 'Cajas B', 'Cajas C',
                    'Precio A (S/)', 'Precio B (S/)', 'Precio C (S/)', 'Flete (S/)', 'Estiba (S/)', 'Total (S/)', 'Estado'],
            ],
            'existencias' => [
                DB::table('camara_refigeracion as c')->join('compra as co', 'co.id', '=', 'c.id_compra')
                    ->join('proveedores as p', 'p.id', '=', 'co.id_proveedor')
                    ->join('fruta as f', 'f.id', '=', 'c.id_fruta')->where('co.estado', 1)
                    ->select('co.codigo_compra', 'c.fecha_registro', 'p.nombre', 'f.descripcion',
                        'c.cantidad_camara', 'c.canta', 'c.cantb', 'c.cantc'),
                'c.fecha_registro', ['Lote', 'Fecha de ingreso', 'Proveedor', 'Fruta', 'Cajas originales',
                    'Disponibles A al exportar', 'Disponibles B al exportar', 'Disponibles C al exportar'],
            ],
            'perdidas' => [
                DB::table('perdidas as pe')->join('camara_refigeracion as c', 'c.id_camara', '=', 'pe.camara_id')
                    ->join('compra as co', 'co.id', '=', 'c.id_compra')
                    ->join('fruta as f', 'f.id', '=', 'c.id_fruta')
                    ->leftJoin('users as u', 'u.id', '=', 'pe.usuario_id')
                    ->select('co.codigo_compra', 'pe.fecha', 'f.descripcion', 'pe.calidad', 'pe.cantidad',
                        'pe.costo_unitario', 'pe.motivo', 'u.name'),
                'pe.fecha', ['Lote', 'Fecha', 'Fruta', 'Calidad', 'Cajas perdidas', 'Costo por caja (S/)', 'Motivo', 'Responsable'],
            ],
            'gastos' => [
                DB::table('cjchica as g')->leftJoin('categorias_gasto as c', 'c.id', '=', 'g.categoria_id')
                    ->leftJoin('users as u', 'u.id', '=', 'g.id_user_ins')
                    ->select('g.id_caja', 'g.fecha_registro', 'g.descripcion', 'c.nombre', 'g.mmonto', 'u.name'),
                'g.fecha_registro', ['N.º de gasto', 'Fecha y hora', 'Descripción', 'Categoría', 'Monto (S/)', 'Responsable'],
            ],
        };
        $query = $this->periodo($query, $fecha, $filtros);
        if (isset($filtros['estado']) && in_array($tipo, ['compras', 'envios'], true)) {
            $query->where($tipo === 'compras' ? 'co.estado' : 'v.estado', $filtros['estado']);
        }
        if (!empty($filtros['proveedor_id']) && in_array($tipo, ['compras', 'existencias'], true)) {
            $query->where('p.id', $filtros['proveedor_id']);
        }
        if (!empty($filtros['cliente_id']) && $tipo === 'envios') {
            $query->where('c.id', $filtros['cliente_id']);
        }
        if (!empty($filtros['categoria_id']) && $tipo === 'gastos') {
            $query->where('g.categoria_id', $filtros['categoria_id']);
        }
        if (!empty($filtros['camara_id']) && $tipo === 'perdidas') {
            $query->where('pe.camara_id', $filtros['camara_id']);
        }
        if (!empty($filtros['calidad']) && $tipo === 'perdidas') {
            $query->where('pe.calidad', $filtros['calidad']);
        }

        return [$query->orderBy($fecha), $columnas];
    }

    private function periodo($query, string $fecha, array $periodo)
    {
        return $query->whereDate($fecha, '>=', $periodo['desde'])
            ->whereDate($fecha, '<=', $periodo['hasta']);
    }

    private function mensual($query, string $fecha, string $importe)
    {
        $mes = DB::getDriverName() === 'pgsql'
            ? "TO_CHAR($fecha, 'YYYY-MM')" : "strftime('%Y-%m', $fecha)";

        return (clone $query)->selectRaw($mes.' AS mes, SUM('.$importe.') AS total')
            ->groupByRaw($mes)->orderByRaw($mes)->get();
    }
}
