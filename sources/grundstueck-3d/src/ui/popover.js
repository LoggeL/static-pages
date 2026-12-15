// Aufklappmenü an einem Knopf: Klick daneben, Escape oder Fokusverlust schließen es, der Fokus
// springt beim Schließen per Tastatur zurück auf den Knopf.

export function popover({ button, menu, onOpen, onClose }) {
  const isOpen = () => !menu.hidden;
  const place = () => {
    const b = button.getBoundingClientRect();
    menu.style.top = `${b.bottom + 6}px`;
    menu.style.left = `${Math.max(8, Math.min(b.right - menu.offsetWidth, innerWidth - menu.offsetWidth - 8))}px`;
    menu.style.maxHeight = `${Math.max(160, innerHeight - b.bottom - 14)}px`;
  };
  const close = (refocus = false) => {
    if (!isOpen()) return;
    menu.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    if (refocus) button.focus();
    onClose?.();
  };
  const open = () => {
    menu.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    onOpen?.();
    place();
    (menu.querySelector('[aria-checked="true"]') || menu.querySelector('button, input, a'))?.focus({ preventScroll: true });
  };
  button.addEventListener('click', () => (isOpen() ? close() : open()));
  document.addEventListener('pointerdown', (e) => {
    if (isOpen() && !menu.contains(e.target) && !button.contains(e.target)) close();
  }, true);
  document.addEventListener('keydown', (e) => {
    if (isOpen() && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); }
  }, true);
  menu.addEventListener('focusout', (e) => {
    if (isOpen() && e.relatedTarget && !menu.contains(e.relatedTarget) && !button.contains(e.relatedTarget)) close();
  });
  addEventListener('resize', () => { if (isOpen()) place(); });
  return { open, close, isOpen, place, button, menu };
}
