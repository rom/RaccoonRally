// The player's progress, kept in localStorage: XP, stamina, strength, wins,
// the highest level unlocked, stars per level and the current run
// (score, lives, level) so a run survives a page reload.

import { BASE_STATS, rankFor, levelUp, MAX_LEVEL } from './levels.js';

const KEY = 'lasercats.profile.v1';
const LOCAL_TOP = 'lasercats.localtop.v1';

function fresh() {
  return { ...BASE_STATS, unlocked: 1, stars: {}, best: {}, run: null, seenIntro: false, beaten: false };
}

let p = load();

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (s && typeof s === 'object') return { ...fresh(), ...s };
  } catch { /* ignore */ }
  return fresh();
}

export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* ignore */ }
}

export function profile() { return p; }
export function stats() { return { xp: p.xp, stamina: p.stamina, strength: p.strength, wins: p.wins }; }
export function rank() { return rankFor(p.xp); }
export function totalStars() { return Object.values(p.stars).reduce((a, b) => a + b, 0); }
export function isUnlocked(n, all) { return all || n <= p.unlocked; }

/** Record a won level; returns what changed for the results screen. */
export function winLevel(n, score, stars) {
  const before = rankFor(p.xp);
  const up = levelUp(p, score, n);
  p.xp = up.xp; p.stamina = up.stamina; p.strength = up.strength; p.wins = up.wins;
  p.stars[n] = Math.max(p.stars[n] || 0, stars);
  p.best[n] = Math.max(p.best[n] || 0, score);
  p.unlocked = Math.min(MAX_LEVEL, Math.max(p.unlocked, n + 1));
  if (n === MAX_LEVEL) p.beaten = true;
  save();
  const after = rankFor(p.xp);
  return { gainedXp: up.gainedXp, rankUp: after.index > before.index ? after.key : null };
}

export function setRun(run) { p.run = run; save(); }
export function getRun() { return p.run; }
export function setSeenIntro() { p.seenIntro = true; save(); }

export function resetProgress() { p = fresh(); save(); }

// Local top list (used when the server does not take scores).
export function localTop() {
  try { return JSON.parse(localStorage.getItem(LOCAL_TOP) || '[]'); } catch { return []; }
}
export function addLocalScore(e) {
  const list = localTop();
  list.push(e);
  list.sort((a, b) => b.score - a.score);
  const top = list.slice(0, 50);
  try { localStorage.setItem(LOCAL_TOP, JSON.stringify(top)); } catch { /* ignore */ }
  return top.filter((x) => x.difficulty === e.difficulty).indexOf(e) + 1;
}
