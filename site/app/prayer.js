// Today's date in the reader's own calendar: Islamic in Arabic, Solar Hijri in Persian.
const calendar = { ar: 'ar-SA-u-ca-islamic-umalqura-nu-latn', fa: 'fa-IR-u-ca-persian-nu-latn' }[lang];
const ownDate = timeZone => calendar && new Date().toLocaleDateString(calendar, { timeZone, day: 'numeric', month: 'long', year: 'numeric' });

// Prayer times, shown in Arabic. They are worked out on this computer from the city's position, so no location is ever sent anywhere.
// Each country's usual method is used; everywhere else follows the Muslim World League.
const prayerMethods = { UmmAlQura: ['Saudi Arabia', 'Yemen'], Dubai: ['United Arab Emirates'], Kuwait: ['Kuwait'], Qatar: ['Qatar', 'Bahrain'],
  Egyptian: ['Egypt', 'Sudan', 'Libya', 'Syria', 'Lebanon', 'Palestine', 'Israel', 'Iraq', 'Jordan'], Karachi: ['Pakistan', 'India', 'Bangladesh', 'Afghanistan'],
  Turkey: ['Turkey'], Tehran: ['Iran'], Singapore: ['Singapore', 'Malaysia', 'Indonesia', 'Brunei'], NorthAmerica: ['United States of America', 'Canada'] };
let prayerCities = [], prayerCity = null;
function prayersOn(city, daysAhead = 0) {
  const [, lat, lon, timeZone, country] = city, now = new Date(Date.now() + daysAhead * 864e5);
  const [y, m, d] = now.toLocaleDateString('en-CA', { timeZone }).split('-').map(Number), at = new adhan.Coordinates(lat, lon);
  const params = adhan.CalculationMethod[Object.keys(prayerMethods).find(k => prayerMethods[k].includes(country)) || 'MuslimWorldLeague']();
  params.highLatitudeRule = adhan.HighLatitudeRule.recommended(at);
  if (['Pakistan', 'India', 'Bangladesh', 'Afghanistan'].includes(country)) params.madhab = adhan.Madhab.Hanafi;
  // Umm al-Qura sets the night prayer half an hour later in Ramadan.
  if (country === 'Saudi Arabia' && now.toLocaleDateString('en-u-ca-islamic-umalqura', { timeZone, month: 'numeric' }).startsWith('9')) params.adjustments.isha = 30;
  return new adhan.PrayerTimes(at, new Date(y, m - 1, d), params);
}
function showPrayers() {
  if (!prayerCity) return;
  const box = $('prayer-times'), today = prayersOn(prayerCity), timeZone = prayerCity[3];
  const names = [['fajr', 'الفجر'], ['sunrise', 'الشروق'], ['dhuhr', 'الظهر'], ['asr', 'العصر'], ['maghrib', 'المغرب'], ['isha', 'العشاء']];
  let next = names.find(([key]) => key !== 'sunrise' && today[key] > Date.now())?.[0], times = today;
  // After the night prayer, the next one is tomorrow's dawn.
  if (!next) { next = 'fajr'; times = prayersOn(prayerCity, 1); }
  $('prayer-date').textContent = ownDate(timeZone);
  box.replaceChildren();
  for (const [key, name] of names) {
    const row = el('div', { className: key === next ? 'next' : '' }, box);
    el('span', { textContent: name }, row);
    el('b', { textContent: times[key].toLocaleTimeString(locale, { timeZone, hour: 'numeric', minute: '2-digit' }) }, row);
  }
}
async function startPrayers() {
  if (lang !== 'ar') return;
  $('prayer-switch').hidden = false;
  prayerCities = JSON.parse(new TextDecoder().decode(await api.mapFile('prayer')));
  const here = Intl.DateTimeFormat().resolvedOptions().timeZone;
  let kept; try { kept = JSON.parse(localStorage.prayerCity); } catch { /* none chosen yet */ }
  const pick = kept && prayerCities.find(c => c[0] === kept[0] && c[4] === kept[1]);
  // Until a city is chosen: the largest one in this computer's time zone, or Mecca.
  prayerCity = pick || prayerCities.find(c => c[3] === here) || prayerCities.find(c => c[0] === 'Makkah');
  // Names shared by several cities also carry the country.
  const seen = {}; for (const c of prayerCities) seen[t(c[0])] = (seen[t(c[0])] || 0) + 1;
  const title = c => t(c[0]) + (seen[t(c[0])] > 1 ? '، ' + t(c[4]) : ''), input = $('prayer-city');
  for (const c of prayerCities) el('option', { value: title(c) }, $('prayer-cities'));
  input.value = title(prayerCity);
  input.onfocus = () => { input.value = ''; };
  input.onblur = () => { input.value = title(prayerCity); };
  input.oninput = () => {
    const typed = input.value.trim().toLowerCase(), found = prayerCities.find(c => title(c) === input.value.trim() || c[0].toLowerCase() === typed);
    if (!found) return;
    prayerCity = found;
    try { localStorage.prayerCity = JSON.stringify([found[0], found[4]]); } catch { /* storage is off */ }
    showPrayers();
    input.blur();
  };
  showPrayers();
}
