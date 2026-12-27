// The watchlist: countries, cities and topics to follow, and the notifications about them.
let watches = [];
const tests = new Map();
function testFor(watch) {
  const key = watch.kind + ':' + watch.name;
  if (!tests.has(key)) {
    const place = watch.kind === 'place' && places.find(p => p.name === watch.name && !p.found);
    if (watch.kind === 'place' && !place) return () => false;
    const words = watch.kind === 'topic' && new RegExp('(?<![\\p{L}\\p{N}])' + watch.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\p{L}\\p{N}])', 'iu');
    tests.set(key, words ? i => words.test(i.title + ' ' + (i.summary || '')) : place.country ? about(place.name) : i => place.re.test(i.title + ' ' + (i.summary || '')));
  }
  return tests.get(key);
}
const watched = new WeakMap();
function watchesFor(item) {
  if (!watched.has(item)) watched.set(item, new Map());
  const known = watched.get(item);
  return watches.filter(w => {
    const key = w.kind + w.name;
    if (!known.has(key)) known.set(key, testFor(w)(item));
    return known.get(key);
  });
}
const isWatched = name => watches.some(w => w.name === name);
function setWatch(watch, on) {
  watches = watches.filter(w => w.name.toLowerCase() !== watch.name.toLowerCase());
  if (on) watches.push(watch);
  remember();
  showWatches();
  render();
}
function showWatches() {
  $('watches').replaceChildren();
  for (const w of watches) {
    const row = el('li', {}, $('watches'));
    el('button', { className: 'plain', textContent: fullName(w.name), title: 'Show its headlines', onclick: () => showWatch(w.name) }, row);
    el('button', { className: 'icon', textContent: '✕', title: 'Stop watching ' + fullName(w.name), onclick: () => setWatch(w, false) }, row);
  }
  if (!watches.length) el('li', { className: 'empty', textContent: 'Nothing yet. Add a country, a city or a word such as "grain corridor". You can also press Watch on any country.' }, $('watches'));
}
function showWatch(name) {
  const w = watches.find(w => w.name === name);
  if (!w) return;
  document.body.classList.remove('no-news');
  section = '';
  $('q').value = '';
  focusNews(w.name, testFor(w));
}
function watchButton(name, parent) {
  const b = el('button', {}, parent);
  const draw = () => { b.textContent = isWatched(name) ? 'Watching ✓' : 'Watch'; b.classList.toggle('on', isWatched(name)); };
  b.onclick = () => { setWatch({ kind: 'place', name }, !isWatched(name)); draw(); };
  draw();
}
$('watch-form').onsubmit = e => {
  e.preventDefault();
  const text = $('watch-new').value.trim(), q = plainText(text);
  if (!text) return;
  const place = places.find(p => !p.found && [p].some(p => plainText(fullName(p.name)) === q || plainText(t(fullName(p.name))) === q || plainText(p.name) === q));
  setWatch(place ? { kind: 'place', name: place.name } : { kind: 'topic', name: text }, true);
  $('watch-new').value = '';
};

// ---- Notifications ----
const urgent = /\b(killed|dead|explosions?|invasion|invades?|coup|ceasefire|declares? war|assassinat\w*|nuclear|mobili[sz]\w*|martial law|shot down|missiles?|air ?strikes?|evacuat\w*|captur\w*|seizes?|peace deal|overthrow\w*|state of emergency)\b/i;
const lastAlert = new Map();
function alertWatches(newItems) {
  if ($('notify').value === 'off') return;
  const everything = $('notify').value === 'all', hourAgo = Date.now() - 36e5;
  const recent = newItems.filter(i => i.time && Date.parse(i.time) > Date.now() - 2 * 36e5);
  let sent = 0;
  for (const w of watches) {
    const found = recent.filter(testFor(w));
    // "Big" means urgent wording, or three outlets reporting at once. No more than one an hour for each entry.
    const big = found.filter(i => urgent.test(i.title));
    if (!everything && ((!big.length && new Set(found.map(i => i.source)).size < 3) || lastAlert.get(w.name) > hourAgo)) continue;
    if (!found.length || sent === 3) continue;
    const lead = (everything ? found : big.length ? big : found).sort((a, b) => b.time.localeCompare(a.time))[0];
    lastAlert.set(w.name, Date.now());
    sent++;
    announce(fullName(w.name), lead.title + (found.length > 1 ? ` (${t(`and ${found.length - 1} more`)})` : ''), w.name);
  }
}
let toastTimer;
function announce(title, body, key) {
  title = t(title);
  body = t(body);
  api.notify({ title: 'Skopos: ' + title, body, key }).catch(() => {});
  const box = $('toast');
  box.replaceChildren();
  el('b', { textContent: title }, box);
  el('span', { textContent: body }, box);
  box.onclick = () => { box.hidden = true; if (key) showWatch(key); };
  box.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { box.hidden = true; }, 12000);
}
api.onAlert(key => { if (key) showWatch(key); });
$('notify').onchange = remember;
$('notify-test').onclick = () => announce('Test', 'Notifications are working.', '');
