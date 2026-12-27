// Colours, alliances and conflict keys. Edit here to change what the map shows.
// Colours read by eye from the Hearts of Iron IV reference map.
const preferred = Object.fromEntries(`Canada:3d3339 United_States_of_America:3f668c Mexico:4b5439 Brazil:2d5533 Argentina:7a80a3
Chile:5c5c70 Bolivia:786650 Paraguay:45649a Peru:74707e Colombia:85724f Venezuela:5d6c62 Uruguay:6e7458
France:56699a Spain:a58f60 Portugal:3f6b45 United_Kingdom:8f4f5a Ireland:47703f Norway:4a4038 Sweden:5a7fb0 Finland:8e8e9a
Germany:55524f Italy:5f7a44 Poland:8a4f62 Ukraine:7d4a55 Romania:9a8a58 Greece:5a80a8 Turkey:74765f
Russia:452d3a Kazakhstan:6b4632 Mongolia:47654a China:2d365c Japan:b9a29a North_Korea:a9766a South_Korea:8a8a70
India:6e3b33 Pakistan:8a5040 Afghanistan:4d7266 Iran:4c5746 Iraq:6d7390 Syria:8285a8 Saudi_Arabia:948a6c Yemen:8f5c58 Oman:9a6a6a
Algeria:8589ae Mali:6f78a6 Niger:9794b0 Chad:5f6f9e Mauritania:a09cb4 Morocco:b09a68 Tunisia:66709c Libya:6e7440
Egypt:9c5d5f Sudan:ac7272 Ethiopia:75709a Kenya:96606a Tanzania:80505e
Nigeria:9e6468 Cameroon:5874a0 Dem._Rep._Congo:3b5688 Zambia:8e5a66 
South_Africa:946070 Madagascar:6f80ac Australia:4e7046 Indonesia:72553a Thailand:8a8660
Vietnam:5c7ca0 Myanmar:7a3f48`.split(/\s+/).map(p => p.split(':')).map(([n, c]) => [n.replace(/_/g, ' '), '#' + c]));
// Colours chosen by Stefano. These always win over the neighbour rule.
const chosen = Object.fromEntries(`South_Korea:3a70c0 North_Korea:a8262a China:d8645c Taiwan:1f3a8a Russia:6b7a34 Ukraine:3f6fb5
Poland:dc85a0 Belarus:8d9a55 Estonia:4a90cc Lithuania:d8bc4a Bulgaria:4a8c48 Macedonia:7a5230 Albania:b23a34 Kosovo:a34a44
Serbia:22367a Czechia:2f6fc4 Slovenia:8ecbec Austria:ebe9e3 Norway:b49ad6 Netherlands:f2aa62 Belgium:e8c93c Spain:dcc23e Isle_of_Man:8f4f5a United_Kingdom:8f4f5a
Morocco:a93a34 Israel:3a68b8 Lebanon:cdb891 Saudi_Arabia:a8a184 Jordan:3f9a4c Egypt:dccb96 Iraq:bd9468 Indonesia:b5123e Vietnam:d8bc4a Finland:f4f4f8 Sudan:8c6040 United_Arab_Emirates:7b489c India:dc7c28 Pakistan:2f7a44
Kazakhstan:88c0e2 Iceland:0a2468 Angola:b8231f Botswana:2f76c8 Zimbabwe:002f08 Namibia:744420 Uganda:e3c12a S._Sudan:26004f Mozambique:2f8f96 Somalia:5ab8ea`.split(/\s+/).map(p => p.split(':')).map(([n, c]) => [n.replace(/_/g, ' '), '#' + c]));
// Lift every colour a little toward white so the map reads brighter.
const brighten = c => '#' + rgb(c).map(v => Math.round(v + (255 - v) * 0.12).toString(16).padStart(2, '0')).join('');
const spare = ['#3f668c', '#2d5533', '#948a6c', '#8f4f5a', '#8589ae', '#6e7440', '#b09a68', '#4d7266', '#6b4632', '#946070', '#55524f', '#a9766a'];
const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const alike = (a, b) => Math.hypot(...rgb(a).map((v, i) => v - rgb(b)[i])) < 32;

const zoneColours = { A: '#2f9e4f', H1: '#2f9e4f', B: '#97d3ea', C: '#5583d8', H2: '#5583d8',
  'Nature Reserve': '#7aaae0', 'Israeli Declared East Jerusalem': '#2c4f9e', "No Man's Land": '#77716a', Gaza: '#8a6f9e' };
const zoneNames = { A: 'Area A: Palestinian civil and security control', B: 'Area B: Palestinian civil, Israeli security control', C: 'Area C: Israeli civil and security control',
  H1: 'Hebron H1: Palestinian control', H2: 'Hebron H2: Israeli security control', 'Nature Reserve': 'Nature reserve: Israeli security control',
  'Israeli Declared East Jerusalem': 'East Jerusalem: annexed by Israel, not widely recognised', "No Man's Land": "No Man's Land" };

// Who holds what. Sudan and Libya are approximate, assigned by whole state or district (December 2026).
// Ground gained on the Ukraine front.
const gains = { Russia: '#ff2a2a', Ukraine: '#35f0ff' };
const sides = {
  'Abyei (claimed by Sudan and South Sudan, UN peacekeepers present)': '#5a4a9c', 'Bir Tawil (claimed by neither Egypt nor Sudan)': '#6b6f78',
  'Congo: held by M23 and the FRN': '#d1127f', 'Congo: M23/FRN advance since late November': '#ff7ac2', 'Congo: contested with M23/FRN': '#a8809a',
  'Sudan army (SAF)': '#8c6040', 'Rapid Support Forces (RSF)': '#b8509c', 'Sudan: contested': '#d8a860',
  'Tripoli government (GNU)': '#3f9a94', 'Haftar forces (LNA)': '#b0607c', 'Libya: mixed control': '#8f8f8f', 'Russian-occupied': '#8a8a2c',
  'Houthis': '#2e8b57', 'Yemeni government': '#d9534f', 'Yemen: contested': '#d8a860',
  'Former Kataib Hezbollah area (handed over December 2026, disputed by the group)': '#8b1e3f', 'Former Hezbollah area south of the Litani (army says cleared, disputed)': '#f2d22e',
  'Hezbollah presence': '#f2d22e', 'Kataib Hezbollah presence': '#8b1e3f', 'Kurdistan Region (autonomous)': '#e8742c',
  'Syrian Kurds (integrating with Damascus)': '#f0a35e', 'Druze armed groups': '#20b2aa', 'Sporadic Baloch insurgent attacks (no territory held)': '#9b59b6',
  'Former Nagorno-Karabakh (Azerbaijani control since 2023)': '#c77dff', 'UK Sovereign Base Area': '#e0204a',
  "Myanmar: Arakan Army": '#e0483e',
  "Myanmar: Kachin Independence Army": '#2fa84f',
  "Myanmar: Kokang forces (MNDAA)": '#2a6fdb',
  "Myanmar: Ta'ang forces (TNLA)": '#f08c1a',
  "Myanmar: Wa and Mongla forces": '#b04fd0',
  "Myanmar: Karenni forces, contested": '#e6d02e',
  "Myanmar: Karen forces (KNU), contested": '#12b5b0',
  "Myanmar: Chin forces, contested": '#8f6bff',
  "Myanmar: resistance forces (PDF), contested": '#e39a94',
  "Myanmar: Kachin, contested": '#9fd6a8',
  "Myanmar: military": '#66704e',
  "Kashmir: administered by India": '#ffb84d',
  "Kashmir: administered by Pakistan": '#35c07a',
  "Kashmir: administered by China": '#e2453c',
  'Israeli-held Gaza': '#2447e0', 'Israeli-held south Lebanon': '#2447e0', 'Israeli-held Syria': '#2447e0',
  'JNIM (al-Qaeda)': '#c1121f', 'al-Shabaab (al-Qaeda)': '#161616', 'Islamic State Sahel': '#161616', 'Islamic State Somalia': '#8d939e', 'Islamic State Mozambique': '#161616', 'ADF (Islamic State Central Africa)': '#161616',
  'Boko Haram and Islamic State West Africa': '#00a896', 'Abkhazia (breakaway, Russian-backed)': '#e9c46a', 'South Ossetia (breakaway, Russian-backed)': '#ff4f81'
};
function holder(country, region) {
  if (country === 'Sudan') return /Darfur/.test(region) ? 'Rapid Support Forces (RSF)'
    : /Kordu?fan|Blue Nile/.test(region) ? 'Sudan: contested' : 'Sudan army (SAF)';
  if (region === 'Mizdah') return 'Libya: mixed control';
  return /Ghadamis|Nuqat|Zawiyah|Jifarah|Tajura|Marqab|Misratah/.test(region) ? 'Tripoli government (GNU)' : 'Haftar forces (LNA)';
}
// Members shown paler, because their place in the alliance is in doubt.
const palerMembers = { csto: ['Armenia'], mnna: ['Taiwan'], israel: ['Ethiopia', 'Somaliland'], ecowas: ['Guinea-Bissau'], pax: ['Taiwan'], waico: ['Madagascar'],
  g20: ['South Africa'], brics: ['Saudi Arabia'], opec: ['Russia', 'Azerbaijan', 'Bahrain', 'Brunei', 'Kazakhstan', 'Malaysia', 'Mexico', 'Oman', 'Sudan', 'S. Sudan'], mercosur: ['Venezuela'], eaeu: ['Armenia'] };
const alliances = {
  eu: { label: 'European Union', colour: '#26379c', note: '27 member states.', members: ['Austria', 'Belgium', 'Bulgaria', 'Croatia', 'Cyprus', 'Czechia', 'Denmark', 'Estonia', 'Finland', 'France', 'Germany', 'Greece', 'Hungary', 'Ireland', 'Italy', 'Latvia', 'Lithuania', 'Luxembourg', 'Malta', 'Netherlands', 'Poland', 'Portugal', 'Romania', 'Slovakia', 'Slovenia', 'Spain', 'Sweden'] },
  mnna: { label: 'US major non-NATO ally', colour: '#14a89a', note: '21 designated allies. Taiwan (paler) is treated as one without formal designation.', members: ['Argentina', 'Australia', 'Bahrain', 'Brazil', 'Colombia', 'Egypt', 'Israel', 'Japan', 'Jordan', 'Kenya', 'Kuwait', 'Morocco', 'New Zealand', 'Pakistan', 'Peru', 'Philippines', 'Qatar', 'South Korea', 'Saudi Arabia', 'Thailand', 'Tunisia', 'Taiwan'] },
  nato: { label: 'NATO', colour: '#3f8cff', note: '32 members.', members: ['United States of America', 'Canada', 'Greenland', 'Iceland', 'United Kingdom', 'France', 'Belgium', 'Netherlands', 'Luxembourg', 'Norway', 'Denmark', 'Italy', 'Portugal', 'Greece', 'Turkey', 'Germany', 'Spain', 'Czechia', 'Hungary', 'Poland', 'Bulgaria', 'Estonia', 'Latvia', 'Lithuania', 'Romania', 'Slovakia', 'Slovenia', 'Albania', 'Croatia', 'Montenegro', 'Macedonia', 'Finland', 'Sweden'] },
  csto: { label: 'CSTO', colour: '#d63a30', note: 'Armenia has frozen its participation (shown paler).', members: ['Russia', 'Belarus', 'Kazakhstan', 'Kyrgyzstan', 'Tajikistan', 'Armenia'] },
  china: { label: 'China-aligned (informal)', colour: '#eba21c', note: 'Not a formal bloc. A judgement call; only North Korea has a mutual defence treaty with China.', members: ['China', 'North Korea', 'Russia', 'Pakistan', 'Iran', 'Belarus', 'Cambodia'] },
  // Economic and technology groups have a tab of their own.
  g7: { kind: 'economy', label: 'G7', colour: '#2f7de1', note: 'Seven large, wealthy democracies. The EU takes part too.', members: ['Canada', 'France', 'Germany', 'Italy', 'Japan', 'United Kingdom', 'United States of America'] },
  g20: { kind: 'economy', label: 'G20', colour: '#f2a03d', note: '19 countries, plus the EU and the African Union, which are not drawn. South Africa (paler) is still a member, but the US did not invite it to the December 2026 summit.', members: ['Argentina', 'Australia', 'Brazil', 'Canada', 'China', 'France', 'Germany', 'India', 'Indonesia', 'Italy', 'Japan', 'Mexico', 'Russia', 'Saudi Arabia', 'South Africa', 'South Korea', 'Turkey', 'United Kingdom', 'United States of America'] },
  brics: { kind: 'economy', label: 'BRICS', colour: '#d1495b', note: '11 members. Saudi Arabia (paler) is on the official list but has never confirmed that it joined.', members: ['Brazil', 'Russia', 'India', 'China', 'South Africa', 'Egypt', 'Ethiopia', 'Iran', 'Saudi Arabia', 'United Arab Emirates', 'Indonesia'] },
  opec: { kind: 'economy', label: 'OPEC+', colour: '#c78b4a', note: 'The 11 OPEC members and, in paler colour, the ten partners that coordinate with them, such as Russia. The UAE left in May 2026.', members: ['Algeria', 'Congo', 'Eq. Guinea', 'Gabon', 'Iran', 'Iraq', 'Kuwait', 'Libya', 'Nigeria', 'Saudi Arabia', 'Venezuela', 'Russia', 'Azerbaijan', 'Bahrain', 'Brunei', 'Kazakhstan', 'Malaysia', 'Mexico', 'Oman', 'Sudan', 'S. Sudan'] },
  apec: { kind: 'economy', label: 'APEC', colour: '#2bb3a3', note: '21 economies around the Pacific. Taiwan and Hong Kong take part as economies, not as countries.', members: ['Australia', 'Brunei', 'Canada', 'Chile', 'China', 'Hong Kong', 'Indonesia', 'Japan', 'South Korea', 'Malaysia', 'Mexico', 'New Zealand', 'Papua New Guinea', 'Peru', 'Philippines', 'Russia', 'Singapore', 'Taiwan', 'Thailand', 'United States of America', 'Vietnam'] },
  cptpp: { kind: 'economy', label: 'CPTPP', colour: '#8fd14f', note: '12 members in a Pacific trade deal the US walked away from in 2017. The UAE, Indonesia and the Philippines began the process of joining in November 2026.', members: ['Australia', 'Brunei', 'Canada', 'Chile', 'Japan', 'Malaysia', 'Mexico', 'New Zealand', 'Peru', 'Singapore', 'United Kingdom', 'Vietnam'] },
  rcep: { kind: 'economy', label: 'RCEP', colour: '#e05fa8', note: '15 members, including China, Japan and South Korea. Often called the world\'s largest trade bloc.', members: ['Brunei', 'Cambodia', 'Indonesia', 'Laos', 'Malaysia', 'Myanmar', 'Philippines', 'Singapore', 'Thailand', 'Vietnam', 'China', 'Japan', 'South Korea', 'Australia', 'New Zealand'] },
  asean: { kind: 'economy', label: 'ASEAN', colour: '#ffd23f', note: '11 Southeast Asian members. Timor-Leste joined in October 2025.', members: ['Brunei', 'Cambodia', 'Indonesia', 'Laos', 'Malaysia', 'Myanmar', 'Philippines', 'Singapore', 'Thailand', 'Vietnam', 'Timor-Leste'] },
  mercosur: { kind: 'economy', label: 'Mercosur', colour: '#57c4f0', note: 'Five full members. Venezuela (paler) has been suspended since 2016.', members: ['Argentina', 'Bolivia', 'Brazil', 'Paraguay', 'Uruguay', 'Venezuela'] },
  eaeu: { kind: 'economy', label: 'Eurasian Economic Union', colour: '#9b5de5', note: 'Russia-led. Armenia (paler) wants to join the EU, and the other four have asked it to vote on staying by December 2027.', members: ['Russia', 'Belarus', 'Kazakhstan', 'Kyrgyzstan', 'Armenia'] },
  pax: { kind: 'economy', label: 'Pax Silica', colour: '#b4c4de', note: 'US-led group on chips, AI and critical minerals, launched in December 2025. 25 countries have signed. The EU signed as a body, so its other members are not shown. Taiwan (paler) backs it without signing.', members: ['United States of America', 'Argentina', 'Australia', 'Chile', 'Costa Rica', 'El Salvador', 'Finland', 'Germany', 'Greece', 'India', 'Israel', 'Italy', 'Japan', 'Kazakhstan', 'Netherlands', 'Norway', 'Panama', 'Paraguay', 'Philippines', 'Qatar', 'South Korea', 'Singapore', 'Sweden', 'United Arab Emirates', 'United Kingdom', 'Taiwan'] },
  waico: { kind: 'economy', label: 'World AI Cooperation Organization', colour: '#8e1b2e', note: 'China-led AI body based in Shanghai, often called its answer to Pax Silica. China counts 38 members. 37 are confirmed, and Madagascar (paler) is reported to be the last.', members: ['China', 'Algeria', 'Belarus', 'Brazil', 'Cambodia', 'Cameroon', 'Congo', 'Cuba', 'Ethiopia', 'Indonesia', 'Kazakhstan', 'Kenya', 'Kyrgyzstan', 'Laos', 'Lesotho', 'Malaysia', 'Mozambique', 'Myanmar', 'Nicaragua', 'Oman', 'Pakistan', 'Russia', 'Senegal', 'Serbia', 'South Africa', 'Tajikistan', 'Uzbekistan', 'Venezuela', 'Zambia', 'Dominica', 'Brunei', 'Georgia', 'Iran', 'Sudan', 'Tanzania', 'Togo', 'Vietnam', 'Madagascar'] },
  mecca: { label: 'Mecca Defence Alliance', colour: '#0f7a3d', note: 'An attack on one is treated as an attack on all three. Signed in August 2026. Egypt has said it is considering joining.', members: ['Saudi Arabia', 'Turkey', 'Pakistan'] },
  gcc: { label: 'Gulf Cooperation Council', colour: '#8a6442', note: 'Six Gulf monarchies with a joint defence agreement. Saudi Arabia and the UAE have been at odds since late 2025.', members: ['Bahrain', 'Kuwait', 'Oman', 'Qatar', 'Saudi Arabia', 'United Arab Emirates'] },
  arab: { label: 'Arab League', colour: '#93c43c', note: '22 members. Political cooperation, with a 1950 defence treaty that is rarely used.', members: ['Algeria', 'Bahrain', 'Comoros', 'Djibouti', 'Egypt', 'Iraq', 'Jordan', 'Kuwait', 'Lebanon', 'Libya', 'Mauritania', 'Morocco', 'Oman', 'Palestine', 'Qatar', 'Saudi Arabia', 'Somalia', 'Sudan', 'Syria', 'Tunisia', 'United Arab Emirates', 'Yemen'] },
  israel: { label: 'Israel-aligned (informal)', colour: '#6fd6ff', note: 'No formal pact. Israel, Greece and Cyprus have a joint military plan, and India and the UAE are close defence partners. Israel proposed joining them up in 2026. Ethiopia and Somaliland (paler) have looser ties. In Syria, the Druze forces holding Suwayda have Israeli backing. The areas Israel holds in Gaza, southern Lebanon and Syria are included.', members: ['Israel', 'Greece', 'Cyprus', 'India', 'United Arab Emirates', 'Ethiopia', 'Somaliland'], groups: ['Druze armed groups', 'Israeli-held Gaza', 'Israeli-held south Lebanon', 'Israeli-held Syria'] },
  // groups: areas of control that belong to the bloc, shown instead of the whole country.
  iran: { label: 'Iran and its proxies (informal)', colour: '#c0268f', note: 'Not a formal bloc. Outside Iran, only the areas where the Houthis and Hezbollah are present are shown. Striped: areas Iraq says Kataib Hezbollah handed over in December 2026, which the group disputes.', members: ['Iran'], groups: ['Houthis', 'Hezbollah presence', 'Former Kataib Hezbollah area (handed over December 2026, disputed by the group)'] },
  aes: { label: 'Alliance of Sahel States', colour: '#ff7426', note: 'Three military-led states with a mutual defence pact. They left ECOWAS in January 2025 and work closely with Russia.', members: ['Mali', 'Burkina Faso', 'Niger'] },
  ecowas: { label: 'ECOWAS', colour: '#f0d32e', note: '12 West African members, with a history of joint military missions. Guinea-Bissau (paler) is suspended after its 2025 coup.', members: ['Benin', 'Cabo Verde', 'Côte d\'Ivoire', 'Gambia', 'Ghana', 'Guinea', 'Guinea-Bissau', 'Liberia', 'Nigeria', 'Senegal', 'Sierra Leone', 'Togo'] },
  eac: { label: 'East African Community', colour: '#8d63d8', note: 'Eight members. Mainly economic, though it sent troops to eastern Congo in 2022 and 2023.', members: ['Burundi', 'Dem. Rep. Congo', 'Kenya', 'Rwanda', 'Somalia', 'S. Sudan', 'Tanzania', 'Uganda'] },
  sadc: { label: 'SADC (Southern Africa)', colour: '#f28ba0', note: '16 members with a mutual defence pact. It sent troops to Mozambique and eastern Congo.', members: ['Angola', 'Botswana', 'Comoros', 'Dem. Rep. Congo', 'eSwatini', 'Lesotho', 'Madagascar', 'Malawi', 'Mauritius', 'Mozambique', 'Namibia', 'Seychelles', 'South Africa', 'Tanzania', 'Zambia', 'Zimbabwe'] }
};
// The key follows the view: it appears when the middle of the map is over a conflict.
const jihadists = [['#c1121f', 'JNIM (al-Qaeda)'], ['#161616', 'Islamic State affiliates'], ['#00a896', 'Boko Haram and IS West Africa']];
// Al-Shabaab is black, so in Somalia the Islamic State is grey instead.
const somalis = [['#161616', 'al-Shabaab (al-Qaeda)'], ['#8d939e', 'Islamic State Somalia']];
const jihadistNote = 'Where groups are active, not exact control. Mostly whole provinces; darker means stronger. December 2026.';
const heldNote = 'Rough outline drawn from named places and reported size, not an official line.';
const theatres = [
  { name: 'Kashmir', box: [72.5, 32.2, 81, 37.3], zoom: 4.5, keys: [['#ffb84d', "Administered by India"], ['#35c07a', "Administered by Pakistan"], ['#e2453c', "Administered by China"]], note: 'India claims all of it and Pakistan claims most of it. India and Pakistan are separated by the Line of Control, drawn in 1972. Boundaries: Natural Earth.' },
  { name: 'Myanmar civil war', box: [92, 9.5, 101.3, 28.6], zoom: 4, keys: [['#66704e', "Military government"], ['#e0483e', "Arakan Army"], ['#2fa84f', "Kachin Independence Army"], ['#9fd6a8', "Kachin, contested"], ['#f08c1a', "Ta'ang forces (TNLA)"], ['#2a6fdb', "Kokang forces (MNDAA)"], ['#b04fd0', "Wa and Mongla, in truce"], ['#8f6bff', "Chin forces, contested"], ['#e6d02e', "Karenni forces, contested"], ['#12b5b0', "Karen forces (KNU), contested"], ['#e39a94', "PDF resistance, contested"]], note: 'Rough outlines from named towns and whole states, not exact control. Smaller groups are not drawn. December 2026.' },
  { name: 'Gaza', box: [34.1, 31.15, 34.62, 31.65], zoom: 6.5, keys: [['#2447e0', 'Israeli-held'], ['#8a6f9e', 'Palestinian side of the line']], note: 'About two thirds is Israeli-held (reports say 65 to 70%). ' + heldNote + ' December 2026.' },
  { name: 'West Bank', box: [34.8, 31.3, 35.65, 32.6], zoom: 6.5, keys: [['#2f9e4f', 'Area A: Palestinian control'], ['#97d3ea', 'Area B: Palestinian civil, Israeli security'], ['#5583d8', 'Area C: Israeli control'], ['#7aaae0', 'Nature reserve, Israeli security'], ['#2c4f9e', 'East Jerusalem, annexed by Israel']], note: 'Oslo-era lines. Hebron is split the same way: H1 green, H2 as Area C. Data: D. M. Ichsan (MIT).' },
  { name: 'South Lebanon and southwest Syria', box: [34.9, 32.6, 36.4, 33.7], zoom: 6.5, keys: [['#2447e0', 'Israeli-held'], ['#f2d22e', 'Hezbollah presence'], ['#f2d22e', 'Former Hezbollah area, disputed', 'stripes'], ['#20b2aa', 'Druze armed groups']], note: 'Striped: declared cleared by the Lebanese army in January 2026, but Hezbollah fired from there again in March. Israel holds about 6% of Lebanon. Syria: the UN buffer zone and Mount Hermon; a few posts beyond it are not drawn. ' + heldNote + ' The Golan Heights, held since 1967, are coloured with Israel. December 2026.' },
  { name: 'Sahel', box: [-12, 9, 8, 22], zoom: 3.3, keys: jihadists, note: jihadistNote },
  { name: 'Nigeria and Lake Chad', box: [2, 6, 17, 16], zoom: 3.3, keys: jihadists, note: jihadistNote },
  { name: 'Somalia', box: [40, -2, 52, 12.5], zoom: 3.3, keys: somalis, note: jihadistNote },
  { name: 'Mozambique', box: [32, -19, 41, -10], zoom: 3.3, keys: jihadists, note: jihadistNote },
  { name: 'Eastern Congo', box: [27, -4.6, 31.5, 3.5], zoom: 3.3, keys: [['#d1127f', 'Held by M23 and the FRN'], ['#ff7ac2', 'Taken since late November'], ['#a8809a', 'Contested'], ['#161616', 'ADF (Islamic State) activity']], note: 'M23 became part of the FRN, led by former president Kabila, in October 2026. UN experts say Rwanda backs it. Rough outline from named towns, 23 December 2026. Sange, near Uvira, is disputed.' },
  { name: 'Georgia: breakaway regions', box: [39.5, 40.8, 46.5, 44], zoom: 4, keys: [['#e9c46a', 'Abkhazia'], ['#ff4f81', 'South Ossetia']], note: 'Outside Georgian control, Russian-backed. Most states treat both as part of Georgia.' },
  { name: 'Yemen', box: [42, 12, 54, 19], zoom: 4, keys: [['#2e8b57', 'Houthis'], ['#d9534f', 'Government'], ['#d8a860', 'Contested']], note: 'Approximate, by whole governorate.' },
  { name: 'Lebanon, Syria and Iraq', box: [35, 30, 47, 37.5], zoom: 5, keys: [['#f2d22e', 'Hezbollah presence'], ['#f2d22e', 'Former Hezbollah area, disputed', 'stripes'], ['#8b1e3f', 'Former Kataib Hezbollah area, disputed', 'stripes'], ['#e8742c', 'Kurdistan Region'], ['#f0a35e', 'Syrian Kurds, integrating'], ['#20b2aa', 'Druze armed groups']], note: 'Rough areas. Striped means the group is said to have left. The Lebanese army declared the land south of the Litani cleared in January 2026, but Hezbollah fired from there again in March. Iraq says Kataib Hezbollah left in December 2026, which the group disputes.' },
  { name: 'Nagorno-Karabakh', box: [45, 38.8, 48, 41], zoom: 5, keys: [['#c77dff', 'Former self-declared republic']], note: 'Under Azerbaijani control since 2023. Rough outline.' },
  { name: 'Balochistan', box: [57, 24, 70, 32], zoom: 4, keys: [['#9b59b6', 'Sporadic Baloch insurgent attacks', 'dots']], note: 'Dots mark provinces where scattered attacks happen, not ground held. Pakistan and Iran control these provinces.' },
  { name: 'Ukraine', box: [22, 44, 41, 52.8], zoom: 4, keys: [['#8a8a2c', 'Russian-occupied']], note: 'front' },
  { name: 'Abyei', box: [27.2, 8.9, 29.6, 10.7], zoom: 6.5, keys: [['#5a4a9c', 'Abyei, disputed', 'stripes'], ['#d8a860', 'Sudan: contested'], ['#b8509c', 'Rapid Support Forces']], note: 'Sudan and South Sudan both claim Abyei. Its final status was never settled, and a UN force patrols it.' },
  { name: 'Antarctica', box: [-180, -90, 180, -58], zoom: -3, keys: [], note: 'claims' },
  { name: 'Sudan', box: [21.5, 8.5, 38.7, 22.5], zoom: 4, keys: [['#8c6040', 'Army (SAF)'], ['#b8509c', 'Rapid Support Forces'], ['#d8a860', 'Contested']], note: 'Approximate, by whole state.' },
  { name: 'Libya', box: [9, 19.5, 25.5, 33.5], zoom: 4, keys: [['#3f9a94', 'Tripoli government (GNU)'], ['#b0607c', 'Haftar forces (LNA)'], ['#8f8f8f', 'Mixed']], note: 'Approximate, by whole district.' }
];
// Where a country's dot sits when the middle of its shape would be misleading.
const labelSpots = { 'United States of America': [-98, 39], France: [2, 47], Russia: [45, 57] };
