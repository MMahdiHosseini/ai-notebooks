// Builds the site into _site/ and checks notebooks.json. No dependencies.
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const at = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url));
const LINK = /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/blob\/([^/?#]+)\/([^?#]+\.ipynb)$/;

const data = JSON.parse(await readFile(at('notebooks.json'), 'utf8'));
const { icons = {}, notebooks: entries = [], projects = [] } = Array.isArray(data) ? { notebooks: data } : data;
const DEFAULT_ICONS = { 'machine learning': 'brain', 'deep learning': 'network', 'computer vision': 'eye', nlp: 'message-square-text', llm: 'bot', 'reinforcement learning': 'gamepad-2', 'data science': 'database' };
const iconFor = (domain) => icons[domain] || DEFAULT_ICONS[domain.toLowerCase()] || 'shapes';
const web = (url) => /^https:\/\//.test(url || '');
const seen = new Set();
const notebooks = entries.map((e, i) => {
  const fail = (why) => { throw new Error(`notebooks.json, notebook ${i + 1}: ${why}`); };
  for (const key of ['domain', 'title', 'url']) if (!e[key]) fail(`"${key}" is missing`);
  const [, repo, ref, path] = LINK.exec(e.url) || fail('"url" must look like https://github.com/user/repo/blob/main/file.ipynb');
  if (e.readme && !/^https:\/\/github\.com\/[^?#]+\/blob\/[^?#]+\.md$/.test(e.readme)) fail('"readme" must be a GitHub link to a .md file');
  const id = `${repo}/${path}`.replace(/\.ipynb$/, '').replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase();
  if (seen.has(id)) fail('this notebook is listed twice');
  seen.add(id);
  return { id, repo, ref, path, url: e.url, readme: e.readme || '', domain: e.domain, icon: iconFor(e.domain), title: e.title, description: e.description || '',
    summary: [e.summary || []].flat(), pinned: !!e.pinned, sources: (e.sources || []).filter((s) => s.title && web(s.url)) };
});
const wip = projects.filter((p) => p.title).map((p) => ({ title: p.title, description: p.description || '', domain: p.domain || 'Other', icon: iconFor(p.domain || 'Other'), due: p.due || '', url: web(p.url) ? p.url : '' }));

await rm(at('_site'), { recursive: true, force: true });
await cp(at('site'), at('_site'), { recursive: true });
await mkdir(at('_site/content'), { recursive: true });
await writeFile(at('_site/content/notebooks.json'), JSON.stringify({ notebooks, projects: wip }));
console.log(`Built ${notebooks.length} notebook(s).`);
