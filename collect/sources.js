// Everything the app follows. Each news entry is:
//   name, feed address, options
// Options: general (keep only world-affairs stories), analysis (slower, deeper pieces, kept for two weeks),
// osint (open-source trackers, listed under their own heading), english (skip titles in other alphabets),
// foreign (written in Italian or French),
// site (if the feed fails, the same outlet is read through Google News instead), fast (checked every 5 minutes instead of 15).
// Bluesky gives every public account its own feed. Accounts that have gone quiet there are not worth adding.
const bluesky = handle => `https://bsky.app/profile/${handle}/rss`;
const google = (q, days = 3) => `https://news.google.com/rss/search?q=${q}+when:${days}d&hl=en-US&gl=US&ceid=US:en`;
module.exports = {
  feeds: [
    ['BBC World', 'https://feeds.bbci.co.uk/news/world/rss.xml', { site: 'bbc.com', fast: true }],
    ['Al Jazeera', 'https://www.aljazeera.com/xml/rss/all.xml', { general: true, site: 'aljazeera.com', fast: true }],
    ['CNN', google('site:cnn.com+world'), { general: true }],
    ['DW', 'https://rss.dw.com/xml/rss-en-all', { general: true, site: 'dw.com' }],
    ['UN News', 'https://news.un.org/feed/subscribe/en/news/topic/peace-and-security/feed/rss.xml', { site: 'news.un.org' }],
    ['RaiNews Esteri', 'https://www.rainews.it/rss/esteri', { foreign: true }],
    ['Kyiv Independent', 'https://kyivindependent.com/news-archive/rss/', { site: 'kyivindependent.com' }],
    ['Meduza', 'https://meduza.io/rss/en/all', { general: true, site: 'meduza.io' }],
    ['Iran International', 'https://www.iranintl.com/en/feed', { general: true, site: 'iranintl.com', fast: true }],
    ['Shin', 'https://sh1n.org/rss.xml', { fast: true, osint: true }],
    ['Shafaq News', 'https://shafaq.com/rss/en', { general: true, site: 'shafaq.com', fast: true }],
    ['Jerusalem Post', 'https://www.jpost.com/rss/rssfeedsmiddleeastnews.aspx', { general: true, site: 'jpost.com', fast: true }],
    ['The New Arab', 'https://www.newarab.com/rss', { general: true, site: 'newarab.com' }],
    ['Al-Monitor', 'https://www.al-monitor.com/rss', { general: true, site: 'al-monitor.com' }],
    ['AllAfrica', 'https://allafrica.com/tools/headlines/rdf/conflict/headlines.rdf', { site: 'allafrica.com' }],
    ['Radio Okapi', 'https://www.radiookapi.net/feed', { site: 'radiookapi.net', foreign: true, home: 'CD' }],
    ['The Irrawaddy', 'https://www.irrawaddy.com/feed', { site: 'irrawaddy.com' }],
    ['South China Morning Post', 'https://www.scmp.com/rss/91/feed', { site: 'scmp.com' }],
    ['Japan Times', 'https://www.japantimes.co.jp/feed/', { general: true, site: 'japantimes.co.jp' }],
    ['Yonhap', 'https://en.yna.co.kr/RSS/news.xml', { general: true, site: 'en.yna.co.kr' }],
    ['InSight Crime', 'https://insightcrime.org/feed/', { site: 'insightcrime.org' }],
    ['High North News', 'https://www.highnorthnews.com/en/rss.xml', { site: 'highnorthnews.com' }],
    ['Barents Observer', 'https://www.thebarentsobserver.com/rss', { site: 'thebarentsobserver.com' }],
    ['Breaking Defense', 'https://breakingdefense.com/feed/', { site: 'breakingdefense.com' }],
    ['USNI News', 'https://news.usni.org/feed', { site: 'news.usni.org' }],
    ['Long War Journal', 'https://www.longwarjournal.org/feed', { site: 'longwarjournal.org' }],
    ['Institute for the Study of War', 'https://understandingwar.org/feed/', { analysis: true, site: 'understandingwar.org' }],
    ['Critical Threats', 'https://www.criticalthreats.org/feed', { analysis: true, site: 'criticalthreats.org' }],
    ['Crisis Group', 'https://www.crisisgroup.org/rss', { analysis: true, site: 'crisisgroup.org' }],
    ['Bellingcat', 'https://www.bellingcat.com/feed/', { analysis: true, osint: true, site: 'bellingcat.com' }],
    ['NOEL Reports', bluesky('noelreports.com'), { fast: true, osint: true }],
    ['MAKS 26', bluesky('maks23.bsky.social'), { fast: true, general: true, osint: true }],
    ['GeoConfirmed', bluesky('geoconfirmed.org'), { osint: true }],
    ['Conflict Intelligence Team', 'https://notes.citeam.org/data/rss', { analysis: true, osint: true, english: true, site: 'notes.citeam.org' }],
    ['Sudan War Monitor', 'https://sudanwarmonitor.com/feed', { analysis: true, osint: true, english: true, site: 'sudanwarmonitor.com' }],
    ['Covert Shores', 'http://www.hisutton.com/feed.xml', { analysis: true, osint: true, site: 'hisutton.com' }],
    ['Frontelligence Insight', 'https://frontelligence.substack.com/feed', { analysis: true, osint: true, site: 'frontelligence.substack.com' }],
    ['The War Zone', 'https://www.twz.com/feed', { osint: true, site: 'twz.com' }],
    ['Naval News', 'https://www.navalnews.com/feed/', { osint: true, site: 'navalnews.com' }],
    // One day only for the fast searches: Google returns the 100 best matches, so a shorter window leaves more room for new ones.
    ['Search: Ukraine war strikes', google('(drone+OR+missile)+strike+Russia+Ukraine', 1), { fast: true }],
    ['Search: Iran strikes', google('Iran+(drone+OR+missile+OR+strike)', 1), { fast: true }],
    ['Search: Iraq and Syria strikes', google('(Iraq+OR+Syria)+(strike+OR+airstrike+OR+drone+OR+%22Kataib+Hezbollah%22)', 1), { fast: true }],
    ['Search: Israel, Gaza and Lebanon', google('(Israel+OR+Gaza+OR+Lebanon+OR+Hezbollah)+(strike+OR+airstrike+OR+attack)', 1), { fast: true }],
    ['Search: Yemen and the Red Sea', google('(Houthi+OR+Yemen+OR+%22Red+Sea%22)+(strike+OR+missile+OR+attack)', 1), { fast: true }],
    ['Search: Reuters and AP', google('(site:reuters.com+OR+site:apnews.com)+(strike+OR+attack+OR+military+OR+killed)', 1), { fast: true }],
    ['Search: defense agreements', google('%22defense+agreement%22+OR+%22security+pact%22'), {}],
    ['Search: Arctic shipping', google('Arctic+shipping+route'), {}],
    ['Search: Sahel, Congo and Sudan', google('Sahel+OR+M23+OR+RSF+Sudan'), {}],
    ['Search: Myanmar and Kashmir', google('Myanmar+junta+OR+Kashmir'), {}]
  ],
  // Their terms don't allow a program to collect their posts, so these are only links that open in the browser.
  links: [
    ['Shin on X', 'https://x.com/hey_itsmyturn'],
    ['Shin on Telegram', 'https://t.me/s/shin_persian'],
    ['Bellum Acta', 'https://t.me/s/BellumActaNews'],
    ['OSINTtechnical', 'https://t.me/s/Osinttechnical'],
    ['AMK Mapping', 'https://t.me/s/AMK_Mapping'],
    ['Clash Report', 'https://t.me/s/ClashReport'],
    ['TASS', 'https://tass.com']
  ],
  // Never shown, even when a Google News search returns them.
  blocked: /^(the )?times of israel|^france ?24|liveuamap|rybar/i,
  // Who is behind each outlet: a short label, and "state" where a government controls the message.
  // These describe ownership and position, not whether a given story is right.
  labels: {
    'BBC World': ['UK public broadcaster'], BBC: ['UK public broadcaster'], 'BBC News': ['UK public broadcaster'],
    'Al Jazeera': ['Funded by Qatar'], CNN: ['US commercial'], DW: ['German public broadcaster'], 'UN News': ['United Nations'],
    'RaiNews Esteri': ['Italian public broadcaster'], 'Kyiv Independent': ['Independent, Ukrainian'], 'The Kyiv Independent': ['Independent, Ukrainian'],
    'Kyiv Post': ['Ukrainian'], 'Ukrainska Pravda': ['Ukrainian'], Ukrinform: ['Ukrainian state agency', 'state'], UNITED24: ['Ukrainian government', 'state'], 'UNITED24 Media': ['Ukrainian government', 'state'],
    Meduza: ['Independent Russian, in exile'], 'The Moscow Times': ['Independent Russian, in exile'],
    TASS: ['Russian state media', 'state'], RT: ['Russian state media', 'state'], Sputnik: ['Russian state media', 'state'], 'Sputnik Globe': ['Russian state media', 'state'], 'RIA Novosti': ['Russian state media', 'state'], Interfax: ['Russian agency'],
    'Iran International': ['Iranian opposition'], 'Press TV': ['Iranian state media', 'state'], PressTV: ['Iranian state media', 'state'], IRNA: ['Iranian state media', 'state'], 'IRNA English': ['Iranian state media', 'state'],
    'Tehran Times': ['Iranian state-linked', 'state'], 'Tasnim News': ['Linked to the IRGC', 'state'], 'Tasnim News Agency': ['Linked to the IRGC', 'state'], 'Fars News Agency': ['Linked to the IRGC', 'state'], 'Mehr News Agency': ['Iranian state-linked', 'state'],
    Shin: ['Independent tracker, Iran focus'], 'Shin on X': ['Independent tracker, Iran focus'], 'Shin on Telegram': ['Independent tracker, Iran focus'], 'Shafaq News': ['Iraqi agency'], 'Jerusalem Post': ['Israeli commercial'], 'The Jerusalem Post': ['Israeli commercial'],
    'The New Arab': ['Qatari-owned'], 'Middle East Eye': ['London-based, ownership not disclosed'], Rudaw: ['Iraqi Kurdish, close to the KDP'], Haaretz: ['Israeli commercial'], Ynetnews: ['Israeli commercial'], 'The Cradle': ['Sympathetic to Iran and its allies'],
    'Al-Monitor': ['US commercial'], 'Al Arabiya': ['Saudi-owned'], 'Al Arabiya English': ['Saudi-owned'], 'Arab News': ['Saudi-owned'],
    AllAfrica: ['African news aggregator'], 'allAfrica.com': ['African news aggregator'], 'Radio Okapi': ['UN-backed, in French'], 'The Irrawaddy': ['Independent Burmese, in exile'],
    'South China Morning Post': ['Owned by Alibaba'], Xinhua: ['Chinese state media', 'state'], CGTN: ['Chinese state media', 'state'], 'Global Times': ['Chinese state media', 'state'], 'China Daily': ['Chinese state media', 'state'],
    'Japan Times': ['Japanese commercial'], 'The Japan Times': ['Japanese commercial'], Yonhap: ['South Korean state-funded'], 'Yonhap News Agency': ['South Korean state-funded'], KCNA: ['North Korean state media', 'state'],
    'Anadolu Ajansı': ['Turkish state agency', 'state'], 'Anadolu Agency': ['Turkish state agency', 'state'], 'TRT World': ['Turkish state broadcaster', 'state'], 'Daily Sabah': ['Turkish, pro-government'],
    'InSight Crime': ['Non-profit newsroom'], 'High North News': ['Norwegian university paper'], 'Barents Observer': ['Independent Norwegian'], 'The Barents Observer': ['Independent Norwegian'],
    'Breaking Defense': ['US defense trade press'], 'USNI News': ['US Naval Institute'], 'Long War Journal': ['US think tank (FDD), hawkish'], "FDD's Long War Journal": ['US think tank (FDD), hawkish'],
    'Institute for the Study of War': ['US think tank'], 'Critical Threats': ['US think tank (AEI)'], 'Crisis Group': ['Conflict-prevention NGO'], Bellingcat: ['Investigative non-profit'],
    Reuters: ['News agency'], 'AP News': ['News agency'], 'The Associated Press': ['News agency'], AFP: ['News agency'],
    'Radio Free Europe/Radio Liberty': ['Funded by the US'], 'Voice of America': ['Funded by the US'], 'Euronews.com': ['European commercial'], Euronews: ['European commercial'],
    GeoConfirmed: ['Open-source tracker'], 'Conflict Intelligence Team': ['Independent Russian, in exile'], 'Sudan War Monitor': ['Open-source tracker'],
    'Covert Shores': ['Open-source tracker'], 'Frontelligence Insight': ['Independent, Ukrainian'], 'The War Zone': ['US defense trade press'], 'Naval News': ['European commercial'],
    'MAKS 26': ['Pro-Ukraine channel'], 'Bellum Acta': ['Right-wing aggregator'], OSINTtechnical: ['Open-source tracker'], 'AMK Mapping': ['Front line mapper'],
    'Clash Report': ['Turkish-run aggregator'], 'NOEL Reports': ['Pro-Ukraine channel']
  }
};
