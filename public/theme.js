// Loaded before the page paints, so a saved theme never flashes.
try {
  const saved = localStorage.getItem('theme');
  if (saved === 'dark' || saved === 'light') document.documentElement.dataset.theme = saved;
} catch { /* storage is blocked: follow the device */ }
