#!/usr/bin/env node
// Captures the README / docs screenshots into docs/images/.
//
//   make screenshots            (builds, then runs this script)
//   node scripts/screenshots.mjs [--base http://host:port/] [--only name,name]
//
// Without --base the script starts bin/raccoonrally on a free port with a
// throw-away data directory and stops it afterwards. Needs Playwright with
// Chromium (npm i -g playwright && npx playwright install chromium); set
// PLAYWRIGHT_MODULE to the path of playwright's index.mjs if it is not
// resolvable from here.

import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:net';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'docs', 'images');
mkdirSync(out, { recursive: true });

const args = process.argv.slice(2);
const arg = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const only = arg('--only') ? arg('--only').split(',') : null;

async function loadPlaywright() {
  const tries = [process.env.PLAYWRIGHT_MODULE, 'playwright'].filter(Boolean);
  try { const { execSync } = await import('node:child_process'); tries.push(join(execSync('npm root -g').toString().trim(), 'playwright', 'index.mjs')); } catch (e) { /* no npm */ }
  for (const m of tries) { try { return await import(m); } catch (e) { /* next */ } }
  throw new Error('Playwright not found: npm i -g playwright, or set PLAYWRIGHT_MODULE');
}

const freePort = () => new Promise((res) => { const s = createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });

async function startServer() {
  const port = await freePort();
  const data = mkdtempSync(join(tmpdir(), 'rr-shots-'));
  const proc = spawn(join(root, 'bin', 'raccoonrally'), ['-listen', '127.0.0.1', '-port', String(port), '-data-dir', data, '-sandbox=false', '-unlock-all', '-demo-idle', '0'], { stdio: 'ignore' });
  const base = `http://127.0.0.1:${port}/`;
  for (let i = 0; i < 50; i++) {
    try { const r = await fetch(base + 'healthz'); if (r.ok) break; } catch (e) { /* not yet */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  // a few demo entries for the Top 10 shot
  const names = [['Mags', 48210, 'hard', 'mags', 40], ['Trashpanda', 39120, 'normal', 'trixie', 33], ['Bruno B.', 30550, 'insane', 'bruno', 21], ['Pip', 22040, 'easy', 'pip', 26], ['Nori', 18700, 'super-hard', 'nori', 15], ['Z-Dog', 9900, 'normal', 'ziggy', 11]];
  for (const [name, score, difficulty, raccoon, level] of names) {
    await fetch(base + 'api/scores', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: base.slice(0, -1) }, body: JSON.stringify({ name, score, level, difficulty, raccoon, xp: score / 10 | 0 }) }).catch(() => {});
  }
  return { base, stop: () => { proc.kill('SIGTERM'); rmSync(data, { recursive: true, force: true }); } };
}

const SHOTS = [
  // name, url query, wait ms, viewport, action
  ['title', '?lang=en', 2500],
  ['characters', '?lang=en', 1500, null, async (p) => { await p.keyboard.press('Space'); await p.waitForTimeout(400); await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(1600); }],
  ['level-map', '?lang=en', 1500, null, async (p) => { await p.evaluate(() => [...document.querySelectorAll('.btn')].find((b) => b.textContent === 'Level Map').click()); await p.waitForTimeout(500); await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(500); }],
  ['loot-backyard', '?level=3&dev&go&autoplay&raccoon=trixie', 9000],
  ['stuck-house', '?level=11&dev&go&autoplay&raccoon=bruno', 7000],
  ['chaos-school', '?level=15&dev&go&autoplay&raccoon=ziggy', 9000],
  ['brawl-dump', '?level=16&dev&go&autoplay&raccoon=nori', 6500],
  ['climb-city', '?level=37&dev&go&autoplay&raccoon=pip', 9500],
  ['fpv-mower', '?level=5&dev&go&autoplay&raccoon=rocco', 9000],
  ['fpv-chase-pizza', '?level=9&dev&go&autoplay&raccoon=trixie', 20000],
  ['fpv-icecream', '?level=34&dev&go&autoplay&raccoon=whiskerton', 10000],
  ['fpv-flee-tow', '?level=31&dev&go&autoplay&raccoon=mags', 12000],
  ['eat-off', '?level=8&dev&go&autoplay&raccoon=bruno', 14000],
  ['dance-off', '?level=19&dev&go&autoplay&raccoon=ziggy', 12000],
  ['boss-brutus', '?level=10&dev&go&autoplay&raccoon=rocco', 9000],
  ['boss-tony', '?level=30&dev&go&autoplay&raccoon=nori', 9000],
  ['megaboss-robosweeper', '?level=40&dev&go&autoplay&raccoon=whiskerton', 11000],
  ['film-intro', '?film=intro', 15000],
  ['settings', '?lang=en', 1500, null, async (p) => { await p.evaluate(() => [...document.querySelectorAll('.btn')].find((b) => b.textContent === 'Settings').click()); await p.waitForTimeout(400); await p.evaluate(() => [...document.querySelectorAll('.tab')][3].click()); await p.waitForTimeout(600); }],
  ['top10', '?lang=en', 1500, null, async (p) => { await p.evaluate(() => [...document.querySelectorAll('.btn')].find((b) => b.textContent === 'Top 10').click()); await p.waitForTimeout(400); await p.evaluate(() => document.querySelector('.tab').click()); await p.waitForTimeout(900); }],
  ['swedish', '?lang=sv', 2500],
  ['help', 'help/?lang=en', 1500],
  ['phone', '?level=22&dev&go&autoplay&raccoon=pip', 6000, 'phone'],
  ['tv-4k', '?level=28&dev&go&autoplay&raccoon=mags', 7000, '4k'],
];

const VIEW = { phone: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, '4k': { viewport: { width: 3840, height: 2160 } } };

const pw = await loadPlaywright();
const srv = arg('--base') ? { base: arg('--base'), stop: () => {} } : await startServer();
const browser = await pw.chromium.launch();
try {
  for (const [name, q, wait, vp, act] of SHOTS) {
    if (only && !only.includes(name)) continue;
    const ctx = await browser.newContext(VIEW[vp] || { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => console.error(`  [${name}] page error: ${e.message}`));
    // first visit: skip the intro film the game shows to new players
    await page.addInitScript(() => { try { localStorage.setItem('rr.profile', JSON.stringify({ raccoon: 'rocco', unlocked: 40, best: { 1: 4200, 2: 3900, 3: 5100 }, wins: 3, seenIntro: true })); } catch (e) { /* ignore */ } });
    await page.goto(srv.base + q);
    await page.waitForTimeout(wait);
    if (act) await act(page);
    await page.screenshot({ path: join(out, `${name}.jpg`), type: 'jpeg', quality: 84 });
    console.log(`  ${name}.jpg`);
    await ctx.close();
  }
} finally {
  await browser.close();
  srv.stop();
}
