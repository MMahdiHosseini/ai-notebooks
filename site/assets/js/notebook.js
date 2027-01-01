// Read-only notebook loading and rendering. Notebook code is NEVER executed.
import { h, icon, toast } from './ui.js';

const MAX_BYTES = 10 * 1024 * 1024;
const TIMEOUT_MS = 20000;

export async function fetchNotebook(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(url, { signal: controller.signal, cache: 'no-cache', redirect: 'follow', credentials: 'omit' });
    if (response.status === 404) throw new Error('Notebook file not found. It may have been renamed or removed.');
    if (response.status === 429) throw new Error('The server is limiting requests right now. Please wait a minute and try again.');
    if (!response.ok) throw new Error(`The server returned an error (${response.status}).`);
    const tooBig = () => new Error('This notebook is larger than 10 MB. Please download it from GitHub.');
    if (Number(response.headers.get('content-length')) > MAX_BYTES) throw tooBig();
    const reader = response.body.getReader();
    const chunks = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > MAX_BYTES) { controller.abort(); throw tooBig(); }
      chunks.push(value);
    }
    const text = await new Blob(chunks).text();
    return { text, notebook: parseNotebook(text) };
  } catch (error) {
    if (error.name === 'AbortError') throw new Error('Loading took too long. Please try again.');
    if (error instanceof TypeError) throw new Error('Could not load the file. Check your connection and try again.');
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

const isText = (v) => typeof v === 'string' || (Array.isArray(v) && v.every((x) => typeof x === 'string'));
const join = (v) => (Array.isArray(v) ? v.join('') : String(v ?? ''));

/** Validate the whole file first, so a broken notebook is never shown half-rendered. */
export function parseNotebook(text) {
  let nb;
  try { nb = JSON.parse(text); } catch { throw new Error('This file is not valid notebook JSON.'); }
  if (!nb || !Array.isArray(nb.cells) || !(nb.nbformat >= 4)) throw new Error('Unsupported notebook format (Jupyter nbformat 4 or newer is required).');
  for (const cell of nb.cells) {
    const ok = cell && ['markdown', 'code', 'raw'].includes(cell.cell_type) && isText(cell.source)
      && (cell.cell_type !== 'code' || (Array.isArray(cell.outputs) && cell.outputs.every((o) => o && typeof o === 'object')));
    if (!ok) throw new Error('This notebook contains a damaged or unsupported cell.');
  }
  return nb;
}

function clean(html) {
  const fragment = window.DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ['style', 'form', 'input', 'button', 'textarea', 'select', 'iframe', 'object', 'embed', 'video', 'audio', 'dialog'],
    FORBID_ATTR: ['style', 'id', 'name', 'srcset'],
    RETURN_DOM_FRAGMENT: true,
  });
  // Notebook HTML must not borrow the site's own styles.
  fragment.querySelectorAll('[class]').forEach((el) => {
    if (!/^language-[\w+-]+$/.test(el.className)) el.removeAttribute('class');
  });
  return fragment;
}

// Math is taken out before Markdown parsing (so "_" and "\\" survive); code spans are left alone.
const MATH = /(```[\s\S]*?```|~~~[\s\S]*?~~~|`[^`\n]*`)|\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|(\\begin\{(equation|align|gather|multline)\*?\}[\s\S]+?\\end\{\6\*?\})|(?<![\\$])\$(?!\s)((?:\\.|[^$\\\n])+?)(?<!\s)\$(?!\d)/g;

function katexNode(tex, display) {
  const el = h('span', { class: display ? 'math-block' : 'math-inline', dir: 'ltr' });
  window.katex.render(tex, el, { displayMode: display, throwOnError: false, trust: false, maxExpand: 500 });
  return el;
}

function markdown(source) {
  const math = [];
  const stripped = source.replace(MATH, (whole, code, dd, bracket, paren, env, _n, single) => {
    if (code) return code;
    math.push({ tex: dd ?? bracket ?? paren ?? env ?? single, display: Boolean(dd ?? bracket ?? env) });
    return `@@MATH${math.length - 1}@@`;
  });
  const fragment = clean(window.marked.parse(stripped, { gfm: true }));
  const walker = document.createTreeWalker(fragment, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const node of nodes) {
    const pieces = node.data.split(/@@MATH(\d+)@@/);
    if (pieces.length === 1) continue;
    node.replaceWith(...pieces.map((piece, i) => {
      if (i % 2 === 0) return piece;
      const item = math[piece];
      if (!item) return '';
      return node.parentElement?.closest('code') ? `$${item.tex}$` : katexNode(item.tex, item.display);
    }));
  }
  return fragment;
}

/** Make relative links and images work, and open external links safely. */
function fixLinks(root, base) {
  const resolve = (value, to) => { try { return new URL(value, to).href; } catch { return null; } };
  root.querySelectorAll('a[href]').forEach((a) => {
    const href = a.getAttribute('href');
    if (href.startsWith('#')) return;
    const url = resolve(href, base?.source);
    if (!url || !/^(https?|mailto):/.test(url)) return a.removeAttribute('href');
    a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer nofollow';
  });
  root.querySelectorAll('img').forEach((img) => {
    const src = img.getAttribute('src') || '';
    if (!src.startsWith('data:')) {
      const url = resolve(src, base?.raw);
      if (url && (url.startsWith('https:') || new URL(url).origin === location.origin)) img.src = url; else img.removeAttribute('src');
    }
    img.loading = 'lazy'; img.referrerPolicy = 'no-referrer';
  });
  root.querySelectorAll('table').forEach((table) => {
    const box = h('div', { class: 'table-scroll', tabindex: '0' });
    table.replaceWith(box); box.append(table);
  });
}

function codeBlock(source, language) {
  const code = h('code', { class: 'hljs' });
  const hl = window.hljs;
  if (hl.getLanguage(language)) code.innerHTML = hl.highlight(source, { language, ignoreIllegals: true }).value; // highlight.js escapes its input
  else code.textContent = source;
  const copy = h('button', { class: 'copy', type: 'button', 'aria-label': 'Copy code', onclick: async () => {
    try { await navigator.clipboard.writeText(source); toast('Code copied'); }
    catch { toast('Copy is not available in this browser', 'error'); }
  } }, icon('copy'), h('span', {}, 'Copy'));
  copy.title = 'Copy code';
  return h('div', { class: 'code' }, copy, h('pre', { tabindex: '0', dir: 'ltr' }, code));
}

const pre = (text, cls = '') => h('pre', { class: `out-text ${cls}`, tabindex: '0', dir: 'auto' }, text.replace(/\x1b\[[0-9;]*[A-Za-z]/g, ''));

function output(out) {
  if (out.output_type === 'stream') return pre(join(out.text), out.name === 'stderr' ? 'warn' : '');
  if (out.output_type === 'error') {
    const trace = Array.isArray(out.traceback) && out.traceback.length ? out.traceback.join('\n') : `${out.ename}: ${out.evalue}`;
    return h('div', {}, h('span', { class: 'label bad' }, 'Saved error'), pre(trace, 'err'));
  }
  const data = out.data || {};
  for (const type of ['image/png', 'image/jpeg']) {
    const value = join(data[type]).replace(/\s/g, '');
    if (value && /^[A-Za-z0-9+/]+={0,2}$/.test(value)) return h('img', { src: `data:${type};base64,${value}`, alt: 'Saved notebook output (figure)' });
  }
  if (data['text/html']) {
    const box = h('div', { class: 'out-html', dir: 'auto' }, clean(join(data['text/html'])));
    if (box.textContent.trim() || box.querySelector('img')) return box;
  }
  if (data['text/markdown']) return h('div', { class: 'md' }, markdown(join(data['text/markdown'])));
  if (data['text/latex']) return h('div', {}, katexNode(join(data['text/latex']).trim().replace(/^\${1,2}|\${1,2}$/g, ''), true));
  if (data['application/json'] !== undefined) return pre(JSON.stringify(data['application/json'], null, 2));
  if (data['text/plain']) return pre(join(data['text/plain']));
  return h('p', { class: 'muted' }, 'This output type cannot be shown here. Open the notebook on GitHub to see it.');
}

export function renderNotebook(nb, base) {
  const language = nb.metadata?.language_info?.name || 'python';
  const root = h('article', { class: 'notebook' });
  for (const cell of nb.cells) {
    const source = join(cell.source);
    if (cell.cell_type === 'markdown') {
      let text = source;
      for (const [name, types] of Object.entries(cell.attachments || {})) {
        const [type, value] = Object.entries(types)[0] || [];
        if (/^image\/(png|jpeg|gif)$/.test(type)) text = text.split(`attachment:${name}`).join(`data:${type};base64,${join(value).replace(/\s/g, '')}`);
      }
      root.append(h('section', { class: 'cell md', dir: 'auto' }, markdown(text)));
    } else if (cell.cell_type === 'raw') {
      root.append(h('section', { class: 'cell' }, pre(source)));
    } else {
      root.append(h('section', { class: 'cell' },
        codeBlock(source, language),
        cell.outputs.length ? h('div', { class: 'outputs' }, h('span', { class: 'label' }, 'Output'), cell.outputs.map(output)) : null));
    }
  }
  fixLinks(root, base);
  // Each block picks its own direction, so mixed Persian and English text stays readable.
  root.querySelectorAll('.md :is(p, li, h1, h2, h3, h4, blockquote, td, th)').forEach((el) => el.setAttribute('dir', 'auto'));

  const toc = [];
  root.querySelectorAll('.md h1, .md h2, .md h3').forEach((heading, index) => {
    const slug = heading.textContent.trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
    heading.id = `h-${index}-${slug}`;
    toc.push({ id: heading.id, text: heading.textContent, level: Number(heading.tagName[1]) });
  });
  return { element: root, toc };
}
