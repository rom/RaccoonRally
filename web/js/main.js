// Laser Cats — the application: screens, the frame loop, runs (a sequence
// of levels with lives), the demo/attract mode, films, settings, the Top 10
// and the arcade launcher integration.

import { Game } from './game.js';
import { Renderer, drawScenePreview } from './render.js';
import { LEVELS, MAX_LEVEL, DIFFICULTIES, DIFFICULTY_IDS, BASE_STATS, rankFor } from './levels.js';
import { SCENES } from './art/scenes.js';
import { BREEDS, BREED_IDS, breedSpec, drawCat, drawCatPortrait } from './art/cats.js';
import { drawLaserDot, drawToy, drawMouse, drawDog, drawYarn, drawItem, drawTreat } from './art/critters.js';
import { drawBoss } from './art/bosses.js';
import { star as starPath } from './art/paint.js';
import { Film } from './cutscene.js';
import { audio } from './audio.js';
import * as S from './settings.js';
import * as P from './profile.js';
import { t, setLang, getLang, detectLang, levelName, applyDom, LANGS } from './i18n.js';
import { onAction, gameInput, pollPads, setupTouch, hasTouch, navigate, focusables, captureNextKey, pad } from './input.js';
import { getConfig, getScores, submitScore } from './api.js';
import { framed, exitGame, canExit } from './arcade.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const fmt = (n) => Math.round(n).toLocaleString(getLang() === 'sv' ? 'sv-SE' : 'en-US');
const el = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, '');
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  for (const k of kids) if (k != null) e.append(k);
  return e;
};

const canvas = $('#game');
const ctx = canvas.getContext('2d');
const renderer = new Renderer(canvas);

let cfg = { title: 'Laser Cats', version: 'dev', defaultDifficulty: 'normal', demoIdle: 45, unlockAllLevels: false, musicVolume: 60, sfxVolume: 80, defaultTheme: 'classic', exitUrl: '', allowScores: false, motd: '' };

const app = {
  mode: 'boot', // menu, demo, film, card, play, paused, result
  screen: null,
  stack: [],
  game: null,
  bg: null, // attract-mode game behind the menus
  film: null,
  filmDone: null,
  run: null,
  idle: 0,
  last: performance.now(),
  resultShown: false,
  demoT: 0,
  fps: { n: 0, t: 0, v: 0 },
  trickN: 0,
  hud: {},
};

// --- helpers ------------------------------------------------------------------------------

function playerSpec() {
  const hat = S.get('hat');
  return breedSpec(S.get('breed'), { collar: S.get('collar'), hat: hat === 'none' ? undefined : hat, hatColor: S.get('collar') });
}

function difficulty() {
  const d = S.get('difficulty') || cfg.defaultDifficulty || 'normal';
  return DIFFICULTIES[d] ? d : 'normal';
}

function musicFor(level) {
  return level.music || SCENES[level.scene].music || 'pop';
}

function demoIdleSecs() {
  const v = S.get('demoIdle');
  return v >= 0 ? v : cfg.demoIdle || 0;
}

function stars(n, max = 3) {
  const s = el('span');
  for (let i = 0; i < max; i++) s.append(el('span', { class: i < n ? 'on' : '', text: '★' }));
  return s;
}

// --- goal icons ----------------------------------------------------------------------------

const icons = {};
function icon(kind) {
  if (icons[kind]) return icons[kind];
  const c = document.createElement('canvas');
  c.width = c.height = 96;
  const x = c.getContext('2d');
  x.translate(48, 76);
  try {
    switch (kind) {
      case 'laser': x.translate(0, -28); x.scale(2.6, 2.6); drawLaserDot(x, 0.3, '#ff2a3a', 1); break;
      case 'toy': x.translate(0, -26); x.scale(1.5, 1.5); drawToy(x, 'fish', 0); break;
      case 'mouse': x.translate(0, -6); x.scale(1.7, 1.7); drawMouse(x, 'grey', 0, false); break;
      case 'dog': x.translate(0, 8); x.scale(0.62, 0.62); drawDog(x, 'corgi', { action: 'idle', t: 0 }); break;
      case 'kitten': x.translate(0, 8); x.scale(0.8, 0.8); drawCat(x, breedSpec('calico', { kitten: true }), { action: 'sit', t: 0 }); break;
      case 'rival': x.translate(0, -26); x.scale(1.6, 1.6); drawYarn(x, 0); break;
      case 'mischief': x.translate(0, 4); x.scale(1.2, 1.2); drawItem(x, 'vase', 0, 0, 3); break;
      case 'treat': x.translate(0, -24); x.scale(2.6, 2.6); drawTreat(x, 0); break;
      case 'trick': {
        x.translate(0, -28);
        x.fillStyle = '#ffd54a'; x.strokeStyle = '#2a1630'; x.lineWidth = 5;
        starPath(x, 0, 0, 34, 15, 5); x.fill(); x.stroke();
        break;
      }
      default: {
        // a boss
        const id = kind.slice(5);
        const sc = { robovac: 0.55, barksalot: 0.33, phantom: 0.28, megamouse: 0.24 }[id] || 0.3;
        x.translate(0, 12);
        x.scale(sc, sc);
        drawBoss(x, id, { t: 0, mode: 'idle', phase: 1, hp01: 1 });
      }
    }
  } catch (e) { console.warn('icon', kind, e); }
  icons[kind] = c.toDataURL();
  return icons[kind];
}

function goalItems(level, progress = null, compact = false) {
  return Object.entries(level.goals).map(([k, n]) => {
    const kind = k === 'boss' ? 'boss:' + level.boss : k;
    const done = progress ? Math.min(progress[k] || 0, n) : 0;
    const label = k === 'boss' ? t('goal.boss', { boss: t('boss.' + level.boss) }) : compact ? t('goalshort.' + k) : t('goal.' + k);
    const li = el('li', { 'data-goal': k }, el('img', { src: icon(kind), alt: '' }), el('span', { class: 'lbl', text: label }), k === 'boss' ? null : el('span', { class: 'n', text: progress ? `${done}/${n}` : `×${n}` }));
    if (progress && done >= n) li.classList.add('done');
    return li;
  });
}

// --- screens ---------------------------------------------------------------------------------

function show(id, push = true) {
  if (push && app.screen && app.screen !== id) app.stack.push(app.screen);
  $$('.screen').forEach((s) => { s.hidden = s.id !== 'scr-' + id; });
  app.screen = id;
  const builders = { title: buildTitle, select: buildSelect, levels: buildLevels, top: buildTop, settings: buildSettings, help: buildHelp };
  if (builders[id]) builders[id]();
  applyDom($('#scr-' + id));
  requestAnimationFrame(() => {
    const scr = $('#scr-' + id);
    if (!scr || scr.contains(document.activeElement)) return;
    const first = scr.querySelector('button.primary:not([hidden])') || focusables(scr)[0];
    if (first && !hasTouch()) first.focus({ preventScroll: true });
  });
}

function hideScreens() {
  $$('.screen').forEach((s) => { s.hidden = true; });
  app.screen = null;
}

function back() {
  audio.sfx('click');
  const prev = app.stack.pop();
  if (prev) show(prev, false);
  else if (app.mode === 'paused') show('pause', false);
  else show('title', false);
}

function go(where) {
  audio.sfx('click');
  switch (where) {
    case 'play': show('select'); break;
    case 'continue': continueRun(); break;
    case 'levels': show('levels'); break;
    case 'top': show('top'); break;
    case 'settings': show('settings'); break;
    case 'help': show('help'); break;
    case 'demo': startDemo(); break;
    case 'film': playFilm('intro', () => toMenu()); break;
    case 'exit': exitGame(cfg.exitUrl); break;
  }
}

// --- title ------------------------------------------------------------------------------------

function buildTitle() {
  const run = P.getRun();
  $('#btn-continue').hidden = !(run && run.lives > 0 && run.level <= MAX_LEVEL);
  $('#btn-exit').hidden = !canExit(cfg.exitUrl);
  const pr = P.profile();
  const rk = rankFor(pr.xp);
  const pct = rk.next ? (pr.xp - rk.base) / (rk.next - rk.base) : 1;
  const card = $('#profile-card');
  card.replaceChildren(
    el('div', {}, el('b', { text: t(rk.key) }), ` · ${t('stats.xp')} ${fmt(pr.xp)} · ★ ${P.totalStars()}`),
    el('div', { text: `${t('stats.stamina')} ${pr.stamina} · ${t('stats.strength')} ${pr.strength} · ${t('stats.wins')} ${pr.wins}` }),
    el('div', { class: 'xpbar' }, el('i')),
  );
  card.querySelector('.xpbar i').style.width = Math.round(pct * 100) + '%';
  const ls = $('#lang-switch');
  ls.replaceChildren(...LANGS.map((l) => el('button', { type: 'button', 'aria-pressed': String(l === getLang()), text: t('lang.' + l), onclick: () => { setLanguage(l); show('title', false); } })));
  $('#version').textContent = `${cfg.title || 'Laser Cats'} ${cfg.version || ''}`;
  $('#motd').hidden = !cfg.motd;
  $('#motd').textContent = cfg.motd || '';
}

function setLanguage(l) {
  S.set('lang', l);
  setLang(l);
  applyDom();
  for (const k of Object.keys(icons)) delete icons[k];
}

// --- cat select ----------------------------------------------------------------------------------

let previewT = 0;
function buildSelect() {
  const breeds = $('#breeds');
  breeds.replaceChildren(...BREED_IDS.map((id) => {
    const c = el('canvas', { width: 160, height: 160 });
    const x = c.getContext('2d');
    x.translate(80, 92);
    x.scale(1.75, 1.75);
    drawCatPortrait(x, breedSpec(id, { collar: S.get('collar') }), 0);
    const b = el('button', { type: 'button', class: 'tile' + (S.get('breed') === id ? ' on' : ''), 'aria-pressed': String(S.get('breed') === id), onclick: () => { S.set('breed', id); audio.sfx('mrrp'); buildSelect(); } }, c, el('span', { text: t('breed.' + id) }));
    return b;
  }));
  $('#cat-name').value = S.get('name') || '';
  $('#cat-name').placeholder = t('misc.anonymous');
  $('#collars').replaceChildren(...S.COLLARS.map((col) => {
    const b = el('button', { type: 'button', class: S.get('collar') === col ? 'on' : '', 'aria-label': col, onclick: () => { S.set('collar', col); audio.sfx('ding'); buildSelect(); } });
    b.style.background = col;
    return b;
  }));
  $('#hats').replaceChildren(...S.HATS.map((h) => el('button', { type: 'button', class: S.get('hat') === h ? 'on' : '', text: t('hat.' + h), onclick: () => { S.set('hat', h); audio.sfx('click'); buildSelect(); } })));
  const d = difficulty();
  $('#diffs').replaceChildren(...DIFFICULTY_IDS.map((id) => el('button', { type: 'button', class: d === id ? 'on' : '', text: t('diff.' + id), onclick: () => { S.set('difficulty', id); audio.sfx('click'); buildSelect(); } })));
  $('#diff-desc').textContent = t('diffdesc.' + d);
  const st = BREEDS[S.get('breed')]?.stat || { speed: 1, stamina: 1, strength: 1 };
  const pc = (v) => Math.round(v * 100) + '%';
  $('#cat-stats').textContent = t('select.stats', { speed: pc(st.speed), stamina: pc(st.stamina), strength: pc(st.strength) });
}

function drawPreview(dt) {
  const c = $('#cat-preview');
  if (!c || app.screen !== 'select') return;
  previewT += dt;
  const x = c.getContext('2d');
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.clearRect(0, 0, c.width, c.height);
  x.translate(c.width / 2, c.height * 0.86);
  x.scale(1.9, 1.9);
  x.fillStyle = 'rgba(0,0,0,0.25)';
  x.beginPath(); x.ellipse(0, 0, 60, 14, 0, 0, Math.PI * 2); x.fill();
  const cyc = previewT % 9;
  const action = cyc < 3 ? 'idle' : cyc < 4.2 ? 'meow' : cyc < 7 ? 'dance' : cyc < 8 ? 'backflip' : 'sit';
  const start = { idle: 0, meow: 3, dance: 4.2, backflip: 7, sit: 8 }[action];
  drawCat(x, playerSpec(), { action, t: previewT, actionT: action === 'backflip' ? (cyc - start) : (cyc - start) / 1.2, mood: 'happy' });
}

$('#cat-name').addEventListener('input', (e) => S.set('name', e.target.value.slice(0, 16)));
$('#btn-start').addEventListener('click', () => { audio.sfx('select'); newRun(1); });

// --- level select ----------------------------------------------------------------------------------

const thumbs = new Map();
function buildLevels() {
  const pr = P.profile();
  $('#levels-stars').textContent = t('levels.stars', { n: P.totalStars(), max: MAX_LEVEL * 3 });
  const grid = $('#level-grid');
  grid.replaceChildren(...LEVELS.map((L) => {
    const open = P.isUnlocked(L.n, cfg.unlockAllLevels);
    const c = el('canvas', { width: 256, height: 160 });
    const b = el('button', { type: 'button', class: 'level' + (open ? '' : ' locked'), disabled: !open, onclick: () => { audio.sfx('select'); newRun(L.n); } },
      c,
      el('span', { class: 'lv-n', text: String(L.n) }),
      L.boss ? el('span', { class: 'lv-badge', text: L.boss === 'megamouse' ? t('levels.megaboss') : t('levels.boss') }) : null,
      el('span', { class: 'lv-info' }, el('div', { text: levelName(L.n) }), el('div', { class: 'lv-stars' }, open ? stars(pr.stars[L.n] || 0) : t('levels.locked'))));
    queueThumb(c, L);
    return b;
  }));
}

let thumbQueue = [];
function queueThumb(c, L) {
  thumbQueue.push([c, L]);
  if (thumbQueue.length === 1) setTimeout(drainThumbs, 0);
}
function drainThumbs() {
  const t0 = performance.now();
  while (thumbQueue.length && performance.now() - t0 < 12) {
    const [c, L] = thumbQueue.shift();
    const key = L.n;
    if (!thumbs.has(key)) {
      const o = document.createElement('canvas');
      o.width = 256; o.height = 160;
      const x = o.getContext('2d');
      x.fillStyle = '#000'; x.fillRect(0, 0, 256, 160);
      try { drawScenePreview(x, L.scene, 256, 160, L.seed, 0); } catch (e) { console.warn(e); }
      thumbs.set(key, o);
    }
    c.getContext('2d').drawImage(thumbs.get(key), 0, 0);
  }
  if (thumbQueue.length) setTimeout(drainThumbs, 16);
}

// --- top 10 ----------------------------------------------------------------------------------------

let topTab = 'all';
async function buildTop() {
  $('#top-tabs').replaceChildren(...['all', ...DIFFICULTY_IDS].map((id) => el('button', { type: 'button', class: id === topTab ? 'on' : '', text: id === 'all' ? t('top.all') : t('diff.' + id), onclick: () => { topTab = id; audio.sfx('click'); buildTop(); } })));
  const body = $('#top-body');
  body.replaceChildren(el('tr', {}, el('td', { colspan: 5, text: t('misc.loading') })));
  let entries = [], local = false;
  try { entries = await getScores(topTab, 10); } catch { local = true; }
  if (local || (!entries.length && !cfg.allowScores)) {
    const l = P.localTop().filter((e) => topTab === 'all' || e.difficulty === topTab).slice(0, 10);
    if (l.length || local) { entries = l; local = true; }
  }
  $('#top-note').textContent = local ? t('top.local') : '';
  if (!entries.length) { body.replaceChildren(el('tr', {}, el('td', { colspan: 5, text: t('top.empty') }))); return; }
  const me = S.get('name');
  body.replaceChildren(...entries.map((e, i) => el('tr', { class: me && e.name === me ? 'me' : '' },
    el('td', { text: String(i + 1) }), el('td', { text: e.name }), el('td', { text: fmt(e.score) }),
    el('td', { text: t('diff.' + e.difficulty) }), el('td', { text: e.date ? new Date(e.date).toLocaleDateString(getLang() === 'sv' ? 'sv-SE' : 'en-GB') : '' }))));
}

// --- settings --------------------------------------------------------------------------------------

let setTab = 'general';
function buildSettings() {
  const tabs = ['general', 'look', 'audio', 'controls'];
  $('#set-tabs').replaceChildren(...tabs.map((id) => el('button', { type: 'button', class: id === setTab ? 'on' : '', text: t('settings.' + (id === 'audio' ? 'audio' : id)), onclick: () => { setTab = id; audio.sfx('click'); buildSettings(); } })));
  const body = $('#set-body');
  const row = (label, control) => el('label', { class: 'set-row' }, el('span', { text: label }), control);
  const chips = (key, values, labelKey) => {
    const box = el('div', { class: 'chips' });
    for (const v of values) box.append(el('button', { type: 'button', class: S.get(key) === v ? 'on' : '', text: t(labelKey + v), onclick: (e) => { e.preventDefault(); S.set(key, v); audio.sfx('click'); buildSettings(); } }));
    return box;
  };
  const check = (key) => el('input', { type: 'checkbox', checked: !!S.get(key), onchange: (e) => S.set(key, e.target.checked) });
  const slider = (key) => el('input', { type: 'range', min: 0, max: 100, value: S.get(key), oninput: (e) => S.set(key, +e.target.value), onchange: () => audio.sfx('ding') });
  const kids = [];
  if (setTab === 'general') {
    kids.push(row(t('settings.language'), el('select', { onchange: (e) => { setLanguage(e.target.value); buildSettings(); applyDom($('#scr-settings')); } }, ...LANGS.map((l) => el('option', { value: l, selected: l === getLang(), text: t('lang.' + l) })))));
    kids.push(row(t('settings.view'), chips('view', ['2d', '3d'], 'settings.view.')));
    kids.push(row(t('settings.touch'), chips('touch', ['auto', 'on', 'off'], 'settings.touch.')));
    kids.push(row(t('settings.demoIdle'), el('input', { type: 'number', min: 0, max: 600, value: demoIdleSecs(), onchange: (e) => S.set('demoIdle', clamp(+e.target.value || 0, 0, 600)) })));
    kids.push(row(t('settings.resetProgress'), el('button', { type: 'button', text: t('settings.resetProgress'), onclick: (e) => { e.preventDefault(); if (confirm(t('settings.resetProgress.confirm'))) { P.resetProgress(); audio.sfx('poof'); } } })));
  } else if (setTab === 'look') {
    kids.push(row(t('settings.theme'), el('select', { onchange: (e) => S.set('theme', e.target.value) }, ...['classic', 'midnight', 'neon', 'candy', 'forest', 'high-contrast'].map((th) => el('option', { value: th, selected: th === S.get('theme'), text: t('theme.' + th) })))));
    const colour = (key) => el('span', { class: 'chips' },
      el('input', { type: 'color', value: S.get(key) || (key === 'accent' ? '#ff4a6e' : '#fff8ec'), oninput: (e) => S.set(key, e.target.value) }),
      el('button', { type: 'button', text: '↺', 'aria-label': t('settings.reset'), onclick: (e) => { e.preventDefault(); S.set(key, ''); buildSettings(); } }));
    kids.push(row(t('settings.accent'), colour('accent')));
    kids.push(row(t('settings.hud'), colour('hud')));
    kids.push(row(t('settings.quality'), chips('quality', ['low', 'medium', 'high', 'ultra'], 'settings.quality.')));
    kids.push(row(t('settings.reduceMotion'), check('reduceMotion')));
    kids.push(row(t('settings.shake'), check('shake')));
    kids.push(row(t('settings.fps'), check('fps')));
  } else if (setTab === 'audio') {
    kids.push(row(t('settings.master'), slider('master')));
    kids.push(row(t('settings.music'), slider('music')));
    kids.push(row(t('settings.sfx'), slider('sfx')));
    kids.push(row(t('settings.mute'), check('mute')));
  } else {
    const keys = S.get('keys');
    const table = el('table', { class: 'keys' });
    for (const a of S.ACTIONS) {
      const cells = [0, 1].map((slot) => el('td', {}, el('button', { type: 'button', text: S.keyLabel((keys[a] || [])[slot]), onclick: (e) => {
        const b = e.currentTarget;
        b.classList.add('wait');
        b.textContent = t('settings.keys.press');
        captureNextKey((code) => {
          if (code !== 'Escape' || a === 'pause') S.bindKey(a, slot, code);
          audio.sfx('ding');
          buildSettings();
        });
      } })));
      table.append(el('tr', {}, el('td', { text: t('action.' + a) }), ...cells));
    }
    kids.push(el('p', { class: 'hint', text: t('settings.keys.hint') }));
    kids.push(table);
  }
  body.replaceChildren(...kids);
}

$('#btn-reset').addEventListener('click', () => { S.reset(); audio.sfx('poof'); buildSettings(); });

function applySettings() {
  const body = document.body;
  body.dataset.theme = S.get('theme') || cfg.defaultTheme || 'classic';
  body.style.removeProperty('--accent');
  body.style.removeProperty('--hud');
  if (S.get('accent')) body.style.setProperty('--accent', S.get('accent'));
  if (S.get('hud')) body.style.setProperty('--hud', S.get('hud'));
  body.classList.toggle('reduce-motion', !!S.get('reduceMotion'));
  renderer.view = S.get('view') === '3d' ? '3d' : '2d';
  audio.setVolumes({ master: S.get('master') / 100, music: S.get('music') / 100, sfx: S.get('sfx') / 100 });
  audio.setMuted(!!S.get('mute'));
  $('#hud-fps').hidden = !S.get('fps');
  updateTouch();
}
S.onChange(() => applySettings());

function touchWanted() {
  const m = S.get('touch');
  return m === 'on' || (m === 'auto' && hasTouch() && !pad.active);
}
function updateTouch() {
  $('#touch').hidden = !(touchWanted() && app.mode === 'play');
}

// --- help ----------------------------------------------------------------------------------------------

function buildHelp() {
  const k = (a) => el('kbd', { text: S.keyLabel((S.get('keys')[a] || [])[0]) });
  const p = (key) => el('p', { text: t(key) });
  const h = (key) => el('h3', { text: t(key) });
  const keysLine = el('p', {}, k('up'), ' ', k('left'), ' ', k('down'), ' ', k('right'), ' · ', k('pounce'), ' ', t('action.pounce'), ' · ', k('sprint'), ' ', t('action.sprint'), ' · ', k('trick'), ' ', t('action.trick'), ' · ', k('meow'), ' ', t('action.meow'), ' · ', k('pause'), ' ', t('action.pause'), ' · ', k('view'), ' ', t('action.view'));
  const goals = el('ul', { class: 'goals' }, ...['laser', 'toy', 'mouse', 'dog', 'kitten', 'rival', 'mischief', 'trick', 'treat'].map((g) => el('li', {}, el('img', { src: icon(g), alt: '' }), el('span', { text: t('goal.' + g) }))));
  $('#help-body').replaceChildren(
    p('help.intro'),
    h('help.controls'), keysLine, p('help.move'), p('help.pounce'), p('help.sprint'), p('help.trick'), p('help.meow'),
    h('help.goals'), goals, p('help.goals.text'),
    h('help.hazards'), p('help.hazards.text'),
    h('help.bosses'), p('help.bosses.text'),
    h('help.progress'), p('help.progress.text'),
    h('help.views'), p('help.views.text'),
    ...(framed ? [p('help.arcade')] : []),
  );
}

// --- runs and levels ------------------------------------------------------------------------------------

function newRun(level) {
  const d = difficulty();
  app.run = { difficulty: d, level, score: 0, lives: DIFFICULTIES[d].lives, stars: 0, started: Date.now(), breed: S.get('breed'), best: level };
  P.setRun(app.run);
  const pr = P.profile();
  if (!pr.seenIntro && level === 1) {
    P.setSeenIntro();
    playFilm('intro', () => prepareLevel());
  } else prepareLevel();
}

function continueRun() {
  app.run = P.getRun();
  if (!app.run) return show('select');
  prepareLevel();
}

function prepareLevel() {
  const L = LEVELS[app.run.level - 1];
  if (L.boss && !app.run.sawBoss?.[L.n]) {
    app.run.sawBoss = { ...(app.run.sawBoss || {}), [L.n]: true };
    P.setRun(app.run);
    playFilm('boss:' + L.boss, () => showCard());
  } else showCard();
}

function makeGame(levelN, demo) {
  const statsNow = demo ? { ...BASE_STATS, stamina: BASE_STATS.stamina + (levelN - 1) * 3, strength: BASE_STATS.strength + (levelN - 1) } : P.stats();
  const g = new Game({ level: levelN, difficulty: demo ? 'normal' : app.run.difficulty, breed: demo ? BREED_IDS[Math.floor(Math.random() * BREED_IDS.length)] : S.get('breed'), stats: statsNow, demo, collar: S.get('collar'), seed: demo ? Math.floor(Math.random() * 1e6) : 0 });
  g.spec = demo ? breedSpec(g.opts.breed, { collar: S.COLLARS[Math.floor(Math.random() * S.COLLARS.length)] }) : playerSpec();
  renderer.prepare(g, textureRes());
  return g;
}

function showCard() {
  const L = LEVELS[app.run.level - 1];
  app.game = makeGame(L.n, false);
  app.mode = 'card';
  app.resultShown = false;
  audio.play(musicFor(L), L.seed);
  $('#card-level').textContent = t('level.n', { n: L.n }) + ' · ' + t('diff.' + app.run.difficulty);
  $('#card-name').textContent = levelName(L.n);
  $('#card-scene').textContent = t('scene.' + L.scene);
  $('#card-goals').replaceChildren(...goalItems(L));
  $('#card-hazards').textContent = L.hazards.length ? `${t('hazard.title')}: ${L.hazards.map((h) => t('hazard.' + h)).join(', ')}` : '';
  showHud(false);
  show('card', false);
  app.stack = [];
}

$('#btn-go').addEventListener('click', () => startPlay());

function startPlay() {
  audio.sfx('select');
  hideScreens();
  app.mode = 'play';
  showHud(true);
  buildHudGoals();
  updateTouch();
}

function pause() {
  if (app.mode !== 'play') return;
  app.mode = 'paused';
  audio.sfx('click');
  app.stack = [];
  show('pause', false);
  updateTouch();
}

function resume() {
  if (app.mode !== 'paused') return;
  hideScreens();
  app.mode = 'play';
  app.last = performance.now();
  updateTouch();
}

$('#btn-pause').addEventListener('click', () => pause());
$('#btn-resume').addEventListener('click', () => resume());
$('#btn-restart').addEventListener('click', () => { hideScreens(); showCard(); });
$('#btn-quit').addEventListener('click', () => { P.setRun(app.run); toMenu(); });

// --- results -----------------------------------------------------------------------------------------

function onEnd(won) {
  const g = app.game;
  const L = LEVELS[app.run.level - 1];
  const box = $('#res-buttons');
  $('#res-submit').hidden = true;
  $('#res-msg').textContent = '';
  $('#res-table').replaceChildren();
  $('#res-xp').replaceChildren();
  $('#res-stars').replaceChildren();
  if (won) {
    const tb = g.timeBonus || 0, hb = g.heartBonus || 0;
    app.run.score += g.score;
    app.run.stars += g.stars || 0;
    const res = P.winLevel(L.n, g.score, g.stars || 1);
    $('#res-title').textContent = L.boss ? t('win.boss') : t('win.title');
    $('#res-stars').append(stars(g.stars || 1));
    $('#res-text').textContent = levelName(L.n);
    const tr = (k, v, cls) => el('tr', { class: cls || '' }, el('td', { text: t(k) }), el('td', { text: fmt(v) }));
    $('#res-table').append(tr('win.score', g.score - tb - hb), tr('win.time', tb), tr('win.hearts', hb), tr('win.total', app.run.score, 'total'));
    $('#res-xp').append(el('div', { text: t('win.xp', { xp: fmt(res.gainedXp) }) }), el('div', { text: t('win.levelup') }), ...(res.rankUp ? [el('div', { text: t('win.rankup', { rank: t(res.rankUp) }) })] : []));
    if (res.rankUp) setTimeout(() => audio.sfx('levelup'), 900);
    if (L.n >= MAX_LEVEL) {
      app.run.level = MAX_LEVEL + 1;
      app.run.best = MAX_LEVEL;
      P.setRun(null);
      box.replaceChildren(el('button', { type: 'button', class: 'primary', text: t('menu.next'), onclick: () => playFilm('ending', () => gameOver(true)) }));
    } else {
      app.run.level = L.n + 1;
      app.run.best = Math.max(app.run.best, app.run.level);
      P.setRun(app.run);
      box.replaceChildren(
        el('button', { type: 'button', class: 'primary', text: t('menu.next'), onclick: () => { audio.sfx('select'); prepareLevel(); } }),
        el('button', { type: 'button', text: t('menu.quit'), onclick: () => toMenu() }));
    }
  } else {
    app.run.lives--;
    $('#res-title').textContent = t('lose.title');
    $('#res-text').textContent = t(g.lostReason === 'time' ? 'lose.time' : 'lose.hearts');
    if (app.run.lives > 0) {
      P.setRun(app.run);
      $('#res-xp').append(el('div', { text: t('lose.lives', { n: app.run.lives }) }));
      box.replaceChildren(
        el('button', { type: 'button', class: 'primary', text: t('menu.retry'), onclick: () => { audio.sfx('select'); showCard(); } }),
        el('button', { type: 'button', text: t('menu.quit'), onclick: () => toMenu() }));
    } else {
      P.setRun(null);
      gameOver(false);
      return;
    }
  }
  showHud(false);
  app.mode = 'result';
  app.stack = [];
  show('result', false);
}

function gameOver(victory) {
  const run = app.run;
  if (victory) { app.mode = 'result'; audio.play('title', 7); }
  $('#res-title').textContent = victory ? t('end.title') : t('over.title');
  $('#res-stars').replaceChildren();
  $('#res-text').textContent = t('over.score', { score: fmt(run.score) });
  $('#res-table').replaceChildren();
  $('#res-xp').replaceChildren();
  $('#res-name').value = S.get('name') || '';
  $('#res-name').placeholder = t('misc.anonymous');
  $('#res-submit').hidden = run.score <= 0;
  $('#btn-submit').disabled = false;
  $('#res-buttons').replaceChildren(
    el('button', { type: 'button', class: run.score > 0 ? '' : 'primary', text: t('menu.newrun'), onclick: () => { audio.sfx('select'); show('select'); } }),
    el('button', { type: 'button', text: t('menu.quit'), onclick: () => toMenu() }));
  showHud(false);
  app.stack = [];
  show('result', false);
}

$('#btn-submit').addEventListener('click', async () => {
  const run = app.run;
  const name = ($('#res-name').value || '').trim() || t('misc.anonymous');
  S.set('name', name);
  $('#btn-submit').disabled = true;
  const entry = { name, score: Math.round(run.score), level: clamp(run.best || run.level, 1, MAX_LEVEL), difficulty: run.difficulty, cat: run.breed, stars: clamp(run.stars, 0, MAX_LEVEL * 3), durationSec: clamp(Math.round((Date.now() - run.started) / 1000), 0, 86400), demo: false };
  try {
    if (!cfg.allowScores) throw new Error('scores off');
    const r = await submitScore(entry);
    $('#res-msg').textContent = r.rank ? t('over.saved', { rank: r.rank }) : '';
    audio.sfx('applause');
  } catch {
    const rank = P.addLocalScore({ ...entry, date: new Date().toISOString() });
    $('#res-msg').textContent = t('over.offline') + (rank ? ' #' + rank : '');
  }
  topTab = run.difficulty;
});

// --- HUD ---------------------------------------------------------------------------------------------

function showHud(on) {
  $('#hud').hidden = !on;
  $('#hud-demo').hidden = app.mode !== 'demo';
}

function buildHudGoals() {
  const g = app.game;
  const L = g.level;
  $('#hud-level').textContent = t('hud.level', { n: L.n });
  $('#hud-name').textContent = levelName(L.n);
  $('#hud-goals').replaceChildren(...goalItems(L, g.progress, true));
  $('#hud-boss').hidden = !g.boss;
  if (g.boss) $('#hud-bossname').textContent = t('boss.' + g.boss.id);
  app.hud = {};
}

function setText(key, sel, v) {
  if (app.hud[key] === v) return;
  app.hud[key] = v;
  $(sel).textContent = v;
}

function updateHud() {
  const g = app.game;
  if (!g || $('#hud').hidden) return;
  const p = g.player;
  const tl = Math.max(0, Math.ceil(g.timeLeft));
  setText('time', '#hud-time', `${Math.floor(tl / 60)}:${String(tl % 60).padStart(2, '0')}`);
  const low = tl <= 10 && g.state === 'play';
  if (app.hud.low !== low) { app.hud.low = low; $('#hud-time').classList.toggle('low', low); }
  const score = (app.mode === 'demo' ? 0 : app.run ? app.run.score : 0) + g.score;
  setText('score', '#hud-score', fmt(score));
  setText('combo', '#hud-combo', g.combo > 1 ? t('hud.combo', { n: g.combo }) : '');
  const hearts = `${p.hearts}/${p.heartsMax}`;
  if (app.hud.hearts !== hearts) {
    app.hud.hearts = hearts;
    const box = $('#hud-hearts');
    box.replaceChildren(...Array.from({ length: p.heartsMax }, (_, i) => el('span', { class: i < p.hearts ? '' : 'off', text: '♥' })));
  }
  setText('lives', '#hud-lives', app.mode === 'demo' ? '∞' : String(app.run ? app.run.lives : 0));
  const st = Math.round((p.stamina / p.staminaMax) * 100);
  if (app.hud.st !== st) {
    app.hud.st = st;
    $('#hud-stamina').style.width = st + '%';
    $('.stamina').classList.toggle('low', st < 25);
  }
  const prog = JSON.stringify(g.progress);
  if (app.hud.prog !== prog) {
    app.hud.prog = prog;
    for (const li of $$('#hud-goals li')) {
      const k = li.dataset.goal, n = g.goals[k], d = Math.min(g.progress[k] || 0, n);
      const ns = li.querySelector('.n');
      if (ns) ns.textContent = `${d}/${n}`;
      li.classList.toggle('done', d >= n);
    }
  }
  if (g.boss) {
    const hp = Math.round((g.boss.hp / g.boss.hpMax) * 100);
    if (app.hud.hp !== hp) { app.hud.hp = hp; $('#hud-bosshp').style.width = hp + '%'; }
  }
}

// --- menu background, demo, films ------------------------------------------------------------------------

function attractLevel() {
  const pr = P.profile();
  const max = Math.max(4, Math.min(MAX_LEVEL, pr.unlocked + 2));
  return 1 + Math.floor(Math.random() * max);
}

function toMenu() {
  app.mode = 'menu';
  app.idle = 0;
  app.game = null;
  showHud(false);
  updateTouch();
  app.stack = [];
  show('title', false);
  newAttract();
  audio.play('title', 7);
}

function newAttract() {
  app.bg = makeGame(attractLevel(), true);
  app.bgT = 0;
}

function startDemo() {
  app.mode = 'demo';
  hideScreens();
  newDemoGame();
}

function newDemoGame() {
  const n = 1 + Math.floor(Math.random() * MAX_LEVEL);
  app.game = makeGame(n, true);
  app.demoT = 0;
  showHud(true);
  buildHudGoals();
  audio.play(musicFor(app.game.level), app.game.level.seed);
}

function stopDemo() {
  if (app.mode !== 'demo') return;
  toMenu();
}

function playFilm(kind, done) {
  const hero = playerSpec();
  app.film = new Film(kind, hero);
  app.filmDone = done;
  app.prevMode = app.mode;
  app.mode = 'film';
  hideScreens();
  showHud(false);
  updateTouch();
  $('#film-ui').hidden = false;
  if (kind === 'intro' || kind === 'ending') audio.play('title', kind === 'ending' ? 40 : 3);
  else audio.play('boss', 99);
}

function endFilm() {
  $('#film-ui').hidden = true;
  const fn = app.filmDone;
  app.film = null;
  app.filmDone = null;
  if (fn) fn();
}
$('#btn-skip').addEventListener('click', (e) => { e.stopPropagation(); endFilm(); });
canvas.addEventListener('pointerdown', () => { if (app.mode === 'film' && app.film) { app.film.next(); if (app.film.done) endFilm(); } });

// --- input -------------------------------------------------------------------------------------------

onAction((a, down, e) => {
  if (!down) return;
  app.idle = 0;
  audio.unlock();
  if (app.mode === 'demo') { stopDemo(); return; }
  if (app.mode === 'film') {
    if (a === 'pause' || a === 'key:Escape') endFilm();
    else if (app.film) { app.film.next(); if (app.film.done) endFilm(); }
    return;
  }
  if (a === 'view') {
    S.set('view', renderer.view === '3d' ? '2d' : '3d');
    reprepare();
    return;
  }
  if (app.mode === 'play') {
    if (a === 'pause') pause();
    else if (a.startsWith('key:Digit')) { const n = +a.slice(9); if (n >= 1 && n <= 4) app.trickN = n; }
    return;
  }
  if (app.mode === 'paused' && app.screen === 'pause' && a === 'pause') { resume(); return; }
  // menus
  const scr = app.screen && $('#scr-' + app.screen);
  if (!scr) return;
  const dir = { up: 'up', down: 'down', left: 'left', right: 'right', 'pad:up': 'up', 'pad:down': 'down', 'pad:left': 'left', 'pad:right': 'right', 'stick:up': 'up', 'stick:down': 'down', 'stick:left': 'left', 'stick:right': 'right' }[a];
  if (dir) { navigate(scr, dir); return; }
  if (a === 'pounce' || a === 'pad:a') {
    const f = document.activeElement;
    if (f && scr.contains(f) && f.click) { e?.preventDefault?.(); f.click(); }
    return;
  }
  if (a === 'pause' || a === 'pad:b' || a === 'pad:back') {
    if (app.screen === 'title') { if (framed && a === 'pad:back') exitGame(cfg.exitUrl); return; }
    if (app.screen === 'card') { toMenu(); return; }
    if (app.screen === 'result') return;
    back();
  }
});

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-go]');
  if (b) go(b.dataset.go);
  else if (e.target.closest('[data-back]')) back();
});
['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach((ev) => window.addEventListener(ev, () => {
  app.idle = 0;
  audio.unlock();
  if (app.mode === 'demo' && ev !== 'keydown') stopDemo();
}, { passive: true }));

document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
window.addEventListener('blur', () => pause());

// --- frame loop ------------------------------------------------------------------------------------------

let lastW = 0, lastH = 0;
function resize() {
  const q = S.QUALITY[S.get('quality')] || 1;
  const dpr = Math.min(window.devicePixelRatio || 1, 3) * q;
  let w = Math.round(innerWidth * dpr), h = Math.round(innerHeight * dpr);
  // pixel budget per quality: vector art scales up cleanly, so big TVs
  // render at a lower resolution unless Ultra is chosen
  const max = { low: 1280 * 720, medium: 1920 * 1080, high: 2560 * 1440, ultra: 3840 * 2160 }[S.get('quality')] || 2560 * 1440;
  if (w * h > max) { const k = Math.sqrt(max / (w * h)); w = Math.round(w * k); h = Math.round(h * k); }
  if (w !== lastW || h !== lastH) {
    canvas.width = w; canvas.height = h;
    const grew = w > lastW * 1.3;
    lastW = w; lastH = h;
    if (grew) reprepare();
  }
}

/** The renderer keeps one scene's textures: repaint them for the game on screen. */
function reprepare() {
  const g = app.mode === 'menu' ? app.bg : app.game || app.bg;
  if (g) renderer.prepare(g, textureRes());
}

function textureRes() {
  const q = S.QUALITY[S.get('quality')] || 1;
  return clamp((canvas.width || innerWidth) / 1300, 0.45, 2.6) * Math.min(1.2, q);
}

function handleEvents(g, sound) {
  for (const e of g.events) {
    if (e.type === 'sfx' && sound) audio.sfx(e.id);
    else if (e.type === 'goaldone' && sound) audio.sfx('ding');
    else if (e.type === 'end' && g === app.game && app.mode === 'play') app.endAt = performance.now() + (e.won ? 1900 : 1600);
  }
}

function drawGame(g, dt) {
  if (!S.get('shake')) g.events = g.events.filter((e) => e.type !== 'shake');
  renderer.draw(g, dt, { playerSpec: g.spec, reduceMotion: !!S.get('reduceMotion'), readyText: t('hud.ready') });
  g.events.length = 0;
}

let frameErrors = 0;
function frame(now) {
  requestAnimationFrame(frame);
  try {
    step(now);
  } catch (e) {
    // never let one bad frame stop the game; report the first few
    if (frameErrors++ < 5) console.error(e);
  }
}

function step(now) {
  const dt = Math.min(0.05, (now - app.last) / 1000);
  app.last = now;
  pollPads();
  resize();
  const cw = canvas.width, ch = canvas.height;
  switch (app.mode) {
    case 'film':
      if (app.film) {
        app.film.update(dt);
        app.film.draw(ctx, cw, ch);
        if (app.film.done) endFilm();
      }
      break;
    case 'menu': {
      const g = app.bg;
      if (g) {
        g.update(dt, g.autopilot());
        handleEvents(g, false);
        drawGame(g, dt);
        app.bgT += dt;
        if ((g.state !== 'play' && g.state !== 'intro' && g.endT > 2.5) || app.bgT > 50) newAttract();
      }
      drawPreview(dt);
      app.idle += dt;
      const lim = demoIdleSecs();
      if (lim > 0 && app.idle > lim && app.screen === 'title') startDemo();
      break;
    }
    case 'demo': {
      const g = app.game;
      g.update(dt, g.autopilot());
      handleEvents(g, true);
      drawGame(g, dt);
      updateHud();
      app.demoT += dt;
      if ((g.state !== 'play' && g.state !== 'intro' && g.endT > 3) || app.demoT > 75) newDemoGame();
      break;
    }
    case 'play': {
      const g = app.game;
      const inp = gameInput();
      inp.trickN = app.trickN;
      app.trickN = 0;
      g.update(dt, inp);
      handleEvents(g, true);
      drawGame(g, dt);
      updateHud();
      if (app.endAt && now >= app.endAt) { app.endAt = 0; onEnd(g.state === 'won'); }
      break;
    }
    case 'result': {
      const g = app.game;
      if (g) {
        g.update(dt, { mx: 0, my: 0 });
        handleEvents(g, false);
        drawGame(g, dt);
      } else if (app.bg) drawGame(app.bg, 0);
      break;
    }
    case 'card':
    case 'paused':
      if (app.game) drawGame(app.game, 0);
      drawPreview(dt);
      break;
    default:
      ctx.fillStyle = '#2a1446';
      ctx.fillRect(0, 0, cw, ch);
  }
  // fps
  if (S.get('fps')) {
    app.fps.n++; app.fps.t += dt;
    if (app.fps.t >= 0.5) { app.fps.v = Math.round(app.fps.n / app.fps.t); app.fps.n = 0; app.fps.t = 0; $('#hud-fps').textContent = `${app.fps.v} fps · ${cw}×${ch}`; }
  }
}

// --- boot ----------------------------------------------------------------------------------------------

async function boot() {
  setLang(S.get('lang') || detectLang());
  applyDom();
  cfg = { ...cfg, ...(await getConfig()) };
  // server defaults for whatever the player has not chosen yet
  if (!S.isSet('theme') && cfg.defaultTheme) S.get().theme = cfg.defaultTheme;
  if (!S.isSet('music') && typeof cfg.musicVolume === 'number') S.get().music = cfg.musicVolume;
  if (!S.isSet('sfx') && typeof cfg.sfxVolume === 'number') S.get().sfx = cfg.sfxVolume;
  applySettings();
  setupTouch($('#touch'));
  resize();
  // query flags: ?demo=1 starts the demo, ?level=N&difficulty=x jumps into a level (for kiosks/tests)
  const q = new URLSearchParams(location.search);
  toMenu();
  if (q.get('lang') && LANGS.includes(q.get('lang'))) { setLanguage(q.get('lang')); show('title', false); }
  if (q.get('view')) S.set('view', q.get('view') === '3d' ? '3d' : '2d');
  if (q.get('demo') === '1') startDemo();
  else if (q.get('level')) {
    const n = clamp(+q.get('level') || 1, 1, MAX_LEVEL);
    if (q.get('difficulty') && DIFFICULTIES[q.get('difficulty')]) S.set('difficulty', q.get('difficulty'));
    app.run = { difficulty: difficulty(), level: n, score: 0, lives: DIFFICULTIES[difficulty()].lives, stars: 0, started: Date.now(), breed: S.get('breed'), best: n };
    showCard();
  } else if (q.get('screen')) show(q.get('screen'), false);
  app.last = performance.now();
  requestAnimationFrame(frame);
  window.__lc = { app, renderer, S, P }; // handy for debugging and screenshots
}

boot();

