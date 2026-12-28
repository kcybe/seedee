// The switches in the settings that only the desktop app has. They are about this computer, not about the account.
import { useEffect } from 'react';
import { desk, lookForTray, setKeep, setKeys } from '~/lib/desktop';
import { useLive } from '~/lib/live';
import { setLooks, update } from '~/lib/update';
import { Switch } from './settings';

const mac = () => /Mac/.test(navigator.platform), windows = () => /Win/.test(navigator.platform);
// the keys are those of app/src-tauri/src/desktop.rs
const combo = (key: string) => (mac() ? `⌃⌥⇧${key}` : `Ctrl+Alt+${windows() ? 'Win' : 'Shift'}+${key}`);

export function AppSwitches() {
  const { keep, keys, refused, tray } = useLive(desk);
  useEffect(() => { void lookForTray(); }, []);
  return (
    <>
      <Switch on={keep} change={setKeep} note={!tray ? 'There’s no tray here, so closing still quits.' : mac() ? 'It waits in the menu bar. Quit from there.' : 'It waits in the tray. Quit from there.'}>Keep playing when the window is closed</Switch>
      <Switch on={keys} change={setKeys} note={<span role="status">{refused || `${combo('P')} plays or pauses, ${combo('N')} skips, ${combo('B')} goes back`}</span>}>Shortcuts everywhere on this computer</Switch>
    </>
  );
}

export function LookForNew() {
  const { looks, way } = useLive(update);
  return way !== 'none' && <Switch on={looks} change={setLooks} note="Once a day, on GitHub">Look for new versions of Seedee</Switch>;
}
