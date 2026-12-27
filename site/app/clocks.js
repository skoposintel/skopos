// World clocks beside the globe. They step aside once you zoom in. Edit the list to change the cities.
const clocks = [['Washington', 'America/New_York'], ['London', 'Europe/London'], ['Brussels', 'Europe/Brussels'], ['Kyiv', 'Europe/Kyiv'], ['Jerusalem', 'Asia/Jerusalem'],
  ['Moscow', 'Europe/Moscow'], ['Tehran', 'Asia/Tehran'], ['New Delhi', 'Asia/Kolkata'], ['Beijing', 'Asia/Shanghai'], ['Tokyo', 'Asia/Tokyo']]
  .map(([city, timeZone]) => {
    const row = el('div', {}, $('clocks'));
    el('span', { textContent: city }, row);
    return { row, time: el('b', {}, row), day: el('em', {}, row), timeZone };
  });
// Persian shows its own date above the clocks. Arabic has it with the prayer times.
const clockDate = lang === 'fa' && Object.assign(document.createElement('p'), { id: 'clock-date' });
if (clockDate) $('clocks').prepend(clockDate);
function tick() {
  const now = new Date(), part = (timeZone, options) => now.toLocaleString(locale, { timeZone, ...options });
  for (const c of clocks) {
    c.time.textContent = part(c.timeZone, { hour: 'numeric', minute: '2-digit' });
    c.day.textContent = part(c.timeZone, { weekday: 'short' });
  }
  if (clockDate) clockDate.textContent = ownDate('Asia/Tehran');
  showPrayers();
  setTimeout(tick, 60000 - now.getSeconds() * 1000 - now.getMilliseconds() + 20);
}
function placeClocks() {
  const room = !!map && map.getZoom() < 4 && $('key').hidden;
  $('clocks').classList.toggle('shown', $('show-clocks').checked && room);
  $('prayers').classList.toggle('shown', lang === 'ar' && $('show-prayers').checked && room);
}
tick();
