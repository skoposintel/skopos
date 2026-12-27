// The news list, country panel, search and saved settings.
const $ = id => document.getElementById(id);
function el(tag, props, parent) {
  const n = Object.assign(document.createElement(tag), props);
  parent.append(n);
  return n;
}
let items = [], places = [], specific = [];

// ---- Which places a headline is about ----
const located = new Map();
function placesOf(item) {
  if (!located.has(item.url)) located.set(item.url, 'spot' in item ? [item.spot && placeFor(item.spot)].filter(Boolean) : locate(item, specific, places.filter(p => p.country)).slice(0, 1));
  return located.get(item.url);
}
// The one place a story was traced to (see where.js). Towns that are not on the list yet are added to it.
const kmApart = (a, b) => d3.geoDistance(a, b) * 6371;
function placeFor({ name, at, kind, province }) {
  if (kind === 'country') return places.find(p => p.country && p.name === name);
  // An exact position is only the same as another within half a kilometre. A town goes by several spellings, so close by counts too.
  const same = places.find(p => !p.country && (kind === 'exact' ? p.found === 'exact' && kmApart(p.at, at) < 0.5 :
    p.found !== 'exact' && (p.name === name ? kmApart(p.at, at) < 60 : kind === 'town' && p.found === 'town' && kmApart(p.at, at) < 2)));
  if (same) return same;
  const taken = places.some(p => p.name === name), made = { name: !taken ? name : province && !places.some(p => p.name === name + ', ' + province) ? name + ', ' + province : `${name} (${at[1].toFixed(2)}, ${at[0].toFixed(2)})`, at, found: kind, plain: name, re: /(?!)/, count: 0 };
  places.push(made);
  return made;
}
// Pages are read in the background, so a better place can arrive after the headline did.
const rankOf = s => ({ exact: 4, town: 3, province: 2, sea: 2, office: 1, country: 0 })[s?.kind] ?? -1;
let spotsDue = null;
api.onSpots(found => {
  for (const item of [...Object.values(bySource).flat(), ...items]) if (item.url in found) {
    item.spot = found[item.url];
    located.delete(item.url);
    strikes.delete(item.url);
  }
  spotsDue ??= setTimeout(() => { spotsDue = null; if (!pastDate) render(); }, 2500);
});
const insideCache = new Map();
function inside(place, countryName) {
  const key = place.name + '|' + countryName;
  if (!insideCache.has(key)) insideCache.set(key, !!landOf(countryName)?.home && d3.geoContains(landOf(countryName).home, place.at));
  return insideCache.get(key);
}
// A headline is about a country if it names it, or names a city or region inside it.
function about(countryName) {
  const c = places.find(p => p.country && p.name === countryName);
  return item => (c && c.re.test(item.title + ' ' + (item.summary || ''))) ||
    placesOf(item).some(p => !p.country && !institutions.includes(p) && inside(p, countryName));
}

// ---- Strikes ----
const strikes = new Map();
function strikeOf(item) {
  if (strikes.has(item.url)) return strikes.get(item.url);
  const whole = item.title + ' ' + (item.summary || '');
  // The headline decides. A summary often mentions earlier strikes by somebody else, so for American and Israeli strikes it is not enough.
  const named = attackerOf(item.title), hinted = attackerOf(whole);
  const sides = named ? [named] : [unnamedStrike.test(item.title) && 'un', ['ua', 'ru', 'ir'].includes(hinted) && hinted].filter(Boolean);
  const spots = sides.length ? specific.filter(p => !institutions.includes(p)) : [];
  let strike = null;
  // The place the story was traced to comes first, if it lies where that attacker's strikes can land.
  const traced = item.spot && !['country', 'office'].includes(item.spot.kind) && placesOf(item)[0];
  if (traced) for (const side of sides) {
    const { countries, also, never = [] } = battlegrounds[side];
    if (!strike && !never.includes(traced.name) && (also.includes(traced.name) || countries.some(c => inside(traced, c)))) strike = { side, target: traced, weapons: weaponsIn(whole) };
  }
  for (const side of sides) for (const text of [item.title, item.summary || '']) {
    if (strike) break;
    const { countries, also, never = [] } = battlegrounds[side];
    const target = within(text, spots).find(p => !never.includes(p.name) && (also.includes(p.name) || countries.some(c => inside(p, c)))) ||
      within(text, places.filter(p => p.country && countries.includes(p.name)))[0];
    if (target) strike = { side, target, weapons: weaponsIn(whole) };
  }
  strikes.set(item.url, strike);
  return strike;
}
let shownStrikes = [];
function strikeData() {
  const hits = new Map(), weapon = $('weapon').value;
  for (const item of shownStrikes) {
    const s = strikeOf(item);
    if (!s || (weapon && !s.weapons.includes(weapon))) continue;
    const key = s.side + s.target.name;
    if (!hits.has(key)) hits.set(key, { ...s, count: 0, drone: 0, missile: 0, latest: item });
    const hit = hits.get(key);
    hit.count++;
    for (const w of s.weapons) hit[w]++;
    if (item.time > hit.latest.time) hit.latest = item;
  }
  for (const side of strikeSides) $('n-' + side).textContent = d3.sum([...hits.values()].filter(h => h.side === side), h => h.count) || '';
  return { type: 'FeatureCollection', features: [...hits.values()].flatMap(h => {
    const from = attackers[h.side]?.from, along = from && d3.geoInterpolate(from, h.target.at);
    const kinds = [h.drone && h.drone + ' ' + t('drone'), h.missile && h.missile + ' ' + t('missile')].filter(Boolean).join(', ');
    const properties = { side: h.side, name: h.target.name, size: Math.min(9 + 1.5 * Math.sqrt(h.count), 20),
      label: `${t(fullName(h.target.name))}: ${t(h.count + (h.count === 1 ? ' report' : ' reports'))}${kinds ? ' (' + kinds + ')' : ''}. ${t('Latest')}: ${h.latest.title}` };
    return [
      along && { type: 'Feature', properties, geometry: { type: 'LineString', coordinates: Array.from({ length: 41 }, (_, i) => along(i / 40)) } },
      { type: 'Feature', properties, geometry: { type: 'Point', coordinates: h.target.at } }
    ].filter(Boolean);
  }) };
}
// Handing the map the same data again would make it redraw every dot for nothing, which shows while the globe turns.
const drawnData = {};
function drawData(id, data) {
  const source = map?.getSource(id), text = JSON.stringify(data);
  if (!source || (drawnData[id]?.source === source && drawnData[id].text === text)) return;
  drawnData[id] = { source, text };
  source.setData(data);
}
const drawStrikes = () => drawData('strikes', strikeData());

// ---- News list ----
let section = '', focus = null, limit = 60, fresh = new Set();
const dotData = () => ({ type: 'FeatureCollection', features: places.filter(p => p.count).map(p => ({
  type: 'Feature', geometry: { type: 'Point', coordinates: p.at },
  properties: { name: p.name, count: p.count, size: p.size, broad: !!p.country, on: focus?.name === p.name } })) });

function ago(time) {
  if (!time) return 'time unknown';
  const minutes = Math.max(0, Math.round((Date.now() - Date.parse(time)) / 6e4));
  return minutes < 1 ? 'just now' : minutes < 60 ? minutes + ' min ago' : minutes < 1440 ? Math.floor(minutes / 60) + ' h ago' : Math.floor(minutes / 1440) + ' d ago';
}
function link(item, parent) {
  return el('a', { textContent: item.title, href: item.url, onclick: e => { e.preventDefault(); api.open(item.url); } }, parent);
}
// Who is behind an outlet, from the list in sources.js.
let labels = {}, sourceList = [], sourceLinks = [], failedNow = [], muted = new Set();
function credit(source, parent) {
  el('b', { textContent: source }, parent);
  const label = labels[source] || labels[source.replace(/\s*\(.*\)$/, '')];
  if (label) el('span', { className: 'lean' + (label[1] ? ' ' + label[1] : ''), textContent: label[0] }, parent);
}
// On a past day the list shows the headlines saved that day; otherwise the live ones.
let pastItems = [];
const current = () => pastDate ? pastItems : items;
const sectionsFor = i => i.sections ??= [...sectionsOf(i.title + ' ' + (i.summary || '')), ...(i.analysis ? ['analysis'] : [])];
const inSection = (i, s) => s === 'watch' ? watchesFor(i).length > 0 : sectionsFor(i).includes(s);

function render() {
  const q = $('q').value.trim().toLowerCase();
  const since = pastDate ? 0 : Date.now() - $('since').value * 36e5;
  const all = current().filter(i => (i.title + ' ' + (i.summary || '') + ' ' + i.source).toLowerCase().includes(q));
  // Analysis comes out slowly, so its own section reaches back further than the time range.
  const pool = all.filter(i => !i.time || Date.parse(i.time) >= since);
  const poolFor = s => s === 'analysis' ? all : pool;
  for (const b of $('sections').children) {
    const s = b.dataset.section;
    b.querySelector('i').textContent = s ? poolFor(s).filter(i => inSection(i, s)).length : pool.length;
    b.classList.toggle('on', s === section);
    if (s === 'watch') b.hidden = !watches.length;
  }
  if (section === 'watch' && !watches.length) section = '';
  const matched = section ? poolFor(section).filter(i => inSection(i, section)) : pool;

  // Dots and strike rings follow the filters.
  for (const p of places) p.count = 0;
  for (const i of matched) for (const p of placesOf(i)) p.count++;
  for (const p of places) p.size = Math.min(4 + 2 * Math.sqrt(p.count), 18);
  drawData('dots', dotData());
  shownStrikes = matched;
  drawStrikes();

  $('focus').hidden = !focus;
  if (focus) $('focus').textContent = 'Showing ' + fullName(focus.name) + '  ✕';
  const shown = (focus ? matched.filter(focus.test) : matched).sort((a, b) => b.time.localeCompare(a.time));
  $('list').replaceChildren();
  for (const item of shown.slice(0, limit)) {
    const card = el('article', { className: fresh.has(item.url) ? 'fresh' : '' }, $('list'));
    const line = el('div', { className: 'meta' }, card);
    credit(item.source, line);
    el('time', { textContent: ago(item.time), title: item.time ? new Date(item.time).toLocaleString(locale) : '' }, line);
    link(item, card);
    if (item.also?.length) el('small', { textContent: 'Also in ' + item.also.join(', ') }, card);
    const buttons = el('div', { className: 'places' }, card);
    for (const place of placesOf(item)) el('button', { textContent: fullName(place.name), title: 'Go to ' + fullName(place.name) + ' on the map', onclick: () => goTo(place) }, buttons);
  }
  if (shown.length > limit) el('button', { className: 'more', textContent: `Show more (${shown.length - limit} left)`, onclick: () => { limit += 60; render(); } }, $('list'));
  brief();
  if (!shown.length) el('p', { className: 'empty', textContent: pastDate && !pastItems.length ? noHeadlines() :
    loading ? 'Optimizing...' : 'Nothing matches. Try a longer time range or a different section.' }, $('list'));
}
// Any change of filter starts again from the top of the list.
function refilter() { limit = 60; $('news').scrollTop = 0; render(); }
function focusNews(name, test) {
  const p = places.find(p => p.name === name);
  closeCountry();
  focus = { name, test: test || (item => placesOf(item).includes(p) || strikeOf(item)?.target === p) };
  refilter();
}

// ---- Loading ----
// The same story often arrives through several feeds. Keep one card and list the others on it.
const live = () => combine(Object.entries(bySource).filter(([name]) => !muted.has(name)).map(([, list]) => list));
function combine(lists) {
  const byTitle = new Map();
  for (const original of lists.flat()) {
    const key = original.title.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '') || original.url;
    const seen = byTitle.get(key);
    if (!seen) byTitle.set(key, { ...original, also: [] });
    else {
      if (rankOf(original.spot) > rankOf(seen.spot)) seen.spot = original.spot;
      if (seen.source !== original.source && !seen.also.includes(original.source)) seen.also.push(original.source);
    }
  }
  return [...byTitle.values()];
}
let bySource = {}, loading = false, updated = '';
async function refresh(quick) {
  quick = quick === true;
  if (loading) return;
  loading = true;
  $('refresh').disabled = true;
  window.retryMap?.();
  const names = sourceList.map(s => s.name);
  const before = new Set(Object.values(bySource).flat().map(i => i.url));
  const failed = [], keep = Object.fromEntries(sourceList.map(s => [s.name, Date.now() - (s.slow ? 14 : 3) * 864e5]));
  for (const name of Object.keys(bySource)) if (!names.includes(name)) delete bySource[name];
  let done = 0, due = null;
  const show = () => { due = null; items = live(); render(); };
  $('status').textContent = 'Optimizing...';
  const wanted = sourceList.map((s, i) => [s, i]).filter(([s]) => !muted.has(s.name) && (!quick || s.fast));
  await Promise.all(wanted.map(async ([{ name }, i]) => {
    const res = await api.source(i);
    if (res.items) bySource[name] = res.items; else failed.push(name);
    $('status').textContent = `Optimizing... ${++done} of ${wanted.length}`;
    due ??= setTimeout(show, 1200);
  }));
  clearTimeout(due);
  // A source that failed keeps its earlier headlines until they are too old to show.
  for (const name of names) bySource[name] = (bySource[name] || []).filter(i => !i.time || Date.parse(i.time) > keep[name]);
  const now = Object.values(bySource).flat();
  if (before.size) { const news = now.filter(i => !before.has(i.url)).map(i => i.url); fresh = quick ? new Set([...fresh, ...news].slice(-300)) : new Set(news); }
  // Forget what was worked out for headlines that have since dropped off.
  const kept = new Set(now.map(i => i.url));
  for (const cache of [located, strikes]) for (const url of cache.keys()) if (!kept.has(url)) cache.delete(url);
  loading = false;
  show();
  if (failed.length < wanted.length) {
    updated = new Date().toISOString();
    api.saveNews({ updated, bySource }).then(markArchive);
  }
  $('refresh').disabled = false;
  // A quick check says nothing about the sources it skipped.
  failedNow = quick ? [...new Set([...failedNow.filter(n => !wanted.some(([s]) => s.name === n)), ...failed])] : failed;
  showStatus();
  showSources();
  brief();
  if (before.size) alertWatches(items.filter(i => fresh.has(i.url) && !before.has(i.url)));
}
function showStatus() {
  $('status').replaceChildren();
  el('b', { textContent: items.length + (items.length === 1 ? ' headline' : ' headlines') }, $('status'));
  if (updated) el('span', { textContent: 'Updated ' + new Date(updated).toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' }) }, $('status'));
  if (failedNow.length) el('button', { textContent: failedNow.length + (failedNow.length === 1 ? ' source' : ' sources') + ' did not load', onclick: () => openDrawer('sources') }, $('status'));
}
const kinds = { news: 'News outlets', osint: 'OSINT', analysis: 'Analysis', search: 'Google News searches' };
function showSources() {
  $('source-list').replaceChildren();
  for (const [kind, heading] of Object.entries(kinds)) {
    el('h3', { textContent: heading }, $('source-list'));
    for (const { name } of sourceList.filter(s => s.kind === kind)) {
      const row = el('label', { className: 'switch source' }, $('source-list')), box = el('input', { type: 'checkbox', checked: !muted.has(name) }, row), text = el('span', {}, row);
      el('b', { textContent: name.replace('Search: ', '') }, text);
      const label = labels[name], failed = failedNow.includes(name);
      if (label) el('span', { className: 'lean' + (label[1] ? ' ' + label[1] : ''), textContent: label[0] }, text);
      if (failed) el('span', { className: 'down', textContent: 'Did not load. Trying again at the next refresh.' }, text);
      if (!failed) el('u', { textContent: muted.has(name) ? '' : (bySource[name] || []).length }, row);
      box.onchange = () => {
        if (box.checked) muted.delete(name); else muted.add(name);
        remember();
        items = live();
        showStatus();
        render();
        showSources();
      };
    }
  }
  el('h3', { textContent: 'Open in your browser' }, $('source-list'));
  el('small', { textContent: 'These don\'t let apps collect their posts, so their stories are not in your news list.' }, $('source-list'));
  for (const [name, url] of sourceLinks) {
    const row = el('div', { className: 'switch source' }, $('source-list')), text = el('span', {}, row), label = labels[name];
    el('b', { textContent: name }, text);
    if (label) el('span', { className: 'lean' + (label[1] ? ' ' + label[1] : ''), textContent: label[0] }, text);
    el('button', { textContent: 'Open', title: 'Open ' + url, onclick: () => api.open(url) }, row);
  }
}

// ---- Country panel ----
let opened = 0;
function closeCountry() {
  opened++;
  countryOpen = '';
  focusCountry('');
  outlineRegion(null);
  showAllies(null);
  $('info').hidden = true;
  $('news').hidden = false;
}
function openPanel(title) {
  opened++;
  countryOpen = '';
  focusCountry('');
  outlineRegion(null);
  showAllies(null);
  const panel = $('info');
  panel.hidden = false;
  panel.scrollTop = 0;
  $('news').hidden = true;
  panel.replaceChildren();
  const top = el('div', { className: 'top' }, panel);
  el('button', { textContent: '‹ News', title: 'Back to news', onclick: closeCountry }, top);
  el('h2', { textContent: title }, panel);
  document.body.classList.remove('no-news');
  return panel;
}
const short = n => new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 }).format(n);
const money = n => '$' + short(n);
// The latest stories about a province, with a button for the rest. Countries do not have this card.
function newsCard(panel, name, test) {
  const newsBox = el('div', { className: 'card' }, panel);
  el('h3', { textContent: 'In the news' }, newsBox);
  const related = current().filter(test).sort((a, b) => b.time.localeCompare(a.time));
  for (const item of related.slice(0, 5)) {
    const row = el('div', { className: 'brief' }, newsBox);
    link(item, row);
    const line = el('div', { className: 'meta' }, row);
    credit(item.source, line);
    el('time', { textContent: ago(item.time) }, line);
  }
  if (!related.length) el('p', { textContent: 'No recent headlines.' }, newsBox);
  if (related.length > 5) el('button', { textContent: `See all ${related.length}`, onclick: () => { section = ''; $('q').value = ''; focusNews(name, test); } }, newsBox);
}
let countryOpen = '';
// The small flag beside a name. Clicking it shows the whole flag, in its true proportions.
function flagButton(title, code, name) {
  const button = Object.assign(document.createElement('button'), { className: 'flag-button', title: 'See the full flag' });
  el('img', { src: code === 'af' ? 'flag-af.png' : 'lib/flags/' + code + '.svg', alt: '', className: 'flag' }, button);
  button.onclick = () => {
    const box = $('flag-view'), big = new Image();
    big.alt = 'Flag';
    big.onload = () => {
      box.style.setProperty('--ratio', big.naturalWidth / big.naturalHeight || 1.5);
      // Nepal's flag is not a rectangle, so rounding its corners would cut into it.
      box.classList.toggle('loose', code === 'np');
      box.replaceChildren(big);
      el('b', { textContent: name }, box);
      if (!box.open) box.showModal();
    };
    big.src = code === 'af' ? 'flag-af.png' : 'flags/' + code + '.svg';
  };
  title.prepend(button);
}
async function showCountry(name, iso) {
  const panel = openPanel(fullName(name)), request = opened, title = panel.querySelector('h2');
  api.flag(iso, name).then(code => { if (code) flagButton(title, code, fullName(name)); });
  countryOpen = name;
  focusCountry(name);
  if (map) paintCountries();
  watchButton(name, panel.querySelector('.top'));
  if (!tinyStates[name]) el('p', { className: 'where', textContent: 'Zoom in and click a province for its details.' }, panel);
  const memberOf = Object.keys(alliances).filter(k => alliances[k].members.includes(name));
  focusOn(name);
  const card = heading => { const box = el('div', { className: 'card' }, panel); el('h3', { textContent: heading }, box); return box; };

  const chipFor = {}, captions = [];
  const choose = key => {
    showAllies(name, key);
    // Step back far enough to see some of the other members.
    if (key && map?.getZoom() > 4.3) map.easeTo({ zoom: 4.3, duration: 900 });
    for (const k of memberOf) chipFor[k].classList.toggle('on', k === key);
    for (const [kind, caption] of captions) caption.textContent = !key || alliances[key].kind !== kind ? 'Click to light up the members on the map.' :
      pickedBlocs().length ? 'Clear the alliances in the left panel to light up the members here.' : alliances[key].note;
  };
  for (const [kind, one, many] of [[undefined, 'Alliance', 'Alliances'], ['economy', 'Economic group', 'Economic groups']]) {
    const mine = memberOf.filter(k => alliances[k].kind === kind);
    if (!mine.length) continue;
    const box = card(mine.length > 1 ? many : one), chips = el('div', { className: 'chips' }, box);
    captions.push([kind, el('p', { className: 'muted' }, box)]);
    for (const k of mine) {
      const chip = chipFor[k] = el('button', { onclick: () => choose(chip.classList.contains('on') ? null : k) }, chips);
      el('i', { className: 'swatch' }, chip).style.background = pale(alliances[k].colour);
      chip.append(alliances[k].label);
    }
  }
  if (memberOf.length) choose(null);

  const facts = el('div', {}, panel);
  el('p', { className: 'muted', textContent: 'Optimizing...' }, facts);
  let data;
  try { data = await api.country(iso, name, lang); } catch { data = { figures: {}, failed: ['Wikidata', 'World Bank'] }; }
  if (request !== opened) return;
  facts.replaceChildren();
  if (data.failed.length) el('p', { className: 'muted', textContent: 'Could not load from ' + data.failed.join(' and ') + '.' }, facts);
  const f = data.figures;
  const table = (heading, rows) => {
    const box = el('div', { className: 'card' }, facts);
    el('h3', { textContent: heading }, box);
    for (const [label, value] of rows) {
      const line = el('div', { className: 'row' }, box);
      el('span', { textContent: label }, line);
      el('b', { textContent: value || 'Not available' }, line);
    }
  };
  const stat = (label, figure, format) => [label, figure && format(figure.value) + ' (' + figure.year + ')'];
  const blocs = Object.values(alliances).filter(b => !b.kind && b.members.includes(name)).map(b => b.label);
  table('Leadership', [['Head of state', data.state], ['Head of government', data.gov], ['Capital', data.capital]]);
  table('Economy and people', [stat('Population', f.people, short), stat('GDP', f.gdp, money), stat('GDP per person', f.perHead, money)]);
  table('Military', [stat('Spending', f.spend, money), stat('Share of GDP', f.share, v => v.toFixed(1) + '%'), stat('Personnel', f.troops, short), ['Alliances', blocs.map(t).join(', ') || 'None listed']]);
  el('p', { className: 'muted', textContent: 'Wikidata and World Bank. Both can lag behind events.' }, facts);
}

// ---- Find a place on the map ----
// Countries and seas are matched here. Towns and villages come from the list in gazetteer.js, shown as "Town, Province, Country".
let options = [], townSearch = Promise.resolve(), pin = null, codeNames = null;
const plainText = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const comma = { ar: '، ', fa: '، ', ur: '، ', zh: '，', ja: '、' }[lang] || ', ';
const landForCode = code => {
  if (codeNames[code]) return t(fullName(codeNames[code]));
  try { return new Intl.DisplayNames([lang], { type: 'region' }).of(code.toUpperCase()); } catch { return ''; }
};
// Skopos's own translation first, then the name in the reader's script, then the usual one.
const townName = p => t(p.name) !== p.name ? t(p.name) : p.local || p.name;
function placeLabel(p) {
  if (!p.code) return t(fullName(p.name));
  const parts = [townName(p), p.province && t(p.province), landForCode(p.code) || p.country].filter(Boolean);
  return parts.filter((x, i) => parts.indexOf(x) === i).join(comma);
}
function showFound(list, note) {
  options = list;
  $('found').replaceChildren();
  for (const p of list) {
    const label = placeLabel(p), name = p.code ? townName(p) : label, row = el('button', { onclick: () => pick(p) }, $('found'));
    row.append(name);
    if (label !== name) el('span', { textContent: label.slice(name.length) }, row);
  }
  if (note) $('found').append(note);
}
async function suggest() {
  const text = $('find').value.trim(), q = plainText(text), current = () => $('find').value.trim() === text;
  if (!q) return showFound([]);
  const score = p => Math.min(...[fullName(p.name), t(fullName(p.name))].map(plainText).map(n => n === q ? 0 : n.startsWith(q) ? 1 : n.includes(q) ? 2 : 9));
  const known = places.filter(p => !p.plain).map(p => [score(p), p]).filter(o => o[0] < 9).sort((a, b) => a[0] - b[0] || !!b[1].country - !!a[1].country).slice(0, 4).map(o => o[1]);
  if (known.length) showFound(known);
  // Some small territories share a code with their country. The country's own name wins.
  const english = new Intl.DisplayNames(['en'], { type: 'region' });
  codeNames ??= { ...Object.fromEntries(Object.entries(await api.countryCodes()).sort(([a, x], [b, y]) => (english.of(x) === fullName(a)) - (english.of(y) === fullName(b))).map(([name, code]) => [code, name])), 'x-so': 'Somaliland', 'x-nc': 'N. Cyprus' };
  const towns = await api.findPlaces(text, Object.fromEntries(Object.keys(codeNames).map(c => [c, fullName(codeNames[c]) + ' ' + t(fullName(codeNames[c]))])), lang).catch(() => []);
  if (!current()) return;
  const names = new Set(towns.map(p => plainText(p.name)));
  // A country that is also a city (Vatican City) is listed once, and a town beats a headline place of the same name.
  const first = known.filter(p => p.country || !names.has(plainText(p.name))), lands = new Set(first.filter(p => p.country).map(p => plainText(fullName(p.name))));
  const more = Object.assign(document.createElement('button'), { className: 'online', textContent: t('Search for smaller places online') });
  more.onclick = async () => {
    more.disabled = true;
    more.textContent = t('Searching...');
    const found = await api.findOnline(text).catch(() => null);
    if (!current()) return;
    more.textContent = t(found ? 'Nothing more was found.' : 'The online search did not load.');
    if (found?.length) showFound(found); else if (!found) more.disabled = false;
  };
  const rest = towns.filter(p => !(p.code === 'VA' && lands.has(plainText(p.name))));
  // "Roma" means Rome before Romania: a town with exactly this name goes ahead of a country that only starts with it.
  if (rest[0]?.exact && first.length && score(first[0]) > 0) first.unshift(rest.shift());
  showFound([...first, ...rest].slice(0, 9), text.length > 2 ? more : null);
}
function unpin() { pin?.remove(); pin = null; }
function pick(p) {
  $('find').value = '';
  suggest();
  unpin();
  const land = p.country === true && landOf(p.name);
  if (land) return showCountry(p.name, String(land.iso ?? ''));
  if (!p.code) return goTo(p);
  if (!map) return;
  closeCountry();
  const label = placeLabel(p), mark = Object.assign(document.createElement('button'), { className: 'pin', title: t('Remove this pin'), onclick: e => { e.stopPropagation(); unpin(); } });
  mark.innerHTML = '<svg viewBox="0 0 24 32" aria-hidden="true"><path d="M12 1C5.9 1 1 5.9 1 12c0 8 11 19 11 19s11-11 11-19c0-6.1-4.9-11-11-11z"/><circle cx="12" cy="12" r="4.2"/></svg>';
  el('b', { textContent: label }, mark);
  pin = new maplibregl.Marker({ element: mark, anchor: 'bottom', opacityWhenCovered: '0' }).setLngLat(p.at).addTo(map);
  map.flyTo({ center: p.at, zoom: p.people > 1e6 ? 10.5 : p.people > 1e5 ? 12 : p.people > 5000 ? 13.5 : 14.5, speed: 1.6 });
}

// ---- Side drawer: one panel at a time, opened from the orange rail ----
let drawer = '';
function openDrawer(name) {
  drawer = drawer === name ? '' : name;
  document.querySelector('aside').hidden = !drawer;
  for (const p of document.querySelectorAll('aside > div')) p.hidden = p.dataset.panel !== drawer;
  for (const b of document.querySelectorAll('#rail [data-drawer]')) b.setAttribute('aria-pressed', b.dataset.drawer === drawer);
  remember();
}

// ---- Settings are remembered between launches ----
const boxes = [...document.querySelectorAll('aside input[type=checkbox]')], picks = ['style', 'since', 'weapon', 'range', 'notify'];
let recalled = false;
function remember() {
  if (!recalled) return;
  try {
    localStorage.skopos = JSON.stringify({ on: Object.fromEntries(boxes.map(b => [b.id, b.checked])), drawer, muted: [...muted], watches,
      seen: '0.7', noNews: document.body.classList.contains('no-news'), noTime: document.body.classList.contains('no-time'), ...Object.fromEntries(picks.map(id => [id, $(id).value])) });
  } catch { /* not essential */ }
}
function recall() {
  let saved = {};
  try { saved = JSON.parse(localStorage.skopos); } catch { /* first launch */ }
  // The light map became the default in 0.7, for people who already had Skopos too.
  if (saved.seen !== '0.7') saved.style = 'positron';
  for (const b of boxes) b.checked = saved.on?.[b.id] ?? b.checked;
  for (const id of picks) if ([...$(id).options].some(o => o.value === saved[id])) $(id).value = saved[id];
  muted = new Set(saved.muted);
  watches = saved.watches || [];
  document.body.classList.toggle('no-news', !!saved.noNews);
  document.body.classList.toggle('no-time', !!saved.noTime);
  openDrawer(saved.drawer ?? 'conflicts');
  $('toggle-time').setAttribute('aria-pressed', !saved.noTime);
  recalled = true;
}

// ---- Wiring ----
let typing;
$('q').oninput = () => { clearTimeout(typing); typing = setTimeout(refilter, 150); };
$('since').onchange = () => { remember(); refilter(); };
$('weapon').onchange = () => { remember(); drawStrikes(); };
$('style').addEventListener('change', remember);
for (const input of document.querySelectorAll('aside input[type=checkbox][id]')) input.onchange = () => { remember(); if (map) applyControls(); };
for (const b of document.querySelectorAll('#rail [data-drawer]')) b.onclick = () => openDrawer(b.dataset.drawer);
$('toggle-news').onclick = () => { document.body.classList.toggle('no-news'); remember(); };
$('toggle-time').onclick = () => { $('toggle-time').setAttribute('aria-pressed', !document.body.classList.toggle('no-time')); remember(); if (!document.body.classList.contains('no-time')) drawBars(); else goLive(); };
for (const b of $('sections').children) b.onclick = () => { section = b.dataset.section; refilter(); };
$('focus').onclick = () => { focus = null; refilter(); };
$('refresh').onclick = refresh;
$('north').onclick = () => { $('arctic').checked = true; remember(); applyControls(); map.flyTo({ center: [20, 80], zoom: -0.2 }); };
$('south-pole').onclick = () => map.flyTo({ center: [0, -82], zoom: -0.3 });
$('lang').onclick = () => { $('langs').hidden = !$('langs').hidden; $('lang').setAttribute('aria-expanded', !$('langs').hidden); };
window.addEventListener('click', e => { if (!e.target.closest('#language')) { $('langs').hidden = true; $('lang').setAttribute('aria-expanded', false); } });
for (const [id, [name, flag]] of Object.entries(languages)) {
  const b = el('button', { onclick: () => setLanguage(id) }, $('langs'));
  el('img', { src: flag === 'persian' ? 'flags/persian.svg' : `lib/flags/${flag}.svg`, alt: '' }, b);
  b.append(name);
  if (id === lang) { b.setAttribute('aria-current', 'true'); $('lang').replaceChildren(b.firstChild.cloneNode(), name); }
}
startTranslating();
$('theme').onclick = () => {
  const light = document.documentElement.dataset.theme !== 'light';
  if (light) document.documentElement.dataset.theme = 'light'; else delete document.documentElement.dataset.theme;
  api.look?.(light);
  try { localStorage.theme = light ? 'light' : 'dark'; } catch { /* storage is off */ }
};
api.version().then(v => { $('version').textContent = 'v' + v; });
$('no-alliances').onclick = $('no-economy').onclick = () => {
  for (const k of pickedBlocs()) $('a-' + k).checked = false;
  remember();
  if (map) applyControls();
};
$('photos').onclick = () => findPhotos();
$('all-bases').onclick = () => {
  const some = baseGroups.filter(id => id !== 'space' && id !== 'antarctic'), on = !some.every(id => $(id).checked);
  for (const id of some) $(id).checked = on;
  remember();
  if (map) applyControls();
};
$('find').oninput = () => { townSearch = suggest(); };
$('find').onkeydown = async e => {
  if (e.key === 'ArrowDown') { e.preventDefault(); $('found').querySelector('button')?.focus(); }
  if (e.key !== 'Enter') return;
  await townSearch;
  if (options[0]) pick(options[0]); else $('found').querySelector('.online')?.click();
};
$('found').onkeydown = e => {
  const step = { ArrowDown: 'nextElementSibling', ArrowUp: 'previousElementSibling' }[e.key];
  if (step) { e.preventDefault(); (document.activeElement[step] || $('find')).focus(); }
};
window.addEventListener('keydown', e => {
  if ($('welcome').open || $('about').open || $('flag-view').open) return;
  if (e.key === 'Escape') { if ($('find').value) { $('find').value = ''; suggest(); } else if (pin) unpin(); else if (!$('info').hidden) closeCountry(); else if (shot >= 0) closePhotos(); else if (focus) $('focus').click(); else if (pastDate) goLive(); }
  else if (e.key === '/' && !/INPUT|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); $('q').focus(); }
});


$('flag-view').onclick = () => $('flag-view').close();
// ---- Credits and privacy ----
$('credits').onclick = () => $('about').showModal();
$('about-close').onclick = () => $('about').close();
$('about').onclick = e => {
  if (e.target === $('about')) $('about').close();
  if (e.target.tagName === 'A') { e.preventDefault(); api.open(e.target.href); }
};
$('problems').onclick = async () => { if (!await api.problems()) $('problems').textContent = 'No problems recorded'; };
$('forget').onclick = async () => {
  if (!$('forget').dataset.sure) { $('forget').dataset.sure = 1; $('forget').textContent = 'Click again to delete them'; return; }
  await api.forgetNews();
  delete $('forget').dataset.sure;
  $('forget').textContent = 'Saved headlines deleted';
  markArchive();
};
