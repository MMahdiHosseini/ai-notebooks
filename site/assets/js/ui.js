/** Build a DOM element. Strings become text nodes, so user content is never parsed as HTML. */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (value === null || value === undefined || value === false) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key === 'class') el.className = value;
    else el.setAttribute(key, value === true ? '' : value);
  }
  el.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}

export const icon = (name) => h('i', { 'data-lucide': name, 'aria-hidden': 'true' });
export const icons = () => window.lucide?.createIcons();
export const loading = () => h('div', { class: 'state', role: 'status' }, h('span', { class: 'spinner', 'aria-hidden': 'true' }), 'Loading…');
export const empty = (iconName, title, text) => h('div', { class: 'state' }, icon(iconName), h('strong', {}, title), text && h('p', {}, text));
export const failure = (error, retry) => h('div', { class: 'state error', role: 'alert' }, icon('triangle-alert'),
  h('strong', {}, 'Could not load'), h('p', {}, error.message),
  retry && h('button', { class: 'btn', onclick: retry }, icon('rotate-cw'), 'Try again'));

/** Show loading, run the async renderer, show an error with retry if it fails. */
export async function load(target, render) {
  target.replaceChildren(loading());
  try {
    const content = await render();
    target.replaceChildren(...[content].flat(Infinity).filter(Boolean));
  } catch (error) {
    target.replaceChildren(failure(error, () => load(target, render)));
  }
  icons();
}

export function toast(message, kind = 'success') {
  let box = document.querySelector('#toasts');
  if (!box) document.body.append(box = h('div', { id: 'toasts', 'aria-live': 'polite' }));
  const item = h('div', { class: `toast ${kind}` }, icon(kind === 'success' ? 'circle-check' : 'circle-alert'), message);
  box.append(item);
  icons();
  setTimeout(() => item.remove(), 5000);
}

export async function content(name) {
  const response = await fetch(`./content/${name}.json`, { cache: 'no-cache' });
  if (!response.ok) throw new Error('The notebooks are not available yet. Please try again in a minute.');
  return response.json();
}
