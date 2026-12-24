import { ask, serverBack } from '../lib/server.ts';

// Scans of the real disc, back, tray and booklet. The server makes them the first time a record is
// asked for, which takes a while; `found(kind, address)` is called as each one turns up.
export const scansOf = ({ artist, title }) => `/api/art?${new URLSearchParams({ artist, title })}`;
export async function fetchScans(album, found, wanted = () => true) {
  const seen = new Set();
  for (let tries = 0; tries < 40; tries++) {
    const d = await ask(scansOf(album)).catch(() => null);
    for (const [kind, url] of Object.entries(d?.scans ?? {})) if (!seen.has(kind)) { seen.add(kind); found(kind, url); }
    if ((d && !d.making) || !wanted()) return;
    await new Promise((ok) => setTimeout(ok, 1500));
    if (!d) await serverBack();
  }
}
