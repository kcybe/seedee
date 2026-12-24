// A folder for one test run, before anything opens a database in it.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.SEEDEE_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'seedee-test-'));
process.on('exit', () => fs.rmSync(process.env.SEEDEE_HOME, { recursive: true, force: true }));
