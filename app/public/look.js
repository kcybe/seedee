// The colours of the look this device wore last, put on before anything is drawn. src/lib/look.ts writes them down, and takes over from here.
try {
  const { first } = JSON.parse(localStorage.getItem('seedee.look')) ?? {};
  for (const k in first) document.documentElement.style.setProperty(k, first[k]);
  if (first) document.querySelector('meta[name=theme-color]').content = first['--room'];
} catch { /* as Seedee comes */ }
// And for whoever starts in their own room a picture of it, until the room is there. src/lib/still.ts takes it, and hangs it the same way.
try {
  const s = location.pathname === '/' && JSON.parse(localStorage.getItem('seedee.still'));
  if (s) new MutationObserver((_, watch) => {
    if (!document.body) return;
    watch.disconnect();
    const box = document.createElement('div'), image = new Image(), { x, y, w, h, round, W, H } = s.at;
    box.id = 'still'; box.dataset.key = s.key; box.style.background = s.page; image.alt = ''; image.src = s.src;
    Object.assign(image.style, { left: `${x}px`, top: `${y}px`, width: `calc(100% - ${W - w}px)`, height: `calc(100% - ${H - h}px)`, borderRadius: `${round}px` });
    box.append(image); document.body.prepend(box);
  }).observe(document.documentElement, { childList: true });
} catch { /* it comes by itself */ }
