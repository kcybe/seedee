import { tanstackRouter } from '@tanstack/router-plugin/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { serviceWorker } from './sw.plugin.ts';

// While developing, the page and the server are two programs; this makes them look like one.
const server = process.env.SEEDEE_SERVER ?? 'http://127.0.0.1:5190';

export default defineConfig({
  plugins: [tanstackRouter({ target: 'react' }), react(), serviceWorker()],
  resolve: { tsconfigPaths: true },
  clearScreen: false,
  server: { proxy: { '/api': server }, watch: { ignored: ['**/src-tauri/**'] }, fs: { allow: ['..'] } },
  preview: { proxy: { '/api': server } },
  build: { target: ['es2023', 'safari17', 'chrome120'], chunkSizeWarningLimit: 900 },
});
