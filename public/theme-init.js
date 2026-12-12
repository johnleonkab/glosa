// Applies the theme chosen in Settings before the first paint, so there is no flash of the wrong
// theme. A separate file because the Content Security Policy forbids inline scripts.
// Reads the same localStorage key as src/state/ui.ts.
try {
  var saved = JSON.parse(localStorage.getItem('glosa.ui') || '{}');
  var theme = saved && saved.state && saved.state.theme;
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
} catch (e) {
  // Storage blocked (private mode): follow the system theme.
}
