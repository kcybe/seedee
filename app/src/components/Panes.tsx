// The choice of what is next to the player.
import { PANES, showPane, usePane, type Pane } from '~/lib/pane';

export function Panes() {
  const now = usePane();
  return (
    <div className="panes" role="group" aria-label="Show">
      {(Object.keys(PANES) as Pane[]).map((p) => <button key={p} aria-pressed={p === now} onClick={() => showPane(p)}>{PANES[p]}</button>)}
    </div>
  );
}
