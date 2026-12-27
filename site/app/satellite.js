// Satellite pictures on the map: NASA's daily views, heat detections, and recent close-up photos of one place.
const nasa = 'Imagery from NASA GIBS, part of ESDIS';
const pictureKinds = { daily: 'Photo taken', night: 'Night lights on' };
const shown = {};
let shots = [], shot = -1, searching = 0;

// While the map type is changing there is nothing to draw on. dress() in map.js puts the pictures back afterwards.
const ready = () => !!map?.getStyle();
const clear = id => {
  if (!ready()) return;
  for (const l of map.getStyle().layers) if (l.source?.startsWith(id + '-')) map.removeLayer(l.id);
  for (const s of Object.keys(map.getStyle().sources)) if (s.startsWith(id + '-')) map.removeSource(s);
};
const firstOf = test => map.getStyle().layers.find(test)?.id;
const underLines = () => firstOf(l => ['coast', 'coast-near', 'border-edge', 'border-edge-near', 'outlines', 'outlines-near'].includes(l.id));

// Daily views follow the timeline: on a past day they show that day.
async function dayPictures() {
  const style = offline ? '' : $('style').value;
  await Promise.all([picture('sky', pictureKinds[style] ? style : ''), picture('heat', $('heat').checked && !offline ? 'heat' : '')]);
}
async function picture(id, kind) {
  const wanted = kind && kind + (pastDate || ''), before = shown[id];
  if (before?.wanted === wanted && (!wanted || before.busy || map.getSource(id + '-0'))) return;
  const mine = shown[id] = { wanted, busy: !!wanted };
  if (id === 'sky') caption();
  if (!wanted) return clear(id);
  // While the timeline is being dragged or played, wait for it to settle.
  if (pastDate) await new Promise(done => setTimeout(done, 500));
  const found = shown[id] === mine && await api.dailyPicture(kind, pastDate).catch(() => null);
  if (shown[id] !== mine) return;
  mine.busy = false;
  mine.date = found?.date;
  mine.failed = !found;
  if (!ready()) return;
  clear(id);
  if (found) found.tiles.forEach((url, i) => {
    map.addSource(id + '-' + i, { type: 'raster', tiles: [url], tileSize: found.size, maxzoom: found.maxzoom, attribution: nasa });
    map.addLayer({ id: id + '-' + i, type: 'raster', source: id + '-' + i, paint: { 'raster-fade-duration': 200 } },
      id === 'sky' ? firstOf(l => !['sat', 'background'].includes(l.id) && !l.id.startsWith('sky-')) : firstOf(l => l.type === 'symbol' || l.id === 'dots'));
  });
  if (id === 'sky') caption();
  else $('heat-note').textContent = found ? heatNote : 'Heat detections did not load. Switch this off and on to try again.';
}
const heatNote = $('heat-note').textContent;

// ---- Recent photos of one place ----
async function findPhotos() {
  if (!map) return;
  const request = ++searching;
  if (map.isMoving()) await map.once('moveend');
  if (request !== searching) return;
  if (map.getZoom() < 9) { map.easeTo({ zoom: 11, duration: 900 }); await map.once('moveend'); }
  if (request !== searching) return;
  shots = []; shot = -1;
  clear('shot');
  say('Looking for photos...');
  const c = map.getCenter().wrap(), b = map.getBounds();
  const found = await api.photos([c.lng, c.lat], b.toArray().flat(), pastDate).catch(() => null);
  if (request !== searching) return;
  if (!found?.length) return say(found ? 'No photos of this place in the last 75 days.' : 'Photos did not load. Check your internet connection.', true);
  shots = found;
  // Start with the newest clear one. If every one is cloudy, start with the clearest.
  const clearDay = shots.findIndex(s => s.cloud <= 25);
  showShot(clearDay >= 0 ? clearDay : shots.indexOf(shots.toSorted((a, b) => a.cloud - b.cloud)[0]));
}
function drawShot() {
  if (!ready()) return;
  clear('shot');
  shots[shot]?.tiles.forEach(({ url, bounds }, i) => {
    map.addSource('shot-' + i, { type: 'raster', tiles: [url], tileSize: 256, minzoom: 8, maxzoom: 14, bounds, attribution: 'Contains modified Copernicus Sentinel data, via Microsoft Planetary Computer' });
    map.addLayer({ id: 'shot-' + i, type: 'raster', source: 'shot-' + i, paint: { 'raster-fade-duration': 150, 'raster-contrast': 0.08, 'raster-saturation': 0.1 } }, underLines());
  });
}
function showShot(i) {
  shot = i;
  drawShot();
  caption();
}
function closePhotos() {
  searching++;
  shots = []; shot = -1;
  clear('shot');
  caption();
}

// ---- The strip at the bottom of the map that says what you are looking at ----
function say(text, closable) {
  const bar = $('strip');
  bar.hidden = !text;
  bar.replaceChildren();
  if (!text) return bar;
  el('span', { textContent: text }, bar);
  if (closable) el('button', { textContent: 'Close', onclick: closePhotos }, bar);
  return bar;
}
function caption() {
  if (shot >= 0) {
    const { date, cloud } = shots[shot], bar = say(' ');
    const step = (text, to) => el('button', { textContent: text, disabled: !shots[to], onclick: () => showShot(to) }, bar);
    bar.replaceChildren();
    step('Older', shot + 1);
    const text = el('span', {}, bar);
    el('b', { textContent: dayName(date) }, text);
    text.append(` ${cloud}% cloud, photo ${shot + 1} of ${shots.length}`);
    step('Newer', shot - 1);
    el('button', { textContent: 'Close', onclick: closePhotos }, bar);
    return;
  }
  const sky = shown.sky;
  if (!sky?.wanted) return say('');
  say(sky.busy ? 'Loading imagery...' : sky.failed ? 'NASA imagery did not load for this day.' : `${pictureKinds[$('style').value]} ${dayName(sky.date)}`);
}

// ---- A base or spaceport ----
function showSite({ name, side, holder, note, checked, group }, at) {
  const panel = openPanel(placeName(name)), code = { uk: 'gb', nato: '', space: '' }[side] ?? side;
  if (code) flagButton(panel.querySelector('h2'), code, holder);
  const box = el('div', { className: 'card' }, panel);
  el('h3', { textContent: side === 'space' ? 'Spaceport' : group === 'antarctic' ? 'Research station' : 'Military base' }, box);
  el('p', { textContent: note }, box);
  const rows = [['Position', `${Math.abs(at[1]).toFixed(2)}° ${at[1] < 0 ? 'S' : 'N'}, ${Math.abs(at[0]).toFixed(2)}° ${at[0] < 0 ? 'W' : 'E'}`], ['Last checked', checked]];
  if (side !== 'space') rows.unshift(['Operated by', holder]);
  for (const [label, value] of rows) {
    const row = el('div', { className: 'row' }, box);
    el('span', { textContent: label }, row);
    el('b', { textContent: value }, row);
  }
  el('button', { className: 'main', textContent: 'See newest satellite photo', onclick: () => {
    map.flyTo({ center: at, zoom: 12.5, duration: 1500 });
    findPhotos();
  } }, box);
  el('p', { className: 'muted', textContent: 'Position is approximate. Photos show about 10 metres per pixel: runways, ships and large buildings, not vehicles.' }, box);
}
