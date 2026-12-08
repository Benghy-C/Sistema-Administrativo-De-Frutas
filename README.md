# Sistema Administrativo de Frutas · Frontend

Aplicación Angular para administrar un negocio mayorista de frutas. El personal registra pedidos, envíos, gastos de caja chica, mermas y el avance de la cámara de maduración, y el dueño revisa los resultados en un dashboard.

Backend: [Sistema-Administrativo-De-Frutas-Backend](https://github.com/Benghy-C/Sistema-Administrativo-De-Frutas-Backend)

## Tecnologías

Angular 22, TypeScript, SCSS, RxJS, Chart.js con ng2-charts, despliegue en Vercel con la API en Railway.

## Pantallas

| Pantalla | Qué hace |
| --- | --- |
| Pedidos | Lista, registro y edición de pedidos de clientes. |
| Envíos | Registro de despachos y su seguimiento. |
| Cámara de maduración | Estado de la fruta en maduración. |
| Caja chica | Gastos diarios por categoría e historial. |
| Mermas | Registro de pérdidas. |
| Dashboard | Ventas y pérdidas mensuales, calidad vendida, cajas por proveedor y gastos. |
| Administración | Usuarios y roles. |

## Detalles de implementación

- Vistas de carga generadas a partir de las plantillas reales de cada pantalla, para que la página no salte al llegar los datos (`scripts/build-loading-layouts.mjs`).
- Gráficos accesibles: cada uno tiene nombre y una tabla o lista con los mismos datos.
- Diseño adaptable a escritorio y celular.

La documentación técnica está en [`docs/`](docs).

## Ejecución local

Requisitos: Node.js 22 y el [backend](https://github.com/Benghy-C/Sistema-Administrativo-De-Frutas-Backend) en ejecución.

```bash
npm ci
npm start
```

Abre `http://localhost:4200`. Las llamadas a `/api` se redirigen al backend mediante `proxy.conf.json`.

| Comando | Uso |
| --- | --- |
| `npm test` | Ejecuta las pruebas |
| `npm run build` | Genera la versión de producción |

## Autor

Benghy Castilla · Desarrollador Full Stack
