import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';

const index = readFileSync('src/index.html', 'utf8');
function startup(route) {
  return new JSDOM(index, { url: `https://florencia.example${route}`, runScripts: 'dangerously' }).window.document;
}

test('las rutas de pestañas conservan el marco y no muestran otra sección al recargar', () => {
  for (const [route, kind] of [
    ['/administracion/clientes', 'administration'],
    ['/administracion/usuarios', 'administration'],
    ['/administracion/historial', 'administration'],
    ['/camara-maduracion/lotes', 'chamber'],
    ['/camara-maduracion/perdidas', 'chamber'],
    ['/dashboard/indicadores', 'dashboard'],
  ]) {
    const document = startup(route);
    assert.equal(document.querySelector('#app-startup').dataset.page, kind);
    assert.ok(document.querySelector('.startup-page .admin-page'), route);
    if (route.startsWith('/administracion/') && !route.endsWith('/proveedores')) {
      assert.equal(document.querySelector('.startup-page .provider-filters'), null, route);
    }
    if (route === '/camara-maduracion/perdidas') assert.equal(document.querySelector('.startup-page .orders-list'), null);
  }
  const reports = startup('/dashboard/reportes');
  assert.equal(reports.querySelector('#app-startup').dataset.page, 'dashboard');
  assert.equal(reports.querySelector('.startup-page .indicator-content'), null);
});

test('el login y las rutas públicas no muestran tarjetas ni el marco de los módulos', () => {
  for (const route of ['/login', '/login/', '/', '/ruta-inexistente']) {
    const document = startup(route);
    assert.ok(document.documentElement.hasAttribute('data-startup-public'), route);
    assert.equal(document.querySelector('.startup-sidebar, .startup-main, .startup-summary'), null, route);
    const loading = document.querySelector('#app-startup');
    assert.equal(document.defaultView.getComputedStyle(loading).display, 'none', route);
    // El mensaje y la opción de recargar siguen disponibles si falla el arranque.
    loading.setAttribute('data-error', '');
    assert.notEqual(document.defaultView.getComputedStyle(loading).display, 'none', route);
    assert.ok(document.querySelector('#app-startup-message'), route);
    assert.ok(document.querySelector('#app-startup-retry'), route);
  }
});

test('cada ruta abre su propia estructura y Pedidos conserva su carga', () => {
  for (const [route, kind, selector, count] of [
    ['/caja-chica', 'cash', '.summary-strip > div', 3],
    ['/camara-maduracion', 'chamber', '.summary-strip > div', 5],
    ['/administracion', 'administration', '.summary-strip > div', 3],
    ['/dashboard', 'dashboard', '.dashboard-card', 5],
    ['/caja/pedidos/nuevo', 'order', '.form-card', 4],
    ['/caja/pedidos/12/editar', 'order', '.form-card', 4],
    ['/caja/envios/nuevo', 'shipment', '.form-card', 5],
  ]) {
    const document = startup(route);
    assert.equal(document.querySelector('#app-startup').dataset.page, kind, route);
    assert.equal(document.querySelectorAll(`.loading-surface ${selector}`).length, count, route);
    assert.ok(document.querySelector('.loading-surface [inert][aria-hidden="true"]'), route);
    assert.equal(document.querySelectorAll('.loading-surface input:not([disabled]), .loading-surface button:not([disabled])').length, 0, route);
    assert.equal(document.querySelectorAll('.loading-surface svg').length > 0, kind !== 'dashboard', route);
    assert.ok(!document.querySelector('.loading-surface').textContent.includes(':svg:'), route);
    assert.equal(document.querySelectorAll('.loading-surface span.loading-text').length, 0, route);
  }
  for (const route of ['/caja', '/caja/pedidos', '/caja/pedidos/']) {
    const document = startup(route);
    assert.equal(document.querySelector('#app-startup').dataset.page, 'orders');
    assert.equal(document.querySelectorAll('.startup-summary > div').length, 3);
    assert.equal(document.querySelectorAll('.startup-row').length, 5);
  }
});

test('nuevo pedido y edición conservan estados distintos de productos', () => {
  const newOrder = startup('/caja/pedidos/nuevo');
  const editOrder = startup('/caja/pedidos/12/editar');
  assert.ok(newOrder.querySelector('.products-empty'));
  assert.equal(newOrder.querySelector('.product-table'), null);
  assert.ok(editOrder.querySelector('.product-table'));
  assert.equal(editOrder.querySelector('.loading-surface form'), null);
  assert.match(newOrder.querySelector('.back-link').textContent, /Nuevo pedido/);
  assert.match(editOrder.querySelector('.back-link').textContent, /Editar pedido/);
});

test('Cámara, proveedores y stock mantienen sus columnas y filas de referencia', () => {
  for (const [route, columns, rows] of [['/camara-maduracion', 7, 5], ['/administracion', 8, 5], ['/caja/envios/nuevo', 5, 3]]) {
    const table = startup(route).querySelector('.loading-surface table');
    assert.equal(table.querySelectorAll('thead th').length, columns, route);
    assert.equal(table.querySelectorAll('tbody tr').length, rows, route);
  }
});

test('una descarga parcial nunca muestra la carga genérica antes de montar el módulo', () => {
  const mountOffset = index.indexOf('<!-- loading-layouts:mount:start -->');
  assert.ok(index.indexOf('<!-- loading-layouts:script:start -->') < index.indexOf('</head>'));
  for (const route of ['/camara-maduracion', '/dashboard', '/administracion', '/caja-chica', '/caja/pedidos/nuevo', '/caja/pedidos/12/editar', '/caja/envios/nuevo', '/caja/pedidos']) {
    const partial = new JSDOM(index.slice(0, mountOffset), { url: `https://florencia.example${route}`, runScripts: 'dangerously' }).window.document;
    assert.ok(partial.documentElement.hasAttribute('data-startup-pending'), route);
    assert.ok(partial.querySelector('#startup-default'), route);
    assert.equal(partial.querySelectorAll('.startup-page .startup-summary, .startup-page .startup-table').length, 0, route);
    const complete = startup(route);
    assert.equal(complete.documentElement.hasAttribute('data-startup-pending'), false, route);
    assert.equal(complete.querySelector('#startup-default'), null, route);
  }
});

test('la recarga y la carga de datos conservan las filas y columnas de la última vista', () => {
  const geometry = { '/camara-maduracion:table:7': { rows: 2, columns: [15, 15, 20, 15, 10, 15, 10], viewport: 1024, savedAt: Date.now() } };
  const dom = new JSDOM(index, {
    url: 'https://florencia.example/camara-maduracion', runScripts: 'dangerously',
    beforeParse(window) { window.sessionStorage.setItem('florencia.loading.geometry.v1', JSON.stringify(geometry)); },
  });
  const table = dom.window.document.querySelector('.loading-surface table');
  assert.equal(table.querySelectorAll('tbody tr').length, 2);
  assert.equal(table.querySelectorAll('colgroup col').length, 7);
  assert.equal(table.querySelector('col').style.width, '15%');
  const repeated = dom.window.FlorenciaLoadingGeometry.restoreLoadingGeometry(table.outerHTML, '/camara-maduracion');
  const preview = new JSDOM(repeated).window.document;
  assert.equal(preview.querySelectorAll('tbody tr').length, 2);
});

test('una memoria dañada o caducada no impide abrir el módulo', () => {
  for (const value of ['null', 'invalid', JSON.stringify({ '/camara-maduracion:table:7': { rows: 9999999, columns: [], savedAt: 0 } })]) {
    const dom = new JSDOM(index, {
      url: 'https://florencia.example/camara-maduracion', runScripts: 'dangerously',
      beforeParse(window) { window.sessionStorage.setItem('florencia.loading.geometry.v1', value); },
    });
    assert.equal(dom.window.document.querySelectorAll('.loading-surface tbody tr').length, 5);
    assert.equal(dom.window.document.documentElement.hasAttribute('data-startup-pending'), false);
  }
});

test('Caja chica conserva la forma del panel vacío al recargar y abandona ese estado al registrar gastos', () => {
  const dom = new JSDOM(index, {
    url: 'https://florencia.example/caja-chica', runScripts: 'dangerously',
    beforeParse(window) {
      window.sessionStorage.setItem('florencia.loading.geometry.v1', JSON.stringify({
        '/caja-chica:expenses': { rows: 0, columns: [], viewport: 1024, savedAt: Date.now() },
        '/caja-chica:table:3': { rows: 5, columns: [], viewport: 1024, savedAt: Date.now() },
      }));
    },
  });
  const document = dom.window.document;
  assert.ok(document.querySelector('.loading-surface .expenses-list .empty-state'));
  assert.equal(document.querySelector('.loading-surface .expenses-list table'), null);
  assert.equal(document.querySelectorAll('[data-loading-empty-expenses]').length, 0);
  const app = document.querySelector('app-root');
  app.innerHTML = '<section class="expenses-list"><div class="empty-state">Texto privado</div></section>';
  dom.window.FlorenciaLoadingGeometry.rememberLoadingGeometry();
  const saved = JSON.parse(dom.window.sessionStorage.getItem('florencia.loading.geometry.v1'));
  assert.equal(saved['/caja-chica:expenses'].rows, 0);
  assert.equal(saved['/caja-chica:table:3'], undefined);
  app.innerHTML = '<section class="expenses-list"><table><thead><tr><th>Hora</th><th>Descripción</th><th>Monto</th></tr></thead><tbody><tr><td>Un gasto</td></tr></tbody></table></section>';
  app.querySelector('table').getBoundingClientRect = () => ({ width: 300 });
  app.querySelectorAll('th').forEach(cell => { cell.getBoundingClientRect = () => ({ width: 100 }); });
  dom.window.FlorenciaLoadingGeometry.rememberLoadingGeometry();
  const updated = JSON.parse(dom.window.sessionStorage.getItem('florencia.loading.geometry.v1'));
  assert.equal(updated['/caja-chica:expenses'].rows, 1);
  assert.equal(updated['/caja-chica:table:3'].rows, 1);
});

test('la memoria guarda solamente geometría y excluye las tablas de carga', () => {
  const dom = new JSDOM(index, { url: 'https://florencia.example/camara-maduracion', runScripts: 'dangerously' });
  const document = dom.window.document;
  const app = document.querySelector('app-root');
  app.innerHTML = '<table><thead><tr><th>Proveedor</th><th>Fruta</th></tr></thead><tbody><tr><td>Texto privado de prueba</td><td>Plátano</td></tr><tr><td>Otro registro</td><td>Plátano</td></tr></tbody></table><div class="loading-surface"><table><thead><tr><th>Carga</th></tr></thead><tbody><tr><td>000</td></tr></tbody></table></div>';
  app.querySelector('table').getBoundingClientRect = () => ({ width: 200 });
  app.querySelectorAll('thead th').forEach(cell => { cell.getBoundingClientRect = () => ({ width: 100 }); });
  dom.window.FlorenciaLoadingGeometry.rememberLoadingGeometry();
  const serialized = dom.window.sessionStorage.getItem('florencia.loading.geometry.v1');
  const saved = JSON.parse(serialized);
  assert.deepEqual(saved['/camara-maduracion:table:2'].columns, [50, 50]);
  assert.equal(saved['/camara-maduracion:table:2'].rows, 2);
  assert.equal(saved['/camara-maduracion:table:1'], undefined);
  assert.ok(!serialized.includes('Texto privado'));
  assert.ok(!serialized.includes('Plátano'));
});
