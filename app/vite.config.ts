import { tanstackRouter } from '@tanstack/router-plugin/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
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

// The player is big and every page has it, but the page only hears of it from the app’s own code. So it is asked for together with that, and so is the type that is on it.
const ahead: Plugin = {
  name: 'seedee:ahead', apply: 'build',
  transformIndexHtml: { order: 'post', handler(_, { bundle = {} }) {
    const files = Object.values(bundle), engine = files.find((f) => f.type === 'chunk' && f.facadeModuleId?.endsWith('/cd/engine.js')), type = files.find((f) => /instrument-sans-latin-wght-normal.*\.woff2$/.test(f.fileName));
    if (engine?.type !== 'chunk' || !type) throw new Error('The player or its type has another name now');
    const parts = [engine.fileName, ...engine.imports].filter((f) => !files.some((c) => c.type === 'chunk' && c.isEntry && c.fileName === f));
    return [...parts.map((f) => ({ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: true, href: `/${f}` }, injectTo: 'head' as const })), { tag: 'link', attrs: { rel: 'preload', as: 'font', type: 'font/woff2', crossorigin: true, href: `/${type.fileName}` }, injectTo: 'head' }];
  } },
};

export default defineConfig({
  plugins: [tanstackRouter({ target: 'react' }), react(), ahead, serviceWorker()],
  resolve: { tsconfigPaths: true },
  clearScreen: false,
  server: { proxy: { '/api': api }, watch: { ignored: ['**/src-tauri/**'] }, fs: { allow: ['..'] } },
  preview: { proxy: { '/api': api } },
  // Comments that say whose a piece of code is stay in it: GSAP’s licence says its notice may not be taken out.
  build: { target: ['es2023', 'safari17', 'chrome120'], chunkSizeWarningLimit: 900, rolldownOptions: { output: { comments: { legal: true, annotation: false, jsdoc: false } } } },
});
