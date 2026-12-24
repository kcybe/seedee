// A folder for one test run, before anything opens a database in it.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.SEEDEE_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'seedee-test-'));
// Windows won't delete a database that is still open, as those of this process are to the end. There the folder stays in temp.
process.on('exit', () => { try { fs.rmSync(process.env.SEEDEE_HOME, { recursive: true, force: true }); } catch (e) { if (process.platform !== 'win32') throw e; } });
