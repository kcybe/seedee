// The colours of the look this device wore last, put on before anything is drawn. src/lib/look.ts writes them down, and takes over from here.
try {
  const { first } = JSON.parse(localStorage.getItem('seedee.look')) ?? {};
  for (const k in first) document.documentElement.style.setProperty(k, first[k]);
  if (first) document.querySelector('meta[name=theme-color]').content = first['--room'];
} catch { /* as Seedee comes */ }
