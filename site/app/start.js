// Runs last, once every other part has loaded.
(async () => {
  const known = await api.sources();
  sourceList = known.list;
  labels = known.labels;
  sourceLinks = known.links;
  recall();
  showSources();
  showWatches();
  if (!tourSeen()) startTour();
  else if ($('greet').checked && !sessionStorage.switched) openWelcome();
  delete sessionStorage.switched;
  $('status').textContent = 'Optimizing...';
  await loadWorld();
  // Show the last saved headlines straight away, while new ones load.
  const saved = await api.savedNews();
  if (saved?.bySource) { bySource = saved.bySource; updated = saved.updated; items = live(); }
  loading = true; render(); loading = false;
  // The news still works if the map cannot start on this computer.
  await openMap().catch(e => { console.log('map: ' + e.message); map = null; $('hint').textContent = 'The map could not start on this computer. The news list still works.'; });
  refresh();
  startPrayers();
  if (map && showFront) updateFront();
  if (showFront) openTimeline();
  // The fast sources every 5 minutes, all of them every 15. Waking the computer or reopening the window catches up at once.
  let turn = 0, last = Date.now();
  const check = () => { last = Date.now(); refresh(++turn % 3 !== 0); };
  setInterval(check, 5 * 6e4);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - last > 5 * 6e4) check(); });
})();
