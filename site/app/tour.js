// The intro shown on the first launch. It dims the window, lights up one part at a time and explains it. The Map panel can replay it.
// Each step: title, text, what to light up, and the panel to open for it.
const tourSteps = [
  ['Welcome to Skopos', 'A live picture of conflicts, alliances and world news. This short tour shows the basics.'],
  ['Explore the globe', 'Drag to turn it and scroll to zoom. Click a country for its leaders, economy and alliances. Zoom in further and click a province.', ['section']],
  ['See who holds what', 'Conflicts shows who controls which ground. Alliances and Economy light up groups such as NATO or BRICS. Bases shows military sites and spaceports.', ['[data-drawer=conflicts]', '[data-drawer=bases]', 'aside'], 'alliances'],
  ['Follow the news', "Headlines from more than 20 outlets, sorted by topic. Click one to read it on the outlet's own site. The Sources tab lets you switch outlets on or off.", ['#news']],
  ['Go back in time', 'Drag along the timeline to see how the front in Ukraine has moved, with the headlines saved for each day.', ['#timeline']],
  ['Never miss a story', 'Add a country, a city or a word to your Watchlist, and Skopos can notify you when it makes the news.', ['[data-drawer=watch]', 'aside'], 'watch'],
  ['Make it yours', 'Search for any place, switch between light and dark, or change the language.', ['#finder', '#theme', '#language']],
  ['That’s the tour', 'You can see it again at any time: open the Map tab and choose Show the intro.', ['[data-drawer=map]']]
].filter(step => showFront || step[2]?.[0] !== '#timeline');
let tourStep = -1, tourBefore = null;
const tourSeen = () => { try { return !!localStorage.toured; } catch { return true; } };
function startTour() {
  if (tourStep >= 0) return;
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
  tourBefore = { drawer, focus: document.activeElement };
  if (typeof countryOpen === 'string' && !$('info').hidden) closeCountry();
  $('tour').hidden = false;
  showStep(+(sessionStorage.tour || 0));
}
function endTour() {
  tourStep = -1;
  $('tour').hidden = true;
  try { localStorage.toured = 1; } catch { /* storage is off */ }
  delete sessionStorage.tour;
  if (drawer !== tourBefore.drawer) openDrawer(tourBefore.drawer || drawer);
  tourBefore.focus?.focus?.();
}
function showStep(n) {
  tourStep = n;
  const [title, text, targets, panel] = tourSteps[n], last = n === tourSteps.length - 1;
  if (panel && drawer !== panel) openDrawer(panel);
  if (!panel && drawer) openDrawer(drawer);
  $('tour-title').textContent = title;
  $('tour-text').textContent = text;
  $('tour-langs').hidden = n > 0;
  $('tour-dots').replaceChildren(...tourSteps.map((_, i) => Object.assign(document.createElement('i'), { className: i === n ? 'on' : '' })));
  $('tour-back').hidden = n === 0;
  $('tour-skip').hidden = last;
  $('tour-next').textContent = last ? 'Start exploring' : 'Next';
  placeTour(targets);
  $('tour-next').focus();
}
// Lights up the area that covers all the targets, and puts the card beside it where there is room.
function placeTour(targets = tourSteps[tourStep]?.[2]) {
  if (tourStep < 0) return;
  const boxes = (targets || []).map(q => document.querySelector(q)?.getBoundingClientRect()).filter(b => b?.width), light = $('tour-light').style, card = $('tour-card'), gap = 18;
  const wide = card.offsetWidth, tall = card.offsetHeight, middle = [(innerWidth - wide) / 2, (innerHeight - tall) / 2];
  $('tour').classList.toggle('plain', !boxes.length);
  let [x, y] = middle;
  if (boxes.length) {
    const l = Math.max(4, Math.min(...boxes.map(b => b.left)) - 4), t = Math.max(4, Math.min(...boxes.map(b => b.top)) - 4);
    const r = Math.min(innerWidth - 4, Math.max(...boxes.map(b => b.right)) + 4), b = Math.min(innerHeight - 4, Math.max(...boxes.map(b => b.bottom)) + 4);
    Object.assign(light, { left: l + 'px', top: t + 'px', width: r - l + 'px', height: b - t + 'px' });
    if (r + gap + wide < innerWidth) [x, y] = [r + gap, (t + b - tall) / 2];
    else if (b + gap + tall < innerHeight) [x, y] = [(l + r - wide) / 2, b + gap];
    else if (t - gap - tall > 0) [x, y] = [(l + r - wide) / 2, t - gap - tall];
    else if (l - gap - wide > 0) [x, y] = [l - gap - wide, (t + b - tall) / 2];
  } else Object.assign(light, { left: '50%', top: '50%', width: 0, height: 0 });
  card.style.left = Math.max(14, Math.min(x, innerWidth - wide - 14)) + 'px';
  card.style.top = Math.max(14, Math.min(y, innerHeight - tall - 14)) + 'px';
}
for (const [id, [name, flag]] of Object.entries(languages)) {
  // Changing the language restarts the window, and the tour opens again by itself.
  const b = el('button', { title: name, onclick: () => setLanguage(id) }, $('tour-langs'));
  el('img', { src: flag === 'persian' ? 'flags/persian.svg' : `lib/flags/${flag}.svg`, alt: name }, b);
  if (id === lang) b.setAttribute('aria-current', 'true');
}
const finishTour = () => { const first = !tourSeen(); endTour(); if (first && $('greet').checked) openWelcome(); };
$('tour-skip').onclick = finishTour;
$('tour-back').onclick = () => showStep(tourStep - 1);
$('tour-next').onclick = () => tourStep === tourSteps.length - 1 ? finishTour() : showStep(tourStep + 1);
$('show-tour').onclick = () => { delete sessionStorage.tour; startTour(); };
window.addEventListener('resize', () => placeTour());
window.addEventListener('keydown', e => {
  if (tourStep < 0) return;
  if (e.key === 'Escape') finishTour();
  else if (e.key === 'ArrowRight' && tourStep < tourSteps.length - 1) showStep(tourStep + 1);
  else if (e.key === 'ArrowLeft' && tourStep) showStep(tourStep - 1);
  // Tab stays among the tour's own buttons.
  else if (e.key === 'Tab') {
    const all = [...$('tour-card').querySelectorAll('button')].filter(b => b.offsetWidth), at = all.indexOf(document.activeElement);
    all[(at + (e.shiftKey ? -1 : 1) + all.length) % all.length].focus();
  } else if (e.key === 'Enter' || e.key === ' ') { e.stopImmediatePropagation(); return; }
  e.preventDefault();
  e.stopImmediatePropagation();
}, true);
