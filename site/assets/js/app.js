import { CONFIG } from './config.js';
import { h, icon, icons, empty, failure, loading, content } from './ui.js';
import { present, stopPresenting, zoomable, collapsible } from './features.js';
import { fetchNotebook, renderNotebook } from './notebook.js';

const $ = (s) => document.querySelector(s);
const home = $('#home'), view = $('#view'), side = $('#side');
let projects = [], all = [], layoutMode = 'rows', domain = '', query = '', shown = '', scroll = 0, run = 0;

const link = (href, iconName, label, cls = 'btn') => h('a', { class: cls, href, target: '_blank', rel: 'noopener noreferrer' }, icon(iconName), h('span', {}, label));

const root = document.documentElement;
try { root.dataset.theme = localStorage.getItem('theme') || 'dark'; } catch { root.dataset.theme = 'dark'; }
function toggleTheme(event) {
  const apply = () => {
    root.dataset.theme = root.dataset.theme === 'light' ? 'dark' : 'light';
    try { localStorage.setItem('theme', root.dataset.theme); } catch { /* storage blocked */ }
  };
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return apply();
  if (!document.startViewTransition) {
    root.classList.add('theming');
    apply();
    setTimeout(() => root.classList.remove('theming'), 500);
    return;
  }
  // The new theme spreads out in a circle from the button.
  const box = event.currentTarget.getBoundingClientRect();
  const x = box.left + box.width / 2, y = box.top + box.height / 2;
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  document.startViewTransition(apply).ready.then(() => root.animate(
    { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
    { duration: 550, easing: 'ease-in-out', pseudoElement: '::view-transition-new(root)' })).catch(() => {});
}

const social = (href, iconName, title, sub) => h('a', { class: 'social', href, target: '_blank', rel: 'noopener noreferrer' },
  h('span', { class: 'ico' }, icon(iconName)), h('span', { class: 'txt' }, h('strong', {}, title), h('small', {}, sub)), icon('arrow-up-right'));

const items = h('div', { class: 'items' });
const count = h('p', { class: 'muted', role: 'status' });
const domains = h('nav', { class: 'domains', 'aria-label': 'AI domains' });
const search = h('input', { type: 'search', placeholder: 'Search notebooks…', 'aria-label': 'Search notebooks', dir: 'auto',
  oninput: (e) => { query = e.target.value.trim().toLowerCase(); list(); } });
const save = (key, value) => { try { localStorage.setItem(key, value); } catch { /* storage blocked */ } };
const read = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
const names = () => [...new Set(all.map((n) => n.domain))];

const rawOf = (url) => url.replace('github.com', 'raw.githubusercontent.com').replace('/blob/', '/');
const href = (n, doc) => `?n=${encodeURIComponent(n.id)}${doc ? '&doc' : ''}`;
const open = (n, doc) => (e) => { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); go(n.id, doc); };
function due(value) {
  const m = /^(\d{4})-(\d{2})$/.exec(value || '');
  if (!m) return value || '';
  const now = new Date();
  const months = (m[1] - now.getFullYear()) * 12 + (m[2] - 1 - now.getMonth());
  const date = new Date(m[1], m[2] - 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  return months > 0 ? `${date} · in ${months} month${months > 1 ? 's' : ''}` : date;
}
const text = (n) => h('span', { class: 'txt' }, h('strong', { dir: 'auto' }, n.title), h('small', { dir: 'auto' }, n.description));
const row = (n, mark) => h('li', {},
  h('a', { class: 'row', href: href(n), onclick: open(n) }, h('span', { class: 'num' }, mark), text(n), icon('arrow-right')),
  n.readme && h('a', { class: 'btn doc', href: href(n, true), onclick: open(n, true), title: 'Read description', 'aria-label': `Read description of ${n.title}` }, icon('book-open-text')));
const section = (title, iconName, rows) => rows.length ? h('section', {}, h('h2', { dir: 'auto' }, icon(iconName), title), h('ul', {}, rows)) : null;

function list() {
  const match = (n) => (!domain || n.domain === domain) && `${n.title} ${n.description} ${n.domain}`.toLowerCase().includes(query);
  const found = all.filter(match), wip = projects.filter(match);
  const everything = [...all, ...projects];
  const iconOf = (d) => everything.find((n) => n.domain === d)?.icon || 'layout-grid';
  count.textContent = `${found.length} notebook${found.length === 1 ? '' : 's'}`;
  domains.replaceChildren(...['', ...new Set(everything.map((n) => n.domain))].map((d) => h('button', { type: 'button', 'aria-pressed': String(domain === d), onclick: () => { domain = d; list(); } },
    h('span', { dir: 'auto' }, icon(d ? iconOf(d) : 'layout-grid'), d || 'All notebooks'), h('small', {}, String(all.filter((n) => !d || n.domain === d).length)))));
  items.className = `items ${layoutMode}`;
  const others = found.filter((n) => !n.pinned);
  items.replaceChildren(...[
    section('Pinned', 'pin', found.filter((n) => n.pinned).map((n) => row(n, icon(n.icon)))),
    ...[...new Set(others.map((n) => n.domain))].map((d) => section(d, iconOf(d), others.filter((n) => n.domain === d).map((n, i) => row(n, String(i + 1).padStart(2, '0'))))),
    section('In progress', 'hammer', wip.map((p) => h('li', {}, h(p.url ? 'a' : 'div', { class: 'row wip', ...(p.url ? { href: p.url, target: '_blank', rel: 'noopener noreferrer' } : {}) },
      h('span', { class: 'num' }, icon(p.icon)), text(p), p.due && h('span', { class: 'tag' }, due(p.due)), p.url && icon('external-link'))))),
  ].filter(Boolean));
  if (!found.length && !wip.length) items.append(h('div', { class: 'state' }, h('strong', {}, 'Nothing matches'),
    h('button', { class: 'btn', onclick: () => { domain = query = search.value = ''; list(); } }, 'Clear search and filters')));
  icons();
}

function go(id, doc) {
  if (id) { history.pushState({ inApp: true }, '', href({ id }, doc)); route(); }
  else if (history.state?.inApp) history.back();
  else { history.replaceState(null, '', location.pathname); route(); }
}

function textSize(step) {
  const now = parseFloat(getComputedStyle(root).getPropertyValue('--fs'));
  const next = Math.min(18, Math.max(13, now + step));
  root.style.setProperty('--fs', `${next}px`);
  save('fs', next);
}

function clipLongOutputs(container) {
  container.querySelectorAll('.outputs').forEach((box) => {
    if (box.scrollHeight < 420) return;
    const more = h('button', { class: 'btn more', type: 'button', onclick: () => {
      more.textContent = box.classList.toggle('clipped') ? 'Show full output' : 'Show less';
    } }, 'Show full output');
    box.classList.add('clipped');
    box.append(more);
  });
}

async function route() {
  const params = new URLSearchParams(location.search);
  const id = params.get('n') || '', doc = params.has('doc');
  const key = id && id + (doc ? '&doc' : '');
  if (key === shown) return;
  if (!shown) scroll = window.scrollY;
  shown = key;
  stopPresenting();
  const current = ++run;
  document.body.classList.toggle('reading', !!id);
  home.hidden = !!id;
  view.hidden = !id;
  if (!id) { document.title = CONFIG.siteName; window.scrollTo({ top: scroll, behavior: 'instant' }); return; }

  const nb = all.find((n) => n.id === id);
  const back = h('button', { class: 'btn primary', type: 'button', onclick: () => go('') }, icon('arrow-left'), 'Back');
  const actions = h('div', { class: 'actions' });
  const body = h('div', {}, loading());
  const toc = h('aside', { class: 'toc' });
  const meta = h('div', { class: 'meta' });
  const i = all.indexOf(nb);
  const step = (n, label) => n ? h('button', { class: 'card', type: 'button', onclick: () => go(n.id) }, h('small', {}, label), h('strong', { dir: 'auto' }, n.title)) : h('span');
  view.classList.remove('no-code');
  view.replaceChildren(
    h('div', { class: 'topbar' }, back, h('span', { class: 'crumb', dir: 'auto' }, nb ? `${nb.domain} / ${nb.title}` : ''), actions, h('i', { class: 'progress' })),
    ...(nb ? [h('header', { class: 'intro' }, h('span', { class: 'tag', dir: 'auto' }, nb.domain), h('h1', { dir: 'auto' }, nb.title), h('p', { class: 'muted', dir: 'auto' }, nb.description), meta,
        !doc && nb.summary.length ? h('div', { class: 'summary' }, nb.summary.map((p) => h('p', { dir: 'auto' }, p))) : null,
        nb.readme && h('button', { class: 'btn swap', type: 'button', onclick: () => go(nb.id, !doc) }, icon(doc ? 'notebook' : 'book-open-text'), doc ? 'Open notebook' : 'Read description')),
      h('button', { class: 'btn exit', type: 'button', onclick: stopPresenting }, icon('minimize'), 'Exit presentation'),
      h('div', { class: 'reader' }, toc, h('div', {}, h('div', { class: 'reader-main' }, body), h('div', { class: 'pager' }, step(all[i - 1], 'Previous'), step(all[i + 1], 'Next'))))]
      : [empty('search-x', 'Notebook not found', 'It may have been renamed or removed.')]));
  window.scrollTo({ top: 0, behavior: 'instant' });
  back.focus({ preventScroll: true });
  icons();
  if (!nb) return;
  document.title = `${nb.title} · ${CONFIG.siteName}`;
  try {
    const source = doc ? nb.readme : nb.url;
    if (!source) throw new Error('This notebook has no description file.');
    const raw = rawOf(source);
    let file, notebook;
    if (doc) {
      const response = await fetch(raw, { cache: 'no-cache' });
      if (!response.ok) throw new Error(`Could not load the description (${response.status}).`);
      notebook = { cells: [{ cell_type: 'markdown', source: await response.text() }] };
    } else ({ text: file, notebook } = await fetchNotebook(raw));
    if (current !== run) return;
    const rendered = renderNotebook(notebook, { raw, source });
    const first = rendered.element.querySelector('.md h1');
    if (first && first.textContent.trim() === nb.title.trim()) {
      rendered.toc = rendered.toc.filter((t) => t.id !== first.id);
      first.remove();
    }
    body.replaceChildren(rendered.element);
    collapsible(rendered.element);
    zoomable(rendered.element);
    if (!doc) clipLongOutputs(body);

    const words = rendered.element.textContent.split(/\s+/).length;
    meta.replaceChildren(...[['folder-git-2', nb.repo], ['clock', `${Math.max(1, Math.round(words / 220))} min read`]].map(([ic, t]) => h('span', {}, icon(ic), t)));

    const tool = (iconName, title, onclick, cls = '') => h('button', { class: `btn ${cls}`, type: 'button', title, 'aria-label': title, onclick }, icon(iconName));
    const external = (url, iconName, title) => h('a', { class: 'btn extra', href: url, title, 'aria-label': title, target: '_blank', rel: 'noopener noreferrer' }, icon(iconName));
    const codeToggle = tool('code', 'Hide or show code', () => codeToggle.setAttribute('aria-pressed', String(view.classList.toggle('no-code'))));
    actions.replaceChildren(...[
      tool('a-arrow-down', 'Smaller text', () => textSize(-1)),
      tool('a-arrow-up', 'Larger text', () => textSize(1)),
      !doc && codeToggle,
      !doc && tool('presentation', 'Presentation mode', () => { view.classList.remove('no-code'); codeToggle.setAttribute('aria-pressed', 'false'); present(); }, 'present'),
      !doc && external(`https://colab.research.google.com/github/${nb.repo}/blob/${nb.ref}/${nb.path}`, 'circle-play', 'Open in Colab'),
      external(source, 'external-link', 'View on GitHub'),
      !doc && h('a', { class: 'btn extra', href: URL.createObjectURL(new Blob([file], { type: 'application/x-ipynb+json' })), download: decodeURIComponent(nb.path.split('/').pop()), title: 'Download', 'aria-label': 'Download' }, icon('download')),
    ].filter(Boolean));

    if (rendered.toc.length) {
      toc.append(h('details', { open: window.matchMedia('(min-width: 1100px)').matches },
        h('summary', {}, icon('list'), 'On this page'),
        h('nav', {}, rendered.toc.map((t) => h('a', { class: `level-${t.level}`, href: `#${t.id}`, dir: 'auto' }, t.text)))));
      const spy = new IntersectionObserver((entries) => entries.filter((e) => e.isIntersecting).forEach((e) => {
        toc.querySelectorAll('a').forEach((a) => a.classList.toggle('active', a.hash === `#${e.target.id}`));
      }), { rootMargin: '-80px 0px -70% 0px' });
      rendered.toc.forEach((t) => { const el = document.getElementById(t.id); if (el) spy.observe(el); });
    }
    if (nb.sources.length) toc.append(h('details', { class: 'sources', open: true }, h('summary', {}, icon('library'), 'Sources'),
      h('nav', {}, nb.sources.map((s) => h('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer', dir: 'auto' }, s.title)))));
  } catch (error) {
    if (current === run) body.replaceChildren(failure(error, () => { shown = ''; route(); }));
  }
  icons();
}

side.append(
  h('button', { class: 'theme', type: 'button', 'aria-label': 'Switch light or dark theme', onclick: toggleTheme }, icon('sun-moon')),
  h('div', { class: 'me' },
    h('span', { class: 'avatar' }, h('img', { src: './assets/images/avatar.jpg', alt: '' })),
    h('div', {}, h('strong', {}, 'Mohammad Mahdi Hosseini'), h('small', {}, 'Flutter Developer & AI Engineer'))),
  domains,
  h('div', { class: 'links' },
    social('https://mmahdihosseini.github.io', 'user', 'My portfolio', 'About me and my work'),
    social('https://github.com/MMahdiHosseini', 'folder-git-2', 'GitHub', '@MMahdiHosseini')),
);
const switcher = h('button', { class: 'btn', type: 'button', title: 'Switch list or grid', 'aria-label': 'Switch list or grid',
  onclick: () => { layoutMode = layoutMode === 'rows' ? 'tiles' : 'rows'; save('layout', layoutMode); list(); } }, icon('layout-grid'));
home.append(h('div', { class: 'head' }, h('h1', {}, 'Notebooks'), search, switcher), count, items);
addEventListener('scroll', () => {
  const bar = view.querySelector('.progress');
  if (bar) bar.style.width = `${Math.min(100, (100 * scrollY) / Math.max(1, document.documentElement.scrollHeight - innerHeight))}%`;
}, { passive: true });
addEventListener('popstate', route);
// In-page anchors (table of contents) scroll without adding history entries, so Back always returns to the list.
view.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]');
  if (!a) return;
  e.preventDefault();
  view.querySelectorAll('.shut .fold').forEach((b) => b.click());
  document.getElementById(decodeURIComponent(a.hash.slice(1)))?.scrollIntoView();
});
addEventListener('keydown', (e) => { if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return;
  if (document.body.classList.contains('presenting')) stopPresenting(); else if (shown) go(''); });

async function start() {
  items.replaceChildren(loading());
  layoutMode = read('layout') || 'rows';
  if (read('fs')) root.style.setProperty('--fs', `${read('fs')}px`);
  try {
    ({ notebooks: all, projects } = await content('notebooks'));
    list();
    route();
  } catch (error) {
    items.replaceChildren(failure(error, start));
  }
  icons();
}
start();
