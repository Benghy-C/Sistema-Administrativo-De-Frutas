# Cargas según la pantalla

La carga inicial de Pedidos se mantiene. Caja Chica, Cámara de Maduración, Administración, Dashboard, Nuevo pedido, Editar pedido y Nuevo envío tienen una distribución propia.

Al recargar, la ruta y su vista de carga se preparan en la cabecera del HTML. La estructura predeterminada permanece dentro de un `template` que no se dibuja. La carga solo se hace visible después de colocar la estructura correspondiente a la ruta. Esto evita que una descarga parcial del HTML muestre primero las tres tarjetas genéricas y luego las sustituya por el módulo real. La prueba de descarga parcial cubre también los formularios y la edición de pedidos.

`scripts/build-loading-layouts.mjs` lee las plantillas y los estilos reales del frontend y genera las vistas de carga. Conserva las medidas de los controles, las tarjetas y los cambios de distribución en móvil. No ejecuta expresiones de Angular, no consulta la API y no incluye información de usuarios.

También genera fragmentos para las cargas de las listas, los resúmenes y la edición de pedidos. `LoadingLayout` solo admite esas cadenas locales generadas; nunca debe recibir contenido del servidor ni valores introducidos por una persona. Las vistas están ocultas para lectores de pantalla y no permiten interacción; su contenedor anuncia la carga.

Al salir de una página o recargarla se recuerda en la sesión la cantidad de filas visibles y la proporción de sus columnas. La carga inicial y la carga de datos consultan esa misma información para conservar la altura de la tabla. En edición también se recuerda la cantidad de productos. Solo se guardan cantidades y medidas, durante treinta minutos; no se guardan textos, valores de formularios ni registros. Si cambia el ancho de la ventana, las columnas recuperan su distribución adaptable. Sin una vista anterior válida se usan cinco filas de referencia o un producto; la cantidad definitiva se conoce al responder la API.

Después de modificar una plantilla o sus estilos, ejecutar `npm run loading:build`. También se ejecuta automáticamente antes de `npm start` y `npm run build`. Los archivos con `generated` y los bloques marcados en `src/index.html` se generan de nuevo; no se editan a mano.

Caja chica recuerda también si la última lista estaba vacía. En ese caso, la carga conserva la forma del panel vacío y sus 17 rem de contenido, usando su propia plantilla y estilos. Al aparecer gastos se descarta ese estado. Sin una vista previa, el panel de referencia reserva esa altura para evitar el desplazamiento del botón «Ver todos los gastos». La comparación local del panel vacío y su carga dio las mismas dimensiones: 344,8 px de altura total y 272 px de contenido. En móvil, la carga conserva el formulario antes del historial y no desborda la ventana de 390 px.

Verificación: `npm run loading:build`, `node --test scripts/build-loading-layouts.test.mjs` y `npm run build`. La comparación visual debe usar el mismo tamaño de ventana para la carga y la pantalla real.

No se modificaron el backend, el respaldo SQL ni los contratos HTTP.

La comprobación de los módulos encontró un fallo previo en `new-shipment-page.spec.ts:169`: el selector de clientes no aparece deshabilitado cuando el catálogo está vacío. Se reprodujo con la plantilla y el componente originales de `bd795d3` (ocho pruebas correctas y una fallida), por lo que no se atribuye al cambio de las cargas. No se alteró ese comportamiento en esta tarea.
