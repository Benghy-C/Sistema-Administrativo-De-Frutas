import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';

const index = readFileSync('src/index.html', 'utf8');
function startup(route) {
  return new JSDOM(index, { url: `https://florencia.example${route}`, runScripts: 'dangerously' }).window.document;
}

test('cada ruta abre su propia estructura y Pedidos conserva su carga', () => {
  for (const [route, kind, selector, count] of [
    ['/caja-chica', 'cash', '.summary-strip > div', 3],
    ['/camara-maduracion', 'chamber', '.summary-strip > div', 5],
    ['/administracion', 'administration', '.summary-strip > div', 3],
    ['/dashboard', 'dashboard', '.dashboard-card', 4],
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

test('Cámara, proveedores y stock mantienen sus columnas y cinco filas de referencia', () => {
  for (const [route, columns] of [['/camara-maduracion', 7], ['/administracion', 8], ['/caja/envios/nuevo', 4]]) {
    const table = startup(route).querySelector('.loading-surface table');
    assert.equal(table.querySelectorAll('thead th').length, columns, route);
    assert.equal(table.querySelectorAll('tbody tr').length, 5, route);
  }
});
