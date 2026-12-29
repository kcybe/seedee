// What comes before the room: finding the server. The first time the app asks where the collection
// should live; after that it goes straight there, and only shows itself when the server can't be reached.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { installHere, lookHere, startHere, type Here } from '~/lib/here';
import { HERE, askAhead, chosen, connectTo, forgetServer, greet, isApp, met, opensAlone, setLink } from '~/lib/server';
import { useThere } from '~/lib/use';
import { Left, Wordmark } from './icons';

// `silent`: the address at which nothing answered
type Step = { is: 'wait'; text?: string } | { is: 'choose' } | { is: 'address' } | { is: 'install'; part: number; done: number; before?: boolean } | { is: 'down'; text: string; place: string; silent?: string };

const wordsOf = (e: unknown) => (typeof e === 'string' ? e : (e as Error).message) || 'Something went wrong. Try again.';

// "music.example.com", "192.168.1.5:5190" or a whole address. Encrypted first; plain where that is all there is.
async function find(typed: string) {
  const text = typed.trim().replace(/\/+$/, ''), tries = /^https?:\/\//i.test(text) ? [text] : [`https://${text}`, `http://${text}`, ...(/:\d+$/.test(text) ? [] : [`http://${text}:5190`])];
  const at = tries.filter((t) => URL.canParse(t)).map((t) => new URL(t).origin);
  const met = await Promise.all(at.map((a) => greet(a))), there = at.find((_, i) => met[i]);
  if (!there) for (const a of at) if (await opensAlone(a, 3000)) { setLink(false); return a; } // it is away, and there are discs on this device to go on with
  return there ?? null;
}
// Plain http is fine inside a home or a private network. Out on the internet others could read along.
const nearby = (address: string) => { const h = new URL(address).hostname; return !h.includes('.') || /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)|\.(local|lan|home|internal|ts\.net)$/.test(h) || h.startsWith('['); };

export function Welcome({ onReady }: { onReady(): void }) {
  const [step, setStep] = useState<Step>({ is: 'wait' }), [here, setHere] = useState<Here | null>(null), [early, setEarly] = useState(true), began = useRef(false);
  const go = (place: string, address: string) => { connectTo(place, address); onReady(); };

  async function open(place: string) {
    setStep({ is: 'wait', text: place === HERE ? 'Starting your server…' : 'Connecting…' });
    try {
      const address = place === HERE ? await startHere() : place, alone = opensAlone(place, 3000); askAhead(place, address);
      if (await met(address, async () => (await alone ? 3000 : 8000))) go(place, address);
      else if (await alone) { setLink(false); go(place, address); } // there are discs on this device to go on with
      else setStep({ is: 'down', place, silent: address, text: place && place !== HERE ? `Nothing answers at ${new URL(address).host}. Is that computer on, and are you on the same network?` : 'The server isn’t answering. Seedee goes on by itself once it does.' });
    } catch (e) { setStep({ is: 'down', place, text: wordsOf(e) }); }
  }
  async function install() {
    try {
      const { ready, before } = here ?? await lookHere();
      if (!ready) { setStep({ is: 'install', part: 0, done: 0, before }); await installHere((part, done) => setStep({ is: 'install', part, done, before })); }
      await open(HERE);
    } catch (e) { setStep({ is: 'down', place: HERE, text: wordsOf(e) }); }
  }

  // A server answers at once as a rule, so whoever has a picture of their room there (lib/still.ts) sees that for a second before anything is said about waiting.
  useEffect(() => { const t = setTimeout(() => setEarly(false), 1000); return () => clearTimeout(t); }, []);
  useEffect(() => {
    if (began.current) return; // React runs this twice while developing
    began.current = true;
    if (!isApp) return void open(''); // a page in a browser belongs to the server it came from
    lookHere().then(setHere, () => {});
    const place = chosen();
    if (place === null) setStep({ is: 'choose' }); else void (place === HERE ? install() : open(place));
  }, []);

  // It may only be slow, as a server that has just started can be, so the card goes on asking and goes on by itself. So can this device be with what is kept on it.
  useEffect(() => {
    if (step.is !== 'down' || step.silent === undefined) return;
    let over = false;
    void opensAlone(step.place).then((yes) => { if (yes && !over) { setLink(false); go(step.place, step.silent!); } });
    void (async () => {
      while (!over) {
        if (await greet(step.silent!) && !over) return go(step.place, step.silent!);
        await new Promise((ok) => setTimeout(ok, 2000));
      }
    })();
    return () => { over = true; };
  }, [step]);

  if (step.is === 'wait') return <Card quiet={!step.text} waits={early}><p className="late" role="status">{step.text}</p></Card>;
  if (step.is === 'install') return (
    <Card>
      <h1>{step.before ? 'A new Seedee' : 'Setting up'}</h1>
      <p>{step.before ? 'Its server is being unpacked. Your collection stays where it is.' : 'Getting the server for this computer. This happens once.'}</p>
      <progress max={1} value={step.part || undefined} aria-label="Download" />
      <p role="status">{step.done > 0 ? `${Math.round(step.done / 1e6)} MB${step.part ? ` of ${Math.round(step.done / step.part / 1e6)}` : ''}` : 'Starting…'}</p>
    </Card>
  );
  if (step.is === 'down') return (
    <Card>
      <h1>{step.place === HERE && step.silent === undefined ? 'The server didn’t start' : 'No answer'}</h1>
      <p role="alert">{step.text}</p>
      <div className="row">
        <button className="cta" onClick={() => void (step.place === HERE ? install() : open(step.place))}>Try again</button>
        {isApp && <button className="cta quiet" onClick={() => { forgetServer(); setStep({ is: 'choose' }); }}>Use another server</button>}
      </div>
    </Card>
  );
  if (step.is === 'address') return <Address back={() => setStep({ is: 'choose' })} found={(a) => go(a, a)} />;
  return (
    <Card>
      <h1>Where should your collection live?</h1>
      <p>Seedee keeps your discs on a server. It can be this computer.</p>
      <div className="ways">
        <button onClick={install} disabled={here !== null && !here.ready && !here.offered}>
          <strong>On this computer</strong>
          <span>{here && !here.ready && !here.offered ? 'There is no server for this kind of computer yet.' : 'Runs quietly while the app is open. Nothing to set up.'}</span>
        </button>
        <button onClick={() => setStep({ is: 'address' })}>
          <strong>On a server you have</strong>
          <span>Connect to a Seedee server at home or elsewhere, and use one collection on all your devices.</span>
        </button>
      </div>
    </Card>
  );
}

const Card = ({ quiet = false, waits = false, children }: { quiet?: boolean; waits?: boolean; children: ReactNode }) => { useThere('shown', !quiet && !waits); return <main className="welcome" data-quiet={quiet || undefined} data-waits={waits || undefined}><p className="mark"><Wordmark /></p><div>{children}</div></main>; };

function Address({ back, found }: { back(): void; found(address: string): void }) {
  const [busy, setBusy] = useState(false), [trouble, setTrouble] = useState(''), [plain, setPlain] = useState<string | null>(null);
  async function submit(f: FormData) {
    if (plain) return found(plain);
    setBusy(true); setTrouble('');
    const address = await find(String(f.get('address')));
    setBusy(false);
    if (!address) return setTrouble('There is no Seedee server at that address. Check it, and that the server is running.');
    if (address.startsWith('http:') && !nearby(address)) return setPlain(address);
    found(address);
  }
  return (
    <Card>
      <button className="text-btn" onClick={back}><Left />Back</button>
      <h1>Connect to your server</h1>
      <form onSubmit={(e) => { e.preventDefault(); void submit(new FormData(e.currentTarget)); }}>
        <label>Address<input name="address" placeholder="music.example.com" autoFocus required autoCapitalize="off" autoCorrect="off" spellCheck={false} maxLength={300} onChange={() => setPlain(null)} /></label>
        <p className="trouble" role="alert">{trouble || (plain && 'This server has no encryption (https), so others on the way could read your password.')}</p>
        <button className="cta" type="submit" aria-busy={busy || undefined}>{plain ? 'Connect anyway' : 'Connect'}</button>
      </form>
    </Card>
  );
}
