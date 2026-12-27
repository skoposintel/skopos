// Runs on the site's host every 15 minutes or so. Reads each outlet's own public feed and writes the newest headlines to one
// file: title, link, outlet, time and the place it happened, never the outlets' text. Google News is left out, because its feeds are for personal use.
// Usage: node collect.js where/to/write/news.json https://address-of-the-site/app/news.json
const fs = require('fs');
const sources = require('./sources');
const own = sources.feeds.filter(([name, url]) => !name.startsWith('Search:') && !url.includes('news.google.com')).map(([name, url, options]) => [name, url, { ...options, site: undefined }]);
sources.feeds.splice(0, sources.feeds.length, ...own);
const news = require('./news'), { rules, first, readAll, worthReading } = require('./reader');
const [, , file, before] = process.argv;

(async () => {
  const old = await fetch(before).then(r => r.ok ? r.json() : null).catch(() => null);
  // Stories placed on an earlier run are not looked up or read again.
  const placed = new Map(Object.values(old?.rules === rules && old.bySource || {}).flat().filter(i => 'spot' in i && !i.later).map(i => [i.url, i.spot])), jobs = [];
  const bySource = {}, failed = [], recent = i => !i.time || Date.parse(i.time) > Date.now() - (i.analysis ? 14 : 3) * 864e5;
  await Promise.all(news.list.map(async ({ name }, i) => {
    try {
      bySource[name] = (await news.load(i)).map(item => {
        const { title, url, time, source, analysis } = item, spot = placed.has(url) ? placed.get(url) : first(item), kept = { title, url, time, source, summary: '', ...(analysis && { analysis }), spot };
        if (!placed.has(url) && worthReading(item, spot)) jobs.push({ item, spot, kept });
        return kept;
      });
    } catch (e) {
      // A feed that is down for a moment keeps the headlines from last time.
      failed.push(name);
      bySource[name] = (old?.bySource?.[name] || []).filter(recent);
      console.log(`${name}: ${e.message}`);
    }
  }));
  // Three minutes of reading at most. What is left over waits for the next run.
  const left = new Map(jobs.map(j => [j.item.url, j.kept]));
  await readAll(jobs, (url, spot) => { if (left.has(url)) left.get(url).spot = spot; left.delete(url); }, Date.now() + 18e4);
  for (const kept of left.values()) kept.later = true;
  fs.writeFileSync(file, JSON.stringify({ rules, updated: new Date().toISOString(), list: news.list, bySource, failed }));
  console.log(`${jobs.length - left.size} stories read for their place, ${left.size} left for later`);
  console.log(`${Object.values(bySource).flat().length} headlines from ${news.list.length - failed.length} of ${news.list.length} outlets`);
  process.exit();
})();
