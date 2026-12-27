// Loads one source at a time, so a slow site never holds up the others.
const Parser = require('rss-parser');
const { feeds, links, labels, blocked } = require('./sources');
const parser = new Parser({ timeout: 12000, headers: { 'User-Agent': 'Mozilla/5.0 Skopos' } });

const worldAffairs = /\b(war|military|troops|strikes?|missiles?|drones?|ceasefire|sanctions?|minister|ministry|president|government|diplomat|talks|treaty|nuclear|defen[cs]e|army|navy|attack(?:s|ed|ing)?|struck|shelling|explosions?|border|election|protest|NATO|UN)\b/i;

// Google News writes "Headline - Publisher" and repeats it as the summary. Searches credit the publisher.
function tidy(item, feedName) {
  if (!item.url?.includes('news.google.com')) return { ...item, source: feedName };
  const [, title, publisher] = item.title.match(/^(.*) - ([^-]+(?:-[^\s-]+)*)$/) || [null, item.title, feedName];
  return { ...item, title, source: feedName.startsWith('Search:') ? publisher.trim() : feedName, summary: '', text: '' };
}
// Bluesky posts have no title, so their first words become one. Links, tags, coordinates and requests for donations are not news.
function postTitle(text) {
  text = text.replace(/https?:\/\/\S+/g, '').replace(/^GeoConfirmed\s+[A-Z]{2,4}\.\s*/, '').replace(/\p{Extended_Pictographic}|\p{Emoji_Modifier}|\b\d:\d\d(?:\s?-\s?\d:\d\d)?\b(?=\s*(?:-|$))|\p{Regional_Indicator}|\uFE0F|\u200D/gu, '')
    .replace(/(^|\s)#\p{L}[\p{L}\d]*/gu, ' ').split(/\s(?:-\s*)?-?\d{1,3}\.\d{4,}\s*,|GeoLocated by|\bSources?:/)[0].replace(/\s+/g, ' ').replace(/^[\s,.:;|-]+|[\s,:;|-]+$/g, '');
  if (text.length < 30 || /^(geo)?location\b|patreon|buymeacoffee|paypal|sitrep .*ready|^good (morning|night)/i.test(text)) return '';
  if (text.length <= 170) return text;
  const whole = text.slice(0, 170).match(/^.{50,}[.!?](?=\s\p{Lu})/u);
  return whole ? whole[0] : text.slice(0, 170).replace(/\s+\S*$/, '') + '…';
}
async function read(name, url, { general, analysis, english, foreign, home }) {
  const feed = await parser.parseURL(url), posts = url.startsWith('https://bsky.app/');
  if (posts) for (const i of feed.items) i.title = postTitle(i.contentSnippet || i.content || '');
  const cutoff = Date.now() - (analysis ? 14 : 3) * 864e5;
  return feed.items.filter(i => i.title && i.link)
    .map(i => tidy({ title: i.title.trim(), url: i.link, time: i.isoDate || '', summary: (i.contentSnippet || '').slice(0, 300), text: (i['content:encodedSnippet'] || i.contentSnippet || '').slice(0, 7000), ...(foreign && { foreign }), ...(home && { home }) }, name))
    .filter(i => !blocked.test(i.source) && (!i.time || Date.parse(i.time) > cutoff) && (!english || !/[\u0400-\u04FF\u0600-\u06FF]/.test(i.title)) && (!general || worldAffairs.test(i.title + ' ' + i.summary)))
    // Google lists the best matches first, not the newest, so sort before cutting.
    .sort((a, b) => b.time.localeCompare(a.time)).slice(0, posts ? 25 : 60).map(i => analysis ? { ...i, analysis: true } : i);
}
// If an outlet's own feed is broken, read the same outlet through Google News.
async function rss([name, url, options]) {
  try { return await read(name, url, options); } catch (e) {
    if (!options.site) throw e;
    return read(name, `https://news.google.com/rss/search?q=site:${options.site}+when:${options.analysis ? 14 : 3}d&hl=en-US&gl=US&ceid=US:en`, options);
  }
}
const all = [...feeds.map(f => ({ name: f[0], kind: f[2].osint ? 'osint' : f[2].analysis ? 'analysis' : f[0].startsWith('Search:') ? 'search' : 'news', fast: !!f[2].fast, slow: !!f[2].analysis, get: () => rss(f) }))];
// "text" is what the feed itself carries of the story. It is only used to work out where it happened, and never kept.
module.exports = { postTitle, list: all.map(({ name, kind, fast, slow }) => ({ name, kind, fast, slow })), labels, links, load: async i => all[i].get(), tidy };
