// Runs before anything is drawn, so the window never flashes the wrong look.
try { if (localStorage.theme === 'light') document.documentElement.dataset.theme = 'light'; } catch { /* storage is off */ }
// The window's minimize, maximize and close buttons sit on the top bar, so they follow the look too.
window.api?.look?.(document.documentElement.dataset.theme === 'light');
