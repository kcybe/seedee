// A Chromium for the checks and tests: $CHROME, or the newest one Playwright has installed.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';

const cache = path.join(os.homedir(), '.cache/ms-playwright');
const installed = () => (fs.existsSync(cache) ? fs.readdirSync(cache) : []).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => b.slice(9) - a.slice(9))
  .flatMap((d) => fs.readdirSync(path.join(cache, d)).map((s) => path.join(cache, d, s, 'chrome'))).find((f) => fs.existsSync(f));
export const launch = (args = []) => chromium.launch({ executablePath: process.env.CHROME ?? installed(), args: ['--enable-gpu', '--ignore-gpu-blocklist', ...args] });
