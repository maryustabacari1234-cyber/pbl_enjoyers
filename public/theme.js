// Light is the default. Loaded before the page paints, so a saved dark theme never flashes.
try {
  const saved = localStorage.getItem('theme');
  if (saved === 'dark') document.documentElement.dataset.theme = saved;
} catch { /* storage is blocked: stay light */ }
