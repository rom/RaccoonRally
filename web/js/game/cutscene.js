// Film sequences: the intro, a short film before each boss and the ending.
// Each film is a list of shots; a shot has a backdrop, a slow camera move,
// a subtitle (i18n key) and a draw function for its actors. Letterboxed,
// skippable with any button.

import { clamp, lerp, easeInOut, easeOut, TAU, rng } from '../util.js';
import { drawRaccoon, star } from '../art/raccoon.js';
import { drawHuman, drawAnimal, drawMech, drawBird } from '../art/characters.js';
import { drawProp, drawFood } from '../art/props.js';
import { buildBackground, drawBackground, GROUND } from '../art/scenery.js';
import { PERSONA, BIG_TONY, gangLook } from './personas.js';
import { audio } from '../audio.js';
import { t } from '../i18n.js';

const P = (id) => PERSONA[id].look;
const font = (px, w = 'bold') => `${w} ${Math.round(px)}px ui-rounded, "Trebuchet MS", sans-serif`;

// ---------------------------------------------------------------------------
// shots

const FILMS = {
  intro: [
    { env: 'suburbs', tod: 'dawn', dur: 5.5, sub: 'film.intro.1', pan: [0, 260], music: 'menu',
      draw(c, k, T, fy) {
        drawProp(c, 'house', 520, fy); drawProp(c, 'mailbox', 760, fy); drawProp(c, 'trashcan', 880, fy, { v: 1 }); drawProp(c, 'tree', 300, fy);
        const carX = 650 + Math.max(0, T - 2.6) * Math.max(0, T - 2.6) * 140;
        drawProp(c, 'car', carX, fy, { v: 2 });
        if (T < 2.6) drawHuman(c, { x: lerp(560, 640, clamp(T / 2.4, 0, 1)), y: fy, s: 1, kind: 'dad', anim: T < 2.4 ? 'walk' : 'idle', t: T, facing: 1 });
        if (T > 3.2) { c.font = font(26); c.fillStyle = '#fff'; c.textAlign = 'center'; c.fillText('VROOM!', carX + 60, fy - 150); }
      } },
    { env: 'suburbs', tod: 'day', dur: 6, sub: 'film.intro.2', pan: [300, 340],
      draw(c, k, T, fy) {
        drawProp(c, 'trashcan', 640, fy, { v: 0 });
        const ids = ['rocco', 'trixie', 'bruno', 'pip', 'whiskerton', 'ziggy', 'mags', 'nori'];
        ids.forEach((id, i) => {
          const t0 = 0.5 + i * 0.5;
          if (T < t0) return;
          const u = clamp((T - t0) / 0.9, 0, 1);
          const x = 640 + (i - 3.5) * 95 * easeOut(u);
          const y = fy - Math.sin(u * Math.PI) * 220 - (u < 1 ? 0 : 0);
          drawRaccoon(c, { x, y, s: 0.95, facing: i % 2 ? -1 : 1, anim: u < 1 ? 'jump' : (i % 3 === 0 ? 'wave' : i % 3 === 1 ? 'cheer' : 'idle'), t: T + i, look: P(id) });
        });
        if (T > 0.3 && T < 1.4) for (let i = 0; i < 6; i++) drawFood(c, ['banana', 'apple', 'fish'][i % 3], 640 + Math.cos(i) * T * 140, fy - 120 - Math.sin(i * 2) * 60 - T * 60, 1.2, T, false);
      } },
    { env: 'backyard', tod: 'day', dur: 6, sub: 'film.intro.3', pan: [500, 520], zoom: [1, 1.18],
      draw(c, k, T, fy) {
        drawProp(c, 'crate', 640, fy);
        drawRaccoon(c, { x: 640, y: fy - 80, s: 1.4, anim: T < 3 ? 'taunt' : 'cheer', t: T, look: P('rocco'), facing: 1 });
        ['trixie', 'bruno', 'pip', 'mags', 'ziggy'].forEach((id, i) => drawRaccoon(c, { x: 360 + i * 140 + (i > 1 ? 160 : 0), y: fy + 30, s: 1.1, anim: T > 3 ? 'cheer' : 'idle', t: T + i * 0.4, look: P(id), facing: i > 1 ? -1 : 1 }));
      } },
    { env: 'dump', tod: 'night', dur: 6, sub: 'film.intro.4', pan: [700, 760], zoom: [1.1, 1.25], dark: 0.35,
      draw(c, k, T, fy) {
        drawProp(c, 'junk', 560, fy); drawProp(c, 'tires', 760, fy); drawProp(c, 'junk', 860, fy, { v: 3 });
        const glow = 0.5 + Math.sin(T * 3) * 0.2;
        drawRaccoon(c, { x: 680, y: fy - 70, s: 1.3, anim: 'idle', t: T, look: BIG_TONY, facing: -1, expr: 'angry' });
        c.save(); c.globalCompositeOperation = 'source-atop'; c.restore();
        for (let i = 0; i < 4; i++) drawRaccoon(c, { x: 480 + i * 140 + (i > 1 ? 160 : 0), y: fy + 20, s: 1, anim: 'taunt', t: T + i, look: gangLook('dukes', i), facing: i > 1 ? -1 : 1 });
        if (T > 3.2) { c.fillStyle = `rgba(255,60,40,${glow})`; c.beginPath(); c.arc(640 + 140, fy - 330, 6, 0, TAU); c.arc(640 + 170, fy - 330, 6, 0, TAU); c.fill(); }
      } },
    { env: 'city', tod: 'night', dur: 5.5, sub: 'film.intro.5', pan: [900, 900], zoom: [1, 1.05], dark: 0.2,
      draw(c, k, T, fy) {
        drawMech(c, { x: lerp(1500, 900, easeOut(clamp(T / 4, 0, 1))), y: fy, s: 0.85, t: T, facing: -1, suck: T > 3, mayorAnim: 'angry' });
        drawRaccoon(c, { x: 560, y: fy, s: 1.2, anim: 'scared', t: T, look: P('pip'), facing: 1 });
        drawRaccoon(c, { x: 470, y: fy, s: 1.2, anim: 'scared', t: T + 1, look: P('trixie'), facing: 1 });
      } },
    { title: true, dur: 4.5, sub: null },
  ],

  brutus: [
    { env: 'backyard', tod: 'dusk', dur: 5, sub: 'film.brutus.1', pan: [400, 460], zoom: [1, 1.3],
      draw(c, k, T, fy) {
        drawProp(c, 'grill', 760, fy, { on: true, t: T }); drawProp(c, 'house', 420, fy);
        drawAnimal(c, { x: 640, y: fy, s: 1.6, kind: 'brutus', anim: T < 2.5 ? 'sleep' : 'bark', t: T, facing: -1 });
        if (T > 2.5) { c.font = font(36); c.fillStyle = '#fff'; c.textAlign = 'center'; c.fillText('WOOF!!', 560, fy - 180); }
      } },
    { env: 'backyard', tod: 'dusk', dur: 4, sub: 'film.brutus.2', pan: [300, 300],
      draw(c, k, T, fy) { drawRaccoon(c, { x: 640, y: fy, s: 1.6, anim: T < 1.5 ? 'scared' : 'taunt', t: T, look: k.look, facing: 1 }); } },
  ],
  gary: [
    { env: 'suburbs', tod: 'day', dur: 5, sub: 'film.gary.1', pan: [400, 480],
      draw(c, k, T, fy) {
        drawProp(c, 'house', 500, fy, { v: 2 }); drawProp(c, 'fence', 760, fy); drawProp(c, 'gnome', 820, fy);
        drawHuman(c, { x: 660, y: fy, s: 1.25, kind: 'gary', anim: T < 2 ? 'look' : 'angry', t: T, facing: -1 });
        if (T > 2.2) drawFood(c, 'blower', 610, fy - 110, 1.6, T, false);
      } },
    { env: 'suburbs', tod: 'day', dur: 4, sub: 'film.gary.2', pan: [200, 200], zoom: [1.2, 1.3],
      draw(c, k, T, fy) { drawRaccoon(c, { x: 640, y: fy, s: 1.5, anim: 'taunt', t: T, look: k.look, facing: 1 }); } },
  ],
  tony: [
    { env: 'dump', tod: 'night', dur: 5.5, sub: 'film.tony.1', pan: [600, 640], zoom: [1, 1.2], dark: 0.25,
      draw(c, k, T, fy) {
        drawProp(c, 'junk', 520, fy, { v: 1 }); drawProp(c, 'junk', 780, fy, { v: 4 }); drawProp(c, 'tires', 640, fy);
        drawRaccoon(c, { x: 640, y: fy - 80, s: 1.15, anim: T < 3 ? 'sit' : 'taunt', t: T, look: BIG_TONY, facing: -1 });
        for (let i = 0; i < 3; i++) drawRaccoon(c, { x: 400 + i * 260, y: fy + 30, s: 1, anim: 'cheer', t: T + i, look: gangLook('dukes', i + 2), facing: i === 2 ? -1 : 1 });
      } },
    { env: 'dump', tod: 'night', dur: 4, sub: 'film.tony.2', pan: [300, 300], dark: 0.25,
      draw(c, k, T, fy) { drawRaccoon(c, { x: 640, y: fy, s: 1.6, anim: 'attack', t: T % 1, actT: T % 1, look: k.look, facing: 1 }); } },
  ],
  robosweeper: [
    { env: 'city', tod: 'night', dur: 6, sub: 'film.robo.1', pan: [700, 820], zoom: [1, 1.15], dark: 0.2,
      draw(c, k, T, fy) {
        drawMech(c, { x: 820, y: fy, s: 0.9, t: T, facing: -1, suck: T > 3.5, mayorAnim: T > 2 ? 'angry' : 'wave' });
        drawProp(c, 'lamp', 420, fy, { on: true });
      } },
    { env: 'city', tod: 'night', dur: 5, sub: 'film.robo.2', pan: [400, 400], dark: 0.2,
      draw(c, k, T, fy) {
        ['rocco', 'trixie', 'bruno', 'whiskerton', 'ziggy', 'mags', 'pip', 'nori'].forEach((id, i) => {
          const look = id === k.id ? k.look : P(id);
          drawRaccoon(c, { x: 640 + (i - 3.5) * 110, y: fy, s: id === k.id ? 1.3 : 1, anim: T > 2 ? 'cheer' : 'idle', t: T + i * 0.3, look, facing: 1 });
        });
      } },
  ],
  ending: [
    { env: 'city', tod: 'night', dur: 6, sub: 'film.end.1', pan: [600, 700], dark: 0.15, fireworks: true,
      draw(c, k, T, fy) {
        drawMech(c, { x: 640, y: fy, s: 0.8, t: 0, facing: -1, hp: 0, flash: 0, mayorAnim: 'stunned' });
        drawRaccoon(c, { x: 640, y: fy - 260, s: 1.3, anim: 'cheer', t: T, look: k.look, facing: 1 });
      } },
    { env: 'woods', tod: 'night', dur: 6.5, sub: 'film.end.2', pan: [200, 300], fireworks: true,
      draw(c, k, T, fy) {
        drawProp(c, 'campfire', 640, fy, { t: T, on: true });
        ['rocco', 'trixie', 'bruno', 'whiskerton', 'ziggy', 'mags', 'pip', 'nori'].forEach((id, i) => {
          const look = id === k.id ? k.look : P(id);
          const x = 640 + (i - 3.5) * 105 + (i >= 4 ? 60 : -60);
          drawRaccoon(c, { x, y: fy + 10, s: 1, anim: i % 2 ? 'dance' : 'eat', move: -1, t: T + i * 0.37, look, facing: x < 640 ? 1 : -1 });
        });
        drawFood(c, 'marshmallow', 640, fy - 70 - Math.abs(Math.sin(T * 2)) * 20, 1.5, T, true);
      } },
    { env: 'suburbs', tod: 'dawn', dur: 6, sub: 'film.end.3', pan: [400, 460],
      draw(c, k, T, fy) {
        drawProp(c, 'house', 520, fy); drawProp(c, 'trashopen', 760, fy);
        drawHuman(c, { x: 680, y: fy, s: 1, kind: 'dad', anim: 'shocked', t: T, facing: 1 });
        drawRaccoon(c, { x: 900, y: fy - 120, s: 1, anim: 'wave', t: T, look: k.look, facing: -1 });
        drawProp(c, 'tree', 920, fy);
      } },
    { title: true, credits: true, dur: 7, sub: null },
  ],
};

// ---------------------------------------------------------------------------

export class Cutscene {
  constructor(game, film, opts = {}) {
    this.g = game;
    this.film = film;
    this.shots = (FILMS[film] || FILMS.intro).map((s) => ({ ...s }));
    this.i = 0; this.T = 0; this.t = 0;
    this.k = { look: (PERSONA[opts.raccoon] || PERSONA.rocco).look, id: opts.raccoon || 'rocco' };
    this.done = null;
    this.bgs = {};
    this.fw = [];
    this.r = rng(77);
    this.skipHold = 0;
    this.prep();
  }

  bgFor(s) { const key = `${s.env}/${s.tod}`; if (!this.bgs[key]) this.bgs[key] = buildBackground(s.env, s.tod, 4242, null); return this.bgs[key]; }
  prep() { const s = this.shots[this.i]; if (s && s.env) this.bgFor(s); const n = this.shots[this.i + 1]; if (n && n.env) this.bgFor(n); }

  update(dt, inp) {
    this.t += dt; this.T += dt;
    const s = this.shots[this.i];
    if (!s) { this.done = { skipped: false }; return; }
    if (inp && (inp.pressed('jump') || inp.pressed('pause') || inp.pressed('attack') || inp.pressed('interact'))) {
      // first press skips the shot, a press in the first second of a shot skips the film
      if (this.T < 0.6 && this.i > 0) { this.done = { skipped: true }; return; }
      this.T = s.dur;
    }
    if (s.fireworks && this.r() < dt * 2.5) this.fw.push({ x: 0.15 + this.r() * 0.7, y: 0.12 + this.r() * 0.3, t: 0, c: ['#ffe14d', '#ff5fa2', '#4fc3ff', '#6ee36e'][this.r.int(0, 3)] });
    for (const f of this.fw) { if (f.t === 0) audio.sfx('pop'); f.t += dt; }
    this.fw = this.fw.filter((f) => f.t < 1.6);
    if (this.T >= s.dur) { this.i++; this.T = 0; this.prep(); if (this.i >= this.shots.length) this.done = { skipped: false }; }
  }

  render(ctx) {
    const v = this.g.view;
    const s = this.shots[Math.min(this.i, this.shots.length - 1)];
    const T = this.T;
    ctx.fillStyle = '#05040a'; ctx.fillRect(0, 0, v.w, v.h);
    if (s.title) this.drawTitle(ctx, v, T, s);
    else {
      const u = easeInOut(clamp(T / s.dur, 0, 1));
      const zoom = s.zoom ? lerp(s.zoom[0], s.zoom[1], u) : 1;
      // actors are authored for a 1280-wide frame centred on x=640
      const sc = Math.min(v.w / 1280, v.h / 720) * zoom;
      const fy = GROUND;
      const panX = s.pan ? lerp(s.pan[0], s.pan[1], u) : 0;
      const camY = GROUND - v.h / sc + 90;
      const bg = this.bgFor(s);
      ctx.save();
      ctx.translate(v.w / 2, v.h); ctx.scale(sc, sc); ctx.translate(-v.w / 2 / sc, -v.h / sc);
      drawBackground(ctx, bg, panX, camY, v.w / sc, v.h / sc, camY);
      ctx.translate(v.w / 2 / sc - 640, -camY);
      s.draw(ctx, this.k, T, fy);
      ctx.restore();
      if (s.dark) { ctx.fillStyle = `rgba(5,8,30,${s.dark})`; ctx.fillRect(0, 0, v.w, v.h); }
      this.drawFireworks(ctx, v);
      // vignette
      const g = ctx.createRadialGradient(v.w / 2, v.h / 2, v.h * 0.4, v.w / 2, v.h / 2, v.w * 0.75);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.55)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, v.w, v.h);
    }
    // letterbox
    const bar = v.h * 0.1;
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, v.w, bar); ctx.fillRect(0, v.h - bar, v.w, bar);
    // fades between shots
    const fade = Math.max(clamp(1 - T / 0.5, 0, 1), clamp((T - (s.dur - 0.4)) / 0.4, 0, 1));
    if (fade > 0) { ctx.fillStyle = `rgba(0,0,0,${fade})`; ctx.fillRect(0, 0, v.w, v.h); }
    // subtitle
    if (s.sub && this.g.subtitles !== false) {
      const txt = t(s.sub);
      const a = clamp(T / 0.4, 0, 1) * clamp((s.dur - T) / 0.3, 0, 1);
      ctx.globalAlpha = a;
      ctx.font = font(Math.max(18, v.h * 0.034), '600'); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      this.wrap(ctx, txt, v.w / 2, v.h - bar / 2, v.w * 0.86, v.h * 0.04);
      ctx.globalAlpha = 1; ctx.textBaseline = 'alphabetic';
    }
    ctx.font = font(14, '600'); ctx.textAlign = 'right'; ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillText(t('film.skip'), v.w - 16, bar - 12);
  }

  wrap(ctx, txt, x, y, maxW, lh) {
    const words = txt.split(' '); const lines = []; let cur = '';
    for (const w of words) { const n = cur ? `${cur} ${w}` : w; if (ctx.measureText(n).width > maxW && cur) { lines.push(cur); cur = w; } else cur = n; }
    if (cur) lines.push(cur);
    const y0 = y - ((lines.length - 1) * lh) / 2;
    ctx.fillStyle = '#fff';
    lines.forEach((l, i) => { ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.8)'; ctx.strokeText(l, x, y0 + i * lh); ctx.fillText(l, x, y0 + i * lh); });
  }

  drawFireworks(ctx, v) {
    for (const f of this.fw) {
      const u = f.t / 1.6;
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * TAU;
        const r = easeOut(u) * v.h * 0.14;
        ctx.globalAlpha = 1 - u;
        star(ctx, f.x * v.w + Math.cos(a) * r, f.y * v.h + Math.sin(a) * r + u * u * 40, 4 + (1 - u) * 4, f.c);
      }
      ctx.globalAlpha = 1;
    }
  }

  drawTitle(ctx, v, T, s) {
    const g = ctx.createLinearGradient(0, 0, 0, v.h);
    g.addColorStop(0, '#1b1440'); g.addColorStop(1, '#3b1d4a');
    ctx.fillStyle = g; ctx.fillRect(0, 0, v.w, v.h);
    // spinning rays
    ctx.save(); ctx.translate(v.w / 2, v.h * 0.45); ctx.rotate(T * 0.2);
    for (let i = 0; i < 16; i++) { ctx.rotate(TAU / 16); ctx.fillStyle = i % 2 ? 'rgba(255,180,59,0.08)' : 'rgba(255,255,255,0.04)'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(v.w, -80); ctx.lineTo(v.w, 80); ctx.closePath(); ctx.fill(); }
    ctx.restore();
    const pop = easeOut(clamp(T / 0.8, 0, 1));
    ctx.save(); ctx.translate(v.w / 2, v.h * 0.42); ctx.scale(pop, pop); ctx.rotate(Math.sin(T * 2) * 0.02);
    ctx.font = font(v.h * 0.14); ctx.textAlign = 'center';
    ctx.lineWidth = 14; ctx.strokeStyle = '#1a0f22'; ctx.strokeText('RACCOON', 0, 0);
    const tg = ctx.createLinearGradient(0, -v.h * 0.12, 0, 0); tg.addColorStop(0, '#ffe08a'); tg.addColorStop(1, '#ff9a1f');
    ctx.fillStyle = tg; ctx.fillText('RACCOON', 0, 0);
    ctx.strokeText('RALLY', 0, v.h * 0.14); ctx.fillStyle = '#ff5fa2'; ctx.fillText('RALLY', 0, v.h * 0.14);
    ctx.restore();
    drawRaccoon(ctx, { x: v.w * 0.2, y: v.h * 0.82, s: v.h / 420, anim: 'cheer', t: T, look: this.k.look, facing: 1 });
    drawRaccoon(ctx, { x: v.w * 0.8, y: v.h * 0.82, s: v.h / 420, anim: 'dance', move: -1, t: T, look: P(this.k.id === 'trixie' ? 'rocco' : 'trixie'), facing: -1 });
    if (s.credits) {
      ctx.font = font(v.h * 0.03, '600'); ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
      ctx.fillText(t('film.end.thanks'), v.w / 2, v.h * 0.72);
    }
  }
}

export const FILM_FOR_BOSS = { brutus: 'brutus', gary: 'gary', tony: 'tony', robosweeper: 'robosweeper' };
