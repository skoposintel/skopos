// Opens a story's own page to find out where it happened. Only the place is kept; the text is dropped straight away.
// It keeps to what each site allows programs to open (robots.txt), and asks any one site for a page at most every second and a half.
const { where } = require('./where');
const agent = { 'User-Agent': 'Mozilla/5.0 Skopos' };
const wait = ms => new Promise(r => setTimeout(r, ms));
const rank = s => ({ exact: 4, town: 3, province: 2, sea: 2, office: 1, country: 0 })[s?.kind] ?? -1;

const rules = new Map();
function parseRules(text) {
  const groups = [];
  let names = null, open = false;
  for (const line of text.split(/\r?\n/)) {
    const [, key, value] = line.replace(/#.*/, '').match(/^\s*([\w-]+)\s*:\s*(.*?)\s*$/) || [];
    if (/^user-agent$/i.test(key)) { if (!open) groups.push(names = { who: [], rules: [] }); names.who.push(value.toLowerCase()); open = true; }
    else if (names && /^(dis)?allow$/i.test(key)) { open = false; if (value) names.rules.push([/^allow$/i.test(key), value]); }
    else if (key) open = false;
  }
  const mine = groups.filter(g => g.who.includes('skopos')), all = mine.length ? mine : groups.filter(g => g.who.includes('*'));
  return all.flatMap(g => g.rules).map(([yes, p]) => [yes, p.length, new RegExp('^' + p.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\$(?!$)/g, '\\$'))]);
}
const allowed = (list, target) => { const hits = list.filter(r => r[2].test(target)).sort((a, b) => b[1] - a[1] || b[0] - a[0]); return !hits.length || hits[0][0]; };
function rulesOf(origin) {
  if (!rules.has(origin)) rules.set(origin, fetch(origin + '/robots.txt', { headers: agent, signal: AbortSignal.timeout(8000) })
    .then(async r => r.ok ? parseRules((await r.text()).slice(0, 2e5)) : r.status < 500 && r.status !== 429 ? [] : null).catch(() => null));
  return rules.get(origin);
}

const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', mdash: '—', ndash: '–', hellip: '…', eacute: 'é', egrave: 'è', agrave: 'à', ccedil: 'ç', ugrave: 'ù', ograve: 'ò', igrave: 'ì' };
const decode = s => s.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (all, hex, n, name) => { try { return hex ? String.fromCodePoint(parseInt(hex, 16)) : n ? String.fromCodePoint(+n) : entities[name] ?? all; } catch { return ' '; } });
const clean = s => decode(s.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
const longest = list => list.sort((a, b) => b.length - a.length)[0] || '';
function textOf(html) {
  const bodies = [], look = o => { if (Array.isArray(o)) o.forEach(look); else if (o && typeof o === 'object') { if (typeof o.articleBody === 'string') bodies.push(o.articleBody); Object.values(o).forEach(look); } };
  for (const [, json] of html.matchAll(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) try { look(JSON.parse(json)); } catch { /* not valid, so use the page */ }
  const whole = clean(longest(bodies));
  if (whole.length > 300) return whole.slice(0, 7000);
  const page = html.replace(/<(script|style|noscript|nav|footer|aside|figure|form|header)\b[\s\S]*?<\/\1>/gi, ' ');
  const part = longest([...page.matchAll(/<article\b[\s\S]*?<\/article>/gi)].map(m => m[0])) || longest([...page.matchAll(/<main\b[\s\S]*?<\/main>/gi)].map(m => m[0]));
  const lines = html => [...html.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)].map(m => clean(m[1])).filter(p => p.length > 40 && !/\b(cookies?|newsletter|subscribe|sign up|all rights reserved|javascript)\b/i.test(p));
  const found = lines(part);
  return (found.length > 1 ? found : lines(page)).slice(0, 40).join('\n').slice(0, 7000);
}
async function page(url) {
  const { origin, pathname, search } = new URL(url), list = await rulesOf(origin);
  if (!list || !allowed(list, pathname + search)) return '';
  const res = await fetch(url, { headers: agent, signal: AbortSignal.timeout(12000) });
  if (!res.ok || !/html/.test(res.headers.get('content-type') || '')) return '';
  const html = await res.text();
  return html.length > 5e6 ? '' : textOf(html);
}

// Is there anything to gain from the page itself? Google News links don't lead straight to the story, and posts are already whole.
const worthReading = (item, spot) => !spot?.sure && !item.analysis && /^https?:\/\//.test(item.url) && !/^https?:\/\/(news\.google\.com|bsky\.app)\//.test(item.url) && (item.text || '').length < 1500 && (!item.time || Date.parse(item.time) > Date.now() - 2 * 864e5);
const first = item => where({ title: item.title, summary: item.summary, text: item.text, abroad: item.foreign, home: item.home });
async function second(item, spot) {
  const text = await page(item.url).catch(() => '');
  if (!text) return spot;
  const found = where({ title: item.title, summary: item.summary, text, abroad: item.foreign, home: item.home });
  return rank(found) >= rank(spot) ? found : spot;
}
// Newest first, several sites at once but one page at a time from each. "done" gets each answer as it comes.
async function readAll(jobs, done, until = Infinity) {
  const sites = new Map();
  for (const job of jobs.sort((a, b) => (b.item.time || '').localeCompare(a.item.time || ''))) { const host = new URL(job.item.url).host; if (!sites.has(host)) sites.set(host, []); if (sites.get(host).length < 40) sites.get(host).push(job); }
  const queue = [...sites.values()];
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let list; (list = queue.shift());) for (const { item, spot } of list) {
      if (Date.now() > until) return;
      const began = Date.now();
      done(item.url, await second(item, spot));
      await wait(Math.max(0, 1500 - (Date.now() - began)));
    }
  }));
}
// Raise this when the rules in where.js change, so that stories already placed are placed again.
module.exports = { rules: 2, first, readAll, worthReading, rank, textOf, parseRules, allowed };
