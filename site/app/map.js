let map, control, extras, lands, frontDate, frontChanges, liveFront, pastDate = null, occupied = [];
const tiles = 'https://tiles.openfreemap.org';
const satellite = {
  version: 8,
  sources: {
    sat: { type: 'raster', tileSize: 256, maxzoom: 14, tiles: ['https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2025_3857/default/g/{z}/{y}/{x}.jpg'],
      attribution: 'EOxCloudless https://cloudless.eox.at by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2025), CC BY-NC-SA 4.0' },
    osm: { type: 'vector', url: tiles + '/planet' }
  },
  // A little extra contrast, because the yearly mosaic is flat and hazy.
  layers: [{ id: 'sat', type: 'raster', source: 'sat', paint: { 'raster-fade-duration': 0, 'raster-contrast': 0.12, 'raster-saturation': 0.15 } }]
};
// Night lights go on black rather than on the daytime picture.
const nightStyle = { ...satellite, sources: { osm: satellite.sources.osm }, layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#05070c' } }] };
const styles = { satellite, daily: satellite, night: nightStyle };

// Used when the online map can't be reached: countries, conflicts and cities still draw from the app's own data.
const offlineStyle = { version: 8, sources: {}, layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#35517a' } }] };
let offline = false;
const styleFor = v => offline ? offlineStyle : styles[v] || tiles + '/styles/' + v;
const onSatellite = () => !!styles[$('style').value] && !offline;
const atNight = () => $('style').value === 'night' && !offline;
// How strongly areas of control show. Lighter on pictures, so the ground stays visible.
const overPicture = () => atNight() ? 0.3 : onSatellite() ? 0.5 : 1;

// Replace the style's own borders with faint ones. Regions appear only when zoomed in.
function addBorders() {
  if (map.getLayer('country')) return;
  for (const l of map.getStyle().layers)
    if (l.type === 'line' && l['source-layer'] === 'boundary') map.setLayoutProperty(l.id, 'visibility', 'none');
  // Reuse the map data the style already loads, rather than downloading and reading it all a second time.
  const loaded = Object.entries(map.getStyle().sources).find(([, s]) => s.type === 'vector' && s.url === tiles + '/planet')?.[0];
  if (!loaded) map.addSource('borders', { type: 'vector', url: tiles + '/planet' });
  const yellow = $('style').value === 'positron' ? '#b8860b' : '#ffd400', top = map.getStyle().layers.find(l => l.type === 'symbol')?.id;
  const line = (id, levels, disputed, minzoom, opacity, width, colour) => map.addLayer({
    id, type: 'line', source: loaded || 'borders', 'source-layer': 'boundary', minzoom,
    filter: ['all', ['>=', ['get', 'admin_level'], levels[0]], ['<=', ['get', 'admin_level'], levels[1]],
      ['!=', ['get', 'maritime'], 1], ['==', ['get', 'disputed'], disputed]],
    paint: { 'line-color': colour, 'line-opacity': opacity, 'line-width': width, ...(disputed && { 'line-dasharray': [3, 2] }) }
  }, top);
  line('country', [0, 2], 0, 8, 1, 1.8, yellow);
  line('disputed', [0, 2], 1, 8, 1, 1.8, yellow);
  line('region', [3, 4], 0, 5, 0.3, 0.5, '#ff7a1a');
}

// Armed groups and breakaway regions keep their exact colour; everything else is lifted like the countries are.
const exactColours = new Set([...jihadists.concat(somalis).map(j => j[0]), '#e9c46a', '#ff4f81', '#2447e0', ...Object.entries(sides).filter(([name]) => /^(Myanmar|Kashmir|Congo):/.test(name)).map(([, colour]) => colour), ...Object.values(zoneColours)]);
const shade = c => exactColours.has(c) ? c : brighten(c);
// Map shapes are prepared in advance by tools/build-map.js. The map reads them straight from these files in the
// background, so the window never has to hold or process them.
const files = {};
async function mapFile(name) {
  files[name] ??= URL.createObjectURL(new Blob([await api.mapFile(name)], { type: 'application/json' }));
}
const parsed = async name => JSON.parse(new TextDecoder().decode(await api.mapFile(name)));
// Pictures and the built-in map use plain country shapes, the others the ones that run out to sea. Only one set is kept.
async function shapesFor() {
  const need = onSatellite() || offline ? 'far' : 'far-wide', other = need === 'far' ? 'far-wide' : 'far';
  await mapFile(need);
  if (files[other]) { URL.revokeObjectURL(files[other]); delete files[other]; }
}
const landOf = name => lands.get(name);
// Countries too small to hit on the map, and the zoom at which each is big enough to do without its marker.
// Clicking one always opens the country, never one of its districts.
const tinyStates = { Vatican: 14, 'San Marino': 9, Liechtenstein: 9, Monaco: 14, Andorra: 9 };

function setFront({ date, data, changes }) {
  const shapesOf = data.features || data.geometries.map(g => ({ type: 'Feature', geometry: g }));
  const fresh = shapesOf.map(f => ({ type: 'Feature', geometry: f.geometry, properties: { holder: 'Russian-occupied', colour: shade(sides['Russian-occupied']) } }));
  control.features = [...control.features.filter(f => !occupied.includes(f)), ...fresh];
  occupied = fresh;
  frontDate = date;
  frontChanges = changes;
  if (changes) map?.getSource('gains')?.setData(changes.data);
  drawControl();
}
// Only the Ukraine front has a history. On past days the other areas are hidden rather than shown as if they applied then.
const controlNow = () => pastDate ? { type: 'FeatureCollection', features: occupied } : control;
const drawControl = () => map?.getSource('control')?.setData(controlNow());
async function updateFront() {
  const found = await api.latestFront(liveFront.date).catch(() => null);
  if (!found) return;
  liveFront = found;
  if (pastDate) return;
  setFront(found);
  shownKey = null;
  updateKey();
}

// Two looks for areas nobody fully holds: stripes where a group is said to have left, dots where attacks are only scattered.
const loose = ['has', 'look'], solid = ['!', loose];
function lookOf(look, colour) {
  const size = look === 'dots' ? 22 : 20, inside = look === 'dots' ? (x, y) => Math.hypot(x - 10.5, y - 10.5) < 4 : (x, y) => (x + y) % size < 7, image = new ImageData(size, size), rgb = [1, 3, 5].map(i => parseInt(colour.slice(i, i + 2), 16));
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) image.data.set([...rgb, inside(x, y) ? 255 : 0], (y * size + x) * 4);
  return image;
}
function addControl() {
  if (!control || map.getSource('control')) return;
  const before = fillsBelow(), strength = by => ['*', by * overPicture(), ['coalesce', ['get', 'alpha'], 1]];
  map.addSource('control', { type: 'geojson', data: controlNow(), tolerance: 0, maxzoom: 10,
    ...showFront && { attribution: 'Ukraine front: <a href="https://deepstatemap.live/en" target="_blank">DeepStateMap</a>' } });
  map.addLayer({ id: 'control', type: 'fill', source: 'control', filter: solid, paint: { 'fill-antialias': false, 'fill-color': ['get', 'colour'],
    'fill-opacity': ['interpolate', ['linear'], ['zoom'], 3, strength(1), 7, strength(0.7), 10, strength(0.55), 13, strength(0.4)] } }, before);
  for (const { properties: p } of control.features) if (p.look && !map.hasImage(p.look + p.colour)) map.addImage(p.look + p.colour, lookOf(p.look, p.colour), { pixelRatio: 2 });
  map.addLayer({ id: 'loose', type: 'fill', source: 'control', filter: loose, paint: { 'fill-antialias': false, 'fill-pattern': ['concat', ['get', 'look'], ['get', 'colour']],
    'fill-opacity': ['interpolate', ['linear'], ['zoom'], 3, strength(0.9), 10, strength(0.75), 13, strength(0.5)] } }, before);
  map.addLayer({ id: 'cutouts', type: 'line', source: 'control', filter: ['==', ['get', 'cut'], true],
    paint: { 'line-color': '#fff', 'line-width': 1.4, 'line-dasharray': [2, 2] } }, map.getStyle().layers.find(l => l.type === 'symbol' || l.id === 'dots')?.id);
  // Ground that changed hands on the Ukraine front in the last 30 days.
  map.addSource('gains', { type: 'geojson', data: frontChanges?.data || { type: 'FeatureCollection', features: [] }, tolerance: 0.1 });
  const gainColour = ['match', ['get', 'who'], 'Russia', gains.Russia, gains.Ukraine], labels = map.getStyle().layers.find(l => l.type === 'symbol' || l.id === 'dots')?.id;
  map.addLayer({ id: 'gains', type: 'fill', source: 'gains', paint: { 'fill-color': gainColour, 'fill-opacity': 0.85 } }, labels);
  // A line around each patch keeps the small ones visible from further out.
  map.addLayer({ id: 'gains-edge', type: 'line', source: 'gains', layout: { 'line-join': 'round' }, paint: { 'line-color': gainColour, 'line-width': ['interpolate', ['linear'], ['zoom'], 3, 0.8, 6, 2.2, 10, 1.2] } }, labels);
  map.addSource('regions', { type: 'geojson', data: files.regions, maxzoom: 8 });
  map.addLayer({ id: 'regions', type: 'fill', source: 'regions', paint: { 'fill-opacity': 0 } }, before);
  for (const [id, prop, colour] of [['background', 'background-color', '#2a3347'], ['water', 'fill-color', '#35517a']])
    if (map.getLayer(id) && $('style').value === 'dark') map.setPaintProperty(id, prop, colour);
}

const fillsBelow = () => map.getStyle().layers.find(l => l.id === 'shore' || l.id === 'water' || l.type === 'symbol' || l.id === 'dots')?.id;

// Yellow land borders, cut from the same shapes as the colours so the two always line up.
function addOutlines() {
  if (map.getSource('outlines')) return;
  const top = map.getStyle().layers.find(l => l.type === 'symbol' || l.id === 'dots')?.id;
  map.addSource('outlines', { type: 'geojson', data: files['far-lines'], tolerance: 0, maxzoom: 6 });
  map.addLayer({ id: 'outlines', type: 'line', source: 'outlines',
    paint: { 'line-color': $('style').value === 'positron' ? '#b8860b' : '#ffd400', 'line-width': ['interpolate', ['linear'], ['zoom'], 2, 0.6, 8, 1.6] } }, top);
  map.setLayerZoomRange('outlines', 0, 8);
  for (const l of map.getStyle().layers)
    if (['transportation', 'transportation_name', 'aeroway'].includes(l['source-layer']))
      map.setLayerZoomRange(l.id, Math.max(9, l.minzoom || 0), Math.max(l.maxzoom || 24, 9));
}

// A faint white outline: along the coasts, and as a soft edge under the yellow land borders.
const edge = () => $('style').value === 'positron' && !offline ? '#26334d' : '#ffffff';
const edgeOpacity = 0.45;
const vectorSource = () => Object.entries(map.getStyle().sources).find(([, s]) => s.type === 'vector' && s.url === tiles + '/planet')?.[0];
function addEdges() {
  if (map.getLayer('coast')) return;
  const line = (id, source, width, more = {}) => map.addLayer({ id, type: 'line', source, layout: { 'line-join': 'round' },
    paint: { 'line-color': edge(), 'line-opacity': edgeOpacity, 'line-width': width }, ...more }, 'outlines');
  map.addSource('coast', { type: 'geojson', data: files.coast, tolerance: 0.2, maxzoom: 6 });
  line('coast', 'coast', ['interpolate', ['linear'], ['zoom'], 2, 0.7, 6, 1.3], { maxzoom: nearZoom });
  line('border-edge', 'outlines', ['interpolate', ['linear'], ['zoom'], 2, 1.6, 6, 3.2], { maxzoom: nearZoom });
  // Close in, the online map's own shoreline is the exact one.
  const online = vectorSource();
  if (online) line('coast-near', online, 1.4, { minzoom: nearZoom, 'source-layer': 'water', filter: ['==', ['get', 'class'], 'ocean'] });
}

// Two sets of country shapes: light ones for the globe, and detailed OpenStreetMap ones from nearZoom on.
// The detailed set follows the same borders as the online map. It is large, so it loads the first time you zoom towards it.
const nearZoom = 6.5;
let nearWanted = false;
let nearTimer, tidyTimer, lastMove = 0;
// Waits until nobody has touched the app for a few seconds, so the short pause is never felt.
function tidySoon(wait) {
  clearTimeout(tidyTimer);
  tidyTimer = setTimeout(() => Date.now() - lastMove < 4000 ? tidySoon(4000) : api.tidy().catch(() => {}), wait);
}
for (const type of ['pointermove', 'pointerdown', 'wheel', 'keydown']) window.addEventListener(type, () => { lastMove = Date.now(); }, { capture: true, passive: true });
setInterval(() => tidySoon(1000), 10 * 6e4);
// The detailed borders are by far the largest thing in memory, so they go a minute after zooming back out.
function restNear() {
  clearTimeout(nearTimer);
  if (!nearWanted || map.getZoom() > 4.8) return;
  nearTimer = setTimeout(() => {
    if (map.getZoom() > 4.8 || !map.getStyle() || !map.getSource('near')) return;
    for (const l of map.getStyle().layers) if (l.source === 'near' || l.source === 'near-lines') map.removeLayer(l.id);
    for (const id of ['near', 'near-lines']) if (map.getSource(id)) map.removeSource(id);
    if (map.getLayer('colours')) map.setLayerZoomRange('colours', 0, 24);
    if (map.getLayer('outlines')) map.setLayerZoomRange('outlines', 0, 8);
    for (const id of ['country', 'disputed']) if (map.getLayer(id)) map.setLayerZoomRange(id, 8, 24);
    for (const name of ['near', 'near-wide', 'near-lines']) if (files[name]) { URL.revokeObjectURL(files[name]); delete files[name]; }
    nearWanted = false;
    paintCountries();
    tidySoon(3000);
  }, 60000);
}
async function loadNear() {
  if (nearWanted) return;
  nearWanted = true;
  await Promise.all(['near' + wide(), 'near-lines'].map(mapFile));
  if (map.getSource('colours')) addNear();
}
function addNear() {
  if (!nearWanted || map.getSource('near')) return;
  // The other version of the shapes is fetched the first time a map type needs it.
  if (!files['near-lines'] || !files['near' + wide()]) { nearWanted = false; loadNear(); return; }
  map.addSource('near', { type: 'geojson', data: files['near' + wide()], tolerance: 0.2, maxzoom: 11, promoteId: 'name',
    // The online map already carries this credit.
    ...(offline && { attribution: '<a href="https://www.openstreetmap.org/copyright" target="_blank">© OpenStreetMap contributors</a>' }) });
  map.addSource('near-lines', { type: 'geojson', data: files['near-lines'], tolerance: 0.2, maxzoom: 11 });
  map.addLayer({ id: 'colours-near', type: 'fill', source: 'near', minzoom: nearZoom, paint: { 'fill-antialias': false, 'fill-color': countryColour } }, 'colours');
  map.addLayer({ id: 'outlines-near', type: 'line', source: 'near-lines', minzoom: nearZoom, layout: { 'line-join': 'round' }, paint: map.getStyle().layers.find(l => l.id === 'outlines').paint }, 'outlines');
  map.addLayer({ id: 'border-edge-near', type: 'line', source: 'near-lines', minzoom: nearZoom, layout: { 'line-join': 'round' }, paint: { 'line-color': edge(), 'line-opacity': edgeOpacity, 'line-width': 3.4 } }, 'outlines-near');
  if (!map.getLayer('coast-near')) map.addLayer({ id: 'coast-near', type: 'line', source: 'near', minzoom: nearZoom, paint: { 'line-color': edge(), 'line-opacity': edgeOpacity, 'line-width': 1.4 } }, 'border-edge-near');
  // The light set stays until the detailed one has arrived.
  const swap = e => {
    if (e.sourceId !== 'near' || !map.getSource('near') || !map.isSourceLoaded('near')) return;
    map.off('sourcedata', swap);
    for (const id of ['colours', 'outlines']) map.setLayerZoomRange(id, 0, nearZoom);
    tidySoon(5000);
  };
  map.on('sourcedata', swap);
  // The online map's own border line is finest of all, so it takes over at street level.
  if (map.getLayer('country')) map.setLayerZoomRange('outlines-near', nearZoom, 10);
  for (const id of ['country', 'disputed']) if (map.getLayer(id)) map.setLayerZoomRange(id, 10, 24);
  lit = {};
  paintCountries();
}
// Alliances recolour countries through "feature state", which changes a colour without rebuilding any shapes.
const countryColour = ['to-color', ['coalesce', ['feature-state', 'colour'], ['get', 'colour']]];
// Where the map style paints its own water on top, countries use shapes that run out over the sea. The water hides
// the extra, and every bit of shore or islet gets a colour. Satellite and the built-in map use the plain shapes.
const wide = () => map.getLayer('water') ? '-wide' : '';
function addColours() {
  if (map.getSource('colours')) return;
  map.addSource('colours', { type: 'geojson', data: files['far' + wide()], tolerance: 0, maxzoom: 6, promoteId: 'name' });
  map.addLayer({ id: 'colours', type: 'fill', source: 'colours', paint: { 'fill-color': countryColour } }, fillsBelow());
  lit = {};
}

let ally = null, lit = {};
const mix = (a, b, share) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * share + parseInt(b.slice(i, i + 2), 16) * (1 - share)).toString(16).padStart(2, '0')).join('');
const pale = hex => mix(hex, '#ffffff', 0.42);
function showAllies(name, key) {
  ally = key ? { name, key } : null;
  if (map) paintCountries();
}
// What each country should look like right now, where that differs from its normal colour.
function highlights() {
  const picked = pickedBlocs(), out = {}, beneath = onSatellite() ? 0.6 : 1;
  mixes = new Map();
  if (picked.length) {
    for (const { name } of lands.values()) {
      const mine = picked.filter(k => alliances[k].members.includes(name));
      const strength = mine.length && mine.every(k => palerMembers[k]?.includes(name)) ? 0.55 : 1;
      out[name] = { colour: mine.length ? alliances[mine[0]].colour : '#3a3f4a', strength: 0.88 * strength };
      if (mine.length > 1) mixes.set(name, mine.map(k => alliances[k].colour));
    }
    return out;
  }
  const bloc = alliances[ally?.key];
  // With a country's panel open, that country is at full strength and the rest step back a little.
  if (!bloc && countryOpen) {
    for (const { name, colour } of lands.values()) {
      if (name === countryOpen) { if ($('colours').checked) out[name] = { colour: mix(colour, '#ffffff', 0.8), strength: beneath }; }
      else out[name] = $('colours').checked ? { colour: mix(colour, '#0f0c0a', 0.62), strength: onSatellite() ? 0.45 : 0.86 } : { colour: '#0f0c0a', strength: 0.28 };
    }
    return out;
  }
  if (!bloc) return out;
  const members = new Set(bloc.members), paler = new Set(palerMembers[ally.key]);
  for (const { name, colour } of lands.values()) {
    const strength = paler.has(name) ? 0.55 : 1;
    // After a click: full colour for the country, a pale tint for its allies, and everyone else dimmed a little.
    if (members.has(name)) out[name] = { colour: name === ally.name ? bloc.colour : pale(bloc.colour), strength: strength * beneath };
    else out[name] = $('colours').checked ? { colour: mix(colour, '#0f0c0a', 0.55), strength: 0.85 * beneath } : { colour: '#0f0c0a', strength: 0.45 };
  }
  return out;
}
// Countries in more than one of the chosen alliances get stripes, one colour for each.
let mixes = new Map();
function stripes(colours) {
  const id = 'mix-' + colours.join('-');
  if (map.hasImage(id)) return id;
  const band = 14, size = band * colours.length, image = new ImageData(size, size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const colour = colours[Math.floor(((x + y) % size) / band)];
    image.data.set([1, 3, 5].map(i => parseInt(colour.slice(i, i + 2), 16)).concat(255), (y * size + x) * 4);
  }
  map.addImage(id, image, { pixelRatio: 2 });
  return id;
}
function paintMixes() {
  const names = [...mixes.keys()], sat = onSatellite();
  for (const [id, source] of [['mixes', 'colours'], ['mixes-near', 'near']]) {
    if (!map.getSource(source)) continue;
    if (!names.length) { if (map.getLayer(id)) map.removeLayer(id); continue; }
    const pattern = ['match', ['get', 'name'], ...[...mixes].flatMap(([name, colours]) => [name, stripes(colours)]), stripes(mixes.get(names[0]))];
    if (!map.getLayer(id)) {
      const layers = map.getStyle().layers;
      map.addLayer({ id, type: 'fill', source, paint: { 'fill-antialias': false } }, layers[layers.findIndex(l => l.id === 'colours') + 1]?.id);
    }
    map.setFilter(id, ['in', ['get', 'name'], ['literal', names]]);
    map.setPaintProperty(id, 'fill-pattern', pattern);
    map.setPaintProperty(id, 'fill-opacity', ['interpolate', ['linear'], ['zoom'], 3, sat ? 0.6 : 0.85, 7, sat ? 0.45 : 0.75, 10, sat ? 0.25 : 0.5]);
    map.setLayerZoomRange(id, source === 'near' ? nearZoom : 0, source === 'colours' && map.getSource('near') ? nearZoom : 24);
  }
}
function paintCountries() {
  if (!map.getLayer('colours')) return;
  // On satellite the colours are a light tint, so the imagery shows through.
  const on = $('colours').checked && !atNight() ? 1 : 0, sat = onSatellite();
  const at = (normal, highlighted) => ['case', ['to-boolean', ['feature-state', 'colour']], ['*', highlighted, ['number', ['feature-state', 'strength'], 1]], normal * on];
  // Where the copy underneath is also drawn, the two share the work so the result looks the same as one layer. Zoomed out, the
  // copy does nearly all of it, so far-off areas have their final colour before their detail arrives.
  const under = map.getLayer('tint'), [far, mid, close] = [0.97, 0.82, 0.65], top = (n, share) => under ? (n - share * n) / (1 - share * n) : n;
  if (under) map.setPaintProperty('tint', 'fill-opacity', ['interpolate', ['linear'], ['zoom'], 3, at(0.8 * far, 0.97 * far), 4.5, at(0.706 * mid, 0.925 * mid), 6.4, at(0.588 * close, 0.868 * close), 6.5, 0]);
  map.setPaintProperty('colours', 'fill-opacity', ['interpolate', ['linear'], ['zoom'], 3, at(sat ? 0.28 : top(0.8, far), sat ? 0.7 : top(0.97, far)), ...(under ? [4.5, at(top(0.706, mid), top(0.925, mid)), 6.4, at(top(0.588, close), top(0.868, close)), 6.5, at(0.581, 0.865)] : []), 7, at(sat ? 0.18 : 0.55, sat ? 0.5 : 0.85), 10, at(sat ? 0.08 : 0.3, sat ? 0.3 : 0.55)]);
  if (map.getLayer('colours-near')) map.setPaintProperty('colours-near', 'fill-opacity', ['interpolate', ['linear'], ['zoom'], 7, at(sat ? 0.18 : 0.55, sat ? 0.5 : 0.85), 10, at(sat ? 0.08 : 0.45, sat ? 0.3 : 0.55), 14, at(sat ? 0.04 : 0.3, sat ? 0.15 : 0.35)]);
  const wanted = highlights();
  for (const source of ['colours', 'near', 'under'].filter(id => map.getSource(id))) {
    for (const [name, state] of Object.entries(wanted)) map.setFeatureState({ source, id: name }, state);
    if (Object.keys(lit).length && !Object.keys(wanted).length) map.removeFeatureState({ source });
  }
  lit = wanted;
  paintMixes();
}
function addZones() {
  if (map.getSource('zones')) return;
  map.addSource('zones', { type: 'geojson', data: files.zones });
  map.addLayer({ id: 'zones', type: 'fill', source: 'zones', paint: { 'fill-color': ['get', 'colour'], 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 8, 0.88 * overPicture(), 11, 0.7 * overPicture(), 13, 0.45 * overPicture()] } }, fillsBelow());
}

// Flags and icons for bases. NATO's and the spaceport rocket are drawn here; the rest come from the flag files.
const icons = {};
async function makeIcons(flags) {
  const paint = (w, h, draw) => {
    const x = Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d', { willReadFrequently: true });
    draw(x);
    return x.getImageData(0, 0, w, h);
  };
  const outline = x => { x.strokeStyle = '#000'; x.lineWidth = 2; x.strokeRect(0, 0, 44, 30); };
  icons.nato = paint(44, 30, x => {
    x.fillStyle = '#004990'; x.fillRect(0, 0, 44, 30);
    x.strokeStyle = '#fff'; x.lineWidth = 1.5; x.beginPath(); x.arc(22, 15, 7, 0, 7); x.stroke();
    x.fillStyle = '#fff'; x.beginPath(); x.moveTo(22, 2); x.lineTo(25, 15); x.lineTo(22, 28); x.lineTo(19, 15); x.fill();
    x.beginPath(); x.moveTo(8, 15); x.lineTo(22, 12); x.lineTo(36, 15); x.lineTo(22, 18); x.fill();
    outline(x);
  });
  // A craft climbing into orbit, on a dark disc. Drawn large so it stays crisp when zoomed in.
  icons.space = paint(104, 104, x => {
    const disc = x.createLinearGradient(0, 4, 0, 100);
    disc.addColorStop(0, '#31425f'); disc.addColorStop(1, '#0d1422');
    x.beginPath(); x.arc(52, 52, 48, 0, 7); x.fillStyle = disc; x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 5; x.stroke();
    const trail = x.createLinearGradient(24, 88, 60, 44);
    trail.addColorStop(0, 'rgba(255,122,26,0)'); trail.addColorStop(0.35, 'rgba(255,122,26,.75)'); trail.addColorStop(1, '#ffa24d');
    x.fillStyle = trail; x.beginPath(); x.moveTo(25, 86); x.quadraticCurveTo(26, 56, 50, 42); x.lineTo(57, 51); x.quadraticCurveTo(33, 62, 25, 86); x.fill();
    x.translate(62, 38); x.rotate(0.92);
    const body = x.createLinearGradient(-15, 0, 15, 0);
    body.addColorStop(0, '#fff'); body.addColorStop(0.55, '#fff'); body.addColorStop(1, '#c4cfdd');
    x.fillStyle = body; x.beginPath(); x.moveTo(0, -27); x.bezierCurveTo(7, -17, 8, -7, 8, 1); x.lineTo(16, 13); x.lineTo(6, 10); x.lineTo(-6, 10); x.lineTo(-16, 13); x.lineTo(-8, 1); x.bezierCurveTo(-8, -7, -7, -17, 0, -27); x.fill();
  });
  await Promise.all(Object.entries(flags).map(async ([side, svg]) => {
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })), image = Object.assign(new Image(44, 30), { src: url });
    await image.decode();
    icons[side] = paint(44, 30, x => { x.drawImage(image, 0, 0, 44, 30); outline(x); });
    URL.revokeObjectURL(url);
  }));
}

function addExtras() {
  if (!extras || map.getSource('cities')) return;
  const layers = map.getStyle().layers;
  const font = ['Noto Sans Regular'];
  // Ice, forest and land-use patches sit on top of the country colours and show as dark spots.
  for (const l of layers) if (l.type === 'fill' && ['landcover', 'landuse', 'park'].includes(l['source-layer'])) map.setLayoutProperty(l.id, 'visibility', 'none');
  for (const l of layers) {
    // Built-up area shading only when close in; our own city labels replace the style's.
    if (l.type === 'fill' && (/residential|urban/.test(l.id) || l['source-layer'] === 'landuse')) map.setLayerZoomRange(l.id, Math.max(10, l.minzoom || 0), 24);
    if (l['source-layer'] === 'place' && /city|capital/.test(l.id)) map.setLayoutProperty(l.id, 'visibility', 'none');
  }
  // All place names in white with a dark outline so they read on every map.
  for (const l of layers) if (l.type === 'symbol' && l.layout?.['text-field']) {
    map.setPaintProperty(l.id, 'text-color', '#ffffff');
    map.setPaintProperty(l.id, 'text-halo-color', '#000000');
    map.setPaintProperty(l.id, 'text-halo-width', 1.3);
  }
  for (const [side, icon] of Object.entries(icons)) if (!map.hasImage(side)) map.addImage(side, icon, { pixelRatio: side === 'space' ? 4 : 2 });
  map.addSource('bases', { type: 'geojson', data: extras.bases });
  map.addLayer({ id: 'bases', type: 'symbol', source: 'bases', filter: ['==', ['get', 'side'], 'none'],
    layout: { 'icon-image': ['get', 'side'], 'icon-allow-overlap': true, 'icon-size': ['interpolate', ['linear'], ['zoom'], 1.5, 0.6, 5, 1, 12, 1.3] } });
  map.addSource('dashes', { type: 'geojson', data: extras.dashes });
  map.addLayer({ id: 'dashes', type: 'line', source: 'dashes', paint: { 'line-color': '#ff3b30', 'line-width': 2.5, 'line-dasharray': [3, 2] } });
  for (const f of extras.cities.features) f.properties.label = mapText(f.properties.name);
  map.addSource('cities', { type: 'geojson', data: extras.cities });
  // The online map's own place names, in the chosen language where it has them.
  if (lang !== 'en' && lang !== 'hi') for (const l of layers) if (l.type === 'symbol' && ['place', 'water_name', 'waterway', 'mountain_peak'].includes(l['source-layer']) && l.layout?.['text-field'])
    map.setLayoutProperty(l.id, 'text-field', ['coalesce', ['get', 'name:' + lang], ['get', 'name:latin'], ['get', 'name']]);
  map.addLayer({ id: 'cities', type: 'symbol', source: 'cities', minzoom: 2,
    filter: ['<=', ['get', 'rank'], ['step', ['zoom'], 2, 3, 4, 4, 6]],
    layout: { 'text-field': ['concat', '• ', ['get', 'label']], 'text-font': font, 'text-size': ['interpolate', ['linear'], ['zoom'], 2, 13, 6, 15], 'text-anchor': 'left', 'text-offset': [-0.2, 0], 'symbol-sort-key': ['get', 'rank'] },
    paint: { 'text-color': '#fff', 'text-halo-color': '#000', 'text-halo-width': 1.2 } });
}

let shownKey;
function updateKey() {
  const { lng, lat } = map.getCenter();
  const t = !pickedBlocs().length &&
    theatres.find(({ box: [w, s, e, n], zoom, note }) => $(note === 'claims' ? 'claims' : 'factions').checked && (!pastDate || note === 'front' || note === 'claims') && map.getZoom() >= zoom && lng >= w && lng <= e && lat >= s && lat <= n);
  $('key').hidden = !t;
  placeClocks();
  if (!t || t === shownKey) return;
  shownKey = t;
  $('key').replaceChildren();
  el('b', { textContent: t.name }, $('key'));
  const claimed = ['Argentina', 'Australia', 'Chile', 'France', 'New Zealand', 'Norway', 'United Kingdom'].map(n => [landOf(n).colour, n, 'as is']).concat([['#c3c9d2', 'Claimed by nobody', 'as is']]);
  for (const [colour, label, look] of t.note === 'claims' ? claimed : t.note === 'front' && !showFront ? [] : t.keys) {
    const row = el('span', {}, $('key'));
    el('i', {}, row).style.background = look === 'as is' ? colour : look === 'dots' ? `radial-gradient(${shade(colour)} 2.5px, transparent 3px)` : look ? `repeating-linear-gradient(135deg, ${shade(colour)} 0 2px, transparent 2px 5px)` : shade(colour);
    row.append(label);
  }
  const written = date => new Date(date + 'T12:00:00').toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' });
  if (t.note === 'front' && frontChanges && $('gains').checked) for (const f of frontChanges.data.features) {
    const row = el('span', {}, $('key'));
    el('i', {}, row).style.background = gains[f.properties.who];
    row.append(`Gained by ${f.properties.who} since ${written(frontChanges.since).replace(/(,| de)? \d{4}$/, '')}: ${f.properties.km2} km²`);
  }
  el('span', { textContent: t.note === 'front' ? !showFront ? 'The front line in Ukraine is not shown in this version, so occupied ground is not marked here.' : !frontDate ? 'The front line has not loaded yet. It needs an internet connection.' : 'DeepStateMap via cyterat, ' + written(frontDate) + (pastDate ? '. ' : '. Updates daily. ') + 'Some changes are map corrections rather than advances.' : t.note === 'claims' ? 'Stripes are overlapping claims. The 1959 Antarctic Treaty puts all claims on hold, and most countries recognise none of them.' : t.note }, $('key'));
  // The areas are drawn by hand, so say how old they are. The front has its own date, and Antarctic claims don't move.
  if (!['front', 'claims'].includes(t.note)) el('span', { textContent: 'Conflict areas as of December 2026' }, $('key'));
}
const baseGroups = ['us', 'uk', 'nato', 'ru', 'cn', 'fr', 'tr', 'others', 'space', 'antarctic'];
let looseFade, pole;
const pickedBlocs = () => Object.keys(alliances).filter(k => $('a-' + k).checked);

function applyControls() {
  shownKey = null;
  updateKey();
  const show = (id, on) => map.getLayer(id) && map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');
  const picked = pickedBlocs(), bloc = picked.length > 0, groups = picked.flatMap(k => alliances[k].groups || []);
  if (pole) $('antarctic').checked ? pole.addTo(map) : pole.remove();
  for (const id of ['claims', 'claims-mixed']) show(id, $('claims').checked && !bloc);
  for (const id of ['arctic', 'arctic-names']) show(id, $('arctic').checked);
  for (const id of ['zones', 'control', 'loose', 'cutouts']) show(id, $('factions').checked && !bloc);
  // With alliances on, only the armed groups that belong to one of them stay on the map, in its colour.
  if (map.getLayer('control')) {
    if (groups.length) for (const id of ['control', 'loose']) show(id, true);
    const mine = groups.length ? ['in', ['get', 'holder'], ['literal', groups]] : true;
    map.setFilter('control', ['all', mine, solid]);
    map.setFilter('loose', ['all', mine, loose]);
    // Each group takes the colour of its own bloc.
    const owners = picked.filter(k => alliances[k].groups);
    const blocColour = owners.length ? ['match', ['get', 'holder'], ...owners.flatMap(k => [alliances[k].groups, alliances[k].colour]), '#3a3f4a'] : ['get', 'colour'];
    for (const k of owners) for (const look of ['stripes', 'dots']) if (!map.hasImage(look + alliances[k].colour)) map.addImage(look + alliances[k].colour, lookOf(look, alliances[k].colour), { pixelRatio: 2 });
    map.setPaintProperty('control', 'fill-color', blocColour);
    map.setPaintProperty('loose', 'fill-pattern', ['concat', ['get', 'look'], blocColour]);
    looseFade ??= map.getPaintProperty('loose', 'fill-opacity');
    map.setPaintProperty('loose', 'fill-opacity', groups.length ? 1 : looseFade);
  }
  for (const id of ['gains', 'gains-edge']) show(id, $('gains').checked && !bloc);
  const shown = ['in', ['get', 'side'], ['literal', strikeSides.filter(id => $('s-' + id).checked)]];
  for (const [id, shape] of [['strike-lines', 'LineString'], ['strike-points', 'Point']])
    if (map.getLayer(id)) map.setFilter(id, ['all', ['==', ['geometry-type'], shape], shown]);
  if (map.getLayer('bases')) map.setFilter('bases', ['in', ['get', 'group'], ['literal', baseGroups.filter(id => $(id).checked)]]);
  $('all-bases').textContent = baseGroups.every(id => id === 'space' || id === 'antarctic' || $(id).checked) ? 'Hide all bases' : 'Show all bases';
  paintCountries();
  // Each note opens right under its own switch, so the other switches above stay where they are.
  for (const note of document.querySelectorAll('.why')) note.remove();
  for (const k of picked) $('a-' + k).closest('label').after(Object.assign(document.createElement('small'), { className: 'why', textContent: alliances[k].note }));
  $('no-alliances').disabled = $('no-economy').disabled = !bloc;
  relief();
  dayPictures();
}

const sideColour = ['match', ['get', 'side'], 'ua', '#4aa8ff', 'ru', '#ff5a4f', 'us', '#a970ff', 'il', '#f2b705', 'un', '#8d97a8', '#3ddc57'];
// Round off the corners of a hand-drawn line.
const rounded = path => [path[0], ...path.slice(1).flatMap(([x, y], i) => {
  const [a, b] = path[i];
  return [[a * 0.75 + x * 0.25, b * 0.75 + y * 0.25], [a * 0.25 + x * 0.75, b * 0.25 + y * 0.75]];
}), path.at(-1)];
// Satellite pictures have no labels of their own, so main roads and town names go on top once you zoom in.
function labelPictures() {
  if (!onSatellite() || map.getLayer('sat-roads')) return;
  map.addLayer({ id: 'sat-roads', type: 'line', source: 'osm', 'source-layer': 'transportation', minzoom: 9, filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary']]],
    paint: { 'line-color': '#fff', 'line-opacity': 0.35, 'line-width': ['interpolate', ['linear'], ['zoom'], 9, 0.6, 14, 2] } }, 'cities');
  map.addLayer({ id: 'sat-towns', type: 'symbol', source: 'osm', 'source-layer': 'place', minzoom: 8, filter: ['in', ['get', 'class'], ['literal', ['town', 'village']]],
    layout: { 'text-field': ['coalesce', ['get', 'name:' + lang], ['get', 'name:latin'], ['get', 'name']], 'text-font': ['Noto Sans Regular'], 'text-size': 13, 'symbol-sort-key': ['get', 'rank'] },
    paint: { 'text-color': '#fff', 'text-halo-color': '#000', 'text-halo-width': 1.2 } }, 'cities');
}
function addLayersOnTop() {
  if (map.getSource('strikes')) return;
  map.addSource('arctic', { type: 'geojson', data: { type: 'FeatureCollection', features: arcticRoutes.map(a => ({ type: 'Feature', properties: { name: mapText(a.name), colour: a.colour }, geometry: { type: 'LineString', coordinates: rounded(rounded(rounded(a.path))) } })) } });
  map.addLayer({ id: 'arctic', type: 'line', source: 'arctic', paint: { 'line-color': ['get', 'colour'], 'line-width': 3 } });
  map.addLayer({ id: 'arctic-names', type: 'symbol', source: 'arctic', layout: { 'symbol-placement': 'line', 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 12 }, paint: { 'text-color': '#fff', 'text-halo-color': '#000', 'text-halo-width': 1.5 } });
  map.addSource('dots', { type: 'geojson', data: dotData() });
  map.addLayer({ id: 'dots', type: 'circle', source: 'dots', paint: {
    'circle-radius': ['get', 'size'], 'circle-color': '#ff7a1a', 'circle-opacity': ['case', ['get', 'broad'], 0.18, 0.85],
    // A filled dot is a place. A ring means the story is only known to be somewhere in that country.
    'circle-stroke-width': ['case', ['get', 'on'], 3, ['get', 'broad'], 2, 1], 'circle-stroke-color': ['case', ['all', ['get', 'broad'], ['!', ['get', 'on']]], '#ff7a1a', '#fff'] } });
  map.addSource('tiny', { type: 'geojson', data: { type: 'FeatureCollection', features: Object.entries(tinyStates).map(([name, until]) => ({
    type: 'Feature', properties: { name, until, label: mapText(fullName(name)), colour: landOf(name).colour }, geometry: { type: 'Point', coordinates: landOf(name).at } })) } });
  map.addLayer({ id: 'tiny', type: 'circle', source: 'tiny', minzoom: 3.8, filter: ['>', ['get', 'until'], ['step', ['zoom'], 0, 9, 9, 13, 14]], paint: {
    'circle-radius': ['interpolate', ['linear'], ['zoom'], 3.8, 4, 6, 7, 9, 9], 'circle-color': ['get', 'colour'], 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 } });
  map.addLayer({ id: 'tiny-names', type: 'symbol', source: 'tiny', minzoom: 5.2, layout: { 'text-field': ['get', 'label'], 'text-font': ['Noto Sans Bold'], 'text-size': 13,
    'text-variable-anchor': ['bottom', 'top', 'right', 'left'], 'text-radial-offset': 0.9 }, paint: { 'text-color': '#fff', 'text-halo-color': '#000', 'text-halo-width': 1.4 } });
  map.addSource('strikes', { type: 'geojson', data: strikeData() });
  map.addLayer({ id: 'strike-lines', type: 'line', source: 'strikes', paint: { 'line-color': sideColour, 'line-width': 1.5, 'line-opacity': 0.75, 'line-dasharray': [2, 2] } }, 'dots');
  // Rings sit just outside the orange dot, and grow with the number of reports.
  map.addLayer({ id: 'strike-points', type: 'circle', source: 'strikes', paint: { 'circle-radius': ['get', 'size'], 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': sideColour, 'circle-stroke-width': 3 } });
}

function dress() {
  addClaims();
  addUnder();
  addColours();
  addZones();
  addControl();
  addOutlines();
  addExtras();
  addLayersOnTop();
  if (!offline) addBorders();
  addEdges();
  addNear();
  labelPictures();
  addPicked();
  addFocus();
  drawShot();
  applyControls();
  map.setProjection({ type: 'globe' });
  relief();
  brightenDark();
}
// Lift the dark map at street level, where the country colours are faint. Further out it would wash them out.
function brightenDark() {
  const extra = $('style').value === 'dark' && !offline ? Math.max(0, Math.min(1, (map.getZoom() - 9) / 3)) : 0;
  map.getCanvas().style.filter = extra ? `brightness(${(1 + 0.4 * extra).toFixed(2)})` : '';
}
// 3D terrain. Heights load only while this is on, and the ground is raised only close in, where it can be seen.
const heights = 'https://tiles.mapterhorn.com/tilejson.json', raiseAt = 6.5;
let tilted = false, noHeights = false;
let terrainHelp;
function terrainNote() {
  terrainHelp ??= $('terrain-note').textContent;
  $('terrain-note').textContent = !$('terrain').checked ? terrainHelp : offline ? 'This needs the online map, which did not load.' : noHeights ? 'The terrain did not load. Check your internet connection, then switch this off and on.'
    : map.getZoom() < raiseAt ? 'On. Zoom in to see the ground rise.' : 'On. Hold the right mouse button and drag to look around. Switch it off if the map feels slow.';
}
function relief() {
  const on = $('terrain').checked && !offline;
  terrainNote();
  if (!on) {
    if (map.getTerrain()) map.setTerrain(null);
    if (map.getLayer('hills')) map.removeLayer('hills');
    for (const id of ['hills', 'heights']) if (map.getSource(id)) map.removeSource(id);
    if (tilted) map.easeTo({ pitch: 0, duration: 700 });
    tilted = false;
    return;
  }
  if (!map.getSource('heights')) {
    for (const id of ['heights', 'hills']) map.addSource(id, { type: 'raster-dem', url: heights, encoding: 'terrarium', tileSize: 512, maxzoom: 12 });
    map.addLayer({ id: 'hills', type: 'hillshade', source: 'hills', minzoom: 4, paint: { 'hillshade-exaggeration': onSatellite() ? 0.2 : 0.45, 'hillshade-shadow-color': '#1a1a22' } }, fillsBelow());
  }
  const raise = map.getZoom() >= raiseAt;
  // Raised ground is painted once per run of flat layers. With names and icons last there is a single run, which is far quicker.
  if (raise) {
    const all = map.getStyle().layers, raised = l => l.type === 'symbol' || l.type === 'circle', first = all.findIndex(raised);
    for (const l of all.slice(first + 1)) if (first >= 0 && !raised(l)) map.moveLayer(l.id, all[first].id);
  }
  if (raise !== !!map.getTerrain()) map.setTerrain(raise ? { source: 'heights', exaggeration: 1.5 } : null);
  // Tilt once so the hills show. After that the angle is up to the person.
  if (raise && !tilted) { tilted = true; if (map.getPitch() < 20) map.easeTo({ pitch: 55, duration: 900 }); }
}
// A small copy of the world that is always loaded. It sits underneath, so parts of the map that are still arriving
// show their land, sea and country colours instead of blank white.
function addUnder() {
  if (!map.getLayer('water') || !map.getLayer('background') || map.getSource('under')) return;
  const ground = map.getPaintProperty('background', 'background-color'), sea = map.getPaintProperty('water', 'fill-color');
  if (typeof ground !== 'string') return;
  const above = map.getStyle().layers[map.getStyle().layers.findIndex(l => l.id === 'background') + 1]?.id;
  map.addSource('under', { type: 'geojson', data: files.under, tolerance: 0.1, maxzoom: 2, promoteId: 'name' });
  map.addLayer({ id: 'south', type: 'fill', source: 'claims', filter: ['get', 'wide'], paint: { 'fill-color': ground, 'fill-antialias': false } }, above);
  map.addLayer({ id: 'land', type: 'fill', source: 'under', paint: { 'fill-color': ground, 'fill-antialias': false } }, above);
  map.addLayer({ id: 'tint', type: 'fill', source: 'under', paint: { 'fill-color': countryColour, 'fill-antialias': false } }, above);
  // The country shapes run a little way out to sea. This covers that strip until the online map's own water arrives.
  map.addSource('shore', { type: 'geojson', data: files.shore, tolerance: 0.1, maxzoom: 3 });
  map.addLayer({ id: 'shore', type: 'fill', source: 'shore', maxzoom: 5, paint: { 'fill-color': sea, 'fill-antialias': false, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 4, 1, 5, 0] } }, 'water');
  map.setPaintProperty('background', 'background-color', ['interpolate', ['linear'], ['zoom'], 8, typeof sea === 'string' ? sea : '#a0c8f0', 9, ground]);
  lit = {};
}

// Antarctica: who claims which slice. Overlapping claims are striped.
function addClaims() {
  if (map.getSource('claims')) return;
  map.addSource('claims', { type: 'geojson', data: files.claims, maxzoom: 6 });
  const mine = ['==', ['get', 'wide'], !!map.getLayer('water')], opacity = 0.85 * overPicture();
  map.addLayer({ id: 'claims', type: 'fill', source: 'claims', filter: ['all', mine, ['!', ['get', 'mixed']]], paint: { 'fill-color': ['get', 'colours'], 'fill-opacity': opacity } }, fillsBelow());
  const stripe = c => ['Chile', 'United Kingdom', 'Argentina'].filter(n => c.includes(n)).map(n => landOf(n).colour);
  map.addLayer({ id: 'claims-mixed', type: 'fill', source: 'claims', filter: ['all', mine, ['get', 'mixed']], paint: { 'fill-antialias': false, 'fill-opacity': opacity,
    'fill-pattern': ['match', ['get', 'who'], ...['Chile and United Kingdom', 'Chile, United Kingdom and Argentina', 'United Kingdom and Argentina'].flatMap(who => [who, stripes(stripe(who))]), stripes(stripe('Chile'))] } }, fillsBelow());
}

function useStyle() {
  offline = false;
  $('hint').textContent = '';
  shapesFor().then(() => map.setStyle(styleFor($('style').value), ownLetters));
}
// Without an address for ready-made letters, the map draws them here at once from the app's own fonts.
const ownLetters = { diff: false, transformStyle: (_, { glyphs, ...style }) => style };
// How many map tiles each layer keeps after they turn out of view. From far out that is the whole globe, so a full turn never
// loads anything twice. Closer in tiles are heavy, so only a few stay.
function keepTiles() {
  const { width, height } = map.transform, far = map.getZoom() < 4.5;
  for (const m of Object.values(map.style?.tileManagers || {})) {
    const size = m._source?.tileSize || 512, inView = (Math.ceil(width / size) + 1) * (Math.ceil(height / size) + 1);
    m._maxTileCacheZoomLevels = far ? Math.max(2, (size < 512 ? 360 : 90) / inView) : 2;
  }
}

// Shapes and the list of places. The news needs the places too, so this runs before the map opens.
async function loadWorld() {
  await loadNames().catch(e => console.log('names: ' + e.message));
  const [held, countries, more, latest] = await Promise.all([parsed('held'), parsed('countries'), api.extras(), showFront ? api.front() : { date: '', data: { features: [] }, changes: null },
    shapesFor(), ...['far-lines', 'coast', 'zones', 'regions', 'claims', 'under', 'shore'].map(mapFile)]);
  extras = more;
  await makeIcons(more.flags).catch(e => console.log('flags: ' + e.message));
  for (const id of baseGroups) $('b-' + id).textContent = extras.bases.features.filter(f => f.properties.group === id).length;
  lands = new Map(countries.map(c => [c.name, c]));
  control = held;
  liveFront = latest;
  setFront(latest);
  const named = countries.filter(c => c.at).map(c => ({ name: c.name, country: true, re: new RegExp('(?<!\\w)(' + countryWords(c.name) + ')(?!\\w)'), at: c.at, count: 0 }));
  const known = new Set([...institutions, ...regionsNamed, ...named].map(p => p.name).filter(n => n !== 'Greenland'));
  specific = [...institutions, ...regionsNamed, ...cityPlaces(extras.cities.features).filter(p => !known.has(p.name))];
  places = named.filter(p => p.name !== 'Greenland').concat(specific);
}

// The usual opening view, or the same place as before after a change of language.
function openingView() {
  try { const [center, zoom] = JSON.parse(sessionStorage.view); delete sessionStorage.view; return { center, zoom }; } catch { return { center: [25, 28], zoom: 2.7 }; }
}
async function openMap() {
  const rtl = URL.createObjectURL(new Blob([await api.rtl()], { type: 'text/javascript' }));
  maplibregl.setRTLTextPlugin(rtl, false).catch(e => console.log('rtl: ' + e.message));
  await Promise.all(['Regular', 'Italic', 'Bold'].map(f => document.fonts.load(`24px "Noto Sans ${f}"`))).catch(e => console.log('fonts: ' + e.message));
  map = new maplibregl.Map({ container: 'map', ...openingView(), fadeDuration: 200, maxZoom: 18, maxPitch: 75, cancelPendingTileRequestsWhileZooming: false, maxTileCacheZoomLevels: 2, attributionControl: false,
    pixelRatio: Math.min(devicePixelRatio, 1.5) });
  map.addControl(new maplibregl.NavigationControl(), 'bottom-right');
  map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-left');
  let dressed = false;
  map.on('style.load', () => { dressed = true; dress(); keepTiles(); tidySoon(8000); });
  map.on('zoomend', keepTiles);
  map.on('error', e => {
    if (['heights', 'hills'].includes(e.sourceId)) { noHeights = true; terrainNote(); return; }
    console.log('map: ' + e.error?.message);
    // The map style itself never arrived, so fall back to the built-in one.
    if (!dressed && !offline) {
      offline = true;
      shapesFor().then(() => map.setStyle(offlineStyle, { diff: false }));
      $('hint').textContent = 'The online map did not load, so this is the simple built-in one. Press Refresh to try again.';
    } else if (!offline) $('hint').textContent = 'Some map detail did not load. Check your internet connection.';
  });
  map.setStyle(styleFor($('style').value), ownLetters);
  map.on('idle', () => { if (!offline) $('hint').textContent = ''; });
  map.on('zoom', brightenDark);
  map.on('zoom', placeClocks);
  map.on('sourcedata', e => { if (e.sourceId === 'heights' && e.tile && noHeights) { noHeights = false; terrainNote(); } });
  // From far out nothing would change, so switching 3D on also moves in.
  $('terrain').addEventListener('change', () => { noHeights = false; if ($('terrain').checked && !offline && map.getZoom() < 8) map.easeTo({ zoom: 8, duration: 1500 }); });
  const turned = () => $('level').classList.toggle('shown', Math.abs(map.getBearing()) > 1 || map.getPitch() > 1);
  map.on('rotate', turned);
  map.on('pitch', turned);
  $('level').onclick = () => map.easeTo({ bearing: 0, pitch: 0, duration: 700 });
  map.on('zoom', () => { if (map.getZoom() > 4.8) loadNear(); });
  // Each step of the idle spin also counts as a finished move. None of this is needed until it stops.
  map.on('moveend', e => { if (e.spin) return; restNear(); updateKey(); if ($('terrain').checked && ready()) relief(); });
  $('style').addEventListener('change', () => { dressed = false; useStyle(); });
  window.retryMap = () => { if (offline) { dressed = false; useStyle(); } };

  // Spin on opening, and again after 10 seconds without a click, scroll or key press. It waits for the first full picture,
  // rests behind the opening briefing, starts as soon as that closes, and gathers speed gently.
  let lastInput = 0, lastFrame = 0, speed = 0, drawn = false;
  for (const type of ['pointerdown', 'wheel', 'keydown']) window.addEventListener(type, () => { lastInput = Date.now(); }, { capture: true, passive: true });
  $('welcome').addEventListener('close', () => { lastInput = 0; });
  map.once('idle', () => { drawn = true; });
  setTimeout(() => { drawn = true; }, 10000);
  const spin = now => {
    requestAnimationFrame(spin);
    if (now - lastFrame < 15) return; // 60 steps a second at most, also on faster screens
    const seconds = Math.min(now - lastFrame, 100) / 1000;
    lastFrame = now;
    if (drawn && $('spin').checked && Date.now() - lastInput > 10000 && map.getZoom() < 4 && $('info').hidden && !$('welcome').open && !map.isEasing()) {
      // The key belongs to whatever is in the middle, so it would blink on and off as areas pass by.
      if (!speed) { keepTiles(); $('key').hidden = true; }
      speed = Math.min(4, speed + 3 * seconds);
      const { lng, lat } = map.getCenter();
      map.jumpTo({ center: [lng + speed * seconds, lat] }, { spin: true });
    } else if (speed) { speed = 0; updateKey(); }
  };
  requestAnimationFrame(spin);

  // One lookup finds everything under the pointer, by layer.
  const layers = ['tiny', 'tiny-names', 'dots', 'strike-points', 'bases', 'water', 'claims', 'claims-mixed', 'regions', 'gains', 'control', 'loose', 'zones', 'colours', 'colours-near'];
  const under = (point, ids = layers) => {
    const found = {};
    for (const f of map.queryRenderedFeatures(point, { layers: ids.filter(id => map.getLayer(id)) })) found[f.layer.id] ??= f.properties;
    // Colours run out under the sea, so open water belongs to nobody.
    if (found.water?.class === 'ocean') delete found.colours, delete found['colours-near'];
    return found;
  };
  map.on('click', e => {
    const found = under(e.point), spot = found.dots || found['strike-points'], land = found['colours-near'] || found.colours;
    const tiny = found.tiny || found['tiny-names'];
    if (tiny) return showCountry(tiny.name, String(landOf(tiny.name).iso));
    if (spot) return focusNews(spot.name);
    if (found.bases) { const { bases } = found; return showSite(bases, extras.bases.features.find(f => f.properties.name === bases.name && f.properties.side === bases.side).geometry.coordinates); }
    if (!land) return;
    // Close in, a click picks the province. Otherwise it picks the country. With the country already open, a bit less zoom is enough.
    const iso = String(landOf(land.name)?.iso ?? '');
    if (found.regions && !tinyStates[land.name] && map.getZoom() >= (countryOpen === land.name ? 6 : 7)) showRegion(found.regions, land.name, iso);
    else showCountry(land.name, iso);
  });
  const box = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 12, maxWidth: '300px' });
  const describe = found => {
    if (found.tiny || found['tiny-names']) return t(fullName((found.tiny || found['tiny-names']).name));
    if (found['strike-points']) return found['strike-points'].label;
    if (found.bases) return placeName(found.bases.name) + ` (${t(found.bases.side === 'space' ? 'spaceport' : found.bases.holder)})`;
    const slice = found.claims || found['claims-mixed'];
    if (slice && found.water?.class !== 'ocean') return 'Antarctica, ' + (slice.who ? 'claimed by ' + slice.who : 'claimed by nobody');
    const dot = found.dots;
    if (dot) return t(fullName(dot.name)) + ': ' + t(dot.count + (dot.count === 1 ? ' headline' : ' headlines'));
    const place = found.regions, held = found.gains ? 'gained by ' + found.gains.who + (pastDate ? ' in the 30 days before' : ' in the last 30 days') : (found.control || found.loose)?.holder, zone = found.zones?.zone;
    if (zone) return zone === 'Gaza' ? 'Gaza (' + t(held || 'Palestinian side of the line') + ')' : t('West Bank') + ', ' + t(zoneNames[zone]);
    const land = (found['colours-near'] || found.colours)?.name || '', blocs = pickedBlocs().filter(k => alliances[k].members.includes(land)).map(k => alliances[k].label);
    if (blocs.length) return t(fullName(land)) + ': ' + blocs.map(t).join(', ');
    if (!place || tinyStates[land]) return t(fullName(land));
    return [...new Set([place.name_en || place.name, fullName(place.admin || '')])].filter(Boolean).map(t).join(', ') + (held ? ' (' + t(held) + ')' : '');
  };
  // At most one lookup per frame, however fast the mouse moves.
  let latest = null;
  // Map tiles stop short of the poles, so the station at the South Pole is placed as a marker instead.
  const station = extras.bases.features.find(f => f.geometry.coordinates[1] < -89), flag = map && Object.assign(document.createElement('canvas'), { width: 44, height: 30, className: 'pole', title: placeName(station.properties.name) + ' (' + t(station.properties.holder) + ')' });
  if (icons.us) flag.getContext('2d').putImageData(icons.us, 0, 0);
  flag.addEventListener('click', e => { e.stopPropagation(); showSite(station.properties, station.geometry.coordinates); });
  pole = new maplibregl.Marker({ element: flag, opacityWhenCovered: '0' }).setLngLat(station.geometry.coordinates);
  map.on('mousemove', e => {
    if (!latest) requestAnimationFrame(() => {
      const { point, lngLat } = latest;
      latest = null;
      const found = under(point), text = describe(found);
      map.getCanvas().style.cursor = found.tiny || found['tiny-names'] || found.dots || found['strike-points'] || found.bases ? 'pointer' : '';
      if (text) box.setLngLat(lngLat).setText(text).addTo(map); else box.remove();
    });
    latest = e;
  });
  map.getCanvas().addEventListener('mouseleave', () => requestAnimationFrame(() => box.remove()));
}

// Fit the view to the country's largest landmass, so overseas territories don't pull it off centre.
function focusOn(name, maxZoom = tinyStates[name] ? 14 : 9) {
  const land = landOf(name);
  if (land && map) map.fitBounds(land.box, { padding: tinyStates[name] ? 110 : 40, maxZoom, duration: 1200 });
}
// How close to go: a whole country from far out, a town close up, an exact position closest.
const closeness = p => p.country ? 5.5 : { exact: 14, town: 11.5, province: 7.5, sea: 5.5, office: 14 }[p.found] ?? (institutions.includes(p) ? 14 : / Sea$|Strait|Gulf/.test(p.name) ? 5.5 : broadAreas.has(p.name) ? 7.5 : 10.5);
const goTo = place => map?.flyTo({ center: place.at, zoom: closeness(place), speed: 1.6 });
