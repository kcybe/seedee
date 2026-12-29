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
// Who is looking and what is on their shelf, asked for before the app itself has come. src/lib/server.ts takes it from here. The window of the app has yet to hear where its server is.
try {
  const { place, passes } = JSON.parse(localStorage.getItem('seedee.server')) ?? {}, app = '__TAURI_INTERNALS__' in window, address = app ? place : '', token = (app && !/^http/.test(place) ? null : passes?.[address])?.token;
  if (token) window.ahead = { address, token, at: performance.now(), answer: fetch(`${address}/api/home`, { credentials: 'omit', headers: { authorization: `Bearer ${token}` } }).catch(() => null) };
} catch { /* it is asked for later */ }
