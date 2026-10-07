# Carga de datos en Florencia

Se compararon las pestañas local y publicada el 6 de octubre de 2026, usando la sesión que ya estaba abierta. No se guardaron formularios, no se modificó el backend ni se ejecutaron consultas contra la base de datos desde herramientas externas.

## Mediciones antes del ajuste

| Operación | Local | Publicada |
| --- | ---: | ---: |
| Recargar Pedidos hasta disponer del botón de editar de un registro real | 650 ms | 2.567 ms |
| Abrir el editor hasta mostrar el proveedor del pedido | 660 ms | 1.911 ms |
| Abrir Caja Chica hasta finalizar la carga de gastos | No medido | 6.034 ms |

Son muestras de navegación, no promedios estadísticos. Incluyen descarga, ejecución y consulta de datos. Los tiempos pueden variar con la conexión, el estado del servidor y la carga de la base de datos.

También se midió `/api/user` **sin credenciales**, obteniendo la respuesta esperada 401: 255 ms en el backend local, 646 ms directamente en Railway y 666 ms pasando por Vercel. Esta comparación no mide consultas autenticadas ni permite atribuir el tiempo restante a Supabase. En esa muestra, pasar por Vercel añadió unos 20 ms; eliminar el proxy no está justificado por estos resultados y requeriría revisar CORS y autenticación.

## Problemas comprobados y cambios del frontend

La pestaña publicada conservaba `main-XC2MC6T2.js` después de un despliegue. Al intentar editar se produjo `Failed to fetch dynamically imported module` porque solicitaba un archivo de la versión anterior. Después de recargar, el editor pudo abrirse. Se añadió una recuperación acotada: vuelve a cargar el destino una sola vez por minuto cuando falla un módulo desde una pantalla sin formulario. Si hay un formulario abierto, muestra un aviso y evita borrar el trabajo con una recarga automática.

Angular cargaba el código de las secciones al abrirlas por primera vez. Ahora descarga en segundo plano las pantallas permitidas para la sesión. No adelanta operaciones de escritura ni consultas de datos. Las rutas conservan sus verificaciones de acceso.

Los servicios solicitaban por separado los mismos catálogos. Un interceptor comparte las lecturas idénticas mientras están en curso y conserva proveedores, clientes y frutas durante veinte segundos, solo en memoria. Se distinguen método, URL, parámetros y cuerpo. Cambiar de sesión, cerrar sesión o recibir una respuesta a una modificación descarta los catálogos. Una consulta iniciada antes de una modificación no puede volver a poblar la caché. Las respuestas se copian para evitar que una pantalla altere los datos guardados.

Los pedidos, detalles de edición, gastos, usuarios y existencias no se conservan después de terminar su consulta. Esto evita acelerar la interfaz mostrando saldos o cantidades anteriores como si fueran actuales.

## Trabajo pendiente en el backend

La primera carga de datos necesita una respuesta real del servidor. Ni las animaciones ni la descarga anticipada de Angular eliminan ese tiempo. No se ha confirmado la región de Railway, la región de Supabase, el plan contratado, una posible suspensión del servicio ni cuánto tarda cada consulta SQL; atribuirles el problema sin medirlo sería una suposición.

Los contratos se revisaron en `routes/api.php`, sus controladores y los servicios Angular correspondientes. `app/Services/OrderEditorReader.php` ya reúne cabecera, detalle y catálogos en una llamada SQL. `app/Services/OrderReader.php` hace una consulta para el día. `app/Http/Controllers/CajaChicaController.php`, método `show`, hace una consulta a `sp_listar_cj`. No hay una espera artificial en estos métodos que pueda borrarse desde el frontend.

Cambios que requieren autorización:

1. Crear `app/Http/Middleware/MeasureApiTiming.php` y registrarlo en `bootstrap/app.php` para medir duración total, cantidad de consultas y tiempo SQL. Las mediciones no deben registrar tokens, contraseñas, parámetros ni resultados. Primero se medirían `/api/user`, `/api/compra/index`, `/api/compra/{id}/edicion` y `/api/cajachica/show`.
2. Ajustar `app/Http/Controllers/CompraController.php`, método `detalle`: actualmente realiza dos llamadas SQL consecutivas, una para la cabecera y otra para las frutas. Pueden reunirse en una llamada, conservando exactamente la respuesta `{ order, items }`, siguiendo el patrón que ya usa `OrderEditorReader`.
3. Según las mediciones, revisar la conexión declarada en `config/database.php` y las regiones de los servicios. No se propone cambiar conexiones, planes, índices, migraciones ni funciones SQL sin confirmar la causa y obtener autorización.

## Verificación

La compilación de producción pasa. Las pruebas de sesión, precarga, recuperación de rutas y lecturas pasan: veinte pruebas. Cubren separación entre sesiones, vencimiento de catálogos, invalidación tras modificaciones, reintentos, permisos y protección de formularios ante una recarga.

Se publicó el commit `f1adb4f` y se confirmó que Vercel sirve `main-VW5RUZKD.js`. Después se comprobaron Pedidos, edición y Caja Chica con la misma sesión:

| Operación en la versión nueva | Primera muestra | Segunda muestra |
| --- | ---: | ---: |
| Cargar Pedidos hasta mostrar un registro real | 6.687 ms | 2.442 ms |
| Abrir la pantalla de edición | 514 ms | 200 ms |
| Abrir edición hasta mostrar los datos reales | 2.499 ms | 2.170 ms |
| Abrir Caja Chica hasta finalizar la carga | 2.200 ms | No medido |

La apertura de la pantalla de edición responde antes, pero la consulta de datos sigue tomando alrededor de dos segundos en estas muestras. La primera carga de la nueva versión también fue más lenta; estas mediciones no demuestran una reducción estable del tiempo total de todos los endpoints. La siguiente mejora debe basarse en los tiempos de Laravel y SQL, no en ocultar la carga ni conservar datos financieros anteriores.

Ambas pestañas quedaron en Pedidos. No se guardó ninguna compra ni gasto durante la verificación.

## Documentación consultada

- [Angular: estrategias de precarga](https://angular.dev/guide/routing/customizing-route-behavior).
- [Vercel: protección entre versiones de despliegue](https://vercel.com/docs/skew-protection).
- [Supabase: regiones de los proyectos](https://supabase.com/docs/guides/platform/regions).
- [Supabase: conexiones a PostgreSQL](https://supabase.com/docs/guides/database/connecting-to-postgres).
