import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';

// Puts the service worker (src/sw.js) into a build, with the names of all the files the app consists of.
export function serviceWorker(): Plugin {
  let root = '', pub = '';
  return {
    name: 'seedee:service-worker', apply: 'build', enforce: 'post',
    configResolved(c) { root = c.root; pub = c.publicDir; },
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const files = new Map<string, string | Uint8Array>(readdirSync(pub, { recursive: true, encoding: 'utf8' }).filter((f) => statSync(path.join(pub, f)).isFile()).map((f) => [`/${f.split(path.sep).join('/')}`, readFileSync(path.join(pub, f))]));
        for (const [name, f] of Object.entries(bundle)) files.set(name === 'index.html' ? '/' : `/${name}`, f.type === 'chunk' ? f.code : f.source);
        const source = readFileSync(path.join(root, 'src/sw.js'), 'utf8'), hash = createHash('sha256').update(source);
        for (const [name, content] of files) hash.update(name).update(content);
        this.emitFile({ type: 'asset', fileName: 'sw.js', source: `const VERSION = '${hash.digest('hex').slice(0, 12)}', FILES = ${JSON.stringify([...files.keys()])};\n${source}` });
      },
    },
  };
}
