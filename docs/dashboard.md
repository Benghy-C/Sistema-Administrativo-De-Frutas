# Dashboard analítico

El rediseño organiza una pantalla de la marca existente: conserva la navegación, la tipografía, los colores y los tokens globales. Su alcance es local al dashboard; no introduce una identidad visual nueva ni un sistema de diseño para toda la aplicación.

El resumen presenta cuatro indicadores calculados a partir de las series existentes: ventas acumuladas, pérdidas acumuladas, cajas vendidas y cajas recibidas. Debajo aparecen cuatro gráficos: ventas y pérdidas mensuales, calidad vendida, cajas por proveedor y distribución de gastos de caja chica. La cuadrícula usa dos columnas en escritorio y una a partir de `62rem`; los indicadores pasan de cuatro a dos columnas a partir de `75rem`.

La paleta de los gráficos combina verde `#5e7254`, terracota `#ad5137` y arena `#b99370`. La segunda serie de proveedores usa el trazo arena oscuro `#896d53` para mejorar el contraste y puntos en forma de rombo para distinguirla. Las superficies, bordes y radios reutilizan los tokens de la aplicación.

Los gráficos tienen nombres accesibles. Ventas y proveedores incluyen tablas dentro de elementos `details`, con encabezados y foco visible; calidad y gastos ofrecen listas con cantidades o porcentajes. El total central del gráfico de anillo se dibuja en el canvas mediante `beforeDatasetsDraw`, antes del tooltip, para evitar que una capa HTML lo tape.

## Datos y mantenimiento

Las series son datos fijos de ejemplo definidos en `dashboard-page.ts`; no existe una conexión a API para esta pantalla. Los avisos visibles sobre esa limitación se eliminaron por solicitud del usuario. Los indicadores derivan de esas mismas series y no representan consultas a datos operativos.

Los estados de carga se generan desde las plantillas y estilos reales mediante `scripts/build-loading-layouts.mjs`. Al cambiar el HTML o SCSS, ejecutar `npm run loading:build` para mantener el esqueleto sincronizado, incluidos sus puntos de adaptación.

Se verificó el frontend con `strictTemplates: true`. Los errores de `NewOrderPage` mostrados en la captura del editor no se reprodujeron en la compilación ni en las pruebas: `editorLoading`, `loadEditor` y la importación de `OrderEditorSkeleton` están presentes. Esta comprobación no implica que se haya reiniciado VS Code.

## Referencias visuales

- [Captura de escritorio](C:/Users/bengh/.codex/visualizations/2026/10/07/01a11444-ccca-7210-850e-936287ce5b50/dashboard-escritorio.jpg)
- [Captura móvil](C:/Users/bengh/.codex/visualizations/2026/10/07/01a11444-ccca-7210-850e-936287ce5b50/dashboard-movil.jpg)
