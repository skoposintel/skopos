// The map data shortens some country names. These are the full names shown in the app.
const fullNames = {
  Vatican: 'Vatican City',
  'United States of America': 'United States', 'Dem. Rep. Congo': 'DR Congo', Congo: 'Republic of the Congo', 'Central African Rep.': 'Central African Republic',
  'S. Sudan': 'South Sudan', 'Bosnia and Herz.': 'Bosnia and Herzegovina', Macedonia: 'North Macedonia', 'W. Sahara': 'Western Sahara', 'Eq. Guinea': 'Equatorial Guinea',
  'Dominican Rep.': 'Dominican Republic', 'N. Cyprus': 'Northern Cyprus', eSwatini: 'Eswatini', 'Solomon Is.': 'Solomon Islands', 'Marshall Is.': 'Marshall Islands',
  'Falkland Is.': 'Falkland Islands', 'Faeroe Is.': 'Faroe Islands', 'Fr. Polynesia': 'French Polynesia', 'Cayman Is.': 'Cayman Islands', 'Cook Is.': 'Cook Islands',
  'St. Kitts and Nevis': 'Saint Kitts and Nevis', 'St. Vin. and Gren.': 'Saint Vincent and the Grenadines', 'Antigua and Barb.': 'Antigua and Barbuda',
  'Turks and Caicos Is.': 'Turks and Caicos Islands', 'U.S. Virgin Is.': 'US Virgin Islands', 'N. Mariana Is.': 'Northern Mariana Islands'
};
const fullName = name => fullNames[name] || name;

// Extra words that mean a country. Where the plain name would mislead, "only" replaces it.
const only = {
  Sudan: '(?<!South )Sudan(ese)?', Congo: 'Congo-Brazzaville|(?<!Democratic )Republic of (the )?Congo',
  'Dem. Rep. Congo': 'DR Congo|DRC|Congolese|M23|(?<!(?<!Democratic )Republic of (the )?)(?<!DR )Congo(?!-)',
  Guinea: '(?<!Equatorial |New )Guinea(?!-)', Ireland: '(?<!Northern )Ireland|Irish', Mexico: '(?<!New )Mexico|Mexican',
  Samoa: '(?<!American )Samoa', Jersey: '(?<!New )Jersey', Georgia: '(?<!South )Georgian?', India: 'India|Indian(?! Ocean)', Cyprus: '(?<!Northern )Cyprus|Cypriot'
};
const extraWords = Object.fromEntries(`United States of America=U\\.S\\.|US|(?<!(South|Latin|Central|North) )Americans?|Washington
Russia=Russians?|Moscow|Kremlin;Ukraine=Ukrainians?|Kyiv;China=Chinese|Beijing;Israel=Israelis?;Palestine=Palestinians?|Gaza|West Bank;Iran=Iranians?|Tehran
Syria=Syrians?;Lebanon=Lebanese|Beirut;Yemen=Yemenis?|Houthis?;United Kingdom=Britain|British|UK;North Korea=North Koreans?|Pyongyang;South Korea=South Koreans?|Seoul
Venezuela=Venezuelans?;Myanmar=Burma|Burmese;France=French;Germany=Germans?;Italy=Italians?;Spain=Spanish;Poland=Polish|Poles;Turkey=Türkiye|Turkiye|Turkish
Japan=Japanese;Taiwan=Taiwanese;Philippines=Philippine|Filipinos?;Vietnam=Vietnamese;Indonesia=Indonesians?;Malaysia=Malaysians?;Thailand=Thai;Cambodia=Cambodians?
Pakistan=Pakistanis?;Afghanistan=Afghans?|Taliban;Bangladesh=Bangladeshis?;Sri Lanka=Sri Lankans?;Nepal=Nepali|Nepalese;Iraq=Iraqis?;Saudi Arabia=Saudis?;Jordan=Jordanians?
Egypt=Egyptians?;Qatar=Qataris?;Kuwait=Kuwaitis?;United Arab Emirates=UAE|Emiratis?;Oman=Omanis?;Bahrain=Bahrainis?;Libya=Libyans?;Tunisia=Tunisians?;Algeria=Algerians?
Vatican=Holy See|Pope Leo|the Pope;Morocco=Moroccans?;Ethiopia=Ethiopians?;Eritrea=Eritreans?;Somalia=Somalis?;Kenya=Kenyans?;Uganda=Ugandans?;Rwanda=Rwandans?;Nigeria=Nigerians?;Mali=Malians?;Chad=Chadians?
Burkina Faso=Burkinabe|Burkinabé;Ghana=Ghanaians?;Senegal=Senegalese;Cameroon=Cameroonians?;South Africa=South Africans?;Zimbabwe=Zimbabweans?;Mozambique=Mozambicans?
Canada=Canadians?;Brazil=Brazilians?;Argentina=Argentin(e|ian)s?;Chile=Chileans?;Colombia=Colombians?;Peru=Peruvians?;Cuba=Cubans?;Haiti=Haitians?;Bolivia=Bolivians?
Greece=Greek;Romania=Romanians?;Bulgaria=Bulgarians?;Hungary=Hungarians?;Czechia=Czech( Republic)?;Slovakia=Slovak;Serbia=Serbians?|Serbs?;Croatia=Croatians?;Albania=Albanians?
Kosovo=Kosovar|Kosovan;Austria=Austrians?;Switzerland=Swiss;Netherlands=Dutch;Belgium=Belgians?;Denmark=Danish;Norway=Norwegians?;Sweden=Swedish;Finland=Finnish;Iceland=Icelandic
Portugal=Portuguese;Estonia=Estonians?;Latvia=Latvians?;Lithuania=Lithuanians?;Belarus=Belarusians?;Moldova=Moldovans?;Armenia=Armenians?;Azerbaijan=Azerbaijanis?|Azeri
Kazakhstan=Kazakh;Mongolia=Mongolians?;Australia=Australians?;New Zealand=New Zealanders?;Cabo Verde=Cape Verde;Côte d'Ivoire=Ivory Coast|Ivorian;eSwatini=Swaziland
Bosnia and Herz.=Bosnian?;Timor-Leste=East Timor;N. Cyprus=Turkish Republic of Northern Cyprus`.split(/[\n;]/).map(l => l.split(/=(.*)/s).slice(0, 2)));
const escapeWords = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const countryWords = name => only[name] || [...new Set([name, fullName(name)])].map(escapeWords).concat(extraWords[name] || []).join('|');
if (typeof module !== 'undefined') module.exports = { fullName, countryWords };
