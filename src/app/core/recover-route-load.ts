const recoveryKey = 'sistema-frutas.route-recovery';

export function isExpiredChunk(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk .+ failed/i.test(
    message,
  );
}

export function recoverRouteLoad(document: Document, url: string, error: unknown): boolean {
  if (!isExpiredChunk(error)) return false;
  // Una recarga no debe borrar un formulario abierto.
  const safePage = /^\/(?:caja(?:\/pedidos)?|dashboard)\/?$/;
  if (!document.getElementById('app-startup') && !safePage.test(document.location.pathname))
    return false;
  const target = new URL(url, document.location.href);
  if (target.origin !== document.location.origin) return false;
  try {
    const storage = document.defaultView?.sessionStorage;
    if (!storage) return false;
    const previous = Number(storage.getItem(recoveryKey));
    if (previous && Date.now() - previous < 60_000) return false;
    storage.setItem(recoveryKey, String(Date.now()));
  } catch {
    return false;
  }
  document.location.replace(target.href);
  return true;
}
