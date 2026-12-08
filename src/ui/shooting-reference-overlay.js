// Presentation only: move the existing, already-bound reference DOM into a
// native modal rather than rendering a second copy of actionable controls.
export function createShootingReferenceOverlay(container) {
  let expanded = false;
  let returnScrollTop = 0;
  let returnPanelScrollTop = 0;
  let expandedScrollTop = 0;
  let current = null;

  function beforeRender() {
    if (expanded && current) {
      expandedScrollTop = current.scroll.scrollTop;
      current.dialog.close();
    }
    current = null;
  }

  function bind({ enabled = true } = {}) {
    const panel = container.querySelector?.('.shoot-tabletop__control-panel');
    const scroll = container.querySelector?.('.shoot-tabletop__control-scroll');
    const footer = container.querySelector?.('.shoot-tabletop__footer');
    const dialog = container.querySelector?.('[data-shoot-reference-dialog]');
    const launch = container.querySelector?.('[data-shoot-reference-expand]');
    const close = container.querySelector?.('[data-shoot-reference-close]');
    const host = container.querySelector?.('[data-shoot-reference-host]');
    if (!enabled || !panel || !scroll || !footer || !launch || !close || !host ||
        typeof dialog?.showModal !== 'function' || typeof dialog?.close !== 'function') {
      if (launch) launch.hidden = true;
      if (expanded && scroll) scroll.scrollTop = returnScrollTop;
      if (expanded && panel) panel.scrollTop = returnPanelScrollTop;
      expanded = false;
      return;
    }
    current = { dialog, scroll };

    function restorePanel() {
      panel.insertBefore(scroll, footer);
      expanded = false;
      launch.setAttribute('aria-expanded', 'false');
      if (dialog.open) dialog.close();
      launch.focus?.({ preventScroll: true });
      scroll.scrollTop = returnScrollTop;
      panel.scrollTop = returnPanelScrollTop;
    }

    function openReference(resuming = false) {
      if (dialog.open) return;
      if (!resuming) {
        returnScrollTop = scroll.scrollTop;
        returnPanelScrollTop = panel.scrollTop;
      }
      host.appendChild(scroll);
      try {
        dialog.showModal();
      } catch {
        // Unsupported or unavailable modal: leave the normal controls usable.
        restorePanel();
        return;
      }
      expanded = true;
      launch.setAttribute('aria-expanded', 'true');
      close.focus?.({ preventScroll: true });
      scroll.scrollTop = resuming ? expandedScrollTop : returnScrollTop;
    }

    launch.addEventListener('click', () => openReference());
    close.addEventListener('click', restorePanel);
    dialog.addEventListener('cancel', event => {
      event.preventDefault();
      restorePanel();
    });
    if (expanded) openReference(true);
  }

  function destroy() {
    if (current?.dialog.open) current.dialog.close();
    expanded = false;
    current = null;
  }

  return { beforeRender, bind, destroy };
}
