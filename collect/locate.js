// Works out where a headline should be pinned: institutions first, then cities and regions, then countries.
const spot = (name, lat, lon, words) => ({ name, at: [lon, lat], re: new RegExp('(?<!\\w)(' + words + ')(?!\\w)') });

const institutions = [
  spot('US State Department', 38.894, -77.048, 'State Department|State Dept\\.?|Secretary of State'),
  spot('Pentagon', 38.871, -77.056, 'Pentagon|US Defen[cs]e Department'),
  spot('White House', 38.898, -77.037, 'White House'),
  spot('US Congress', 38.890, -77.009, 'US Congress|US Senate|Capitol Hill'),
  spot('Kremlin', 55.752, 37.617, 'Kremlin'),
  spot('Russian Foreign Ministry', 55.746, 37.584, '(Russian|Russia\'s|Moscow\'s) [Ff]oreign [Mm]inistry'),
  spot('Chinese Foreign Ministry', 39.923, 116.436, '(Chinese|China\'s|Beijing\'s) [Ff]oreign [Mm]inistry'),
  spot('UK Foreign Office', 51.503, -0.128, 'Foreign Office|FCDO|Downing Street'),
  spot('French Foreign Ministry', 48.861, 2.316, 'Quai d\'Orsay|(French|France\'s) [Ff]oreign [Mm]inistry'),
  spot('German Foreign Office', 52.515, 13.399, '(German|Germany\'s) [Ff]oreign ([Mm]inistry|[Oo]ffice)'),
  spot('Italian Foreign Ministry', 41.938, 12.458, 'Farnesina|(Italian|Italy\'s) [Ff]oreign [Mm]inistry'),
  spot('Japanese Foreign Ministry', 35.673, 139.749, '(Japanese|Japan\'s) [Ff]oreign [Mm]inistry'),
  spot('South Korean Foreign Ministry', 37.574, 126.975, '(South Korean|South Korea\'s|Seoul\'s) [Ff]oreign [Mm]inistry'),
  spot('Israeli Foreign Ministry', 31.781, 35.203, '(Israeli|Israel\'s) [Ff]oreign [Mm]inistry'),
  spot('Iranian Foreign Ministry', 35.686, 51.417, '(Iranian|Iran\'s|Tehran\'s) [Ff]oreign [Mm]inistry'),
  spot('Ukrainian Foreign Ministry', 50.456, 30.519, '(Ukrainian|Ukraine\'s|Kyiv\'s) [Ff]oreign [Mm]inistry'),
  spot('Indian Foreign Ministry', 28.613, 77.209, '(Indian|India\'s) ([Ff]oreign|[Ee]xternal [Aa]ffairs) [Mm]inistry'),
  spot('Turkish Foreign Ministry', 39.909, 32.778, '(Turkish|Turkey\'s) [Ff]oreign [Mm]inistry'),
  spot('NATO Headquarters', 50.879, 4.426, 'NATO'),
  spot('European Union, Brussels', 50.843, 4.383, 'European Union|European Commission|EU'),
  spot('United Nations, New York', 40.749, -73.968, 'United Nations|UN Security Council|UN chief'),
  spot('IAEA, Vienna', 48.234, 16.417, 'IAEA'),
  spot('International Courts, The Hague', 52.087, 4.296, 'ICC|ICJ|International Criminal Court|International Court of Justice')
];

const regionsNamed = [
  spot('Gaza', 31.45, 34.40, 'Gaza|Gazan'), spot('West Bank', 31.95, 35.25, 'West Bank'), spot('Crimea', 45.2, 34.2, 'Crimea|Crimean'), spot('Kerch', 45.36, 36.47, 'Kerch'),
  spot('Donbas', 48.2, 38.0, 'Donbas|Donetsk|Luhansk'), spot('Darfur', 13.5, 24.0, 'Darfur'), spot('Kordofan', 12.5, 29.5, 'Kordofan'),
  spot('South China Sea', 13.0, 114.0, 'South China Sea'), spot('Taiwan Strait', 24.5, 119.5, 'Taiwan Strait'), spot('Red Sea', 19.0, 39.0, 'Red Sea'),
  spot('Strait of Hormuz', 26.6, 56.4, 'Hormuz'), spot('Black Sea', 43.5, 34.0, 'Black Sea'), spot('Baltic Sea', 57.5, 19.5, 'Baltic Sea'),
  spot('Kashmir', 34.1, 74.8, 'Kashmir'), spot('Greenland', 68.0, -45.0, 'Greenland'), spot('Kursk', 51.7, 36.2, 'Kursk'), spot('Åland', 60.2, 20.0, 'Åland|Aland Islands'),
  // Middle East places that are often in the news but too small for the city list.
  spot('Jurf al-Sakhar', 32.868, 44.215, 'Jurf (al|as|Al|As)[- ](Sakha?r|Nasr)'), spot('Dhi Qar', 31.05, 46.26, 'D?hi Qar|Nasiriyah'), spot('Anbar', 33.0, 42.0, 'Anbar'), spot('Diyala', 33.75, 45.0, 'Diyala'), spot('Babil', 32.47, 44.42, 'Babil'),
  spot('Salah al-Din', 34.6, 43.68, 'Sala(h|ha)? ?(al|ad|ed)[- ]?Din'), spot('Sinjar', 36.32, 41.88, 'Sinjar|Shingal'), spot('Al-Qaim', 34.37, 41.09, 'Al[- ]Qaim'), spot('Ain al-Asad', 33.786, 42.441, 'Ain al[- ]Asad'), spot('Sulaymaniyah', 35.56, 45.43, 'Sulaym?ani(yah?|a)'), spot('Maysan', 31.84, 47.14, 'Maysan'),
  spot('Deir ez-Zor', 35.33, 40.14, 'Deir (ez|al|Ez|Al)[- ]?Zou?r'), spot('Daraa', 32.62, 36.1, 'Dar(a|a’|a\')a'), spot('Quneitra', 33.12, 35.82, 'Quneitra'), spot('Suwayda', 32.71, 36.57, '(Al-)?Su?wa?[iy]da'), spot('Idlib', 35.93, 36.63, 'Idlib'),
  spot('Beirut southern suburbs', 33.85, 35.51, 'Dahiyeh|Dahieh'), spot('Tyre', 33.27, 35.2, 'Tyre'), spot('Nabatieh', 33.38, 35.48, 'Nabati(eh|yeh|yah)'), spot('Baalbek', 34.0, 36.21, 'Baalbek'), spot('Bekaa Valley', 33.8, 36.0, 'Be[kq]aa'),
  spot('Rafah', 31.29, 34.25, 'Rafah'), spot('Khan Younis', 31.35, 34.3, 'Khan (Younis|Yunis)'), spot('Jenin', 32.46, 35.3, 'Jenin'), spot('Tulkarm', 32.31, 35.03, 'Tulkare?m'),
  spot('Khuzestan', 31.4, 49.0, 'Khuzestan'), spot('Qeshm', 26.8, 55.9, 'Qeshm'), spot('Kharg Island', 29.24, 50.32, 'Kharg'), spot('Larak', 26.86, 56.36, 'Larak'), spot('Jask', 25.65, 57.77, 'Jask'), spot('Omidiyeh', 30.76, 49.7, 'Omidiyeh'), spot('Behbahan', 30.6, 50.24, 'Behbahan'), spot('Natanz', 33.72, 51.73, 'Natanz'), spot('Fordow', 34.885, 50.995, 'Fordo(w)?'),
  spot('Hodeidah', 14.8, 42.95, '(Al[- ])?Hu?o?dei?dah?|Hodeida'), spot('Saada', 16.94, 43.76, 'Sa(a|’|\')?ada'), spot('Marib', 15.46, 45.33, 'Ma(’|\')?rib'),
  spot('Uvira', -3.395, 29.14, 'Uvira'),
  spot('Sange', -3.08, 29.11, 'Sange'),
  spot('Luvungi', -2.86, 29.03, 'Luvungi'),
  spot('Walikale', -1.42, 28.07, 'Walikale'),
  spot('Masisi', -1.4, 28.81, 'Masisi'),
  spot('Minembwe', -3.6, 28.75, 'Minembwe'),
  spot('Rubaya', -1.55, 28.87, 'Rubaya'),
  spot('Erbil', 36.19, 44.01, 'Erbil|Irbil'),
  spot('Odesa', 46.48, 30.73, 'Odesa|Odessa'),
  spot('Kherson', 46.64, 32.62, 'Kherson'),
  spot('Zaporizhzhia', 47.84, 35.14, 'Zaporizhzhia|Zaporizhzhya'),
  spot('Haifa', 32.79, 34.99, 'Haifa'),
  spot('Engels', 51.48, 46.11, 'Engels'),
  spot('Tuapse', 44.1, 39.08, 'Tuapse')
];

// Areas rather than single places, so the map stays further out when it goes to them.
const broadAreas = new Set(['Gaza', 'West Bank', 'Crimea', 'Donbas', 'Darfur', 'Kordofan', 'Kashmir', 'Greenland', 'Åland', 'Bekaa Valley', 'Dhi Qar', 'Anbar', 'Diyala', 'Babil', 'Salah al-Din', 'Maysan', 'Khuzestan']);

// City names that are also ordinary words, first names or surnames, plus duplicates of places listed above.
const notCities = new Set(('Of Male Nice Mobile Reading Van Man Bo Young Police Born Page Most Price Split March Santa Victoria George David Jordan Georgia ' +
  'Mary Orange Bend Eugene Douglas Buffalo Mao Nelson Stanley Newman Jackson Lincoln Palmer Tyler Brandon Austin Casper Jasper Cody Darwin Derby Concord Eureka Gander ' +
  'Grafton Helena Regina Holman Hue Hun Linden Madison Montgomery Natal Nord Oral Pierre Rocha Tara Tete Wick Campos Colon Coro Bam Bata Bose Butte Medford Dauphin Dali Dese ' +
  'Santos Franca Galle Augusta Bethel Mansa Nain Rawson Rosario Salem Zima Wau Bowen Houma Inta Kem Sucre Trenton Mackay Napier Roxas Valdez Watsa Kota Raba Naga Marka Nome ' +
  'Independence Progress Liberal Enterprise Odessa Alert Resolute Providence Cork Charlotte Florence Savannah Chico Salto Gladstone Galena Esperance Sur Bor Manta ' +
  'Balsas Breves Hastings Cartwright Wainwright Gamba Boma Ghat Obo Springbok Roma Canton Smithers Pisco Billings Balboa Sangar Tanga Surat Devonport Frankfort').split(' '));
function cityPlaces(features) {
  const seen = new Set();
  return features.slice().sort((a, b) => a.properties.rank - b.properties.rank)
    .filter(f => !notCities.has(f.properties.name) && !seen.has(f.properties.name) && seen.add(f.properties.name))
    .map(f => ({ ...spot(f.properties.name, f.geometry.coordinates[1], f.geometry.coordinates[0], f.properties.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), plain: f.properties.name }));
}

// Checking for the plain name first is far quicker than running thousands of patterns on every headline.
const within = (text, list) => list.filter(p => (!p.plain || text.includes(p.plain)) && p.re.test(text));
function locate(item, specific, countries) {
  for (const text of [item.title || '', item.summary || '']) {
    let found = within(text, specific);
    if (!found.length) found = within(text, countries);
    if (found.length) return found.slice(0, 4);
  }
  return [];
}
if (typeof module !== 'undefined') module.exports = { broadAreas, institutions, regionsNamed, cityPlaces, within, locate };
