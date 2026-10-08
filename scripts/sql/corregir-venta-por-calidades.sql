BEGIN;

CREATE OR REPLACE FUNCTION public.spu_compraDetalle_ins(
    i_frutaId integer, i_ventaId integer,
    i_cantA integer, i_cantB integer, i_cantC integer,
    i_precA numeric, i_precB numeric, i_precC numeric,
    i_subTotal numeric
)
RETURNS TABLE(mensa character varying, error integer, numid integer)
LANGUAGE plpgsql
AS $function$
DECLARE
    v_a integer := COALESCE(i_cantA, 0);
    v_b integer := COALESCE(i_cantB, 0);
    v_c integer := COALESCE(i_cantC, 0);
    v_pa numeric := COALESCE(i_precA, 0);
    v_pb numeric := COALESCE(i_precB, 0);
    v_pc numeric := COALESCE(i_precC, 0);
    v_stock_a bigint;
    v_stock_b bigint;
    v_stock_c bigint;
    v_take_a integer;
    v_take_b integer;
    v_take_c integer;
    v_subtotal numeric;
    v_detail_id integer;
    v_sale public.venta%ROWTYPE;
    v_lot record;
BEGIN
    IF v_a < 0 OR v_b < 0 OR v_c < 0
       OR v_a::bigint + v_b + v_c <= 0 THEN
        RETURN QUERY SELECT
            'Ingresa al menos una caja de calidad A, B o C, sin cantidades negativas.'::varchar,
            101, 0;
        RETURN;
    END IF;

    IF v_pa::text IN ('NaN', 'Infinity', '-Infinity')
       OR v_pb::text IN ('NaN', 'Infinity', '-Infinity')
       OR v_pc::text IN ('NaN', 'Infinity', '-Infinity')
       OR v_pa < 0 OR v_pb < 0 OR v_pc < 0
       OR (v_a > 0 AND v_pa <= 0)
       OR (v_b > 0 AND v_pb <= 0)
       OR (v_c > 0 AND v_pc <= 0) THEN
        RETURN QUERY SELECT
            'Ingresa un precio mayor que cero para cada calidad seleccionada.'::varchar,
            102, 0;
        RETURN;
    END IF;

    v_subtotal := ROUND(v_a * v_pa + v_b * v_pb + v_c * v_pc, 2);
    IF i_subTotal IS NULL OR i_subTotal <> v_subtotal THEN
        RETURN QUERY SELECT 'El subtotal no coincide con las cantidades y precios.'::varchar,
            103, 0;
        RETURN;
    END IF;

    SELECT v.* INTO v_sale
    FROM public.venta v
    WHERE v.pk_venta = i_ventaId AND v.estado = 1
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN QUERY SELECT 'La venta no existe o no está activa.'::varchar, 104, 0;
        RETURN;
    END IF;

    -- Por ahora guardamos una sola fruta por venta, con sus calidades.
    IF EXISTS (
        SELECT 1 FROM public.venta_detalle d WHERE d.venta_id = i_ventaId
    ) THEN
        RETURN QUERY SELECT 'La venta ya tiene un detalle registrado.'::varchar, 105, 0;
        RETURN;
    END IF;

    IF v_sale.cant_ven IS DISTINCT FROM (v_a::bigint + v_b + v_c)
       OR v_sale.cost_flete IS NULL OR v_sale.cost_estiva IS NULL
       OR v_sale.cost_flete < 0 OR v_sale.cost_estiva < 0
       OR v_sale.cost_flete::text IN ('NaN', 'Infinity', '-Infinity')
       OR v_sale.cost_estiva::text IN ('NaN', 'Infinity', '-Infinity')
       OR v_sale.total_ven IS DISTINCT FROM
          ROUND(v_subtotal + v_sale.cost_flete + v_sale.cost_estiva, 2) THEN
        RETURN QUERY SELECT 'La cantidad o el total de la venta no coincide con su detalle.'::varchar,
            106, 0;
        RETURN;
    END IF;

    -- Bloqueamos estos lotes para que otra venta no use las mismas cajas al mismo tiempo.
    -- Primero usamos las compras más antiguas; si tienen la misma fecha, seguimos por ID.
    PERFORM c.id_camara
    FROM public.camara_refigeracion c
    JOIN public.compra co ON co.id = c.id_compra
    WHERE c.id_fruta = i_frutaId AND co.estado = 1
    ORDER BY co.fecha ASC NULLS LAST, c.id_camara ASC
    FOR UPDATE OF c, co;

    IF EXISTS (
        SELECT 1 FROM public.camara_refigeracion c
        JOIN public.compra co ON co.id = c.id_compra
        WHERE c.id_fruta = i_frutaId AND co.estado = 1
          AND (COALESCE(c.canta, 0) < 0 OR COALESCE(c.cantb, 0) < 0
               OR COALESCE(c.cantc, 0) < 0)
    ) THEN
        RETURN QUERY SELECT 'El stock contiene cantidades negativas. Revisa los lotes.'::varchar,
            107, 0;
        RETURN;
    END IF;

    SELECT COALESCE(SUM(c.canta), 0), COALESCE(SUM(c.cantb), 0),
           COALESCE(SUM(c.cantc), 0)
    INTO v_stock_a, v_stock_b, v_stock_c
    FROM public.camara_refigeracion c
    JOIN public.compra co ON co.id = c.id_compra
    WHERE c.id_fruta = i_frutaId AND co.estado = 1;

    IF v_a > v_stock_a OR v_b > v_stock_b OR v_c > v_stock_c THEN
        RETURN QUERY SELECT FORMAT(
            'Stock insuficiente para esta fruta. Disponible: A %s, B %s, C %s.',
            v_stock_a, v_stock_b, v_stock_c
        )::varchar, 108, 0;
        RETURN;
    END IF;

    FOR v_lot IN
        SELECT c.id_camara, COALESCE(c.canta, 0) AS a,
               COALESCE(c.cantb, 0) AS b, COALESCE(c.cantc, 0) AS c
        FROM public.camara_refigeracion c
        JOIN public.compra co ON co.id = c.id_compra
        WHERE c.id_fruta = i_frutaId AND co.estado = 1
        ORDER BY co.fecha ASC NULLS LAST, c.id_camara ASC
    LOOP
        EXIT WHEN v_a = 0 AND v_b = 0 AND v_c = 0;
        v_take_a := LEAST(v_a, v_lot.a);
        v_take_b := LEAST(v_b, v_lot.b);
        v_take_c := LEAST(v_c, v_lot.c);

        IF v_take_a::bigint + v_take_b + v_take_c > 0 THEN
            UPDATE public.camara_refigeracion c
            SET canta = v_lot.a - v_take_a,
                cantb = v_lot.b - v_take_b,
                cantc = v_lot.c - v_take_c
            WHERE c.id_camara = v_lot.id_camara;
        END IF;

        v_a := v_a - v_take_a;
        v_b := v_b - v_take_b;
        v_c := v_c - v_take_c;
    END LOOP;

    IF v_a <> 0 OR v_b <> 0 OR v_c <> 0 THEN
        RAISE EXCEPTION 'No se pudo completar el descuento del stock.';
    END IF;

    INSERT INTO public.venta_detalle (
        futra_id, venta_id, canta, cantb, cantc,
        precia, precib, precic, subtotal, estadodeta, fecha_registrodet
    ) VALUES (
        i_frutaId, i_ventaId,
        COALESCE(i_cantA, 0), COALESCE(i_cantB, 0), COALESCE(i_cantC, 0),
        CASE WHEN COALESCE(i_cantA, 0) > 0 THEN v_pa ELSE 0 END,
        CASE WHEN COALESCE(i_cantB, 0) > 0 THEN v_pb ELSE 0 END,
        CASE WHEN COALESCE(i_cantC, 0) > 0 THEN v_pc ELSE 0 END,
        v_subtotal, 1, CURRENT_TIMESTAMP
    ) RETURNING pk_ventadeta INTO v_detail_id;

    RETURN QUERY SELECT 'Venta registrada correctamente'::varchar, 0, v_detail_id;

EXCEPTION WHEN OTHERS THEN
    -- Si algo falla, se deshacen los cambios de esta función, incluido el descuento de cajas.
    RETURN QUERY SELECT ('No se pudo registrar el detalle: ' || SQLERRM)::varchar, 100, 0;
END;
$function$;

COMMIT;

-- Revisamos qué ventas quedaron sin detalle. Esta consulta no borra nada.
SELECT v.pk_venta, v.codigo_venta, v.fecha_registro, v.total_ven, v.estado
FROM public.venta v
WHERE NOT EXISTS (
    SELECT 1 FROM public.venta_detalle d WHERE d.venta_id = v.pk_venta
)
ORDER BY v.pk_venta DESC;
