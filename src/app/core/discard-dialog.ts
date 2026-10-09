let pending: Promise<boolean> | null = null;

export function confirmDiscard(dirty: boolean): boolean | Promise<boolean> {
  if (!dirty) return true;
  if (pending) return pending;
  const previousFocus = document.activeElement as HTMLElement | null;
  const dialog = document.createElement('dialog');
  dialog.className = 'discard-dialog';
  dialog.setAttribute('role', 'alertdialog');
  dialog.setAttribute('aria-labelledby', 'discard-dialog-title');
  dialog.setAttribute('aria-describedby', 'discard-dialog-description');
  const title = document.createElement('h2');
  title.id = 'discard-dialog-title';
  title.textContent = '¿Salir sin guardar?';
  const description = document.createElement('p');
  description.id = 'discard-dialog-description';
  description.textContent = 'Los cambios que hiciste todavía no se han guardado.';
  const actions = document.createElement('div');
  actions.className = 'discard-dialog__actions';
  const stay = document.createElement('button');
  stay.type = 'button';
  stay.autofocus = true;
  stay.textContent = 'Seguir editando';
  const leave = document.createElement('button');
  leave.type = 'button';
  leave.className = 'discard-dialog__confirm';
  leave.textContent = 'Salir sin guardar';
  actions.append(stay, leave);
  dialog.append(title, description, actions);
  pending = new Promise(resolve => {
    let settled = false;
    const finish = (discard: boolean) => {
      if (settled) return;
      settled = true;
      dialog.remove();
      pending = null;
      if (previousFocus?.isConnected) previousFocus.focus();
      resolve(discard);
    };
    stay.addEventListener('click', () => finish(false));
    leave.addEventListener('click', () => finish(true));
    dialog.addEventListener('cancel', event => { event.preventDefault(); finish(false); });
    dialog.addEventListener('close', () => finish(false));
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const bounds = dialog.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) finish(false);
    });
    document.body.append(dialog);
    dialog.showModal();
    stay.focus();
  });
  return pending;
}
