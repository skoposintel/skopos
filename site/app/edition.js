// The Ukraine front line comes from DeepStateMap. It stays off, with its 30-day changes and the timeline, until they give permission.
// To bring it back: set this to true, and take "!front-days.json" out of package.json.
const showFront = false;
if (typeof module !== 'undefined') module.exports = { showFront };
else document.documentElement.classList.toggle('no-front', !showFront);
