// Opens a song on YouTube, for the page that plays it (proxy.js) and for the copy that is kept of it
// (services/downloads.ts).
export const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const ANSWER_MS = 15_000;

async function ask(url, range, gone) {
  const late = new AbortController(), timer = setTimeout(() => late.abort(), ANSWER_MS);
  // only the answer is timed; the audio itself may take as long as the song
  try { return await fetch(url, { headers: { 'user-agent': UA, ...(range && { range }) }, signal: gone ? AbortSignal.any([gone, late.signal]) : late.signal }); }
  finally { clearTimeout(timer); }
}

// `resolve(refused)` gives the address to play. It is asked once more, with the status that came
// back (0 for no answer), when the first address turns out to be dead. Gives the response, or null
// if `gone` says that nobody is waiting for it any more.
export async function openAudio(resolve, { range, gone } = {}) {
  let url = await resolve();
  for (let again = true; ; again = false) {
    const r = await ask(url, range, gone).catch(() => null);
    if (gone?.aborted) return null;
    if (r?.ok || r?.status === 416) return r;
    await r?.body?.cancel();
    if (!again || (r && ![403, 404, 410].includes(r.status))) throw Object.assign(new Error(r ? `Audio stream answered ${r.status}` : 'Could not reach the audio stream'), { status: 502 });
    url = await resolve(r?.status ?? 0);
  }
}
