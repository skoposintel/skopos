// Approximate Arctic shipping routes. Longitudes past 180 keep each line continuous.
const arcticRoutes = [
  { name: 'Northern Sea Route', colour: '#ff4d6d', path: [[4, 52], [3, 61], [14, 70], [28, 72], [40, 70.5], [58, 70.4], [68, 73.5], [82, 75.5], [104, 77.9], [118, 76.5], [141, 73.2], [160, 71], [180, 70.5], [188, 67.5], [191, 65.7]] },
  { name: 'Northwest Passage', colour: '#3ddc97', path: [[-50, 57], [-57, 67], [-68, 73], [-80, 74.2], [-93, 74.2], [-96, 72], [-99, 69.3], [-107, 68.8], [-118, 69.6], [-128, 70.8], [-141, 70.6], [-157, 71.8], [-169, 65.7]] },
  { name: 'Transpolar Sea Route (mostly future)', colour: '#c77dff', path: [[4, 62], [0, 75], [5, 81], [30, 86], [100, 88], [165, 84], [188, 75], [191, 65.7]] }
];
