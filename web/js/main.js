// Boot, main loop and the career ("run") logic. Owns the canvas, picks the
// right engine for each level (2D, FPV or mini-game), runs films, the demo
// mode, pausing, scoring and the hand-over back to the Arcade Launcher.

import { clamp, rng, lerp } from './util.js';
import { loadLang, browserLang, t } from './i18n.js';
import { store, keyLabel } from './settings.js';
import { input, BotInput } from './input.js';
import { audio, musicFor } from './audio.js';
import { LEVELS, DIFFICULTIES, DIFF_ORDER } from './game/levels.js';
import { PERSONAS, PERSONA, GROWTH, xpForWin, gangLook } from './game/personas.js';
import { Scene2D } from './game/scene2d.js';
import { SceneFPV } from './game/fpv.js';
import { EatOff, DanceOff } from './game/minigames.js';
import { Cutscene } from './game/cutscene.js';
import { buildBackground, drawBackground, GROUND, ENVS } from './art/scenery.js';
import { drawRaccoon } from './art/raccoon.js';
import { drawHuman, drawAnimal } from './art/characters.js';
import { drawProp } from './art/props.js';
import * as ui from './ui.js';

const params = new URLSearchParams(location.search);
const embedded = (() => { try { return window.parent !== window; } catch (e) { return true; } })();

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

// ---------------------------------------------------------------------------
// the game object shared with the engines

const game = {
  view: { w: 1280, h: 720 }, scale: 1, dpr: 1,
  diff: DIFFICULTIES.normal, run: null, level: null, scene: null,
  mode: 'boot', // boot | menu | brief | play | paused | results | film
  demo: false, shakeAmt: 0, shakeX: 0, shakeY: 0, fpsAvg: 60, subtitles: true,
  shake(n) { if (store.settings.shake) this.shakeAmt = Math.min(30, this.shakeAmt + n); },
  flash(msg) { if (msg) ui.hudMessage(msg); },
  hint(msg) { if (msg && !this.demo) ui.toast(msg, 4200); },
  keyName(a, fallback) { return app.keyName(a) || fallback || a; },
};

// ---------------------------------------------------------------------------
// title backdrop: a living diorama behind the menus

class Backdrop {
  constructor() { this.t = 0; this.i = Math.floor(Math.random() * ENVS.length); this.set(); }
  set() {
    const r = rng(Date.now() % 100000);
    this.env = ENVS[this.i % ENVS.length];
    this.tod = ['day', 'dusk', 'night', 'dawn'][this.i % 4];
    this.bg = buildBackground(this.env, this.tod, 77 + this.i, null);
    this.age = 0;
    const cast = PERSONAS.slice().sort(() => r() - 0.5).slice(0, 4);
    this.actors = cast.map((p, k) => ({ look: p.look, x: 200 + k * 260 + r() * 80, dir: r() < 0.5 ? 1 : -1, speed: 60 + r() * 120, anim: ['walk', 'run', 'sneak', 'idle', 'dance', 'taunt'][Math.floor(r() * 6)], ph: r() * 9 }));
    this.extra = r() < 0.5 ? { kind: 'dog', x: -200, anim: 'chase' } : { kind: 'human', x: 1600, anim: 'chase', who: ['dad', 'homeowner', 'janitor', 'chef'][Math.floor(r() * 4)] };
    this.props = [['trashcan', 380], ['bush', 820], ['crate', 1160], ['mailbox', 1500]].map(([n, x]) => ({ n, x: x + r() * 100 }));
  }
  update(dt) {
    this.t += dt; this.age += dt;
    if (this.age > 16) { this.i++; this.set(); }
    for (const a of this.actors) {
      if (a.anim === 'walk' || a.anim === 'run' || a.anim === 'sneak') {
        a.x += a.dir * a.speed * (a.anim === 'run' ? 2 : a.anim === 'sneak' ? 0.5 : 1) * dt;
        if (a.x > 1900) a.dir = -1; if (a.x < -200) a.dir = 1;
      }
    }
    if (this.extra) this.extra.x += (this.extra.kind === 'dog' ? 260 : -170) * dt;
  }
  render(c) {
    const v = game.view;
    const camX = 200 + Math.sin(this.t * 0.05) * 120, camY = GROUND - v.h + 110;
    drawBackground(c, this.bg, camX, camY, v.w, v.h, camY);
    c.save(); c.translate(-camX + (v.w - 1280) / 2 * 0, -camY);
    for (const p of this.props) drawProp(c, p.n, p.x, GROUND, { t: this.t });
    for (const a of this.actors) drawRaccoon(c, { x: a.x, y: GROUND, s: 1.05, facing: a.dir, anim: a.anim, move: -1, t: this.t + a.ph, look: a.look, moving: a.anim !== 'idle' });
    const e = this.extra;
    if (e) {
      if (e.kind === 'dog') drawAnimal(c, { x: e.x, y: GROUND, s: 1.1, kind: 'retriever', anim: 'run', t: this.t, facing: 1 });
      else drawHuman(c, { x: e.x, y: GROUND, s: 1, kind: e.who, anim: 'chase', t: this.t, facing: -1 });
    }
    c.restore();
    const g = c.createLinearGradient(0, 0, 0, v.h);
    g.addColorStop(0, 'rgba(10,5,25,0.35)'); g.addColorStop(0.6, 'rgba(10,5,25,0.05)'); g.addColorStop(1, 'rgba(10,5,25,0.5)');
    c.fillStyle = g; c.fillRect(0, 0, v.w, v.h);
  }
}

// ---------------------------------------------------------------------------
// app controller (used by ui.js)

const DEMO_LEVELS = [1, 3, 5, 6, 9, 12, 13, 8, 19, 10, 21, 24, 25, 26, 18, 29, 30, 34, 35, 40];

const app = {
  config: {},
  backdrop: null,
  bot: new BotInput(),
  idle: 0,
  demoT: 0,
  demoIdx: 0,

  keyName(a) {
    if (input.lastDevice === 'gamepad') return { jump: 'A', attack: 'X', special: 'B', interact: 'Y', pause: 'Start', left: '◀', right: '▶', up: '▲', down: '▼' }[a] || a;
    if (input.lastDevice === 'touch') return { jump: '↑', attack: 'J', special: 'K', interact: 'E', pause: 'II', left: '◀', right: '▶', up: '▲', down: '▼' }[a] || a;
    const k = store.settings.keys[a];
    return k && k[0] ? keyLabel(k[0]) : a;
  },

  canQuit() { return embedded || !!this.returnUrl(); },
  returnUrl() {
    const r = params.get('return') || this.config.launcherUrl || '';
    if (!r) return '';
    // only same-site or http(s) URLs
    try { const u = new URL(r, location.href); return /^https?:$/.test(u.protocol) ? u.href : ''; } catch (e) { return ''; }
  },
  quitToArcade() {
    audio.stopMusic(); audio.engineStop();
    this.saveRunState();
    if (embedded) {
      // the Arcade Launcher's player frame listens for this exact message
      window.parent.postMessage({ source: 'arcade-bridge', type: 'exit' }, '*');
    }
    const u = this.returnUrl();
    if (u) setTimeout(() => { location.href = u; }, embedded ? 400 : 0);
  },

  applySettings() {
    const S = store.settings;
    document.body.className = `theme-${S.theme === 'high-contrast' ? 'contrast' : S.theme}`;
    if (S.accent) document.body.style.setProperty('--accent', S.accent); else document.body.style.removeProperty('--accent');
    audio.setVolumes(S.music, S.sfx);
    game.subtitles = S.subtitles;
    resize();
    this.updateTouch();
  },
  async setLang(l) { store.settings.lang = l; store.saveSettings(); await loadLang(l); ui.buildHud(); if (game.scene) ui.updateHud(game.scene.hud(), game); ui.redraw(); },
  updateTouch() {
    const S = store.settings;
    const coarse = matchMedia('(pointer: coarse)').matches || input.lastDevice === 'touch';
    const on = S.touch === 'on' || (S.touch === 'auto' && coarse);
    document.getElementById('touch').classList.toggle('hidden', !(on && game.mode === 'play' && !game.demo));
  },
  toggleFullscreen() {
    const d = document;
    if (d.fullscreenElement) d.exitFullscreen?.(); else d.documentElement.requestFullscreen?.().catch(() => {});
  },

  // ---- menus ---------------------------------------------------------------
  toMenu() {
    game.mode = 'menu'; game.scene?.dispose?.(); game.scene = null; game.demo = false; this.film = null;
    document.getElementById('hud').classList.add('hidden');
    this.updateTouch();
    audio.engineStop();
    audio.playMusic(musicFor(0, null, 'menu'));
    this.idle = 0;
    ui.titleScreen();
  },
  quitToMenu() { this.saveRunState(); this.toMenu(); },

  // ---- run (career) --------------------------------------------------------
  newRun(raccoon, startLevel = 1) {
    const diff = store.settings.difficulty;
    const n = clamp(startLevel | 0, 1, 40);
    game.run = {
      raccoon, difficulty: diff, level: n, startLevel: n, score: 0, xp: 0,
      stamina: (n - 1) * GROWTH.stamina, strength: (n - 1) * GROWTH.strength,
      lives: DIFFICULTIES[diff].lives, wins: 0, started: Date.now(),
    };
    this.saveRunState();
    if (n === 1 && !store.profile.seenIntro) { store.profile.seenIntro = true; store.saveProfile(); this.playFilm('intro', () => this.brief()); }
    else this.brief();
  },
  continueRun() {
    const r = store.loadRun();
    if (!r) return this.toMenu();
    game.run = r;
    this.brief();
  },
  saveRunState() { if (game.run && !game.demo) store.saveRun(game.run.lives > 0 && game.run.level <= 40 ? game.run : null); },

  brief() {
    const run = game.run;
    game.diff = DIFFICULTIES[run.difficulty] || DIFFICULTIES.normal;
    const L = LEVELS[run.level - 1];
    game.level = L;
    game.mode = 'brief';
    game.scene?.dispose?.(); game.scene = null;
    document.getElementById('hud').classList.add('hidden');
    this.updateTouch();
    audio.playMusic(musicFor(L.n, L.env));
    ui.briefScreen(L, run, () => {
      if (L.boss) this.playFilm(L.boss, () => this.startScene());
      else this.startScene();
    });
  },

  startScene() {
    const L = game.level;
    ui.clear();
    game.scene?.dispose?.();
    game.scene = makeScene(L);
    game.mode = 'play';
    document.getElementById('hud').classList.remove('hidden');
    ui.buildHud();
    this.updateTouch();
    audio.playMusic(game.scene.music || musicFor(L.n, L.env));
    this.resultShown = false;
    if (!game.demo) ui.hudMessage(t(`level.${L.n}.title`), `${t('hud.level')} ${L.n}`, 2200);
    if (game.portrait && !game.demo) ui.toast(t('msg.rotate'), 4000);
  },
  restartLevel() { if (game.run) { if (game.demo) return; this.brief(); } },

  pause() {
    if (game.mode !== 'play' || game.demo) return;
    game.mode = 'paused';
    audio.engineSet?.(0);
    ui.pauseScreen();
  },
  resume() { if (game.mode === 'paused') { ui.clear(); game.mode = 'play'; } },

  finishScene() {
    const sc = game.scene, d = sc.done, run = game.run, L = game.level;
    const mul = game.diff.mul;
    const levelScore = Math.round((d.base + d.timeBonus + d.noDamage + (d.kos || 0) * 40 + (d.chaos || 0) * 4) * mul);
    const r = { win: d.win, done: d, level: L.n, mul, levelScore, place: sc.place, final: L.n === 40 && d.win };
    if (game.demo) { this.nextDemo(); return; }
    if (d.win) {
      run.score += levelScore;
      const before = rankOf(run.xp);
      r.xp = xpForWin(L.n, mul); run.xp += r.xp;
      r.stamina = GROWTH.stamina; r.strength = GROWTH.strength;
      run.stamina += r.stamina; run.strength += r.strength; run.wins++;
      r.rank = rankOf(run.xp); r.rankUp = r.rank > before;
      const P = store.profile;
      P.best[L.n] = Math.max(P.best[L.n] || 0, levelScore);
      P.unlocked = Math.max(P.unlocked || 1, Math.min(40, L.n + 1));
      P.wins = (P.wins || 0) + 1;
      store.saveProfile();
      run.level = L.n + 1;
      audio.playMusic(musicFor(L.n, null, 'victory'));
      if (r.rankUp) setTimeout(() => audio.sfx('levelup'), 600);
    } else {
      run.lives--;
      r.lives = run.lives;
      r.gameOver = run.lives <= 0;
      audio.stopMusic();
    }
    r.total = run.score;
    this.saveRunState();
    game.mode = 'results';
    this.updateTouch();
    ui.resultsScreen(r);
  },

  next() {
    const run = game.run;
    if (run.lives <= 0 || run.level > 40) {
      const done = () => { store.saveRun(null); this.toMenu(); };
      const after = () => ui.nameScreen(run, (res) => { if (res && res.accepted) ui.topScreen({ name: res.entry.name, score: res.entry.score }, run.difficulty); else done(); });
      if (run.level > 40) this.playFilm('ending', after);
      else after();
      store.saveRun(null);
      return;
    }
    this.brief();
  },

  // ---- films ---------------------------------------------------------------
  playFilm(name, then) {
    ui.clear();
    game.mode = 'film';
    document.getElementById('hud').classList.add('hidden');
    this.updateTouch();
    this.film = new Cutscene(game, name, { raccoon: game.run?.raccoon || store.profile.raccoon });
    this.filmThen = then || (() => this.toMenu());
    audio.playMusic(name === 'intro' ? musicFor(0, null, 'menu') : name === 'ending' ? musicFor(40, null, 'victory') : musicFor(name === 'robosweeper' ? 40 : 10, 'boss'));
  },

  // ---- demo ----------------------------------------------------------------
  startDemo() {
    game.demo = true;
    const n = DEMO_LEVELS[this.demoIdx++ % DEMO_LEVELS.length];
    const p = PERSONAS[Math.floor(Math.random() * PERSONAS.length)];
    game.run = { raccoon: p.id, difficulty: 'easy', level: n, score: 0, xp: 0, stamina: (n - 1) * 3, strength: (n - 1) * 2, lives: 3, wins: 0 };
    game.diff = DIFFICULTIES.easy;
    game.level = LEVELS[n - 1];
    this.demoT = 0;
    this.startScene();
    game.demo = true;
    this.updateTouch();
  },
  nextDemo() { this.startDemo(); },
  stopDemo() { game.demo = false; this.toMenu(); },

  // ---- scores --------------------------------------------------------------
  async fetchScores(diff) {
    try {
      const r = await fetch(`api/scores?difficulty=${encodeURIComponent(diff)}&limit=10`, { cache: 'no-store' });
      if (!r.ok) throw new Error(r.status);
      const j = await r.json();
      return j.scores || [];
    } catch (e) {
      const local = JSON.parse(localStorage.getItem('rr.localScores') || '[]');
      return local.filter((s) => diff === 'all' || s.difficulty === diff).sort((a, b) => b.score - a.score).slice(0, 10);
    }
  },
  async submitScore(name, run) {
    const body = { name, score: run.score, level: Math.min(40, run.level > 40 ? 40 : run.level), difficulty: run.difficulty, raccoon: run.raccoon, xp: run.xp };
    try {
      const r = await fetch('api/scores', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { ui.toast(t('name.error')); throw new Error(r.status); }
      return j;
    } catch (e) {
      // offline / static hosting: keep a local list instead
      const local = JSON.parse(localStorage.getItem('rr.localScores') || '[]');
      const entry = { ...body, date: new Date().toISOString() };
      local.push(entry); local.sort((a, b) => b.score - a.score);
      localStorage.setItem('rr.localScores', JSON.stringify(local.slice(0, 50)));
      return { accepted: true, entry };
    }
  },
};

function rankOf(xp) { return 1 + Math.floor(Math.sqrt(xp / 120)); }

function makeScene(L) {
  if (L.view === 'fpv') return new SceneFPV(game, L);
  if (L.type === 'eatoff') return new EatOff(game, L);
  if (L.type === 'rhythm') return new DanceOff(game, L);
  return new Scene2D(game, L);
}

// ---------------------------------------------------------------------------
// canvas sizing (phones to 4K TVs)

function resize() {
  const W = window.innerWidth, H = window.innerHeight;
  const q = store.settings?.quality || 'auto';
  let dpr = Math.min(window.devicePixelRatio || 1, q === 'low' ? 1 : 2);
  if (q === 'auto') { const maxPx = 4.2e6; while (dpr > 0.75 && W * H * dpr * dpr > maxPx) dpr -= 0.25; }
  if (q === 'low') dpr = Math.min(dpr, 0.85);
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  game.dpr = dpr;
  game.scale = Math.min(H / 720, W / 1000);
  // portrait screens: cap the logical height and letterbox the rest
  const fullH = H / game.scale;
  const vh = Math.min(fullH, 1000);
  game.offY = (fullH - vh) / 2;
  game.view = { w: W / game.scale, h: vh };
  game.portrait = H > W * 1.1;
}

// ---------------------------------------------------------------------------
// main loop

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000; last = now;
  if (dt <= 0) return;
  game.fpsAvg = lerp(game.fpsAvg, 1 / dt, 0.05);
  dt = Math.min(dt, 1 / 20);
  input.enterIsPause = game.mode === 'play';
  input.poll();
  const anyInput = input.anyPressed;
  if (anyInput) app.idle = 0;

  if (game.offY > 0) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#05040a'; ctx.fillRect(0, 0, canvas.width, canvas.height); }
  ctx.setTransform(game.scale * game.dpr, 0, 0, game.scale * game.dpr, 0, (game.offY || 0) * game.scale * game.dpr);
  if (game.offY > 0) { ctx.save(); ctx.beginPath(); ctx.rect(0, 0, game.view.w, game.view.h); ctx.clip(); }
  ctx.imageSmoothingQuality = 'high';
  game.shakeAmt *= Math.pow(0.002, dt);
  game.shakeX = (Math.random() - 0.5) * game.shakeAmt; game.shakeY = (Math.random() - 0.5) * game.shakeAmt;

  switch (game.mode) {
    case 'menu': case 'brief': case 'results': case 'boot': {
      ui.navigate(input);
      if (game.mode === 'menu') {
        app.idle += dt;
        const idleLimit = app.config.demoIdleSeconds || 45;
        if (idleLimit > 0 && app.idle > idleLimit && ui.screenName() === 'title') app.startDemo();
      }
      if (game.mode === 'brief' || game.mode === 'results') {
        if (game.scene && game.mode === 'results') { game.scene.update(dt, app.bot); game.scene.render(ctx); }
        else drawBackdrop(dt);
      } else drawBackdrop(dt);
      break;
    }
    case 'film': {
      const f = app.film;
      f.update(dt, input);
      f.render(ctx);
      if (f.done) { app.film = null; const then = app.filmThen; app.filmThen = null; then(); }
      break;
    }
    case 'paused': {
      ui.navigate(input);
      game.scene.render(ctx);
      break;
    }
    case 'play': {
      const sc = game.scene;
      if (game.demo) {
        app.demoT += dt;
        if (anyInput && app.demoT > 0.5) { app.stopDemo(); break; }
        sc.autopilot(app.bot, dt);
        sc.update(dt, app.bot);
        if ((app.demoT > 50 && !sc.done) || (sc.done && sc.endT > 2.5)) { app.nextDemo(); break; }
      } else {
        if (input.pressed('pause') && !sc.done) { app.pause(); sc.render(ctx); break; }
        if (app.autoplay) { sc.autopilot(app.bot, dt); sc.update(dt, app.bot); } // ?autoplay: hands-free (screenshots, kiosks)
        else sc.update(dt, input);
      }
      sc.render(ctx);
      if (!game.demo && sc.done && sc.endT > 1.8 && !app.resultShown) { app.resultShown = true; app.finishScene(); }
      app.hudT = (app.hudT || 0) - dt;
      if (app.hudT <= 0) { app.hudT = 0.1; ui.updateHud(sc.hud(), game); }
      break;
    }
    default: break;
  }
  endFrame();
}

function endFrame() { if (game.offY > 0) ctx.restore(); }

function drawBackdrop(dt) {
  if (!app.backdrop) app.backdrop = new Backdrop();
  app.backdrop.update(dt);
  app.backdrop.render(ctx);
}

// ---------------------------------------------------------------------------
// boot

async function boot() {
  let cfg = {};
  try { const r = await fetch('api/config', { cache: 'no-store' }); if (r.ok) cfg = await r.json(); } catch (e) { /* static hosting */ }
  app.config = cfg;
  app.autoplay = params.has('autoplay');
  store.init(cfg);
  if (params.get('lang')) store.settings.lang = params.get('lang');
  if (params.get('difficulty') && DIFF_ORDER.includes(params.get('difficulty'))) store.settings.difficulty = params.get('difficulty');
  if (cfg.unlockAll) store.profile.unlocked = 40;
  else if (cfg.startLevel > 1) store.profile.unlocked = Math.max(store.profile.unlocked || 1, Math.min(40, cfg.startLevel | 0));
  await loadLang(store.settings.lang || browserLang(cfg.defaultLanguage));
  input.attach();
  app.applySettings();
  ui.initUI(app);
  ui.buildHud();
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 200));
  const unlock = () => { audio.unlock(); audio.setVolumes(store.settings.music, store.settings.sfx); audio.resumePending(); app.updateTouch(); };
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);
  window.addEventListener('gamepadconnected', () => ui.toast(t('msg.gamepad')));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (game.mode === 'play' && !game.demo) app.pause(); audio.ctx?.suspend?.(); }
    else audio.ctx?.resume?.();
  });
  window.addEventListener('beforeunload', () => app.saveRunState());
  // keyboard shortcuts that work anywhere
  input.onKey((e) => {
    if (e.code === 'F11' || (e.code === 'KeyF' && e.altKey)) { e.preventDefault(); app.toggleFullscreen(); }
  });
  document.getElementById('loading').classList.add('hidden');
  requestAnimationFrame(frame);
  game.mode = 'menu';
  const lvl = parseInt(params.get('level'), 10);
  if (params.has('demo') || cfg.demo) { app.toMenu(); app.startDemo(); }
  else if (lvl >= 1 && lvl <= 40 && (cfg.unlockAll || params.has('dev') || lvl <= (store.profile.unlocked || 1))) { app.toMenu(); game.run = null; if (params.has('go')) store.profile.seenIntro = true; app.newRun(params.get('raccoon') && PERSONA[params.get('raccoon')] ? params.get('raccoon') : store.profile.raccoon, lvl); if (params.has('go')) { ui.clear(); app.startScene(); } }
  else if (params.has('film')) app.playFilm(params.get('film'));
  else app.toMenu();
  window.__rr = { game, app }; // handy for automated screenshots and debugging
}

boot().catch((e) => {
  console.error(e);
  const l = document.getElementById('loading');
  l.classList.remove('hidden');
  l.querySelector('p').textContent = `Raccoon Rally failed to start: ${e.message}`;
});
