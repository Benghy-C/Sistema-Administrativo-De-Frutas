// Loading previews come from the actual templates and SCSS, including their breakpoints.
// Nothing here evaluates application expressions, calls APIs or reads user information.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { parseTemplate } from '@angular/compiler';
import { JSDOM } from 'jsdom';
import * as sass from 'sass';
import postcss from 'postcss';
import { buildSync, transformSync } from 'esbuild';

const screens = {
  administration: ['administration/administration-page', 'app-administration-page'],
  chamber: ['maturation-chamber/maturation-chamber-page/maturation-chamber-page', 'app-maturation-chamber-page'],
  cash: ['petty-cash/petty-cash-page', 'app-petty-cash-page'],
  dashboard: ['dashboard/dashboard-page/dashboard-page', 'app-dashboard-page'],
  order: ['cash/new-order/new-order-page', 'app-new-order-page'],
  shipment: ['cash/new-shipment/new-shipment-page', 'app-new-shipment-page'],
};
const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const voidElements = new Set(['input', 'br', 'hr', 'img', 'col']);

function branchIsVisible(expression, variant, tab) {
  if (!expression) return true;
  if (variant === 'cash' && expression === '!error()') return true;
  if (variant === 'dashboard' && expression === 'data()') return true;
  if (variant === 'dashboard' && ['qualityTotal()', 'result.proveedores.length', 'result.categorias.length', 'result.totales.perdidas && hasLossBreakdown()'].includes(expression)) return true;
  if (expression.includes('activeTab()')) return expression.includes(`'${tab}'`);
  if (expression.includes('activeSection()')) return expression.includes(`'${tab === 'losses' ? 'losses' : 'lots'}'`);
  if (expression.includes('tab()')) return expression.includes(`'${tab === 'reportes' ? 'reportes' : 'indicadores'}'`);
  if (expression === 'visibleExpenses().length') return variant !== 'cash-empty';
  if (['visibleLots().length', 'stockLots().length'].includes(expression)) return true;
  if (variant === 'shipment' && expression === 'quality') return true;
  if (expression === 'orderProducts().length' || expression === 'hasQualityDistribution(product)') return variant === 'order';
  // Error messages, open pickers and dialogs never belong to an initial loading preview.
  return false;
}

function render(nodes, variant, tab) {
  return nodes.map(node => {
    switch (node.constructor.name) {
      case 'Text': return escape(node.value);
      case 'BoundText': {
        const expression = node.value.source;
        const captions = { 'productActionLabel()': variant === 'order' ? 'Actualizar fruta' : 'Agregar fruta', 'formTitle()': 'Registrar nuevo gasto', 'submitLabel()': 'Registrar gasto', 'totalLabel()': 'Total gastado hoy' };
        const value = expression.includes('isEditing()') ? (variant === 'order' ? 'Editar pedido' : 'Nuevo pedido')
          : Object.entries(captions).find(([key]) => expression.includes(key))?.[1]
            ?? (expression.includes('savingOrder()') ? 'Guardar pedido'
              : variant === 'shipment' && expression.includes('saving()') ? 'Guardar envío'
                : /formatCurrency\(|money\(/.test(expression) ? 'S/ 0.00' : '000');
        return `<loading-value data-loading-value>${escape(value)}</loading-value>`;
      }
      case 'IfBlock': {
        const branch = node.branches.find(branch => branchIsVisible(branch.expression?.source, variant, tab));
        return branch ? render(branch.children, variant, tab) : '';
      }
      case 'ForLoopBlock': {
        const expression = node.expression.source;
        if (variant === 'shipment' && expression === 'stockLots()') {
          return Array.from({ length: 3 }, () => render(node.children, variant, tab)).join('');
        }
        if (variant === 'dashboard' && ['qualities()', 'result.proveedores', 'result.categorias'].includes(expression)) {
          return Array.from({ length: 3 }, () => render(node.children, variant, tab)).join('');
        }
        if (/Providers\(|Clients\(|Users\(|Expenses\(|Lots\(/.test(expression) && !/filteredProviderOptions/.test(expression)) {
          return Array.from({ length: 5 }, () => render(node.children, variant, tab)).join('');
        }
        if (expression === 'orderProducts()') return render(node.children, variant, tab);
        return '';
      }
      case 'Element': {
        if (node.name.startsWith('app-') || node.name === 'caption') return '';
        const attrs = node.attributes.filter(attr => !/^(id|aria-|role|tabindex|placeholder|baseChart)/.test(attr.name));
        const attributes = attrs.map(attr => ` ${attr.name}="${escape(attr.value)}"`).join('');
        const disabled = ['input', 'select', 'textarea', 'button'].includes(node.name) ? ' disabled tabindex="-1"' : '';
        const name = node.name === 'form' && attrs.some(attr => attr.name === 'class' && attr.value === 'order-form')
          ? 'div' : node.name.replace(/^:[^:]+:/, '');
        return `<${name}${attributes}${disabled}>${voidElements.has(name) ? '' : render(node.children, variant, tab) + `</${name}>`}`;
      }
      default: return '';
    }
  }).join('');
}

function makePreview(path, variant, tab = 'providers') {
  const source = readFileSync(`src/app/features/${path}.html`, 'utf8');
  const parsed = parseTemplate(source, path);
  if (parsed.errors) throw new Error(parsed.errors.join('\n'));
  // Only the page itself: sibling dialogs are deliberately excluded.
  const document = new JSDOM(render([parsed.nodes[0]], variant, tab)).window.document;
  const page = document.body.firstElementChild;
  page.setAttribute('aria-hidden', 'true');
  page.setAttribute('inert', '');
  // Native widgets keep their real box dimensions; their contents are not displayed.
  page.querySelectorAll('input, select, textarea, button, svg, .summary-icon, .chart-container').forEach(element => element.classList.add('loading-shape'));
  page.querySelectorAll('[data-loading-value]').forEach(element => {
    const parent = element.parentElement;
    if (variant === 'shipment' && parent.closest('.stock-quality')) element.textContent = '00';
    if (/heading|back-link/.test(parent.className)) element.textContent = variant === 'order' ? 'Editar pedido' : '000';
  });
  const walker = document.createTreeWalker(page, document.defaultView.NodeFilter.SHOW_TEXT);
  const texts = [];
  while (walker.nextNode()) texts.push(walker.currentNode);
  for (const text of texts) {
    if (!text.textContent.trim() || text.parentElement.closest('svg, select, textarea, button, .visually-hidden, .loading-text')) continue;
    // Avoid extra native spans: page selectors such as `.card-heading span`
    // must continue to affect only the original elements of the real template.
    const ghost = document.createElement('loading-bar');
    ghost.className = 'loading-text';
    ghost.textContent = text.textContent;
    text.replaceWith(ghost);
  }
  // Bound titles have to keep the same width as their real counterpart.
  const backTitle = page.querySelector('.back-link span');
  if (backTitle) backTitle.textContent = variant === 'order' ? 'Editar pedido' : variant === 'new-order' ? 'Nuevo pedido' : 'Nuevo envío';
  return page;
}

const layouts = {};
const parts = {};
const styles = [];
const globalSource = readFileSync('src/styles.scss', 'utf8').replace(/^@use ['"]\.\/loading-layouts\.generated['"];\s*/m, '');
const globalCss = postcss.parse(sass.compileString(globalSource, { style: 'expanded' }).css);
const rootTokens = globalCss.nodes.find(node => node.type === 'rule' && node.selector === ':root')?.toString() ?? '';
for (const [variant, [path, host]] of Object.entries(screens)) {
  const page = makePreview(path, variant);
  if (variant === 'cash') {
    const empty = makePreview(path, 'cash-empty').querySelector('.expenses-list .empty-state');
    const placeholder = page.ownerDocument.createElement('template');
    placeholder.setAttribute('data-loading-empty-expenses', '');
    placeholder.innerHTML = empty.outerHTML;
    page.querySelector('.expenses-list').appendChild(placeholder);
    page.querySelector('.table-container').classList.add('loading-expenses-reference');
    page.querySelector('.mobile-expenses').classList.add('loading-expenses-reference');
  }
  layouts[variant] = page.outerHTML;
  if (variant === 'administration') {
    for (const tab of ['clients', 'users', 'history']) layouts[`administration-${tab}`] = makePreview(path, variant, tab).outerHTML;
  }
  if (variant === 'chamber') layouts['chamber-losses'] = makePreview(path, variant, 'losses').outerHTML;
  if (variant === 'dashboard') layouts['dashboard-reportes'] = makePreview(path, variant, 'reportes').outerHTML;
  if (variant === 'order') layouts['new-order'] = makePreview(path, 'new-order').outerHTML;
  parts[variant] = {};
  const fragment = (key, elements, root = page) => {
    const wrapper = root.cloneNode(false);
    for (const element of elements.filter(Boolean)) wrapper.appendChild(element.cloneNode(true));
    parts[variant][key] = wrapper.outerHTML;
  };
  if (variant === 'order') fragment('editor', [...page.children].filter(element => !element.matches('header')));
  if (variant === 'dashboard') fragment('indicators', [page.querySelector('.indicator-content')]);
  if (variant === 'cash') {
    fragment('summary', [page.querySelector('.summary-strip')]);
    fragment('expenses', [page.querySelector('.table-container'), page.querySelector('.mobile-expenses'), page.querySelector('[data-loading-empty-expenses]')]);
  }
  if (variant === 'shipment') fragment('stock', [page.querySelector('.stock-table-container')]);
  if (variant === 'chamber') {
    fragment('summary', [page.querySelector('.summary-strip')]);
    fragment('lots', [page.querySelector('.table-container'), page.querySelector('.mobile-lots')]);
  }
  if (variant === 'administration') {
    fragment('summary', [page.querySelector('.summary-strip')]);
    for (const tab of ['providers', 'clients', 'users']) {
      const tabPage = makePreview(path, variant, tab);
      fragment(`${tab}-table`, [tabPage.querySelector('.table-container')], tabPage);
    }
  }
  const scope = `.loading-page--${variant}`;
  const classNames = new Set([...page.querySelectorAll('[class]'), page].flatMap(element => [...element.classList]));
  if (variant === 'cash') for (const element of makePreview(path, 'cash-empty').querySelectorAll('[class]')) {
    for (const name of element.classList) classNames.add(name);
  }
  if (variant === 'order') for (const element of makePreview(path, 'new-order').querySelectorAll('[class]')) {
    for (const name of element.classList) classNames.add(name);
  }
  if (variant === 'administration') for (const tab of ['clients', 'users']) {
    const alternate = makePreview(path, variant, tab);
    for (const element of alternate.querySelectorAll('[class]')) for (const name of element.classList) classNames.add(name);
  }
  const usedSelector = selector => [...selector.matchAll(/\.([a-zA-Z_][\w-]*)/g)].every(match => classNames.has(match[1]) || match[1].startsWith('loading-page--'));
  const componentPath = `src/app/features/${path}.ts`;
  const component = readFileSync(componentPath, 'utf8');
  const sharedStyles = component.match(/styleUrls:\s*\[([^\]]+)\]/)?.[1];
  const stylePaths = sharedStyles
    ? [...sharedStyles.matchAll(/['"]([^'"]+\.scss)['"]/g)].map(match => resolve(dirname(componentPath), match[1]))
    : [`src/app/features/${path}.scss`];
  const css = postcss.parse(stylePaths.map(stylePath => sass.compile(stylePath, { style: 'expanded' }).css).join('\n'));
  css.walkRules(rule => {
    if (rule.parent.type === 'atrule' && /keyframes$/.test(rule.parent.name)) return;
    const selectors = rule.selectors.filter(usedSelector);
    if (!selectors.length) rule.remove();
    else rule.selectors = selectors.map(selector => selector.includes(':host') ? selector.replaceAll(':host', scope) : `${scope} ${selector}`);
  });
  // Preserve global adjustments that apply to this specific page, after component CSS.
  const overrides = globalCss.clone();
  overrides.walkRules(rule => {
    const selectors = rule.selectors.filter(selector => usedSelector(selector) &&
      (selector.includes(host) || [...page.classList].some(name => selector.startsWith(`.${name} `) || selector.startsWith(`.${name}.`))));
    if (!selectors.length) rule.remove();
    else rule.selectors = selectors.map(selector => selector.includes(host) ? selector.replaceAll(host, scope) : `${scope} ${selector}`);
  });
  overrides.walkAtRules(rule => { if (!rule.nodes?.length) rule.remove(); });
  styles.push(css.toString(), overrides.toString());
}

const ghostCss = `
html[data-startup-pending] #app-startup { visibility: hidden; }
html[data-startup-public] #app-startup:not([data-error]) { display: none; }
.loading-surface { pointer-events: none; }
.loading-surface *, .loading-surface *::before, .loading-surface *::after { box-sizing: border-box; }
.loading-surface .visually-hidden { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap; border: 0; }
.loading-surface .loading-text { color: transparent !important; background: var(--green-mist); border-radius: .2rem; box-decoration-break: clone; -webkit-box-decoration-break: clone; }
.loading-surface .loading-shape { color: transparent !important; background-color: var(--green-mist) !important; box-shadow: none !important; opacity: 1 !important; }
.loading-surface svg { visibility: hidden; }
.loading-surface input::placeholder, .loading-surface textarea::placeholder { color: transparent !important; }
.loading-surface input::-webkit-calendar-picker-indicator { opacity: 0; }
.loading-surface .status { color: transparent !important; background: var(--green-mist) !important; }
.loading-surface td::before, .loading-surface th::before { color: transparent !important; background: var(--green-mist); }
.loading-inline > .new-order-page { padding-bottom: 0; }
.loading-inline > .new-shipment-page { padding-bottom: 0; }
.loading-inline > .dashboard-page { padding: 0; }
.loading-page--dashboard :is(.loading-text, .loading-shape, .dot, .quality-badge) { color: transparent !important; background-color: #eef0ef !important; border-color: transparent !important; box-shadow: none !important; }
.loading-page--dashboard summary::marker { color: transparent; }
.loading-surface .chart-container { border-radius: .3rem; }
.loading-page--cash .loading-expenses-reference { min-height: 17rem; }
`;
const generatedCss = styles.join('\n') + ghostCss;
writeFileSync('src/loading-layouts.generated.scss', `/* Generated by scripts/build-loading-layouts.mjs. Do not edit. */\n${generatedCss}`);
writeFileSync('src/app/core/loading-layouts.generated.ts', `// Generated from the real screen templates. No user or server content.\nexport const loadingParts = ${JSON.stringify(parts, null, 2)} as const;\n`);

const geometryCode = buildSync({ entryPoints: ['src/app/core/loading-geometry.ts'], bundle: true,
  write: false, format: 'iife', globalName: 'FlorenciaLoadingGeometry', minify: true }).outputFiles[0].text;
const prepare = `
${geometryCode}
(() => {
document.documentElement.setAttribute('data-startup-pending', '');
const path = location.pathname.replace(/\\/$/, '');
const variant = /^\\/caja\\/pedidos\\/[^/]+\\/editar$/.test(path) ? 'order' : ({
 '/caja/pedidos/nuevo': 'order', '/caja/envios/nuevo': 'shipment',
 '/caja-chica': 'cash', '/camara-maduracion': 'chamber',
 '/camara-maduracion/lotes': 'chamber', '/camara-maduracion/perdidas': 'chamber',
 '/administracion/proveedores': 'administration', '/administracion/clientes': 'administration',
 '/administracion/usuarios': 'administration', '/administracion/historial': 'administration',
 '/dashboard/indicadores': 'dashboard', '/dashboard/reportes': 'dashboard',
 '/administracion': 'administration', '/dashboard': 'dashboard'
})[path] || (/^\\/caja(?:\\/pedidos)?$/.test(path) ? 'orders' : null);
if (!variant) document.documentElement.setAttribute('data-startup-public', '');
const layouts = ${JSON.stringify(layouts)};
const alternate = {
 '/administracion/clientes': 'administration-clients', '/administracion/usuarios': 'administration-users',
 '/administracion/historial': 'administration-history', '/camara-maduracion/perdidas': 'chamber-losses',
 '/dashboard/reportes': 'dashboard-reportes'
}[path];
window.__florenciaStartup = { variant, markup: FlorenciaLoadingGeometry.restoreLoadingGeometry(layouts[alternate || (path === '/caja/pedidos/nuevo' ? 'new-order' : variant)], path) };
})();
`;
const mount = `
(() => {
try {
 const prepared = window.__florenciaStartup;
 const startup = document.getElementById('app-startup');
 if (!prepared.variant) {
   startup.querySelector('.startup-sidebar')?.remove();
   startup.querySelector('.startup-main')?.remove();
   return;
 }
 const page = startup.querySelector('.startup-page');
 const fallback = document.getElementById('startup-default');
 if (prepared.variant) startup.dataset.page = prepared.variant;
 if (prepared.markup) {
   page.classList.add('loading-surface', 'loading-page--' + prepared.variant);
   page.innerHTML = prepared.markup;
 } else {
   page.replaceChildren(fallback.content.cloneNode(true));
 }
} finally {
 delete window.__florenciaStartup;
 document.documentElement.removeAttribute('data-startup-pending');
}
})();
`;
let index = readFileSync('src/index.html', 'utf8');
const criticalCss = transformSync(rootTokens + generatedCss, { loader: 'css', minify: true }).code;
const cssBlock = `<!-- loading-layouts:styles:start -->\n<style>${criticalCss}</style>\n<!-- loading-layouts:styles:end -->`;
const scriptBlock = `<!-- loading-layouts:script:start -->\n<script>${prepare}</script>\n<!-- loading-layouts:script:end -->`;
const mountBlock = `<!-- loading-layouts:mount:start -->\n<script>${mount}</script>\n<!-- loading-layouts:mount:end -->`;
index = index.includes('<!-- loading-layouts:styles:start -->')
  ? index.replace(/<!-- loading-layouts:styles:start -->[\s\S]*?<!-- loading-layouts:styles:end -->/, cssBlock)
  : index.replace('</head>', `${cssBlock}\n</head>`);
// Preparation belongs in the head. The original fallback is an inert template,
// so progressive HTML delivery cannot paint a generic layout before mounting.
index = index.replace(/<!-- loading-layouts:script:start -->[\s\S]*?<!-- loading-layouts:script:end -->\s*/, '');
index = index.replace('</head>', `${scriptBlock}\n</head>`);
index = index.includes('<!-- loading-layouts:mount:start -->')
  ? index.replace(/<!-- loading-layouts:mount:start -->[\s\S]*?<!-- loading-layouts:mount:end -->/, mountBlock)
  : index.replace('<app-root>', `${mountBlock}\n<app-root>`);
writeFileSync('src/index.html', index.replace(/^[ \t]+$/gm, ''));
console.log('Cargas actualizadas con las plantillas y medidas de las seis pantallas.');
