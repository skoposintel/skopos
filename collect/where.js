// Works out where a story happened. It reads the headline and the story's own text, scores every place they name by how the
// sentence uses it ("in the town of Bara" counts, "Kyiv says" hardly does), and picks one. When the text names no place it can
// be sure of, the answer is the country, or the office that spoke.
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const { broadAreas, institutions, regionsNamed, within } = require('./locate');
const { countryWords } = require('./names');
const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’ʻʼ`.]/g, '').replace(/[-–\s]+/g, ' ').trim();
const article = /^(al|el|ad|ash|as|ar|an|at|az|es|en|ed) (?=\S{3})/;
const seas = new Set(['South China Sea', 'Taiwan Strait', 'Red Sea', 'Strait of Hormuz', 'Black Sea', 'Baltic Sea']);
const moreSeas = [['Mediterranean Sea', 34.5, 19, 'Mediterranean'], ['Persian Gulf', 27, 51.5, 'Persian Gulf|Arabian Gulf'], ['Gulf of Aden', 12.3, 47.5, 'Gulf of Aden'], ['Gulf of Oman', 24.8, 58.6, 'Gulf of Oman'], ['Arabian Sea', 15, 64, 'Arabian Sea'], ['Bab el-Mandeb', 12.6, 43.35, 'Bab[ -](el|al)[- ]Mand[ea]b'],
  ['Sea of Azov', 46.1, 36.6, 'Sea of Azov|Azov Sea'], ['Barents Sea', 73.5, 37, 'Barents Sea'], ['North Sea', 56, 3, 'North Sea'], ['Norwegian Sea', 68, 2, 'Norwegian Sea'], ['Gulf of Finland', 59.9, 26, 'Gulf of Finland'], ['Caspian Sea', 41.5, 51, 'Caspian( Sea)?'], ['East China Sea', 29, 125, 'East China Sea'], ['Yellow Sea', 36, 123.3, 'Yellow Sea'],
  ['Sea of Japan', 40, 135, 'Sea of Japan|East Sea'], ['Caribbean Sea', 15, -74, 'Caribbean( Sea)?'], ['Gulf of Guinea', 2, 4, 'Gulf of Guinea'], ['Suez Canal', 30.4, 32.35, 'Suez Canal'], ['Panama Canal', 9.1, -79.7, 'Panama Canal'], ['Scarborough Shoal', 15.15, 117.76, 'Scarborough Shoal'], ['Second Thomas Shoal', 9.75, 115.87, 'Second Thomas Shoal|Ayungin'],
  ['Spratly Islands', 10, 114.3, 'Spratl(y|ys)( Islands)?'], ['Paracel Islands', 16.5, 112, 'Paracels?( Islands)?'], ['Bering Strait', 65.8, -168.9, 'Bering Strait']].map(([name, lat, lon, words]) => ({ name, at: [lon, lat], re: new RegExp('(?<!\\w)(' + words + ')(?!\\w)'), kind: 'sea', people: 0, code: '' }));

// One place has many spellings: Bardhere and Baardheere, Aitaroun and Aytaroun. This keeps only what they share.
const bones = s => plain(s).replace(article, '').replace(/ /g, '').replace(/ch/g, 's').replace(/h/g, '').replace(/ou|oo|o/g, 'u').replace(/ee|ie|ei|ai|ay|y|e/g, 'i').replace(/[qc]/g, 'k').replace(/w/g, 'u').replace(/dj/g, 'j').replace(/(.)\1+/g, '$1');

let world = null;
const km = ([a, b], [c, d]) => { const r = Math.PI / 180, x = Math.sin((d - b) * r / 2) ** 2 + Math.cos(b * r) * Math.cos(d * r) * Math.sin((c - a) * r / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)); };
function open() {
  if (world) return world;
  const { countries, provinces } = JSON.parse(fs.readFileSync(path.join(__dirname, 'map/provinces.json'), 'utf8'));
  const towns = [], names = new Map(), shapes = new Map(), shape = (n, t) => { const k = bones(n) + t.code; if (k.length > 7) { const had = shapes.get(k); if (!had) shapes.set(k, t); else if (had !== t && had.people < t.people) shapes.set(k, t); } }, add = (key, t) => { if (key.length > 2) { const had = names.get(key); if (!had) names.set(key, [t]); else if (had.length < 40 && !had.includes(t)) had.push(t); } };
  for (const line of zlib.gunzipSync(fs.readFileSync(path.join(__dirname, 'map/places.txt.gz'))).toString('utf8').split('\n')) {
    const [name, province, code, lat, lon, people, others = ''] = line.split('\t');
    if (!name) continue;
    const t = { name, province, code, at: [+lon, +lat], people: +people, kind: 'town' };
    towns.push(t);
    const key = plain(name);
    add(key, t); shape(name, t);
    if (article.test(key)) add(key.replace(article, ''), t);
    // Other spellings in Latin letters: Odessa, Kharkov, El Fasher. Short ones are too often something else.
    if (t.people > 3000) for (const o of others.split('|')) if (/^\p{Lu}[\p{Script=Latin}'’ -]{4,}$/u.test(o) && !/ (City|Shi|Province)$/.test(o)) { const k = plain(o); if (k !== key) { add(k, t); shape(o, t); if (article.test(k)) add(k.replace(article, ''), t); } }
  }
  const areas = new Map();
  for (const [name, code, lon, lat] of provinces) { const k = plain(name.replace(/ State$/, '')), p = { name, province: '', code, at: [lon, lat], kind: 'province' }; if (!areas.has(k)) areas.set(k, []); areas.get(k).push(p); }
  const lands = Object.entries(countries).map(([name, [code, lon, lat]]) => ({ name, code, at: [lon, lat], kind: 'country', re: new RegExp('(?<![\\w-])(' + countryWords(name) + ')(?!\\w)', 'g') }));
  // Radio Okapi and RaiNews write in French and Italian: "Nord-Kivu", "Polonia".
  for (const [fr, en] of [['Nord-Kivu', 'North Kivu'], ['Sud-Kivu', 'South Kivu'], ['Haut-Katanga', 'Haut-Katanga'], ['Haut-Uele', 'Haut-Uele'], ['Bas-Uele', 'Bas-Uele']]) { const p = areas.get(plain(en)); if (p) areas.set(plain(fr), p); }
  const abroadNames = ['fr', 'it'].map(l => new Intl.DisplayNames([l], { type: 'region' }));
  for (const l of lands) l.abroad = new RegExp('(?<![\\p{L}-])(' + abroadNames.map(n => n.of(l.code)).concat(l.code === 'CD' ? ['RDC', 'RD Congo'] : l.code === 'US' ? ['USA', 'Stati Uniti', 'États-Unis'] : []).map(n => n.replace(/[^\p{L}\s'’-]/gu, '.')).join('|') + ')(?!\\p{L})', 'gu');
  const near = (at, most = 60, least = 0) => { let best = null, far = most; for (const t of towns) if (t.people >= least && Math.abs(t.at[1] - at[1]) < most / 100) { const d = km(at, t.at); if (d < far) { far = d; best = t; } } return best; };
  const known = regionsNamed.filter(p => p.name !== 'Bekaa Valley').map(p => ({ ...p, kind: seas.has(p.name) ? 'sea' : broadAreas.has(p.name) ? 'province' : 'town', people: 5e5, code: seas.has(p.name) ? '' : p.name === 'Crimea' ? 'UA' : /^(Gaza|West Bank)$/.test(p.name) ? 'PS' : p.name === 'Greenland' ? 'GL' : /^(Sange|Luvungi)$/.test(p.name) ? 'CD' : near(p.at, 150)?.code || '' })).concat(moreSeas, [['Southern Lebanon', 33.27, 35.42, 'LB', '([Ss]outh(ern)?) Lebanon'], ['Eastern Lebanon', 33.95, 36.1, 'LB', '([Ee]ast(ern)?) Lebanon|Bekaa|Beqaa']].map(([name, lat, lon, code, words]) => ({ name, at: [lon, lat], code, re: new RegExp('(?<![\\w-])(' + words + ')(?!\\w)'), kind: 'province', people: 0 })));
  const states = new RegExp('(?<![\\w-])(' + provinces.filter(p => p[1] === 'US' && !/^(Georgia|Washington|New York)$/.test(p[0])).map(p => p[0]).join('|') + ')(?!\\w)');
  return world = { states, towns, shapes, names, areas, lands, known, near, capitals: new Set() };
}

// Capitals and seats of power stand for governments as often as for places.
const seats = new Set('moscow kyiv kiev washington beijing tehran jerusalem tel aviv|london|paris|berlin|rome|ankara|riyadh|doha|cairo|baghdad|damascus|beirut|islamabad|new delhi|delhi|tokyo|seoul|pyongyang|taipei|khartoum|kinshasa|kigali|brussels|warsaw|minsk|belgrade|caracas|havana|ottawa|canberra|kabul|sanaa|addis ababa|asmara|juba|amman|abu dhabi|vienna|geneva|helsinki|stockholm|oslo|copenhagen|budapest|vilnius|riga|tallinn|bucharest|athens|madrid|lisbon|the hague|new york|budapest|manila|hanoi|jakarta|kuala lumpur|bangkok|naypyidaw|dhaka|mogadishu|nairobi|abuja|bamako|niamey|ouagadougou|tripoli|algiers|tunis|rabat|baku|yerevan|tbilisi|chisinau|astana|tashkent'.replace(/^moscow kyiv kiev washington beijing tehran jerusalem tel aviv/, 'moscow|kyiv|kiev|washington|beijing|tehran|jerusalem|tel aviv').split('|'));
const never = new Set(('of the and for new north south east west central northern southern eastern western upper lower january february march april may june july august september october november december monday tuesday wednesday thursday friday saturday sunday ' +
  'christmas easter ramadan president minister general colonel army navy police government parliament congress senate council state states union nation nations republic kingdom military defense defence force forces guard front party people world international national regional federal ' +
  'reuters guardian post times telegraph independent monitor interfax reading nice mobile van man bo young born page most price split male orange bend buffalo mary george david victoria stanley jackson lincoln nelson tyler austin brandon madison montgomery douglas eugene helena regina ' +
  'he she it they we you his her their its this that these those there here what when where who why how but not one two three four five six seven eight nine ten first second third last also after before since while during both all many some any other another such only even just now then ' +
  'video photo image read more watch live update breaking opinion analysis exclusive latest news media telegram twitter facebook whatsapp truth social google ' +
  'muslim islam islamic christian jewish orthodox catholic church mosque hospital university school airport port base center centre district region province village town city river lake sea bay gulf island mount mountain valley ' +
  'trump biden putin zelensky zelenskyy netanyahu khamenei macron starmer merz rubio hegseth vance lavrov meloni erdogan sharaa aoun modi xi kim lee park chen wang maduro rutte guterres tusk ' +
  'patriot tomahawk himars abrams leopard shahed geran kinzhal iskander kalibr hamas hezbollah houthi taliban fatah wagner rsf saf idf nato mission liberty independence progress hope peace victory union alliance enterprise justice force shield storm ' +
  'santos costa santiago rosario salem bethel concord eureka progreso libertad esperanza carter clinton wilson johnson marshall martin allen graham kennedy powell scott gordon warren morgan blair cameron irving hudson wells sands hill ford bush grant sherman roosevelt').split(' '));
const months = '(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\\.?';
const sizeWords = 'city|town|village|villages|port|capital|settlement|municipality|locality|hamlet|community|camp|outskirts|suburbs?|district|neighbou?rhood|area|region|province|state|governorate|oblast|county|island|resort|crossing|airport|refinery|vicinity|direction|north|south|east|west|northeast|northwest|southeast|southwest|centre|center|coast';
const stops = 'said|says|say|told|that|and|or|to|by|with|from|as|for|against|between|who|which|statement|was|were|is|are|has|have|will|would|minister|president|officials?|talks|response|return|exchange|support|reference|addition|relation|line|case|office|governor|mayor|spokes\\w+';
// The words just before a place that show something happened there.
const placing = new RegExp(`(?:^|[\\s(“"‘'—–-])(?:(?:in|near|outside|around|inside|within|across|over|off|at|reached|visits?|visited|visiting|entered|entering|leaving|toward|towards|into|onto|approaching|throughout|along|above|beneath)\\s+|(?:on|upon|hits?|hitting|struck|strikes?|striking|targets?|targeted|targeting|attacks?|attacked|attacking|bombs?|bombed|bombing|shells?|shelled|shelling|pounds?|pounded|seizes?|seized|captures?|captured|capturing|takes?|took|retakes?|retook|besieged?|besieges|storms?|stormed|raids?|raided|liberated?|rocks?|batters?|kills? \\w+ in)\\s+)` +
  `(?:the\\s+)?(?:(?!(?:${stops})\\b)(?:\\p{Ll}[\\p{Ll}-]*|\\p{Lu}[\\p{L}-]*(?:['’]s|s['’]))[,]?\\s+){0,4}(?:(?:North|South|East|West|Northern|Southern|Eastern|Western|Central)\\s+)?(?:(?:${sizeWords})\\s+(?:of\\s+)?)?(?:the\\s+)?$`, 'u');
const placingAny = new RegExp(`\\b(?:${sizeWords})\\s+of\\s+$|\\b(?:town|village|city|port|settlement|suburb|camp)\\s+$|\\b(?:\\d+|\\w+)\\s?(?:km|kilomet(?:er|re)s?|miles)\\b[^.]{0,30}\\b(?:of|from)\\s+$`, 'iu');
const placingAbroad = /(?:^|\s)(?:nella? |nei pressi di |vicino a |presso |in |ad? |su |sul(?:la)? |à |au |en |dans (?:la |le )?|près de |vers |sur )(?:(?:città|villaggio|regione|ville|village|province|cité|territoire|région) (?:di |de |du |d['’])?)?$/iu;
const afterPlace = /^(?:['’]s)?,?\s+(?:region|oblast|province|governorate|district|state|area|county|city|town|village|(?:international )?airport|port|refinery|border|front|axis|sector|direction|coast|department|camp|suburb)\b/i;
const regionAfter = /^(?:['’]s)?\s+(?:region|oblast|province|governorate|state|county|department|krai|voivodeship|prefecture)\b/i;
const badAfter = /^(?:['’]s)?\s+(?:Post|Times|Independent|University|Agreements?|Accords?|Convention|Protocol|Institute|Declaration|Treaty|Memorandum|Process|Format|Club|United|News|Journal|Tribune|Herald|Review|Initiative|Conference|Brigade|Battalion|Division|Regiment|FC|Post-Dispatch|School)\b/;
const speaking = /^(?:['’]s\s+\w+)?\s+(?:says?|said|warns?|warned|accuses?|accused|claims?|claimed|condemns?|condemned|denies|denied|vows?|vowed|urges?|urged|insists?|rejects?|rejected|wants?|calls?|called|threatens?|threatened|announces?|announced|has|had|will|would|and)\b/;
const aside = /\b(?:based in|born in|office in|bureau in|studied in|correspondent in|reporting (?:from|by)|headquartered in|embassy in|ambassador (?:in|to)|analyst (?:in|at)|flight (?:to|from)|similar (?:to|attack)|last (?:year|month)|years? ago|in (?:19|20)\d\d)\b/i;
const event = /\b(?:struck|strikes?|hit|killed|kills|dead|died|wounded|injured|attack(?:s|ed)?|explosions?|exploded|blasts?|crash(?:ed)?|shot down|downed|shell(?:ed|ing)|bomb(?:ed|ing|s)?|raid(?:s|ed)?|clash(?:es|ed)|fighting|captured|seized|protest(?:s|ers|ed)?|arrested|detained|abducted|kidnapped|fire|earthquake|flood|landed|sank|sunk|intercepted|met|meeting|summit|talks|signed|held|deployed|ambush(?:ed)?|stormed|evacuat\w+|collapsed|drones?|missiles?)\b/i;
const word = /[\p{L}][\p{L}'’\u02BC-]*/gu;

const sentences = text => text.replace(/\b(Mr|Mrs|Dr|St|Gen|Col|Lt|Sgt|Gov|Sen|Rep|U\.S|U\.N|U\.K|Jan|Feb|Aug|Sept|Oct|Nov|Dec|No|al)\.\s/g, '$1\u2024 ').split(/(?<=[.!?…]["”’]?)\s+(?=["“‘]?\p{Lu})|\n+/u).map(s => s.replace(/\u2024/g, '.').trim()).filter(Boolean);

function countriesIn(w, text, abroad) {
  const out = [];
  for (const c of w.lands) { c.re.lastIndex = 0; const m = [...text.matchAll(c.re), ...(abroad ? text.matchAll(c.abroad) : [])].filter(x => !(c.name === 'Niger' && /^ State\b/.test(text.slice(x.index + x[0].length)))); if (m.length) out.push({ land: c, times: m.length, first: m[0].index, m }); }
  return out.sort((a, b) => a.first - b.first);
}
const coordinates = text => {
  const m = text.match(/(?<![\d.])(-?\d{1,2}\.\d{3,})\s*°?\s*([NS])?\s*[,;/ ]\s*(-?\d{1,3}\.\d{3,})\s*°?\s*([EW])?(?![\d.])/);
  if (!m) return null;
  const lat = +m[1] * (m[2] === 'S' ? -1 : 1), lon = +m[3] * (m[4] === 'W' ? -1 : 1);
  return Math.abs(lat) <= 85 && Math.abs(lon) <= 180 ? [lon, lat] : null;
};
// "KYIV, Ukraine (AP) —" says where the reporter is, which may not be where it happened.
const dateline = new RegExp(`^(?:${months} \\d{1,2},? \\d{4} ?)?\\(?((?:\\p{Lu}[\\p{L}'’.-]+[ /]?){1,4})(?:, ?[\\p{L}. ]{3,25})?\\)?(?:,? ${months} \\d{1,2}(?:,? \\d{4})?)?(?: ?\\([^)]{2,40}\\))? ?[—–-]{1,2} `, 'u');

const shown = (p, extra) => ({ name: p.name, at: p.at.map(n => +n.toFixed(4)), kind: p.kind, ...(p.code && { code: p.code }), ...(p.province && p.province !== p.name && { province: p.province }), ...extra });

// item: { title, summary, text, geo }. The answer: { name, at, kind, code, province }, plus sure: true when nothing more is to be gained from reading on.
function where({ title = '', summary = '', text = '', abroad = false, home = '' }) {
  const w = open(), whole = [title, summary, text].join('\n').slice(0, 9000);
  const exact = coordinates(summary) || coordinates(title) || coordinates(text.slice(0, 1500));
  if (exact) { const t = w.near(exact, 40, 500) || w.near(exact, 40); if (t) return shown({ ...t, at: exact, kind: 'exact' }, { sure: true }); }

  const inTitle = countriesIn(w, title, abroad), inTop = countriesIn(w, title + '\n' + summary + '\n' + text.slice(0, 700), abroad), inAll = countriesIn(w, whole, abroad);
  const standing = new Map(inAll.map(c => [c.land.code, 0.4 + Math.min(c.times, 5) * 0.08]));
  for (const c of inTop) standing.set(c.land.code, Math.max(standing.get(c.land.code) || 0, 0.8));
  for (const c of inTitle) standing.set(c.land.code, 1);
  // A local outlet need not say which country it means, and nobody says "Florida, United States".
  if (home) standing.set(home, 1);
  if (!standing.has('US') && w.states.test(title)) standing.set('US', 0.9);
  // Two wars where a story often names one side only.
  for (const [a, b] of [['RU', 'UA'], ['UA', 'RU'], ['IL', 'PS']]) if (standing.has(a) && !standing.has(b)) standing.set(b, Math.min(0.8, standing.get(a)));
  // "Strikes on Iran" and "in Sudan" say which of the countries in the headline it happened in.
  const target = inTitle.filter(c => c.m.some(m => placing.test(title.slice(0, m.index)) && !/^\w*(?:n|ese|sh|i)\b\s+\p{Ll}/u.test(m[0] === c.land.name ? '' : m[0] + title.slice(m.index + m[0].length))));
  // "Across Ukraine" is the whole country, whatever towns the story goes on to list.
  const wide = inTitle.find(c => c.m.some(m => /\b(?:across|throughout|all over|parts of) $/.test(title.slice(0, m.index))));
  if (wide) return shown(wide.land, { sure: true });
  const totals = new Map(), lower = new Set((whole.match(/(?<![\p{L}'’-])\p{Ll}{3,}/gu) || []));
  const note = (p, points, why) => { const had = totals.get(p) || { best: 0, sum: 0, times: 0 }; had.best = Math.max(had.best, points); had.sum += points; had.times++; totals.set(p, had); };
  const spelled = new Map();

  const read = (part, weight, start) => {
    const tokens = [...part.matchAll(word)].map(m => ({ s: m[0].replace(/['’]s$|['’]$/u, ''), i: m.index, raw: m[0] }));
    const happening = event.test(part) ? 1.25 : 1, off = aside.test(part) ? 0.45 : 1;
    const used = [];
    const give = (p, i, length) => {
      const before = part.slice(0, i), after = part.slice(i + length);
      if (badAfter.test(after)) return;
      const placed = placing.test(before) || placingAny.test(before) || afterPlace.test(after) || (abroad && placingAbroad.test(before)) || (i === 0 && /^:\s/.test(after));
      let points = weight * (placed ? 1 : 0.34) * happening * off;
      const seat = seats.has(plain(p.name));
      if (seat && !placed) points *= speaking.test(after) || i === 0 ? 0.15 : 0.5;
      if (seat && placed && weight < 5) points *= 0.7;
      if (p.kind === 'province') { points *= 0.8; }
      if (p.kind === 'sea') points *= / Sea$|Gulf|Ocean/.test(p.name) ? 0.7 : 0.9;
      points *= p.code ? (target.length ? (target.some(c => c.land.code === p.code) ? 1.3 : 0.5) : standing.get(p.code) ?? (seat || p.people > 7e5 ? 0.8 : 0.5)) : 0.9;
      note(p, points);
    };
    for (const p of within(part, w.known)) { const m = p.re.exec(part); if (m) { const whole = part.slice(0, m.index).match(/(?:North|South|East|West|Central) $/); if (whole && w.areas.has(plain(whole[0] + p.name))) continue; used.push([m.index, m.index + m[0].length]); const area = p.kind === 'town' && regionAfter.test(part.slice(m.index + m[0].length)) && w.areas.get(plain(p.name))?.find(a => a.code === p.code); give(area || p, m.index, m[0].length); } }
    for (let n = 0; n < tokens.length; n++) {
      const a = tokens[n];
      if (!/^\p{Lu}/u.test(a.s) && !/^(al|el|ad|as|ar|an)-\p{Lu}/u.test(a.s) && !(/^(al|el)$/.test(a.s) && /^\p{Lu}/u.test(tokens[n + 1]?.s || ''))) continue;
      if (used.some(([x, y]) => a.i >= x && a.i < y)) continue;
      for (let size = 4; size; size--) {
        const run = tokens.slice(n, n + size);
        if (run.length < size || !/^\p{Lu}|-\p{Lu}/u.test(run.at(-1).s)) continue;
        const from = a.i, end = run.at(-1).i + run.at(-1).s.length, said = part.slice(from, end);
        if (/[,.;:()\n"“”]/.test(said) || (run.slice(0, -1).some(r => /['’]s$/.test(r.raw)))) continue;
        const key = plain(said), before = part.slice(0, from), after = part.slice(end);
        if (size === 1 && (never.has(key) || key.length < 3)) break;
        if (w.lands.some(l => plain(l.name) === key || (size === 1 && said.match(l.re)?.[0] === said)) && !(regionAfter.test(after) && w.areas.has(key))) { n += size - 1; break; }
        const provs = (w.areas.get(key) || w.areas.get(key.replace(article, '')) || []).filter(p => standing.has(p.code) || regionAfter.test(after));
        let hits = (w.names.get(key) || w.names.get(key.replace(article, '')) || []);
        const partOf = /^\s+(?:town|city|village|district|settlement|suburb|port) of\b/.test(after), isRegion = provs.length && (regionAfter.test(after) || partOf || !hits.some(t => standing.has(t.code) && (t.people > 1e5 || !provs.some(p => p.code === t.code || standing.get(p.code) >= standing.get(t.code)))));
        if (isRegion) { give(provs.find(p => standing.has(p.code)) || provs[0], from, end - from); n += size - 1; break; }
        const placed = placing.test(before) || placingAny.test(before) || afterPlace.test(after) || (abroad && placingAbroad.test(before));
        if (!hits.length && placed && key.length > 5) hits = [...standing.keys()].map(c => w.shapes.get(bones(said) + c)).filter(Boolean);
        if (!hits.length) continue;
        const local = hits.filter(t => standing.has(t.code));
        // Outside the countries the story is about, only a big city is taken at its word.
        const great = hits.filter(t => (t.people > 7e5 || seats.has(plain(t.name))) && plain(t.name) === key).sort((x, y) => y.people - x.people)[0];
        const pool = great && !local.includes(great) && !local.some(t => t.people > great.people / 8 && t.people > 5e4) ? [great] : local.length ? local : hits.filter(t => t.people > 7e5);
        if (!pool.length) continue;
        const own = pool.filter(t => plain(t.name) === key && t.people > 3000), top = [...(own.length ? own : pool)].sort((x, y) => (standing.get(y.code) || 0) - (standing.get(x.code) || 0) >= 0.3 ? 1 : (standing.get(x.code) || 0) - (standing.get(y.code) || 0) >= 0.3 ? -1 : y.people - x.people);
        const beside = top.filter(t => t.province && plain(t.province) !== key && plain(whole).includes(plain(t.province)));
        const t = beside[0] || top[0];
        // Two towns of the same name in one country, and nothing to tell them apart.
        const twin = !beside.length && top.some(o => o !== t && o.code === t.code && o.province !== t.province && o.people > t.people / 4 && km(o.at, t.at) > 40);
        if (twin) continue;
        // A lone name, in a story that mentions no such country, is as likely a person: Charlotte, Paris.
        if (!standing.has(t.code) && !placed && !seats.has(key)) break;
        const neighbour = /\p{Lu}[\p{L}'’.-]*\s$/u.test(before) && !placed, follows = /^\s+\p{Lu}\p{Ll}+/u.test(after) && !afterPlace.test(after);
        if (size === 1 && lower.has(key)) break;
        if (size === 1 && (neighbour || (follows && !placed)) && t.people < 1.5e6) break;
        if (size === 1 && follows && t.people < 3e5 && !/^,/.test(after)) break;
        if (t.people < 2e4 && !placed) break;
        if (size === 1 && t.people < 5e4 && !placed && from === 0) break;
        if (key !== plain(t.name) && !spelled.has(t)) spelled.set(t, /\p{Ll}/u.test(said) ? said : said.toLowerCase().replace(/(^|[ -])\p{L}/gu, c => c.toUpperCase()));
        give(t, from, end - from);
        n += size - 1;
        break;
      }
    }
  };
  read(title, 10);
  let body = summary, line = null;
  const lead = (text.length > summary.length ? text : summary).trim();
  const d = lead.match(dateline), start = d ? lead.slice(d[0].length) : lead;
  if (d) { line = plain(d[1].split('/')[0]); const at = (w.names.get(line) || []).filter(t => standing.has(t.code)).sort((a, b) => b.people - a.people)[0]; if (at) note(at, seats.has(line) ? 1.2 : 3); }
  sentences(start).slice(0, 45).forEach((s, i) => read(s, i < 2 ? 6 : i < 5 ? 4.2 : i < 12 ? 2.6 : 1.8));

  const scored = [...totals].map(([p, s]) => ({ p, s, points: s.best + Math.min(s.sum - s.best, s.best) * 0.35 })).sort((a, b) => b.points - a.points);
  // A town inside the winning province, or close to the winning area, says more than the province does.
  let best = scored[0];
  if (best && best.p.kind === 'province') {
    const inner = scored.find(o => o.p.kind === 'town' && o.p.code === best.p.code && o.points > Math.max(2.2, best.points * 0.3) && !(seats.has(plain(o.p.name)) && o.points < 5) &&
      (plain(o.p.province || '').includes(plain(best.p.name)) || km(o.p.at, best.p.at) < (/^(Gaza|West Bank)$/.test(best.p.name) ? 60 : 130)));
    if (inner) best = inner;
  }
  const office = within(title, institutions)[0];
  if (best && best.points >= 3 && !(office && best.points < 4.5)) return shown(best.p, { ...(spelled.has(best.p) && { name: spelled.get(best.p) }), sure: best.p.kind === 'town' && best.points >= 9 });
  if (office && !target.length) return shown({ ...office, kind: 'office' });
  const land = target[0] || inTitle[0] || (best?.points >= 1.8 ? null : inTop[0]);
  if (land) return shown(land.land);
  if (best?.points >= 1.8) return shown(best.p, spelled.has(best.p) && { name: spelled.get(best.p) });
  const spoke = within(summary, institutions)[0];
  return spoke ? shown({ ...spoke, kind: 'office' }) : null;
}
module.exports = { where, open, close: () => { world = null; }, plain };
