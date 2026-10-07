import { isExpiredChunk, recoverRouteLoad } from './recover-route-load';

describe('Recuperación de pantallas después de un despliegue', () => {
  const error = new TypeError(
    'Failed to fetch dynamically imported module: https://example.invalid/chunk.js',
  );
  const makeDocument = (pathname: string) => {
    const values = new Map<string, string>();
    const replace = vi.fn();
    const document = {
      getElementById: () => null,
      location: {
        pathname,
        origin: 'https://example.invalid',
        href: `https://example.invalid${pathname}`,
        replace,
      },
      defaultView: {
        sessionStorage: {
          getItem: (key: string) => values.get(key) ?? null,
          setItem: (key: string, value: string) => values.set(key, value),
        },
      },
    } as unknown as Document;
    return { document, replace };
  };

  it('recupera el destino solicitado y evita un bucle de recargas', () => {
    const { document, replace } = makeDocument('/caja/pedidos');
    expect(recoverRouteLoad(document, '/caja/pedidos/24/editar', error)).toBe(true);
    expect(replace).toHaveBeenCalledWith('https://example.invalid/caja/pedidos/24/editar');
    expect(recoverRouteLoad(document, '/caja/pedidos/24/editar', error)).toBe(false);
    expect(replace).toHaveBeenCalledTimes(1);
  });

  it('no recarga un formulario abierto ni dirige a otro sitio', () => {
    const form = makeDocument('/caja/pedidos/24/editar');
    expect(recoverRouteLoad(form.document, '/caja/pedidos', error)).toBe(false);
    expect(form.replace).not.toHaveBeenCalled();
    const expenseForm = makeDocument('/caja-chica');
    expect(recoverRouteLoad(expenseForm.document, '/caja/pedidos', error)).toBe(false);
    const list = makeDocument('/caja/pedidos');
    expect(recoverRouteLoad(list.document, 'https://other.invalid/', error)).toBe(false);
  });

  it('no confunde un error de API con un archivo desactualizado', () => {
    expect(isExpiredChunk(new Error('Http failure response: 500'))).toBe(false);
  });
});
