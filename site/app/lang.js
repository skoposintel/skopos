// Languages. English text in the app doubles as the key, and words-*.js hold the translations.
// Spanish, Italian and French sit side by side in words-ui.js, words-map.js and words-bases.js. The others have a file each.
// Anything put on the page is translated as it appears, so the rest of the app can stay in English.
const languages = {
  en: ['English', 'gb-eng', 'en-US'], es: ['Español', 'es', 'es-ES'], fr: ['Français', 'fr', 'fr-FR'], it: ['Italiano', 'it', 'it-IT'],
  de: ['Deutsch', 'de', 'de-DE'], sv: ['Svenska', 'se', 'sv-SE'], fi: ['Suomi', 'fi', 'fi-FI'], pt: ['Português', 'br', 'pt-BR'], pl: ['Polski', 'pl', 'pl-PL'], uk: ['Українська', 'ua', 'uk-UA'],
  ru: ['Русский', 'ru', 'ru-RU'], el: ['Ελληνικά', 'gr', 'el-GR'], tr: ['Türkçe', 'tr', 'tr-TR'], he: ['עברית', 'il', 'he-IL'], ar: ['العربية', 'arab', 'ar-AE'], fa: ['فارسی', 'persian', 'fa-IR-u-ca-gregory-nu-latn'], ur: ['اردو', 'pk', 'ur-PK-u-nu-latn'],
  hi: ['हिन्दी', 'in', 'hi-IN'], zh: ['中文', 'cn', 'zh-CN'], ja: ['日本語', 'jp', 'ja-JP'], ko: ['한국어', 'kr', 'ko-KR'], vi: ['Tiếng Việt', 'vn', 'vi-VN'], id: ['Indonesia', 'id', 'id-ID'], tl: ['Tagalog', 'ph', 'fil-PH']
};
const lang = (() => { try { return languages[localStorage.language] ? localStorage.language : 'en'; } catch { return 'en'; } })(), locale = languages[lang][2];
const words = new Map(), patterns = [], memory = new Map();
const addWords = (text, only) => {
  const column = only ? +(only === lang) : ['en', 'es', 'it', 'fr'].indexOf(lang);
  if (column < 1) return;
  for (const line of text.split('\n')) {
    const parts = line.split('¦');
    if (parts.length !== (only ? 2 : 4)) continue;
    if (!/\{0\}/.test(parts[0])) words.set(parts[0], parts[column]);
    else patterns.push({ re: new RegExp('^' + parts[0].split(/\{\d\}/).map(s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('(.+?)') + '$', 's'), to: parts[column], fixed: parts[0].length });
  }
  patterns.sort((a, b) => b.fixed - a.fixed);
};
function t(text) {
  if (lang === 'en' || !text) return text;
  if (words.has(text)) return words.get(text);
  if (memory.has(text)) return memory.get(text);
  let out = text;
  const side = text.match(/^(Congo|Myanmar|Kashmir): (.+)$/s), low = text[0].toLowerCase() + text.slice(1);
  if (side) out = t(side[1]) + ': ' + t(side[2]);
  else if (low !== text && words.has(low)) out = words.get(low).replace(/^./u, c => c.toLocaleUpperCase(lang));
  else for (const { re, to } of patterns) {
    const found = text.match(re);
    if (found) { out = to.replace(/\{(\d)\}/g, (_, i) => t(found[+i + 1])).replace(/ ([рг])\.\./, ' $1.'); break; }  // Dates in Ukrainian and Russian end in a full stop.
  }
  if (memory.size > 5000) memory.clear();
  memory.set(text, out);
  return out;
}
// Text drawn on the map itself. The map can't join Hindi letters properly, so its labels stay in Latin letters there.
const mapText = text => lang === 'hi' ? text : t(text);
// "Ramstein Air Base, Germany": the base keeps its name and the country is translated.
const placeName = name => lang === 'en' ? name : words.has(name) ? words.get(name) : name.replace(/, ([^,]+)$/, (_, last) => ', ' + t(last));

// Country names come from the browser's own lists, cities and provinces from Natural Earth (which has none in Tagalog or Finnish).
async function loadNames() {
  if (lang === 'en') return;
  const add = (from, to) => { if (to && !words.has(from)) words.set(from, to); };
  const regions = new Intl.DisplayNames([lang], { type: 'region' });
  for (const [name, code] of Object.entries(await api.countryCodes())) try { add(fullName(name), regions.of(code)); add(name, regions.of(code)); } catch { /* no code */ }
  const column = ['es', 'it', 'fr', 'de', 'pt', 'uk', 'ru', 'ar', 'fa', 'zh', 'ja', 'sv', 'he', 'hi', 'tr', 'pl', 'ko', 'id', 'el', 'ur', 'vi'].indexOf(lang);
  for (const [name, list] of Object.entries(JSON.parse(new TextDecoder().decode(await api.mapFile('names'))))) add(name, list[column]);
  memory.clear();
  done = new WeakMap();
  translate(document.body);
}

// Headlines stay in the language they were published in.
const leaveAlone = 'article > a, .brief > a, #w-news a, #lang, #langs, #found, .pin, script, style';
let done = new WeakMap();
function translateNode(node) {
  const text = node.data, plain = text.trim();
  if (!plain || done.get(node) === text || node.parentElement?.closest(leaveAlone)) return;
  const out = t(plain);
  if (out !== plain) node.data = text.replace(plain, () => out);
  done.set(node, node.data);
}
function translateAttributes(e) {
  for (const name of ['placeholder', 'title', 'aria-label']) {
    const text = e.getAttribute(name), out = text && t(text);
    if (text && out !== text) e.setAttribute(name, out);
  }
}
function translate(root) {
  if (root.nodeType === 3) return translateNode(root);
  if (root.nodeType !== 1) return;
  translateAttributes(root);
  for (const e of root.querySelectorAll('[placeholder],[title],[aria-label]')) translateAttributes(e);
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) translateNode(walk.currentNode);
}
function startTranslating() {
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : lang;
  if (lang === 'en') return;
  translate(document.body);
  new MutationObserver(changes => {
    for (const c of changes) {
      if (c.type === 'childList') c.addedNodes.forEach(translate);
      else if (c.type === 'characterData') translateNode(c.target);
      else translateAttributes(c.target);
    }
  }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['placeholder', 'title', 'aria-label'] });
}
// Switching starts the window afresh in the new language, at the same place on the map.
function setLanguage(id) {
  if (id === lang) return;
  try {
    localStorage.language = id;
    if (typeof map !== 'undefined' && map) sessionStorage.view = JSON.stringify([map.getCenter().toArray(), map.getZoom()]);
    sessionStorage.switched = 1;
  } catch { /* storage is off */ }
  location.reload();
}
