// The opening briefing. It fills in as headlines arrive, and clicking the Skopos name brings it back.
function brief() {
  const box = $('welcome');
  if (!box.open) return;
  const dayAgo = Date.now() - 864e5;
  const today = items.filter(i => i.time && Date.parse(i.time) >= dayAgo);
  const strikesToday = today.map(strikeOf).filter(Boolean);
  const side = id => strikesToday.filter(s => s.side === id).length;
  // One sentence with the day's numbers, in the same colours as the map.
  const line = $('w-numbers'), number = (n, colour) => { el('b', { textContent: n.toLocaleString(locale) }, line).style.color = colour; };
  line.replaceChildren();
  number(today.length, '#ff7a1a');
  line.append(' headlines in the last 24 hours. ');
  number(side('ua'), '#4aa8ff');
  line.append(' on Ukraine striking Russia, ');
  number(side('ru'), '#ff5a4f');
  line.append(' on Russia striking Ukraine and ');
  number(side('ir'), '#3ddc57');
  line.append(' on Iranian attacks.');
  if (watches.length) {
    line.append(' ');
    number(today.filter(i => watchesFor(i).length).length, '');
    line.append(' on your watchlist.');
  }

  // The newest news-outlet headline from each of the places in the news most today.
  const tally = new Map();
  for (const i of today) for (const p of placesOf(i)) tally.set(p, (tally.get(p) || 0) + 1);
  const used = new Set(), newest = [...today].sort((a, b) => b.time.localeCompare(a.time));
  $('w-news').replaceChildren();
  for (const [place, n] of [...tally].sort((a, b) => b[1] - a[1])) {
    if (used.size === (innerHeight < 960 ? 3 : 4)) break;
    const item = newest.find(i => !used.has(i) && placesOf(i).includes(place));
    if (!item) continue;
    used.add(item);
    const row = el('li', {}, $('w-news'));
    el('button', { textContent: fullName(place.name), title: n + ' headlines today', onclick: () => { box.close(); focusNews(place.name); goTo(place); } }, row);
    const text = el('div', {}, row);
    link(item, text);
    const meta = el('div', { className: 'meta' }, text);
    credit(item.source, meta);
    el('time', { textContent: ago(item.time) }, meta);
  }
  if (!used.size) el('li', { textContent: loading ? 'Optimizing...' : 'No headlines from the last 24 hours. Check your internet connection.' }, $('w-news'));
  $('w-state').textContent = loading ? 'Optimizing...' : fresh.size ? fresh.size + ' new since the last update' : updated ? 'Updated ' + ago(updated) : '';
}
async function openWelcome() {
  if ($('welcome').open) return;
  $('w-date').textContent = new Date().toLocaleDateString(locale, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  $('w-own').textContent = ownDate() || '';
  $('w-changes').replaceChildren();
  for (const text of release.changes) el('li', { textContent: text }, $('w-changes'));
  $('welcome').showModal();
  $('w-go').focus();
  $('w-version').textContent = 'Version ' + await api.version() + ', ' + new Date(release.date).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' });
  brief();
}
$('w-go').onclick = () => $('welcome').close();
// A click on the blurred area outside the box closes it too.
$('welcome').onclick = e => { if (e.target === $('welcome')) $('welcome').close(); };
$('name').onclick = openWelcome;
