// Click a province: an outline on the map, and what is known about it.
let picked = null;
const nothing = { type: 'FeatureCollection', features: [] };
const outline = () => picked ? { type: 'Feature', properties: {}, geometry: picked } : nothing;
function addPicked() {
  if (map.getSource('picked')) return;
  const under = map.getStyle().layers.find(l => l.type === 'symbol' || l.id === 'dots')?.id;
  map.addSource('picked', { type: 'geojson', data: outline(), tolerance: 0.1 });
  for (const [id, colour, width] of [['picked-edge', '#1c0d02', 6], ['picked', '#ff7a1a', 3]])
    map.addLayer({ id, type: 'line', source: 'picked', layout: { 'line-join': 'round' }, paint: { 'line-color': colour, 'line-width': width } }, under);
}
function outlineRegion(geometry) {
  picked = geometry;
  if (map?.getStyle()) map.getSource('picked')?.setData(outline());
}

// The country whose panel is open gets a firm outline, white with a dark edge, while the others are dimmed (see highlights in map.js).
const focusShapes = { far: null, near: null };
let focused = '';
function addFocus() {
  if (map.getSource('focus-far')) return;
  const under = map.getStyle().layers.find(l => l.id === 'picked-edge' || l.type === 'symbol' || l.id === 'dots')?.id;
  for (const set of ['far', 'near']) {
    map.addSource('focus-' + set, { type: 'geojson', data: focusShapes[set] || nothing, tolerance: set === 'far' ? 0.9 : 0.4 });
    const range = set === 'far' ? { maxzoom: nearZoom } : { minzoom: nearZoom };
    for (const [id, colour, width] of [['edge', '#12161f', 4.6], ['line', '#ffffff', 2.3]])
      map.addLayer({ id: `focus-${id}-${set}`, type: 'line', source: 'focus-' + set, ...range, layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': colour, 'line-width': ['interpolate', ['linear'], ['zoom'], 1.5, width * 0.5, 4, width * 0.8, 6.5, width] } }, under);
  }
}
async function focusCountry(name) {
  focused = name;
  for (const set of ['far', 'near']) {
    focusShapes[set] = null;
    if (map?.getStyle()) map.getSource('focus-' + set)?.setData(nothing);
  }
  if (!name) return;
  for (const set of ['far', 'near']) {
    const shape = await api.countryShape(name, set).catch(() => null);
    if (focused !== name) return;
    focusShapes[set] = shape && { type: 'Feature', properties: {}, geometry: shape };
    if (shape && map?.getStyle()) map.getSource('focus-' + set)?.setData(focusShapes[set]);
  }
}

const polygonsOf = g => g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
const inRing = (x, y, ring) => {
  let is = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[i], [bx, by] = ring[j];
    if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) is = !is;
  }
  return is;
};
const within2d = ([x, y], g) => polygonsOf(g).some(p => inRing(x, y, p[0]) && !p.slice(1).some(hole => inRing(x, y, hole)));
const boxOf = g => {
  const points = polygonsOf(g).flatMap(p => p[0]), xs = points.map(p => p[0]), ys = points.map(p => p[1]);
  return [d3.min(xs), d3.min(ys), d3.max(xs), d3.max(ys)];
};
// Roughly how much of the province each side holds, from an even grid of points across it.
function holdersIn(shape, [w, s, e, n]) {
  const near = controlNow().features.filter(f => { const [a, b, c, d] = f.box ??= boxOf(f.geometry); return a < e && c > w && b < n && d > s; });
  if (!near.length) return [];
  const counts = new Map(), side = 45;
  let total = 0;
  for (let i = 0; i < side; i++) for (let j = 0; j < side; j++) {
    const at = [w + (i + 0.5) / side * (e - w), s + (j + 0.5) / side * (n - s)];
    if (!within2d(at, shape)) continue;
    total++;
    // Where areas overlap, the last one is the one drawn on top.
    const holder = near.findLast(f => within2d(at, f.geometry))?.properties.holder;
    if (holder) counts.set(holder, (counts.get(holder) || 0) + 1);
  }
  return [...counts].map(([holder, n]) => [holder, Math.round(n / total * 100)]).filter(h => h[1] > 0).sort((a, b) => b[1] - a[1]);
}
// Ground that changed hands here in the last 30 days, in square kilometres.
function gainsIn(shape) {
  const size = ring => Math.abs(d3.sum(ring, ([x, y], i) => { const [a, b] = ring[(i + 1) % ring.length]; return x * b - a * y; }) / 2) * 111.32 ** 2 * Math.cos(ring[0][1] * Math.PI / 180);
  return (frontChanges?.data.features || []).map(f => [f.properties.who, Math.round(d3.sum(polygonsOf(f.geometry).filter(p => within2d([d3.mean(p[0], c => c[0]), d3.mean(p[0], c => c[1])], shape)),
    p => size(p[0]) - d3.sum(p.slice(1), size)))]).filter(g => g[1] > 0);
}

const regionName = r => (r.name_en || r.name).replace('Autonomous Republic of Crimea', 'Crimea');
// Natural Earth lists these under Russia, which holds them. Most countries recognise them as Ukrainian.
const heldByForce = { Crimea: 1, Sevastopol: 1 };
async function showRegion(region, country, iso) {
  const name = regionName(region), panel = openPanel(name), request = opened;
  const top = panel.querySelector('.top'), occupied = heldByForce[name] && region.admin === 'Russia';
  el('button', { textContent: t(fullName(country)) + ' ›', title: 'Open ' + fullName(country), onclick: () => showCountry(country, iso) }, top);
  el('p', { className: 'where', textContent: lang === 'en' ? (region.kind ? region.kind + ' in ' : 'In ') + (occupied ? 'Ukraine, occupied by Russia since 2014' : fullName(country))
    : [region.kind && t(region.kind), occupied ? t('Ukraine, occupied by Russia since 2014') : t(fullName(country))].filter(Boolean).join(' · ') }, panel);
  const facts = el('div', { className: 'card' }, panel);
  el('h3', { textContent: 'At a glance' }, facts);
  el('p', { className: 'muted', textContent: 'Optimizing...' }, facts);
  const factsReady = region.wiki ? api.regionFacts(region.wiki, lang).catch(() => null) : Promise.resolve({});
  const shape = await api.regionShape(region.id);
  if (request !== opened) return;
  outlineRegion(shape);
  const [w, s, e, n] = boxOf(shape), view = map.getBounds(), wide = (e - w) / (view.getEast() - view.getWest()), tall = (n - s) / (view.getNorth() - view.getSouth());
  // Leave the map where it is if the province already fits well.
  if (!view.contains([w, s]) || !view.contains([e, n]) || Math.max(wide, tall) < 0.2) map.fitBounds([[w, s], [e, n]], { padding: 60, maxZoom: 12, duration: 900 });

  const box = (heading, rows) => {
    const b = el('div', { className: 'card' }, panel);
    el('h3', { textContent: heading }, b);
    for (const [label, value] of rows) {
      const row = el('div', { className: 'row' }, b);
      el('span', { textContent: label }, row);
      el('b', { textContent: value }, row);
    }
    return b;
  };
  // Scattered attacks are not control, so they get their own row and never a share of the province.
  const all = holdersIn(shape, [w, s, e, n]), baloch = all.some(([h]) => h.startsWith('Sporadic')), held = all.filter(([h]) => !h.startsWith('Sporadic')), moved = gainsIn(shape);
  if (held.length || moved.length) {
    const b = box(pastDate ? 'Who held ground on ' + dayName(pastDate) : 'Who holds ground', [...held.map(([holder, share]) => [holder.replace(/^(Congo|Myanmar|Kashmir): /, '').replace(/^./, c => c.toUpperCase()), 'about ' + share + '%']), ...moved.map(([who, km2]) => ['Gained by ' + who + ', ' + (pastDate ? '30 days before' : 'last 30 days'), km2 + ' km²'])]);
    el('p', { className: 'muted', textContent: 'Estimated from the areas drawn on the map, which are approximate.' }, b);
  }
  if (baloch) {
    const b = box('Control', [[fullName(country), 'governs the province'], ['Baloch insurgents', 'sporadic attacks, no territory']]);
    el('p', { className: 'muted', textContent: 'Attacks are common but scattered. Insurgents may briefly block roads or enter towns, but they do not hold the province.' }, b);
  }
  const buttons = (heading, list) => {
    if (!list.length) return;
    const b = box(heading, []), chips = el('div', { className: 'chips' }, b);
    for (const [text, go] of list) el('button', { textContent: text, onclick: go }, chips);
  };
  const here = at => at[0] >= w && at[0] <= e && at[1] >= s && at[1] <= n && within2d(at, shape);
  buttons('Main cities', extras.cities.features.filter(c => here(c.geometry.coordinates)).sort((a, b) => a.properties.rank - b.properties.rank).slice(0, 8)
    .map(c => [c.properties.name, () => map.flyTo({ center: c.geometry.coordinates, zoom: Math.max(10.5, map.getZoom()), speed: 1.4 })]));
  buttons('Bases and spaceports', extras.bases.features.filter(b => here(b.geometry.coordinates)).map(b => [b.properties.name.replace(/, [^,]+$/, ''), () => showSite(b.properties, b.geometry.coordinates)]));

  // A story counts if it names a place inside the province, or names the province itself in a story about this country.
  const words = new RegExp('(?<![\\p{L}])' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\p{L}])', 'iu'), aboutCountry = about(country);
  const test = i => placesOf(i).some(p => !p.country && !institutions.includes(p) && here(p.at)) || (name.length > 3 && words.test(i.title + ' ' + (i.summary || '')) && aboutCountry(i));
  newsCard(panel, name, test);

  const data = await factsReady;
  if (request !== opened) return;
  facts.querySelector('p').remove();
  const rows = !data ? [] : [['Capital', data.capital], ['Head of government', data.head], ['Population', data.people && short(data.people) + (data.year ? ' (' + data.year + ')' : '')], ['Area', data.area && Math.round(data.area).toLocaleString(locale) + ' km²']].filter(r => r[1]);
  for (const [label, value] of rows) {
    const row = el('div', { className: 'row' }, facts);
    el('span', { textContent: label }, row);
    el('b', { textContent: value }, row);
  }
  if (!rows.length) el('p', { textContent: data ? 'No basic facts are available for this one.' : 'Facts did not load from Wikidata. Check your internet connection.' }, facts);
  if (data?.article) el('button', { textContent: 'Read about it on Wikipedia', onclick: () => api.open(data.article) }, facts);
  if (rows.length) el('p', { className: 'muted', textContent: 'From Wikidata, which can lag behind events.' }, facts);
}
