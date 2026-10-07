# Cargas según la pantalla

La carga inicial de Pedidos se mantiene. Caja Chica, Cámara de Maduración, Administración, Dashboard, Nuevo pedido, Editar pedido y Nuevo envío tienen una distribución propia.

`scripts/build-loading-layouts.mjs` lee las plantillas y los estilos reales del frontend y genera las vistas de carga. Conserva las medidas de los controles, las tarjetas y los cambios de distribución en móvil. No ejecuta expresiones de Angular, no consulta la API y no incluye información de usuarios.

También genera fragmentos para las cargas de las listas, los resúmenes y la edición de pedidos. `LoadingLayout` solo admite esas cadenas locales generadas; nunca debe recibir contenido del servidor ni valores introducidos por una persona. Las vistas están ocultas para lectores de pantalla y no permiten interacción; su contenedor anuncia la carga.

Las tablas muestran cinco filas de referencia. Su altura final depende de la cantidad de registros, el texto de cada registro y la paginación. En la edición se representa un producto; la cantidad real solo se conoce cuando responde la API.

Después de modificar una plantilla o sus estilos, ejecutar `npm run loading:build`. También se ejecuta automáticamente antes de `npm start` y `npm run build`. Los archivos con `generated` y los bloques marcados en `src/index.html` se generan de nuevo; no se editan a mano.

Verificación: `npm run loading:build`, `node --test scripts/build-loading-layouts.test.mjs` y `npm run build`. La comparación visual debe usar el mismo tamaño de ventana para la carga y la pantalla real.

No se modificaron el backend, el respaldo SQL ni los contratos HTTP.

La comprobación de los módulos encontró un fallo previo en `new-shipment-page.spec.ts:169`: el selector de clientes no aparece deshabilitado cuando el catálogo está vacío. Se reprodujo con la plantilla y el componente originales de `bd795d3` (ocho pruebas correctas y una fallida), por lo que no se atribuye al cambio de las cargas. No se alteró ese comportamiento en esta tarea.
