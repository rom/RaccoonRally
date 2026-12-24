// DOM overlay: menus, briefing cards, results, top 10, settings (including key
// rebinding), help, and the in-game HUD. Every screen is keyboard, gamepad and
// touch friendly; the active screen's back action runs on Esc / B / Start.

import { el, clamp, fmtInt } from './util.js';
import { t, getLang, LANGS } from './i18n.js';
import { store, ACTIONS, THEMES, keyLabel } from './settings.js';
import { input } from './input.js';
import { audio } from './audio.js';
import { mountFlags, showFlags } from './langflags.js';
import { LEVELS, DIFF_ORDER, DIFFICULTIES } from './game/levels.js';
import { PERSONAS, PERSONA } from './game/personas.js';
import { drawRaccoon } from './art/raccoon.js';

const $ = (s) => document.querySelector(s);
const root = () => $('#ui');
let app = null;
let current = null; // { name, back, node, redraw }
const stack = [];

export function initUI(a) {
  app = a;
  mountFlags({ en: t('lang.en'), sv: t('lang.sv') }, (l) => { audio.sfx('select'); app.setLang(l); });
}
// Build the current screen again, after a change of language.
export function redraw() { current?.redraw?.(); }
export function screenName() { return current?.name || null; }

function btn(label, onclick, cls = '') {
  return el('button', { type: 'button', class: `btn ${cls}`, onclick: (e) => { audio.sfx('select'); onclick(e); } }, label);
}

export function show(name, node, back = null, opts = {}) {
  const r = root();
  if (!opts.keep) { r.innerHTML = ''; stack.length = 0; } else if (current) { current.node.classList.add('hidden'); stack.push(current); }
  r.append(node);
  current = { name, node, back, redraw: opts.redraw };
  showFlags(true);
  focusFirst(node);
}

export function closeTop() {
  if (!current) return;
  current.node.remove();
  current = stack.pop() || null;
  if (current) { current.node.classList.remove('hidden'); focusFirst(current.node); }
}

export function clear() { root().innerHTML = ''; current = null; stack.length = 0; showFlags(false); }

function focusables(node = current?.node) {
  if (!node) return [];
  return [...node.querySelectorAll('button:not([disabled]), select, input, [tabindex="0"]')].filter((e) => e.offsetParent !== null);
}
function focusFirst(node) {
  requestAnimationFrame(() => {
    const pref = node.querySelector('.sel, .on.lvl, .char.on, .primary') || focusables(node)[0];
    if (pref && input.lastDevice !== 'touch') pref.focus({ preventScroll: false });
  });
}

// Menu navigation with the game's actions (keyboard arrows, WASD, d-pad).
export function navigate(inp) {
  if (!current || input.capture) return;
  const f = focusables();
  if (!f.length) return;
  const a = document.activeElement;
  const formField = a && /INPUT|SELECT/.test(a.tagName) && a.type !== 'checkbox';
  let i = f.indexOf(a);
  const grid = a && (a.classList.contains('lvl') || a.classList.contains('char'));
  const move = (d) => { i = i < 0 ? 0 : (i + d + f.length) % f.length; f[i].focus(); f[i].scrollIntoView?.({ block: 'nearest' }); audio.sfx('click'); };
  if (inp.pressed('down')) {
    if (grid) { const cols = gridCols(a); move(cols); } else move(1);
  } else if (inp.pressed('up')) {
    if (grid) { const cols = gridCols(a); move(-cols); } else move(-1);
  } else if (!formField && inp.pressed('right')) move(1);
  else if (!formField && inp.pressed('left')) move(-1);
  if (inp.pressed('jump') && a && f.includes(a)) {
    if (a.type === 'checkbox') { a.checked = !a.checked; a.dispatchEvent(new Event('change')); } else if (a.tagName === 'BUTTON') a.click();
  }
  if (inp.pressed('pause') || inp.pressed('special')) {
    if (current.back) { audio.sfx('back'); current.back(); }
  }
}
function gridCols(a) {
  const p = a.parentElement; const kids = [...p.children];
  const top = kids[0].offsetTop; let n = 0;
  for (const k of kids) { if (k.offsetTop !== top) break; n++; }
  return Math.max(1, n);
}

// ---------------------------------------------------------------------------
// toast + HUD

let toastT = null;
export function toast(msg, ms = 3200) {
  const e = $('#toast'); e.textContent = msg; e.classList.remove('hidden');
  clearTimeout(toastT); toastT = setTimeout(() => e.classList.add('hidden'), ms);
}

const hud = {};
export function buildHud() {
  const h = $('#hud');
  h.innerHTML = '';
  hud.hpCard = el('div', { class: 'hud-card' }, el('span', { class: 'lbl', text: t('hud.hp') }), el('div', { class: 'meter hp' }, hud.hp = el('i')));
  hud.stCard = el('div', { class: 'hud-card' }, hud.stLbl = el('span', { class: 'lbl', text: t('hud.stamina') }), el('div', { class: 'meter st' }, hud.st = el('i')));
  hud.obCard = el('div', { class: 'hud-card' }, hud.obLbl = el('span', { class: 'lbl', text: t('hud.objective') }), hud.ob = el('b'), el('div', { class: 'meter ob' }, hud.obBar = el('i')));
  hud.tmCard = el('div', { class: 'hud-card' }, el('span', { class: 'lbl', text: t('hud.time') }), hud.tm = el('b'));
  hud.scCard = el('div', { class: 'hud-card' }, el('span', { class: 'lbl', text: t('hud.score') }), hud.sc = el('b'));
  hud.lvCard = el('div', { class: 'hud-card' }, el('span', { class: 'lbl', text: t('hud.level') }), hud.lv = el('b'));
  hud.liCard = el('div', { class: 'hud-card' }, el('span', { class: 'lbl', text: t('hud.lives') }), hud.li = el('b'));
  hud.fps = el('div', { class: 'hud-card hud-fps' });
  hud.fps.style.position = 'absolute'; hud.fps.style.right = '1em'; hud.fps.style.bottom = '1em';
  hud.top = el('div', { class: 'hud-top' }, hud.lvCard, hud.hpCard, hud.stCard, hud.obCard, hud.tmCard, hud.scCard, hud.liCard);
  hud.boss = el('div', { class: 'hud-boss hidden' }, hud.bossName = el('div', { class: 'hud-card' }), el('div', { class: 'meter boss' }, hud.bossBar = el('i')));
  hud.msg = el('div', { class: 'hud-msg hidden' });
  hud.demo = el('div', { class: 'demo-banner hidden' });
  h.append(hud.top, hud.boss, hud.msg, hud.demo, hud.fps);
}

const fmtTime = (s) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const vis = (e, on) => e.classList.toggle('hidden', !on);

export function updateHud(h, g) {
  if (!hud.top) return;
  vis(hud.hpCard, h.hp != null); if (h.hp != null) hud.hp.style.width = `${clamp(h.hp, 0, 1) * 100}%`;
  vis(hud.stCard, h.st != null); if (h.st != null) { hud.st.style.width = `${clamp(h.st, 0, 1) * 100}%`; hud.stLbl.textContent = h.fpv ? t('hud.speed') : h.hp == null ? t('hud.belly') : t('hud.stamina'); }
  vis(hud.obCard, !!h.obj); if (h.obj) { hud.ob.textContent = h.obj; hud.obBar.style.width = `${clamp(h.objP || 0, 0, 1) * 100}%`; }
  vis(hud.tmCard, !!h.timeMax); if (h.timeMax) { hud.tm.textContent = fmtTime(h.time); hud.tm.style.color = h.time < 10 ? 'var(--bad)' : ''; }
  hud.sc.textContent = fmtInt((g.run?.score || 0) + Math.round((h.points || 0) * (g.diff?.mul || 1)));
  hud.lv.textContent = `${g.level?.n ?? ''}`;
  hud.li.textContent = g.demo ? '∞' : '♥'.repeat(Math.max(0, g.run?.lives || 0)) || '—';
  vis(hud.boss, !!h.boss); if (h.boss) { hud.bossName.textContent = h.boss.name; hud.bossBar.style.width = `${clamp(h.boss.hp, 0, 1) * 100}%`; }
  vis(hud.fps, !!store.settings.fps); if (store.settings.fps) hud.fps.textContent = `${Math.round(g.fpsAvg || 0)} fps`;
  vis(hud.demo, !!g.demo); if (g.demo) hud.demo.textContent = t('demo.banner');
}

let msgT = null;
export function hudMessage(msg, sub, ms = 1600) {
  if (!hud.msg) return;
  hud.msg.innerHTML = '';
  hud.msg.append(msg); if (sub) hud.msg.append(el('span', { class: 'hud-sub', text: sub }));
  hud.msg.classList.remove('hidden');
  // restart the pop animation
  hud.msg.style.animation = 'none'; void hud.msg.offsetWidth; hud.msg.style.animation = '';
  clearTimeout(msgT); msgT = setTimeout(() => hud.msg.classList.add('hidden'), ms);
}
export function hideHudMessage() { hud.msg?.classList.add('hidden'); }

// ---------------------------------------------------------------------------
// portraits

function portrait(look, size = 220, anim = 'idle', tm = 0.4) {
  const c = el('canvas', { width: size, height: size });
  const x = c.getContext('2d');
  const g = x.createRadialGradient(size / 2, size * 0.55, size * 0.05, size / 2, size * 0.55, size * 0.6);
  g.addColorStop(0, 'rgba(255,255,255,0.18)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, size, size);
  drawRaccoon(x, { x: size / 2, y: size * 0.9, s: size / (110 * (look.size || 1)) * 0.95, anim, t: tm, look, facing: 1 });
  return c;
}

// Animated portrait for the character detail panel.
let liveRaf = 0;
function livePortrait(look) {
  const size = 360;
  const c = el('canvas', { width: size, height: size });
  const x = c.getContext('2d');
  const anims = ['idle', 'taunt', 'cheer', 'wave', 'dance'];
  const t0 = performance.now();
  cancelAnimationFrame(liveRaf);
  const draw = (now) => {
    if (!c.isConnected) return;
    const tm = (now - t0) / 1000;
    const anim = anims[Math.floor(tm / 2.5) % anims.length];
    x.clearRect(0, 0, size, size);
    const g = x.createRadialGradient(size / 2, size * 0.6, 10, size / 2, size * 0.6, size * 0.6);
    g.addColorStop(0, 'rgba(255,190,90,0.25)'); g.addColorStop(1, 'rgba(255,190,90,0)');
    x.fillStyle = g; x.fillRect(0, 0, size, size);
    drawRaccoon(x, { x: size / 2, y: size * 0.88, s: size / (120 * (look.size || 1)) * 0.95, anim, move: -1, t: tm, look, facing: 1 });
    liveRaf = requestAnimationFrame(draw);
  };
  liveRaf = requestAnimationFrame(draw);
  return c;
}

// ---------------------------------------------------------------------------
// screens

export function titleScreen() {
  const run = store.loadRun();
  const menu = el('div', { class: 'menu' },
    run ? btn(t('menu.continue', { n: run.level }), () => app.continueRun(), 'primary sel') : null,
    btn(t('menu.play'), () => charScreen(), run ? '' : 'primary sel'),
    btn(t('menu.levels'), () => mapScreen()),
    btn(t('menu.top10'), () => topScreen()),
    btn(t('menu.settings'), () => settingsScreen()),
    btn(t('menu.help'), () => helpScreen()),
    btn(t('menu.intro'), () => app.playFilm('intro')),
    btn(t('menu.demo'), () => app.startDemo()),
    app.canQuit() ? btn(t('menu.quit'), () => app.quitToArcade()) : null,
  );
  const node = el('div', { class: 'screen' },
    el('div', { class: 'title-wrap' },
      el('h1', { class: 'logo' }, 'RACCOON', el('span', { text: 'RALLY' })),
      el('div', { class: 'tagline', text: t('tagline') })),
    el('div', { class: 'title-menu' }, menu),
    el('div', { class: 'muted', style: { position: 'absolute', left: '1em', bottom: '0.8em', fontSize: '0.8em' }, text: `v${app.config.version || 'dev'} · ${t(`diff.${store.settings.difficulty}`)}` }),
  );
  show('title', node, app.canQuit() ? () => app.quitToArcade() : null, { redraw: titleScreen });
}

export function charScreen(onPick, sel = store.profile.raccoon || 'rocco') {
  const detail = el('div', { class: 'char-detail' });
  const renderDetail = () => {
    const p = PERSONA[sel];
    detail.innerHTML = '';
    const stats = el('div', {}, el('h3', { text: t(`persona.${p.id}.name`) }), el('p', { class: 'muted', text: t(`persona.${p.id}.title`) }), el('p', { text: t(`persona.${p.id}.bio`) }),
      ...Object.entries(p.stats).map(([k, v]) => el('div', { class: 'stat' }, el('span', { text: t(`stat.${k}`) }), el('div', { class: 'bar' }, el('i', { style: { width: `${v * 10}%` } })))),
      el('p', {}, el('b', { text: `${t('stat.special')}: ` }), t(`special.${p.special}`)),
      el('p', { class: 'quote', text: `“${t(`persona.${p.id}.quip`)}”` }));
    detail.append(livePortrait(p.look), stats);
  };
  const grid = el('div', { class: 'chars' }, PERSONAS.map((p) => {
    const b = el('button', { type: 'button', class: `char ${p.id === sel ? 'on' : ''}`, 'aria-label': t(`persona.${p.id}.name`) }, portrait(p.look, 200), el('div', { class: 'nm', text: t(`persona.${p.id}.name`) }));
    const pick = () => { sel = p.id; grid.querySelectorAll('.char').forEach((c) => c.classList.toggle('on', c === b)); renderDetail(); audio.sfx('chitter', { pitch: p.voice }); };
    b.addEventListener('focus', pick);
    b.addEventListener('click', () => { pick(); });
    return b;
  }));
  renderDetail();
  const go = () => { store.profile.raccoon = sel; store.saveProfile(); if (onPick) onPick(sel); else app.newRun(sel, app.config.startLevel || 1); };
  const node = el('div', { class: 'screen dim' }, el('div', { class: 'panel wide' },
    el('h2', { text: t('chars.title') }), grid, detail,
    el('div', { class: 'row', style: { marginTop: '1em' } }, btn(t('ui.back'), () => titleScreen()), btn(t('chars.go'), go, 'primary'))));
  show('chars', node, () => titleScreen(), { redraw: () => charScreen(onPick, sel) });
}

function badgeFor(L) {
  const v = L.view === 'fpv' ? ['fpv', t('badge.fpv')] : L.view === 'mini' ? ['d2', t('badge.mini')] : ['d2', t('badge.2d')];
  return el('span', {}, el('span', { class: `badge ${v[0]}`, text: v[1] }), el('span', { class: 'badge', text: t(`env.${L.env}`) }), el('span', { class: 'badge', text: t(`mission.${L.type}`) }), L.boss ? el('span', { class: 'badge boss', text: L.mega ? t('badge.mega') : t('badge.boss') }) : null);
}

export function mapScreen() {
  const P = store.profile;
  const max = app.config.unlockAll ? 40 : Math.max(1, P.unlocked || 1);
  const info = el('div', { class: 'lvl-info' });
  let selN = Math.min(max, 40);
  const setInfo = (L) => {
    selN = L.n;
    info.innerHTML = '';
    const best = P.best?.[L.n];
    info.append(el('h3', { text: `${t('hud.level')} ${L.n}: ${t(`level.${L.n}.title`)}` }), badgeFor(L), el('p', { text: t(`level.${L.n}.brief`) }), best ? el('p', { class: 'muted', text: `${t('map.best')}: ${fmtInt(best)}` }) : '');
  };
  const grid = el('div', { class: 'levels' }, LEVELS.map((L) => {
    const cls = ['lvl', L.mega ? 'mega' : L.boss ? 'boss' : '', P.best?.[L.n] ? 'done' : '', L.n === selN ? 'on' : ''].join(' ');
    const b = el('button', { type: 'button', class: cls, disabled: L.n > max, 'aria-label': `${t('hud.level')} ${L.n}` }, String(L.n), el('small', { text: L.view === 'fpv' ? 'FPV' : L.view === 'mini' ? '♪' : '2D' }));
    b.addEventListener('focus', () => setInfo(L));
    b.addEventListener('mouseenter', () => setInfo(L));
    b.addEventListener('click', () => { audio.sfx('select'); charScreen((r) => app.newRun(r, L.n)); });
    return b;
  }));
  setInfo(LEVELS[selN - 1]);
  const node = el('div', { class: 'screen dim' }, el('div', { class: 'panel wide' },
    el('h2', { text: t('map.title') }), el('p', { class: 'muted', text: t('map.help') }), grid, info,
    el('div', { class: 'row', style: { marginTop: '1em' } }, btn(t('ui.back'), () => titleScreen()))));
  show('map', node, () => titleScreen(), { redraw: mapScreen });
}

export function briefScreen(L, run, onGo) {
  const D = t(`diff.${run.difficulty}`);
  const tips = el('p', { class: 'muted', text: t(`tip.${L.view === 'fpv' ? 'fpv' : L.type}`, { jump: app.keyName('jump'), attack: app.keyName('attack'), special: app.keyName('special'), interact: app.keyName('interact') }) });
  const node = el('div', { class: 'screen dim' }, el('div', { class: 'panel' },
    el('p', { class: 'muted', text: `${t('hud.level')} ${L.n} / 40 · ${D}` }),
    el('h2', { text: t(`level.${L.n}.title`) }), badgeFor(L),
    el('p', { text: t(`level.${L.n}.brief`) }), tips,
    el('div', { class: 'row', style: { marginTop: '1em' } }, btn(t('ui.menu'), () => app.quitToMenu()), btn(t('brief.go'), onGo, 'primary sel'))));
  show('brief', node, () => app.quitToMenu(), { redraw: () => briefScreen(L, run, onGo) });
}

export function pauseScreen() {
  const node = el('div', { class: 'screen dim' }, el('div', { class: 'panel' },
    el('h2', { text: t('pause.title') }),
    el('div', { class: 'menu' },
      btn(t('pause.resume'), () => app.resume(), 'primary sel'),
      btn(t('pause.restart'), () => app.restartLevel()),
      btn(t('menu.settings'), () => settingsScreen(true)),
      btn(t('menu.help'), () => helpScreen(true)),
      btn(t('pause.quit'), () => app.quitToMenu()),
      app.canQuit() ? btn(t('menu.quit'), () => app.quitToArcade()) : null)));
  show('pause', node, () => app.resume(), { redraw: pauseScreen });
}

export function resultsScreen(r) {
  const lines = el('div', { class: 'lines' });
  const add = (k, v, cls) => lines.append(el('span', { class: cls, text: k }), el('b', { class: cls, text: v }));
  const d = r.done;
  if (d.food) add(t('res.food'), d.food);
  if (d.chaos) add(t('res.chaos'), `${d.chaos}%`);
  if (d.kos) add(t('res.kos'), d.kos);
  if (r.place) add(t('res.place'), `${r.place}`);
  add(t('res.points'), fmtInt(d.base));
  if (d.timeBonus) add(t('res.time'), `+${fmtInt(d.timeBonus)}`);
  if (d.noDamage) add(t('res.nodamage'), `+${fmtInt(d.noDamage)}`);
  add(`${t('res.score')} ×${r.mul}`, fmtInt(r.levelScore));
  add(t('res.total'), fmtInt(r.total));
  if (r.win) {
    add(t('res.xp'), `+${r.xp}`, 'lvlup');
    add(t('res.stamina'), `+${r.stamina}`, 'lvlup');
    add(t('res.strength'), `+${r.strength}`, 'lvlup');
  }
  const head = r.win ? t('res.win') : t(`res.lose.${d.reason}`) !== `res.lose.${d.reason}` ? t(`res.lose.${d.reason}`) : t('res.lose');
  const buttons = r.win
    ? [r.final ? btn(t('res.ending'), () => app.next(), 'primary sel') : btn(t('res.next'), () => app.next(), 'primary sel'), btn(t('res.replay'), () => app.restartLevel())]
    : r.gameOver ? [btn(t('res.continue'), () => app.next(), 'primary sel')] : [btn(t('res.retry'), () => app.restartLevel(), 'primary sel')];
  const node = el('div', { class: 'screen dim' }, el('div', { class: 'panel results' },
    el('div', { class: 'big', text: head }),
    el('p', { class: 'muted', text: `${t('hud.level')} ${r.level} · ${t(`level.${r.level}.title`)}` }),
    lines,
    r.rankUp ? el('p', { class: 'lvlup', text: t('res.rankup', { n: r.rank }) }) : null,
    !r.win && !r.gameOver ? el('p', { class: 'muted', text: t('res.lives', { n: r.lives }) }) : null,
    r.gameOver ? el('p', { class: 'big', text: t('res.gameover') }) : null,
    el('div', { class: 'row' }, ...buttons, btn(t('ui.menu'), () => app.quitToMenu()))));
  show('results', node, null, { redraw: () => resultsScreen(r) });
}

export function nameScreen(run, onDone, typed = store.settings.playerName || '') {
  const inp = el('input', { type: 'text', maxlength: 16, value: typed, 'aria-label': t('name.label'), autocomplete: 'off' });
  const err = el('p', { class: 'muted' });
  const submit = async () => {
    const name = inp.value.trim();
    if (!/^[\p{L}\p{N} ._'-]{1,16}$/u.test(name)) { err.textContent = t('name.invalid'); return; }
    store.settings.playerName = name; store.saveSettings();
    err.textContent = t('name.sending');
    const res = await app.submitScore(name, run);
    onDone(res);
  };
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
  const node = el('div', { class: 'screen dim' }, el('div', { class: 'panel' },
    el('h2', { text: t('name.title') }),
    el('p', { class: 'big', style: { fontSize: '2em', fontWeight: 900, color: 'var(--accent)' }, text: fmtInt(run.score) }),
    el('p', { text: t('name.prompt') }), inp, err,
    el('div', { class: 'row', style: { marginTop: '1em' } }, btn(t('name.skip'), () => onDone(null)), btn(t('name.submit'), submit, 'primary'))));
  show('name', node, () => onDone(null), { redraw: () => nameScreen(run, onDone, inp.value) });
  if (input.lastDevice !== 'gamepad') setTimeout(() => inp.focus(), 50);
}

export async function topScreen(highlight, diff) {
  diff = diff || store.settings.difficulty || 'all';
  const body = el('div', {}, el('p', { class: 'muted', text: t('ui.loading') }));
  const tabs = el('div', { class: 'tabs' }, ['all', ...DIFF_ORDER].map((d) => el('button', { type: 'button', class: `tab ${d === diff ? 'on' : ''}`, onclick: () => topScreen(highlight, d), text: d === 'all' ? t('top.all') : t(`diff.${d}`) })));
  const node = el('div', { class: 'screen dim' }, el('div', { class: 'panel wide' },
    el('h2', { text: t('top.title') }), tabs, body,
    el('div', { class: 'row', style: { marginTop: '1em' } }, btn(t('ui.back'), () => titleScreen(), 'primary'))));
  show('top', node, () => titleScreen(), { redraw: () => topScreen(highlight, diff) });
  const list = await app.fetchScores(diff);
  body.innerHTML = '';
  if (!list.length) { body.append(el('p', { class: 'muted', text: t('top.empty') })); return; }
  body.append(el('table', { class: 'top' },
    el('thead', {}, el('tr', {}, ['#', t('top.name'), t('top.score'), t('top.level'), t('top.raccoon'), t('top.diff'), t('top.date')].map((h) => el('th', { text: h })))),
    el('tbody', {}, list.slice(0, 10).map((s, i) => el('tr', { class: highlight && s.name === highlight.name && s.score === highlight.score ? 'me' : '' },
      el('td', { text: i + 1 }), el('td', { text: s.name }), el('td', { class: 'num', text: fmtInt(s.score) }), el('td', { class: 'num', text: s.level ?? '' }),
      el('td', { text: PERSONA[s.raccoon] ? t(`persona.${s.raccoon}.name`) : (s.raccoon || '') }), el('td', { text: t(`diff.${s.difficulty}`) }),
      el('td', { text: s.date ? new Date(s.date).toLocaleDateString(getLang()) : '' }))))));
}

export function settingsScreen(fromPause = false, tab = 'game') {
  const S = store.settings;
  const save = () => { store.saveSettings(); app.applySettings(); };
  const back = () => { app.applySettings(); if (fromPause) pauseScreen(); else titleScreen(); };
  const field = (label, ctrl) => [el('label', { text: label }), ctrl];
  const select = (val, opts, on) => { const s = el('select', {}, opts.map(([v, l]) => el('option', { value: v, selected: v === val, text: l }))); s.addEventListener('change', () => { on(s.value); save(); }); return s; };
  const range = (val, on) => { const r = el('input', { type: 'range', min: 0, max: 100, value: Math.round(val * 100) }); r.addEventListener('input', () => { on(r.value / 100); save(); }); return r; };
  const check = (val, on) => { const c = el('input', { type: 'checkbox', checked: !!val }); c.addEventListener('change', () => { on(c.checked); save(); }); return c; };
  const tabs = el('div', { class: 'tabs' }, ['game', 'video', 'audio', 'controls', 'data'].map((k) => el('button', { type: 'button', class: `tab ${k === tab ? 'on' : ''}`, onclick: () => settingsScreen(fromPause, k), text: t(`set.tab.${k}`) })));
  let body;
  if (tab === 'game') {
    body = el('div', { class: 'form' },
      ...field(t('set.lang'), select(getLang(), LANGS.map((l) => [l, t(`lang.${l}`)]), (v) => { app.setLang(v); })),
      ...field(t('set.diff'), select(S.difficulty, DIFF_ORDER.map((d) => [d, `${t(`diff.${d}`)} (×${DIFFICULTIES[d].mul})`]), (v) => { S.difficulty = v; })),
      ...field(t('set.subtitles'), check(S.subtitles, (v) => { S.subtitles = v; })),
      ...field(t('set.name'), (() => { const i = el('input', { type: 'text', maxlength: 16, value: S.playerName || '' }); i.addEventListener('change', () => { S.playerName = i.value.trim(); save(); }); return i; })()),
    );
    if (fromPause) body.append(el('p', { class: 'muted', style: { gridColumn: '1 / -1' }, text: t('set.diffnote') }));
  } else if (tab === 'video') {
    body = el('div', { class: 'form' },
      ...field(t('set.theme'), select(S.theme, THEMES.map((x) => [x, t(`theme.${x}`)]), (v) => { S.theme = v; })),
      ...field(t('set.accent'), (() => { const c = el('input', { type: 'color', value: S.accent || '#ffb43b' }); c.addEventListener('input', () => { S.accent = c.value; save(); }); return el('div', { class: 'row', style: { justifyContent: 'flex-start' } }, c, btn(t('set.reset'), () => { S.accent = ''; save(); settingsScreen(fromPause, tab); }, 'small')); })()),
      ...field(t('set.quality'), select(S.quality, [['auto', t('q.auto')], ['high', t('q.high')], ['low', t('q.low')]], (v) => { S.quality = v; })),
      ...field(t('set.shake'), check(S.shake, (v) => { S.shake = v; })),
      ...field(t('set.flashes'), check(S.reducedFlashes, (v) => { S.reducedFlashes = v; })),
      ...field(t('set.fps'), check(S.fps, (v) => { S.fps = v; })),
      ...field(t('set.touch'), select(S.touch, [['auto', t('q.auto')], ['on', t('ui.on')], ['off', t('ui.off')]], (v) => { S.touch = v; })),
      ...field(t('set.fullscreen'), btn(t('set.toggle'), () => app.toggleFullscreen(), 'small')),
    );
  } else if (tab === 'audio') {
    body = el('div', { class: 'form' },
      ...field(t('set.music'), range(S.music, (v) => { S.music = v; })),
      ...field(t('set.sfx'), range(S.sfx, (v) => { S.sfx = v; audio.sfx('pickup'); })),
    );
  } else if (tab === 'controls') {
    const rows = ACTIONS.map((a) => {
      const keyBtn = (slot) => {
        const b = el('button', { type: 'button', class: 'btn small keybtn', text: keyLabel(S.keys[a][slot]) });
        b.addEventListener('click', () => {
          b.classList.add('wait'); b.textContent = t('set.presskey');
          setTimeout(() => {
            input.capture = (code) => {
              b.classList.remove('wait');
              if (code !== 'Escape' || a === 'pause') {
                for (const o of ACTIONS) S.keys[o] = S.keys[o].map((c, i) => (c === code && !(o === a && i === slot) ? S.keys[a][slot] : c));
                S.keys[a][slot] = code; save();
              }
              settingsScreen(fromPause, 'controls');
            };
          }, 50);
        });
        return b;
      };
      if (S.keys[a].length < 2) S.keys[a].push('');
      return [el('label', { text: t(`act.${a}`) }), el('div', { class: 'row', style: { justifyContent: 'flex-start' } }, keyBtn(0), keyBtn(1))];
    });
    body = el('div', {}, el('div', { class: 'form' }, ...rows.flat()),
      el('p', { class: 'muted', text: t('set.padinfo') }),
      el('div', { class: 'row' }, btn(t('set.resetkeys'), () => { store.resetKeys(); settingsScreen(fromPause, 'controls'); }, 'small')));
  } else {
    body = el('div', {},
      el('p', { text: t('set.data') }),
      el('div', { class: 'row' }, btn(t('set.resetprogress'), () => {
        if (confirm(t('set.confirmreset'))) { store.resetProgress(); toast(t('set.done')); }
      }, 'small')));
  }
  const node = el('div', { class: 'screen dim' }, el('div', { class: 'panel wide' },
    el('h2', { text: t('menu.settings') }), tabs, body,
    el('div', { class: 'row', style: { marginTop: '1em' } }, btn(t('ui.back'), back, 'primary'))));
  show('settings', node, back, { redraw: () => settingsScreen(fromPause, tab) });
}

export function helpScreen(fromPause = false, tab = 'controls') {
  const back = () => (fromPause ? pauseScreen() : titleScreen());
  const tabs = el('div', { class: 'tabs' }, ['controls', 'missions', 'raccoons', 'tips', 'about'].map((k) => el('button', { type: 'button', class: `tab ${k === tab ? 'on' : ''}`, onclick: () => helpScreen(fromPause, k), text: t(`help.tab.${k}`) })));
  const kb = (a) => el('kbd', { text: store.settings.keys[a].filter(Boolean).map(keyLabel).join(' / ') });
  let body;
  if (tab === 'controls') {
    body = el('div', { class: 'help' },
      el('ul', {}, ACTIONS.map((a) => el('li', {}, kb(a), ' ', t(`help.act.${a}`)))),
      el('h3', { text: t('help.pad') }), el('p', { text: t('help.padtext') }),
      el('h3', { text: t('help.touch') }), el('p', { text: t('help.touchtext') }),
      el('h3', { text: t('help.arcade') }), el('p', { text: t('help.arcadetext') }));
  } else if (tab === 'missions') {
    body = el('div', { class: 'help' }, el('ul', {}, ['loot', 'stuck', 'chaos', 'brawl', 'race', 'climb', 'escape', 'boss', 'drive', 'chase', 'flee', 'eatoff', 'rhythm'].map((m) => el('li', {}, el('b', { text: `${t(`mission.${m}`)}: ` }), t(`help.mission.${m}`)))));
  } else if (tab === 'raccoons') {
    body = el('div', { class: 'help' }, el('ul', {}, PERSONAS.map((p) => el('li', {}, el('b', { text: `${t(`persona.${p.id}.name`)} – ` }), t(`persona.${p.id}.title`), '. ', el('i', { text: `${t('stat.special')}: ${t(`special.${p.special}`)}` })))));
  } else if (tab === 'tips') {
    body = el('div', { class: 'help' }, el('ul', {}, [1, 2, 3, 4, 5, 6, 7, 8].map((i) => el('li', { text: t(`help.tip.${i}`) }))));
  } else {
    body = el('div', { class: 'help' }, el('p', { text: t('help.about') }), el('p', {}, el('a', { href: `help/index.html?lang=${getLang()}`, target: '_blank', rel: 'noopener', style: { color: 'var(--accent)' }, text: t('help.online') })));
  }
  const node = el('div', { class: 'screen dim' }, el('div', { class: 'panel wide' },
    el('h2', { text: t('menu.help') }), tabs, body,
    el('div', { class: 'row', style: { marginTop: '1em' } }, btn(t('ui.back'), back, 'primary'))));
  show('help', node, back, { redraw: () => helpScreen(fromPause, tab) });
}
