// The choice of what is next to the player.
import { useLine } from '~/lib/line';
import { PANES, showPane, usePane, type Pane } from '~/lib/pane';

export function Panes() {
  const now = usePane(), waiting = useLine().length > 0 || now === 'line'; // the list of what waits, once something does
  return (
    <div className="panes" role="group" aria-label="Show">
      {(Object.keys(PANES) as Pane[]).filter((p) => p !== 'line' || waiting).map((p) => <button key={p} aria-pressed={p === now} onClick={() => showPane(p)}>{PANES[p]}</button>)}
    </div>
  );
}
