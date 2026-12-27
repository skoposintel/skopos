// News sections, plus a rough reading of who struck whom. Keyword matching, so it can be wrong.
const sections = {
  strikes: /\b(drones?|UAVs?|missiles?|ballistic|air ?strikes?|(US|U\.S\.|American|Israeli|Russian|Ukrainian|Iranian|Saudi|Turkish) strikes?|(Israel|Iran|Russia|Ukraine|US|Turkey|Saudi Arabia|Pakistan) strikes|(vehicles?|cars?|convoys?|trucks?) (hit|struck|targeted)|strikes? (hits?|kills?|killed|on(?! \w+day)|targets?|targeted|destroy\w*)|explosions?|bomb(s|ed|ings?)|shell(ing|ed)|Shahed|Iskander|Kinzhal)\b/i,
  defense: /\b(defen[cs]e (pact|agreement|deal|treaty|cooperation)|security (pact|agreement|guarantees?|deal|treaty)|arms (deal|sale|package)|military (aid|pact|agreement|cooperation|exercises?|drills?)|joint (drills?|exercises?))\b/i,
  diplomacy: /\b(talks|summit|ceasefire|negotiat\w*|diplomat\w*|envoy|foreign minister|treaty|peace (plan|deal))\b/i,
  economy: /\b(sanctions?|tariffs?|trade|oil|gas|exports?|econom\w*|shipping)\b/i,
  arctic: /\b(Arctic|Northern Sea Route|Northwest Passage|icebreakers?|Svalbard|Greenland)\b/i
};
const sectionsOf = text => Object.keys(sections).filter(k => sections[k].test(text));

const weapons = '(drones?|UAVs?|missiles?|ballistic|air ?strikes?|strikes?|attacks?|barrage)';
const verbs = "('s (drones?|missiles?|strikes?|attacks?|forces)|drones|missiles|strikes|hits|attacks|struck|launche[sd]|fire[sd])";
// "Israel strikes Iran missiles" names Iran as the target, so skip a country that follows these words.
const asTarget = '(?<!\\b(strikes?|hits?|attacks?|targets?|bombs?|on|against|at|in|inside|into) )';
const side = (country, adjective, from) => ({ country, from,
  re: new RegExp(`\\b${adjective} ${weapons}\\b|${asTarget}\\b${country} ?${verbs}\\b`, 'i') });
const attackers = {
  ua: side('Ukraine', 'Ukrainian', [31, 49]),
  ru: side('Russia', 'Russian', [37.6, 55.7]),
  ir: side('Iran', 'Iranian', [52, 33]),
  il: side('Israel', '(?:Israeli|IDF)', [34.9, 31.6]),
  // American strikes come from many places, so there is no line for them.
  us: side('(?:US|U\\.S\\.|United States|CENTCOM)', '(?:US|U\\.S\\.|American)', null)
};
const strikeSides = ['ua', 'ru', 'ir', 'us', 'il', 'un'];
// A strike whose headline names no attacker, often because nobody has claimed it yet.
const unnamedStrike = /\b(air ?strikes?|(drone|missile|rocket|air|unclaimed|unidentified) (strikes?|attacks?|raids?)|(drones?|missiles?|rockets?) (hits?|strikes?|kills?|targets?|slams?)|strikes? (hits?|kills?|killed|targets?|targeted|on (vehicles?|cars?|convoys?|trucks?))|(vehicles?|cars?|convoys?|trucks?) (hit|struck|targeted))\b/i;
// The attacker named first in the text, if the story is about a strike.
function attackerOf(text) {
  if (!sections.strikes.test(text)) return null;
  const found = Object.entries(attackers).map(([id, a]) => ({ id, at: text.search(a.re) })).filter(f => f.at >= 0);
  return found.sort((a, b) => a.at - b.at)[0]?.id || null;
}
// What was reportedly used, for the map and the weapon filter.
const weaponsIn = text => [/\b(drones?|UAVs?|Shahed|Geran)\b/i.test(text) && 'drone',
  /\b(missiles?|ballistic|Iskander|Kinzhal|Kalibr|ATACMS|Storm Shadow|rockets?)\b/i.test(text) && 'missile'].filter(Boolean);

// Where each attacker's strikes can land. Anything else named (a foreign ministry, a country that
// condemned the attack) is a bystander, not a target.
const battlegrounds = {
  ua: { countries: ['Russia'], also: ['Crimea', 'Sevastopol', 'Kerch', 'Black Sea'] },
  ru: { countries: ['Ukraine'], also: [], never: ['Crimea', 'Sevastopol', 'Kerch'] },
  ir: { countries: ['Israel', 'Iraq', 'Syria', 'Jordan', 'Saudi Arabia', 'Kuwait', 'Qatar', 'Bahrain', 'United Arab Emirates', 'Oman', 'Pakistan', 'Azerbaijan', 'Turkey', 'Cyprus'],
    also: ['Strait of Hormuz', 'Red Sea'] },
  il: { countries: ['Lebanon', 'Syria', 'Iran', 'Iraq', 'Yemen', 'Palestine', 'Qatar'], also: ['Gaza', 'West Bank'] },
  us: { countries: ['Iraq', 'Syria', 'Iran', 'Yemen', 'Somalia', 'Nigeria', 'Venezuela', 'Afghanistan', 'Libya', 'Pakistan'], also: ['Strait of Hormuz', 'Red Sea'] },
  // Ukraine and Russia are left out: their war is so heavily reported that the attacker is nearly always named elsewhere.
  un: { countries: ['Iraq', 'Syria', 'Lebanon', 'Yemen', 'Sudan', 'Libya', 'Somalia', 'Ethiopia', 'Mali', 'Burkina Faso', 'Niger', 'Nigeria', 'Dem. Rep. Congo', 'Myanmar', 'Pakistan', 'Afghanistan', 'Saudi Arabia', 'United Arab Emirates', 'Kuwait', 'Iran'], also: [] }
};
if (typeof module !== 'undefined') module.exports = { sectionsOf, attackerOf, attackers, strikeSides, unnamedStrike, weaponsIn, battlegrounds };
