// The keys of the player on every page, and the card that lists them, like the leaflet that lies in the box with a player.
import { useRouter } from '@tanstack/react-router';
import { useEffect, useRef } from 'react';
import { covered } from '~/lib/home';
import { keyboard, keyOf, letters, setLetters, watchKeys, wishOf, type Wish } from '~/lib/keys';
import { LEAFLET } from '~/lib/leaflet';
import { useLive } from '~/lib/live';
import { cd, tell } from '~/lib/player';
import { say } from '~/lib/use';
import { openSearch } from './Sheet';
import { Switch } from './settings';
import { Shut } from './Shut';
import './keys.css';

const ID = 'keys', box = () => document.getElementById(ID) as HTMLDialogElement | null;
export const openKeys = () => { const b = box(); if (!b || b.open) return; b.showModal(); b.scrollTop = 0; b.querySelector<HTMLElement>('.shut')!.focus({ preventScroll: true }); };
/** Whether the card is of use here. */
export const hasKeys = keyboard;

// The heart goes through its button, wherever there is one: that says what goes wrong, and beats.
function love() {
  const heart = document.querySelector<HTMLElement>('.mini-player .love, .dock .love, #t-heart'); if (!heart) return;
  const was = heart.getAttribute('aria-pressed') === 'true';
  heart.click(); tell((e) => e.says(was ? 'Heart taken away' : 'Loved')); // as what the other keys did, or that would come late and be heard instead
}

export function Keys() {
  const dialog = useRef<HTMLDialogElement>(null), close = () => dialog.current?.close(), router = useRouter(), { on } = useLive(letters);
  useEffect(() => watchKeys(), []);
  useEffect(() => {
    const does: Record<Wish, () => void> = {
      card: openKeys, search: () => openSearch(router), love,
      play: () => tell((e) => e.space()), mute: () => tell((e) => e.mute()), shuffle: () => tell((e) => e.press('shuffle')), repeat: () => tell((e) => e.press('repeat')),
      back: () => tell((e) => e.jump(-10)), ahead: () => tell((e) => e.jump(10)), louder: () => tell((e) => e.nudge(1)), softer: () => tell((e) => e.nudge(-1)),
    };
    const press = (e: KeyboardEvent) => { const wish = wishOf(e); if (!wish) return; e.preventDefault(); if (!e.repeat || e.key.startsWith('Arrow')) does[wish](); };
    addEventListener('keydown', press); return () => removeEventListener('keydown', press);
  }, [router]);
  // What a key changed is told where the player is, in the bar below a page, and in a room. On a page that has none of them it is told like anything else there.
  useEffect(() => { let was = cd.now.said; return cd.follow(() => { const { said } = cd.now; if (said === was) return; was = said; if (said && covered() && !document.querySelector('.dock, .playing, .mini-player')) say(said); }); }, []);

  return (
    <dialog className="leaflet" id={ID} aria-labelledby="keys-title" ref={dialog} onClick={(e) => { if (e.target === dialog.current) close(); }} onKeyDown={(e) => { if (keyOf(e) === '?') { e.preventDefault(); close(); } }}>
      <div>
        <header><h2 id="keys-title">Keys</h2><Shut shut={close} /></header>
        <div className="leaves">
          {LEAFLET.map(({ where, note, facts }) => (
            <section key={where}>
              <h3>{where}</h3>
              <dl>{facts.map(({ keys, does }) => <div key={does}><dt>{keys.map((k) => <Combination key={k} of={k} />)}</dt><dd>{does}</dd></div>)}</dl>
              {note && <p>{note}</p>}
            </section>
          ))}
        </div>
        {!on && <p className="off">Keys of one letter or sign are switched off, under <em>This device</em> in the settings.</p>}
      </div>
    </dialog>
  );
}

const mine = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl', NAMES: Record<string, string> = { '←': 'Left', '→': 'Right', '↑': 'Up', '↓': 'Down', '/': 'Slash', '?': 'Question mark', ',': 'Comma', '.': 'Full stop' };
const Combination = ({ of }: { of: string }) => <span className="combination">{of === 'A – Z' ? <kbd>{of}</kbd> : of.replace('Ctrl/⌘', mine).split(' ').map((k) => <kbd key={k}>{NAMES[k] ? <><span aria-hidden="true">{k}</span><span className="sr">{NAMES[k]}</span></> : k}</kbd>)}</span>;

/** In the settings. */
export function LettersSwitch() {
  const { on } = useLive(letters);
  return <Switch on={on} change={async (on) => setLetters(on)} note="M, L, S, R, / and ?, and letters on the shelf and in the collection. Those with Ctrl or ⌘ always work">Keys of one letter</Switch>;
}
