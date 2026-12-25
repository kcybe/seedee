// The server the app runs on this computer, looked after by the app itself (src-tauri/src/server.rs).
import { Channel, invoke } from '@tauri-apps/api/core';

export interface Here { ready: boolean; offered: boolean; before: boolean; folder: string } // `offered`: there is a server to download for this computer. `before`: an earlier version’s was here
export const lookHere = () => invoke<Here>('server_here');
export function installHere(progress: (part: number, done: number) => void) {
  const news = new Channel<{ done: number; total: number }>();
  news.onmessage = ({ done, total }) => progress(total ? done / total : 0, done);
  return invoke<void>('install_server', { news });
}
export const startHere = () => invoke<string>('start_server'); // gives its address
export const openFolder = () => invoke<void>('open_music');
