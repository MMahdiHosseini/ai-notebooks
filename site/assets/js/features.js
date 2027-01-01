import { h, icon, icons } from './ui.js';

export function stopPresenting() {
  document.body.classList.remove('presenting');
  if (document.fullscreenElement) document.exitFullscreen();
}
export function present() {
  document.body.classList.add('presenting');
  document.querySelector('.toc details')?.setAttribute('open', '');
  document.documentElement.requestFullscreen?.().catch(() => {});
  scrollTo(0, 0);
}
addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) document.body.classList.remove('presenting'); });

function openZoom(source) {
  let s = 1, x = 0, y = 0, from = null;
  const copy = source.cloneNode(true);
  copy.removeAttribute('class');
  const set = () => { copy.style.transform = `translate(${x}px, ${y}px) scale(${s})`; };
  const zoom = (f) => { s = Math.min(8, Math.max(0.5, s * f)); set(); };
  const reset = () => { s = 1; x = y = 0; set(); };
  const btn = (name, label, onclick) => h('button', { class: 'btn', type: 'button', 'aria-label': label, onclick }, icon(name));
  const dialog = h('dialog', { class: 'zoom', onclose: () => dialog.remove() },
    h('div', { class: 'stage', ondblclick: reset,
      onwheel: (e) => { e.preventDefault(); zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15); },
      onpointerdown: (e) => { e.preventDefault(); from = [e.clientX - x, e.clientY - y]; e.currentTarget.setPointerCapture(e.pointerId); },
      onpointermove: (e) => { if (from) { x = e.clientX - from[0]; y = e.clientY - from[1]; set(); } },
      onpointerup: () => { from = null; } }, copy),
    h('div', { class: 'zoom-bar' }, btn('zoom-out', 'Zoom out', () => zoom(1 / 1.3)), btn('rotate-ccw', 'Reset', reset),
      btn('zoom-in', 'Zoom in', () => zoom(1.3)), btn('x', 'Close', () => dialog.close())));
  document.body.append(dialog);
  dialog.showModal();
  icons();
}

export function zoomable(container) {
  container.querySelectorAll('img, .out-html svg').forEach((el) => {
    el.classList.add('zoomable');
    el.setAttribute('tabindex', '0');
    el.addEventListener('click', (e) => { e.preventDefault(); openZoom(el); });
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter') openZoom(el); });
  });
}

export function collapsible(root) {
  const groups = [...root.children].map((cell) => {
    if (!cell.classList.contains('md')) return { cell, blocks: [cell] };
    const only = cell.children.length === 1 && cell.firstElementChild.tagName === 'DIV';
    return { cell, blocks: [...(only ? cell.firstElementChild : cell).children] };
  });
  const blocks = groups.flatMap((g) => g.blocks);
  const level = (el) => (/^H[1-3]$/.test(el.tagName) ? Number(el.tagName[1]) : 0);
  const update = () => {
    let closed = 0;
    blocks.forEach((b) => {
      const l = level(b);
      if (l && l <= closed) closed = 0;
      b.classList.toggle('folded', !!closed);
      if (!closed && l && b.classList.contains('shut')) closed = l;
    });
    groups.forEach((g) => g.cell.classList.toggle('folded', g.blocks.length > 0 && g.blocks.every((b) => b.classList.contains('folded'))));
  };
  blocks.filter(level).forEach((heading) => {
    const button = h('button', { class: 'fold', type: 'button', 'aria-expanded': 'true', 'aria-label': 'Collapse section',
      onclick: () => { button.setAttribute('aria-expanded', String(!heading.classList.toggle('shut'))); update(); } }, icon('chevron-down'));
    heading.prepend(button);
  });
}
