// Every page brings its styles, and what was loaded once stays for all the others. So a name that two parts of the app give a look of its own ends up with both. What styles.css has for everybody is not among them: the parts add to it on purpose.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const from = path.resolve(import.meta.dirname, '../src/components'), files = fs.readdirSync(from).filter((f) => f.endsWith('.css'));
const plain = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(["'])(?:\\.|(?!\1).)*\1/g, '""');
// The classes that are styled wherever they stand: `.card { … }`, and not `.shelf .card`, `.card.wide` or `.card:hover`. Between two braces there is one list of selectors, or what goes before it.
function alone(css) {
  const all = new Set();
  for (const [, head] of plain(css).matchAll(/([^{};]*)\{/g)) { if (head.trim().startsWith('@')) continue; for (const one of head.trim().replace(/(^|,)\s*:is\(([^()]*)\)(?=\s*(?:,|$))/g, '$1$2').replace(/\([^()]*(?:\([^()]*\)[^()]*)*\)/g, '()').split(',')) if (/^\.[\w-]+$/.test(one.trim())) all.add(one.trim()); }
  return all;
}

test('no two parts of the app style the same name wherever it stands', () => {
  assert.deepEqual([...alone('.a, .b .c { x: "{.no" } /* .d {} */ @media (x) { .e { y: z } } :is(.f, .g) { } :is(.h, .i) .j, .j :is(.l, .m) { } .k:hover { }')], ['.a', '.e', '.f', '.g']);
  const by = new Map(); for (const f of files) for (const c of alone(fs.readFileSync(path.join(from, f), 'utf8'))) by.set(c, [...by.get(c) ?? [], f]);
  assert.ok(by.size > 100, 'they were read');
  assert.deepEqual([...by].filter(([c, l]) => l.length > 1 && !c.startsWith('.deco')), [], 'give one of them a name or a parent of its own'); // what is called deco… is one thing, in three files
});
