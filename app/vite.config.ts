import { tanstackRouter } from '@tanstack/router-plugin/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { serviceWorker } from './sw.plugin.ts';

// While developing, the page and the server are two programs; this makes them look like one.
const server = process.env.SEEDEE_SERVER ?? 'http://127.0.0.1:5190';
// The server turns away pages from elsewhere, and behind a proxy it can't tell which this one is: the name it
// is asked by is its own. So the Origin is taken off when it names the very address that was asked, which
// makes the page the server's own. Any other goes through for the server to judge. A website that points its
// own name at this computer would match too, but Vite has turned that name away by then (allowedHosts).
const api = {
  target: server, changeOrigin: true,
  bypass({ headers }: { headers: { origin?: string; host?: string } }) {
    if (headers.origin === `http://${headers.host}` || headers.origin === `https://${headers.host}`) delete headers.origin;
  },
};

export default defineConfig({
  plugins: [tanstackRouter({ target: 'react' }), react(), serviceWorker()],
  resolve: { tsconfigPaths: true },
  clearScreen: false,
  server: { proxy: { '/api': api }, watch: { ignored: ['**/src-tauri/**'] }, fs: { allow: ['..'] } },
  preview: { proxy: { '/api': api } },
  // Comments that say whose a piece of code is stay in it: GSAP’s licence says its notice may not be taken out.
  build: { target: ['es2023', 'safari17', 'chrome120'], chunkSizeWarningLimit: 900, rolldownOptions: { output: { comments: { legal: true, annotation: false, jsdoc: false } } } },
});
