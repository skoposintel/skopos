// The timeline: weekly gains on the Ukraine front, and a way to go back to any day.
let days = [], view = [], archived = new Set(), playing = null;
const dayName = date => new Date(date + 'T12:00:00').toLocaleDateString(locale, { month: 'short', day: 'numeric', year: 'numeric' });
const noHeadlines = () => {
  const first = [...archived].sort()[0];
  return 'No headlines were saved for this day. ' + (first ? 'Skopos has kept them since ' + dayName(first) + '. ' : '') + 'The map shows the Ukraine front as it was.';
};

async function openTimeline() {
  days = await api.frontDays().catch(() => []);
  await markArchive();
  setRange();
}
async function markArchive() {
  archived = new Set(await api.archiveDays());
  drawBars();
}
function setRange() {
  if (!days.length) return;
  const from = new Date(Date.now() - $('range').value * 864e5).toISOString().slice(0, 10);
  view = days.filter(d => d[0] >= from);
  $('scrub').max = view.length - 1;
  $('scrub').value = pastDate ? Math.max(0, view.findLastIndex(d => d[0] <= pastDate)) : view.length - 1;
  drawBars();
  label();
}
// Red bars are ground Russia gained, cyan bars ground Ukraine took back, one bar a week.
function drawBars() {
  const svg = $('bars'), width = svg.clientWidth, height = svg.clientHeight;
  if (!width || view.length < 2) return;
  const step = 7, long = $('range').value === '9999', bars = [];
  for (let i = view.length - 1; i > 0; i -= step) bars.push({ from: Math.max(0, i - step), to: i, change: view[i][1] - view[Math.max(0, i - step)][1] });
  // A few days are big because the map itself was redrawn. Capping them keeps the ordinary weeks readable.
  const up = d3.quantile(bars.map(b => Math.max(0, b.change)), 0.98) || 1, down = d3.quantile(bars.map(b => Math.max(0, -b.change)), 0.98) || 1;
  const room = height - 16, unit = (room - 4) / (up + down), base = 2 + up * unit, x = i => 8 + i / (view.length - 1) * (width - 16);
  const at = +$('scrub').value, parts = [];
  for (const b of bars) {
    const tall = Math.max(1, Math.min(Math.abs(b.change), b.change > 0 ? up : down) * unit), wide = Math.max(1, x(b.to) - x(b.from) - 1.5);
    parts.push(`<rect x="${x(b.from).toFixed(1)}" width="${wide.toFixed(1)}" y="${(b.change > 0 ? base - tall : base).toFixed(1)}" height="${tall.toFixed(1)}" fill="${b.change > 0 ? gains.Russia : gains.Ukraine}" opacity="${b.from < at ? 1 : 0.28}"/>`);
  }
  parts.push(`<path d="M8 ${base}H${width - 8}" stroke="currentColor" stroke-opacity=".33"/>`);
  let last = -99;
  view.forEach(([date], i) => {
    if (i && view[i - 1][0].slice(0, 7) !== date.slice(0, 7) && (!long || /-(01|04|07|10)-/.test(date)) && x(i) - last > 44 && x(i) < width - 34) {
      last = x(i);
      const month = new Date(date + 'T12:00:00').toLocaleDateString(locale, { month: 'short' });
      parts.push(`<text x="${last}" y="${height - 2}">${date.slice(5, 7) === '01' ? date.slice(0, 4) : month}</text>`);
    }
    if (archived.has(date)) parts.push(`<circle cx="${x(i)}" cy="${height - 13}" r="1.6" fill="#ff7a1a"/>`);
  });
  parts.push(`<path d="M${x(at)} 0V${height - 14}" stroke="#ff7a1a" stroke-width="2"/><circle cx="${x(at)}" cy="${base}" r="6" fill="#ff7a1a" stroke="#10151f" stroke-width="2"/>`);
  svg.innerHTML = parts.join('');
}
function label() {
  const [date, area] = view[$('scrub').value] || [];
  if (!date) return;
  const live = +$('scrub').value === view.length - 1;
  $('t-date').textContent = live ? 'Today' : dayName(date);
  $('t-area').textContent = area.toLocaleString(locale) + ' km² occupied';
  $('scrub').setAttribute('aria-valuetext', dayName(date));
  $('now').disabled = live;
}

let asked = 0;
async function goBack(date) {
  const request = ++asked;
  const [front, saved] = await Promise.all([api.frontOn(date).catch(() => null), api.archive(date)]);
  if (request !== asked) return;
  if (!front) { $('hint').textContent = 'The front line for this day did not load. Check your internet connection.'; return; }
  pastDate = date;
  pastItems = combine([saved]);
  document.body.classList.add('past');
  setFront(front);
  applyControls();
  render();
}
function goLive() {
  asked++;
  stop();
  if (view.length) $('scrub').value = view.length - 1;
  drawBars();
  label();
  if (!pastDate) return;
  pastDate = null;
  document.body.classList.remove('past');
  setFront(liveFront);
  applyControls();
  render();
}
let settling;
$('scrub').oninput = () => {
  stop();
  drawBars();
  label();
  clearTimeout(settling);
  settling = setTimeout(() => +$('scrub').value === view.length - 1 ? goLive() : goBack(view[$('scrub').value][0]), 180);
};
$('now').onclick = goLive;
$('range').onchange = () => { remember(); setRange(); };

function stop() {
  playing = null;
  $('play').classList.remove('on');
  $('play').setAttribute('aria-label', 'Play the timeline');
}
$('play').onclick = async () => {
  if (playing) return stop();
  if (!view.length || !map) return;
  const run = playing = {};
  $('play').classList.add('on');
  $('play').setAttribute('aria-label', 'Pause the timeline');
  if (+$('scrub').value >= view.length - 1) $('scrub').value = 0;
  // The front is the only thing with a history, so bring it into view first.
  const { lng, lat } = map.getCenter();
  if (map.getZoom() < 5 || lng < 30 || lng > 41 || lat < 45 || lat > 52) map.flyTo({ center: [35.8, 48.4], zoom: 5.6, duration: 1400 });
  const step = $('range').value === '90' ? 2 : 7;
  while (playing === run) {
    const next = Math.min(+$('scrub').value + step, view.length - 1), started = Date.now();
    $('scrub').value = next;
    if (next === view.length - 1) return goLive();
    await goBack(view[next][0]);
    if (playing !== run) return;
    drawBars();
    label();
    // Fetch the next stop while this one is on screen.
    api.frontOn(view[Math.min(next + step, view.length - 1)][0]).catch(() => {});
    await new Promise(done => setTimeout(done, Math.max(80, 550 - (Date.now() - started))));
  }
};
new ResizeObserver(drawBars).observe($('track'));
