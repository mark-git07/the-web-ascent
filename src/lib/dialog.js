export function bindDialog({ signal, liteRequested }) {
  const dialog = document.querySelector('#detail-dialog');
  const close = dialog.querySelector('#dialog-close');
  const panels = [...dialog.querySelectorAll('[data-panel]')];
  const copyStatus = dialog.querySelector('.copy-status');
  const switchView = dialog.querySelector('#switch-view');
  let opener;

  function open(id) {
    const selected = panels.find(panel => panel.dataset.panel === (id === 'camp' ? 'help' : id));
    if (!selected) return;
    for (const panel of panels) panel.hidden = panel !== selected;
    const heading = selected.querySelector('h2');
    dialog.setAttribute('aria-labelledby', heading.id);
    dialog.querySelector('#dialog-kicker').textContent = heading.dataset.kicker;
    copyStatus.textContent = '';
    if (!dialog.open) {
      opener = document.activeElement;
      dialog.showModal();
    }
    dialog.scrollTop = 0;
    close.focus();
  }

  for (const button of dialog.querySelectorAll('[data-panel-target]')) {
    button.addEventListener('click', () => open(button.dataset.panelTarget), { signal });
  }
  close.addEventListener('click', () => dialog.close(), { signal });
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    dialog.close();
  }, { signal });
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    opener?.focus();
    opener = null;
  }, { signal });
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const { left, right, top, bottom } = dialog.getBoundingClientRect();
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) {
      dialog.close();
    }
  }, { signal });

  dialog.querySelector('#copy-link').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      copyStatus.textContent = 'Portfolio link copied.';
    } catch {
      copyStatus.textContent = `Copy this link: ${window.location.href}`;
    }
  }, { signal });

  if (liteRequested) switchView.textContent = 'Try the 3D world';
  switchView.addEventListener('click', () => {
    const url = new URL(window.location.href);
    if (liteRequested) url.searchParams.delete('view');
    else url.searchParams.set('view', 'lite');
    window.location.assign(url.href);
  }, { signal });

  return { open, get isOpen() { return dialog.open; } };
}
