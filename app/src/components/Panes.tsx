// The choice of what is next to the player, and how one makes way for another.
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { EASE, IN, OUT, PANES, calm, showPane, usePane, type Pane } from '~/lib/pane';

const ALL = Object.keys(PANES) as Pane[], WAY = 12; // pixels, from the side its tab is on

export function Panes() {
  const now = usePane(), tabs = useRef<HTMLDivElement>(null), last = useRef(now);
  // The pill belongs to its tab, so it fits whatever the words are set in. Only while it changes does it come from where the last one is seen, also halfway.
  useLayoutEffect(() => {
    const [from, to] = [last.current, now].map((p) => tabs.current!.children[ALL.indexOf(p)].lastElementChild!); last.current = now;
    if (from === to) return;
    const a = from.getBoundingClientRect(); for (const pill of [from, to]) pill.getAnimations().forEach((x) => x.cancel());
    const b = to.getBoundingClientRect();
    if (a.width && !calm()) to.animate({ transform: [`translateX(${a.left - b.left}px) scaleX(${a.width / b.width})`, 'none'] }, { duration: OUT + IN, easing: EASE });
  }, [now]);
  return (
    <div className="panes" role="group" aria-label="Show" ref={tabs}>
      {ALL.map((p) => <button key={p} aria-pressed={p === now} onClick={() => showPane(p)}>{PANES[p]}<i /></button>)}
    </div>
  );
}

interface Left { pane: Pane; el: HTMLElement; list: Element | null; top: number; seen: number; at: string }

/** What is under the tabs. A new pane is there from its first moment, to be pressed and scrolled, and only comes into sight softly. What goes is by then nothing but a picture:
    React is done with it, and its own elements are shown once more until they have faded. However quickly one goes through the tabs, only one pane is ever seen. */
export function Under({ pane, children }: { pane: Pane; children: ReactNode }) {
  const here = useRef<HTMLDivElement>(null), going = useRef<HTMLDivElement>(null), left = useRef<Left | null>(null), seen = useRef(pane), clear = useRef(0); // the last pane that was in sight, and when it is out of it
  useLayoutEffect(() => {
    const was = left.current, now = performance.now(); left.current = null;
    if (!was || was.pane === pane || calm()) return;
    if (was.seen) { // one that had not come into sight yet goes without a trace, and the one before it goes on fading
      going.current!.replaceChildren(was.el); if (was.list) was.list.scrollTop = was.top;
      was.el.animate({ opacity: [was.seen, 0], translate: [was.at, was.at] }, OUT).onfinish = () => was.el.remove();
      seen.current = was.pane; clear.current = now + OUT;
    }
    const side = Math.sign(ALL.indexOf(pane) - ALL.indexOf(seen.current));
    here.current!.firstElementChild!.animate({ opacity: [0, 1], translate: [`${side * WAY}px`, '0px'] }, { duration: IN, delay: Math.max(0, clear.current - now), easing: EASE, fill: 'backwards' });
  }, [pane]);
  return (
    <div className="under" ref={here}>
      <One key={pane} leave={(l) => { left.current = { ...l, pane }; }}>{children}</One>
      <div className="going" ref={going} inert aria-hidden="true" />
    </div>
  );
}

// Says how it looked just before it is taken away, which is the last time anybody can ask.
function One({ leave, children }: { leave(l: Omit<Left, 'pane'>): void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = box.current!;
    return () => { const list = el.querySelector('#tracks, .lines, .queued'), { opacity, translate } = getComputedStyle(el); leave({ el, list, top: list?.scrollTop ?? 0, seen: +opacity, at: translate }); };
  }, []);
  return <div className="pane" ref={box}>{children}</div>;
}
