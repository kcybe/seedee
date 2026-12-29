import { RouterProvider } from '@tanstack/react-router';
import { StrictMode, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Welcome } from './components/Welcome';
import { attend } from './lib/desktop';
import { isApp } from './lib/server';
import { watchForUpdates } from './lib/update';
import { makeRouter } from './router';
import './styles.css';

function App() {
  const [ready, setReady] = useState(false), router = useMemo(() => (ready ? makeRouter() : null), [ready]);
  return router ? <RouterProvider router={router} /> : <Welcome onReady={() => setReady(true)} />;
}
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
if (isApp) { void attend(); void watchForUpdates(); }
// The web page opens without its server as well. A browser offers this only over https, and on the computer itself. It fetches all of the app anew for that, so it comes once the room is there.
if (import.meta.env.PROD && !isApp && 'serviceWorker' in navigator) {
  const offline = () => void navigator.serviceWorker.register('/sw.js').catch(() => {});
  setTimeout(offline, 4000); addEventListener('visibilitychange', offline, { once: true }); // or somebody leaves before that
}
