// Only layout metadata is saved. No text, field values, records or credentials.
export const loadingGeometryKey = 'florencia.loading.geometry.v1';
interface Geometry {
  rows: number;
  columns: number[];
  viewport: number;
  savedAt: number;
}
type GeometryMap = Record<string, Geometry>;
const normalize = (path: string) => path.replace(/\/$/, '');
const isScreen = (path: string) => /^\/(?:caja-chica|camara-maduracion|administracion|caja(?:\/pedidos)?|caja\/pedidos\/[^/]+\/editar|caja\/envios\/nuevo)$/.test(path);

function readGeometry(): GeometryMap {
  try { return JSON.parse(sessionStorage.getItem(loadingGeometryKey) ?? '{}'); }
  catch { return {}; }
}

export function rememberLoadingGeometry(): void {
  try {
    const path = normalize(location.pathname);
    if (!isScreen(path)) return;
    const saved = readGeometry();
    for (const table of document.querySelectorAll<HTMLTableElement>('app-root table')) {
      if (table.closest('.loading-surface, [role="dialog"]') || !table.getBoundingClientRect().width) continue;
      const columns = [...table.querySelectorAll<HTMLTableCellElement>('thead tr:first-child th')];
      const rows = [...table.querySelectorAll('tbody tr')].filter(row => !row.querySelector('[colspan]'));
      if (!columns.length || !rows.length) continue;
      saved[`${path}:table:${columns.length}`] = {
        rows: Math.min(100, rows.length),
        columns: columns.map(cell => cell.getBoundingClientRect().width / table.getBoundingClientRect().width * 100),
        viewport: window.innerWidth, savedAt: Date.now(),
      };
    }
    if (/\/editar$/.test(path)) {
      const rows = document.querySelectorAll('app-root .product-table .product-row:not(.product-row--head)');
      if (rows.length && !document.querySelector('app-order-editor-skeleton')) {
        saved[`${path}:products`] = { rows: Math.min(100, rows.length), columns: [], viewport: window.innerWidth, savedAt: Date.now() };
      }
    }
    const recent = Object.entries(saved).sort((a, b) => b[1].savedAt - a[1].savedAt).slice(0, 30);
    sessionStorage.setItem(loadingGeometryKey, JSON.stringify(Object.fromEntries(recent)));
  } catch { /* Storage can be disabled without preventing the page from opening. */ }
}

export function restoreLoadingGeometry(markup: string, pathname: string): string {
  if (!markup) return markup;
  try {
    const path = normalize(pathname);
    const saved = readGeometry();
    const template = document.createElement('template');
    template.innerHTML = markup;
    const usable = (value: Geometry | undefined): value is Geometry => !!value &&
      Number.isInteger(value.rows) && value.rows > 0 && value.rows <= 100 &&
      Date.now() - value.savedAt < 30 * 60 * 1000 && Array.isArray(value.columns);
    for (const table of template.content.querySelectorAll('table')) {
      const count = table.querySelectorAll('thead tr:first-child th').length;
      const geometry = saved[`${path}:table:${count}`];
      const body = table.querySelector('tbody');
      if (!usable(geometry) || !body?.firstElementChild) continue;
      const row = body.firstElementChild.cloneNode(true);
      body.replaceChildren(...Array.from({ length: geometry.rows }, () => row.cloneNode(true)));
      if (geometry.viewport === window.innerWidth && geometry.columns.length === count &&
        geometry.columns.every(width => Number.isFinite(width) && width > 0 && width <= 100)) {
        table.querySelector('colgroup')?.remove();
        const group = document.createElement('colgroup');
        for (const width of geometry.columns) {
          const column = document.createElement('col'); column.style.width = `${width}%`; group.appendChild(column);
        }
        table.prepend(group);
      }
    }
    const productGeometry = saved[`${path}:products`];
    const productTable = template.content.querySelector('.product-table');
    const productRow = productTable?.querySelector('.product-row:not(.product-row--head)');
    if (usable(productGeometry) && productTable && productRow) {
      const row = productRow.cloneNode(true);
      productTable.querySelectorAll('.product-row:not(.product-row--head)').forEach(element => element.remove());
      productTable.append(...Array.from({ length: productGeometry.rows }, () => row.cloneNode(true)));
    }
    return template.innerHTML;
  } catch { return markup; }
}
