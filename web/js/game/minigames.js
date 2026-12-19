// Mini-game scenes with the same interface as Scene2D:
//   EatOff  - the great dumpster eating contest (mash to chomp, drink soda
//             before you get stuffed)
//   DanceOff - a rhythm battle against a rival gang's best dancer, with
//             arrow notes synced to the level's own music

import { clamp, lerp, rng, TAU, rrect, rgba } from '../util.js';
import { drawRaccoon, star } from '../art/raccoon.js';
import { drawFood, FOODS } from '../art/props.js';
import { buildBackground, drawBackground, GROUND } from '../art/scenery.js';
import { PERSONA, gangLook } from './personas.js';
import { audio } from '../audio.js';
import { t } from '../i18n.js';

const font = (px, w = 'bold') => `${w} ${Math.round(px)}px ui-rounded, "Trebuchet MS", sans-serif`;

function outlined(ctx, s, x, y, fill, lw = 6) {
  ctx.lineJoin = 'round'; ctx.lineWidth = lw; ctx.strokeStyle = 'rgba(20,12,30,0.9)'; ctx.strokeText(s, x, y);
  ctx.fillStyle = fill; ctx.fillText(s, x, y);
}

class MiniBase {
  constructor(game, level) {
    this.g = game; this.L = level; this.D = game.diff;
    this.r = rng(level.n * 313 + 9);
    this.bg = buildBackground(level.env, level.tod, level.n * 1009 + 17, null);
    this.per = PERSONA[game.run.raccoon] || PERSONA.rocco;
    this.t = 0; this.done = null; this.endT = 0; this.points = 0;
    this.texts = []; this.parts = [];
    this.countdown = 3.2;
  }
  stageCam() { const v = this.g.view; return { camX: 0, camY: GROUND - v.h + 70 }; }
  drawStage(ctx) {
    const v = this.g.view, c = this.stageCam();
    drawBackground(ctx, this.bg, c.camX + (this.g.shakeX || 0), c.camY + (this.g.shakeY || 0), v.w, v.h, c.camY);
    return v.h - 70; // floor y in screen space
  }
  tickCountdown(dt) {
    if (this.countdown <= 0) return false;
    const b = Math.ceil(this.countdown); this.countdown -= dt;
    if (this.countdown > 0 && Math.ceil(this.countdown) !== b) audio.sfx('tick');
    if (this.countdown <= 0) audio.sfx('go');
    return true;
  }
  drawCountdown(ctx) {
    if (this.countdown <= 0) return;
    const v = this.g.view;
    ctx.font = font(v.h * 0.2); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    outlined(ctx, String(Math.ceil(this.countdown)), v.w / 2, v.h * 0.42, '#ffb43b', 12);
    ctx.textBaseline = 'alphabetic';
  }
  addText(s, x, y, c, size = 34) { this.texts.push({ s, x, y, c, size, life: 1 }); }
  stepFx(dt) {
    for (const x of this.texts) { x.life -= dt; x.y -= 50 * dt; }
    this.texts = this.texts.filter((x) => x.life > 0);
    for (const p of this.parts) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 900 * dt; p.rot += p.vr * dt; }
    this.parts = this.parts.filter((p) => p.life > 0);
  }
  drawFx(ctx) {
    for (const p of this.parts) {
      ctx.save(); ctx.globalAlpha = clamp(p.life * 2, 0, 1); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      if (p.kind === 'crumb') { ctx.fillStyle = p.c; ctx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s); }
      else if (p.kind === 'note') { ctx.fillStyle = p.c; ctx.font = font(p.s); ctx.textAlign = 'center'; ctx.fillText('♪', 0, 0); }
      else star(ctx, 0, 0, p.s, p.c);
      ctx.restore();
    }
    ctx.textAlign = 'center';
    for (const x of this.texts) { ctx.globalAlpha = clamp(x.life * 2, 0, 1); ctx.font = font(x.size); outlined(ctx, x.s, x.x, x.y, x.c, 5); }
    ctx.globalAlpha = 1;
  }
  burst(x, y, n, kind, cols) {
    for (let i = 0; i < n; i++) this.parts.push({ x, y, vx: (Math.random() - 0.5) * 420, vy: -150 - Math.random() * 380, life: 0.6 + Math.random() * 0.6, rot: 0, vr: (Math.random() - 0.5) * 10, s: kind === 'crumb' ? 4 + Math.random() * 5 : 10 + Math.random() * 10, kind, c: cols[i % cols.length] });
  }
  dispose() {}
}

// ===========================================================================

export class EatOff extends MiniBase {
  constructor(game, level) {
    super(game, level);
    this.time = level.time; this.timeMax = level.time;
    const n = 1 + (level.rivals || 3);
    this.eaters = [];
    const menu = ['pizza', 'burger', 'hotdog', 'donut', 'taco', 'cake', 'drumstick', 'fries'];
    const pIndex = 1;
    let gi = 0;
    for (let i = 0; i < n; i++) {
      const me = i === pIndex;
      this.eaters.push({
        me, look: me ? this.per.look : gangLook(level.gang || 'dukes', gi++),
        name: me ? t(`persona.${this.per.id}.name`) : t('mini.rival', { n: gi }),
        eaten: 0, bite: 0, full: 0, stuffed: 0, drinkCd: 0, munch: 0, food: this.r.pick(menu), menu,
        rate: me ? 0 : (2.0 + this.r() * 0.8 + i * 0.12) * (0.7 + 0.3 * this.D.ai) * (1 + level.n / 120), acc: 0, lastBtn: null, cheer: 0,
      });
    }
    this.bites = 6;
  }

  update(dt, inp) {
    this.t += dt;
    this.stepFx(dt);
    if (this.done) { this.endT += dt; for (const e of this.eaters) e.munch = Math.max(0, e.munch - dt); return; }
    if (this.tickCountdown(dt)) return;
    const before = Math.ceil(this.time);
    this.time -= dt;
    if (this.time <= 5 && Math.ceil(this.time) !== before) audio.sfx('tick');
    const v = this.g.view;
    this.eaters.forEach((e, i) => {
      e.full = Math.max(0, e.full - dt * 10);
      e.drinkCd -= dt; e.munch = Math.max(0, e.munch - dt);
      if (e.stuffed > 0) { e.stuffed -= dt; return; }
      if (e.me) {
        let b = 0;
        for (const k of ['attack', 'jump']) if (inp.pressed(k)) { b += k !== e.lastBtn ? 1 : 0.45; e.lastBtn = k; }
        if (inp.pressed('left') || inp.pressed('right')) { b += 0.3; }
        if (b) this.bite(e, b, i);
        if ((inp.pressed('interact') || inp.pressed('special')) && e.drinkCd <= 0) this.drink(e, i);
      } else {
        e.acc += dt * e.rate * (0.8 + Math.sin(this.t * 1.3 + i) * 0.25);
        while (e.acc >= 1) { e.acc -= 1; this.bite(e, 1, i); }
        if (e.full > 72 && e.drinkCd <= 0 && this.r() < dt * 3 * this.D.ai) this.drink(e, i);
      }
    });
    if (this.time <= 0) {
      this.time = 0;
      const score = (e) => e.eaten + e.bite / this.bites;
      const me = this.eaters.find((e) => e.me);
      const place = 1 + this.eaters.filter((e) => !e.me && score(e) > score(me)).length;
      this.place = place;
      for (const e of this.eaters) e.cheer = 1;
      this.points += me.eaten * 150 + (place === 1 ? 800 : 0);
      this.done = { win: place === 1, reason: place === 1 ? 'champion' : 'lostrace', food: me.eaten, kos: 0, chaos: 0, timeBonus: 0, noDamage: 0, base: this.points, time: this.t };
      audio.sfx(place === 1 ? 'win' : 'lose');
    }
    this.v = v;
  }

  seatX(i) { const v = this.g.view; const n = this.eaters.length; return v.w * (0.5 + (i - (n - 1) / 2) * Math.min(0.22, 0.86 / n)); }

  bite(e, n, i) {
    e.bite += n; e.full += 5.5 * n; e.munch = 0.25;
    const floorY = this.g.view.h - 70;
    if (e.me) audio.sfx('chomp', { pitch: 0.9 + Math.random() * 0.3 });
    if (e.full >= 100) {
      e.stuffed = 2.2; e.full = 100; e.bite = Math.max(0, e.bite - 1);
      if (e.me) { audio.sfx('boing'); this.g.flash(t('msg.stuffed')); }
      this.addText(t('mini.burp'), this.seatX(i), floorY - 250, '#b6ff6b', 30);
      return;
    }
    this.burst(this.seatX(i) + 20, floorY - 130, 3, 'crumb', ['#d9a35a', '#f0d080', '#8b5a2b']);
    while (e.bite >= this.bites) {
      e.bite -= this.bites; e.eaten++; e.food = this.r.pick(e.menu);
      if (e.me) { audio.sfx('coin'); this.addText(`+150`, this.seatX(i), floorY - 240, '#ffd84a'); }
    }
  }

  drink(e, i) {
    e.full = Math.max(0, e.full - 45); e.drinkCd = 3.5; e.munch = 0;
    if (e.me) { audio.sfx('splash'); this.addText(t('msg.drink'), this.seatX(i), this.g.view.h - 320, '#9cf', 28); }
  }

  render(ctx) {
    const v = this.g.view;
    const fy = this.drawStage(ctx);
    // contest banner
    ctx.save();
    ctx.fillStyle = '#7a2b2b'; ctx.strokeStyle = '#2a1712'; ctx.lineWidth = 4;
    const bw = Math.min(v.w * 0.7, 640), bx = v.w / 2 - bw / 2, by = fy - 420;
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + bw, by); ctx.lineTo(bx + bw - 20, by + 40); ctx.lineTo(bx + bw, by + 80); ctx.lineTo(bx, by + 80); ctx.lineTo(bx + 20, by + 40); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.font = font(38); ctx.textAlign = 'center'; outlined(ctx, t('mini.eatoff.banner'), v.w / 2, by + 54, '#ffd84a');
    ctx.strokeStyle = '#3b2b22'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(bx + 10, by); ctx.lineTo(bx - 30, fy); ctx.moveTo(bx + bw - 10, by); ctx.lineTo(bx + bw + 30, fy); ctx.stroke();
    ctx.restore();
    // contestants
    this.eaters.forEach((e, i) => {
      const x = this.seatX(i);
      const anim = this.done ? (this.place === 1 ? (e.me ? 'cheer' : 'sit') : (e.me ? 'sit' : 'cheer')) : e.stuffed > 0 ? 'dizzy' : e.munch > 0 ? 'eat' : 'sit';
      drawRaccoon(ctx, { x, y: fy - 40, s: 1.25, facing: 1, anim, t: this.t + i * 0.3, look: e.look, shadow: false, expr: e.full > 75 && !e.stuffed ? 'scared' : undefined });
      if (e.me) { ctx.fillStyle = '#ffb43b'; ctx.beginPath(); ctx.moveTo(x - 12, fy - 250); ctx.lineTo(x + 12, fy - 250); ctx.lineTo(x, fy - 232); ctx.closePath(); ctx.fill(); }
    });
    // the table
    const tw = Math.min(v.w * 0.94, this.eaters.length * 260);
    const g = ctx.createLinearGradient(0, fy - 70, 0, fy - 40);
    g.addColorStop(0, '#b07a45'); g.addColorStop(1, '#7c5230');
    ctx.fillStyle = g; ctx.strokeStyle = '#3a2416'; ctx.lineWidth = 3;
    rrect(ctx, v.w / 2 - tw / 2, fy - 72, tw, 30, 6); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#e6e6e6';
    for (let x = v.w / 2 - tw / 2 + 10; x < v.w / 2 + tw / 2 - 10; x += 26) { ctx.fillStyle = Math.floor(x / 26) % 2 ? '#e33' : '#fff'; ctx.fillRect(x, fy - 72, 26, 8); }
    ctx.fillStyle = '#5a3a22'; ctx.fillRect(v.w / 2 - tw / 2 + 20, fy - 42, 16, 42); ctx.fillRect(v.w / 2 + tw / 2 - 36, fy - 42, 16, 42);
    // plates, food, stacks and meters
    this.eaters.forEach((e, i) => {
      const x = this.seatX(i);
      ctx.fillStyle = '#f5f5f5'; ctx.beginPath(); ctx.ellipse(x + 8, fy - 74, 46, 9, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = '#999'; ctx.lineWidth = 1.5; ctx.stroke();
      const sc = 1.7 * (1 - (e.bite / this.bites) * 0.6);
      drawFood(ctx, e.food, x + 8, fy - 82, sc, 0, false);
      // stack of empty plates
      for (let k = 0; k < Math.min(e.eaten, 14); k++) { ctx.fillStyle = k % 2 ? '#e8e8e8' : '#fafafa'; ctx.beginPath(); ctx.ellipse(x + 62, fy - 74 - k * 5, 22, 5, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = '#aaa'; ctx.stroke(); }
      ctx.font = font(30); ctx.textAlign = 'center'; outlined(ctx, String(e.eaten), x, fy - 280, e.me ? '#ffb43b' : '#fff');
      // fullness meter
      const mw = 90, mx = x - mw / 2, my = fy - 22;
      ctx.fillStyle = 'rgba(0,0,0,0.55)'; rrect(ctx, mx - 3, my - 3, mw + 6, 16, 6); ctx.fill();
      ctx.fillStyle = e.full > 80 ? '#ff4b4b' : e.full > 55 ? '#ffb43b' : '#6ad36a'; rrect(ctx, mx, my, mw * e.full / 100, 10, 4); ctx.fill();
      ctx.font = font(12, '600'); ctx.fillStyle = '#fff'; ctx.fillText(e.stuffed > 0 ? t('msg.stuffed') : t('hud.full'), x, my + 26);
      if (e.stuffed > 0) for (let k = 0; k < 3; k++) { const a = this.t * 4 + k * TAU / 3; star(ctx, x + Math.cos(a) * 30, fy - 230 + Math.sin(a) * 8, 8, '#ffe14d'); }
    });
    this.drawFx(ctx);
    if (!this.done && this.countdown <= 0 && this.t < 9) {
      ctx.font = font(22, '600'); ctx.textAlign = 'center';
      outlined(ctx, t('mini.eatoff.help', { a: this.g.keyName('attack'), b: this.g.keyName('jump'), c: this.g.keyName('interact') }), v.w / 2, fy - 450, '#fff', 4);
    }
    this.drawCountdown(ctx);
  }

  hud() {
    const me = this.eaters.find((e) => e.me);
    const sc = (e) => e.eaten + e.bite / this.bites;
    const place = 1 + this.eaters.filter((e) => !e.me && sc(e) > sc(me)).length;
    const best = Math.max(...this.eaters.map(sc), 1);
    return { time: this.time, timeMax: this.timeMax, obj: `${t('hud.eaten')} ${me.eaten} · ${t('hud.place')} ${place}/${this.eaters.length}`, objP: sc(me) / best, points: this.points, st: 1 - me.full / 100 };
  }

  autopilot(bot, dt) {
    bot.step();
    for (const k of ['attack', 'jump', 'interact']) bot.set(k, false);
    const me = this.eaters.find((e) => e.me);
    this.apT = (this.apT || 0) + dt;
    if (me.full > 70 && me.drinkCd <= 0) bot.set('interact', true);
    else if (this.apT > 0.07) { this.apT = 0; this.apB = !this.apB; bot.set(this.apB ? 'attack' : 'jump', true); }
    bot.sync();
  }
}

// ===========================================================================

const LANES = ['left', 'down', 'up', 'right'];
const LANE_COL = ['#ff5fa2', '#4fc3ff', '#6ee36e', '#ffb43b'];
const ARROW_ROT = [Math.PI, Math.PI / 2, -Math.PI / 2, 0];

export class DanceOff extends MiniBase {
  constructor(game, level) {
    super(game, level);
    this.bpm = level.bpm || 112;
    this.beat = 60 / this.bpm;
    this.music = { style: level.env, seed: level.n * 7919 + 13, bpm: this.bpm, exact: true };
    this.travel = clamp(2.1 / Math.sqrt(this.D.ai) - level.n / 200, 1.0, 2.6);
    this.notes = [];
    const r = this.r;
    let b = 8; // two bars of intro
    let lane = r.int(0, 3);
    while (this.notes.length < (level.notes || 48)) {
      lane = r() < 0.3 ? lane : (lane + r.int(1, 3)) % 4;
      this.notes.push({ t: b * this.beat, lane, hit: null, rival: null });
      const hard = this.D.ai > 1.1 || level.n > 25;
      b += r() < (hard ? 0.45 : 0.25) ? 0.5 : r() < 0.15 ? 2 : 1;
    }
    this.songEnd = this.notes[this.notes.length - 1].t + 2.5;
    this.song = -this.countdown;
    this.score = 0; this.rivalScore = 0; this.combo = 0; this.maxCombo = 0; this.rivalCombo = 0;
    this.hype = 0.5;
    this.myMove = -1; this.myMoveT = 0; this.rvMove = -1; this.rvMoveT = 0;
    this.rivalLook = gangLook(level.gang || 'alley', 3);
    this.rivalSkill = clamp(0.62 + 0.14 * this.D.ai + level.n / 300, 0.5, 0.97);
    this.time = 0; this.timeMax = 0;
    this.flashLane = [0, 0, 0, 0];
    this.judge = null;
    this.crowd = Array.from({ length: 9 }, (_, i) => ({ look: gangLook(['swamp', 'dukes', 'uptown', 'alley'][i % 4], i + 5), x: (i + 0.5) / 9, ph: r() * 6 }));
  }

  songTime(dt) {
    const tr = audio.track;
    if (tr && tr.t0 && audio.ctx && this.countdown <= 0) {
      const at = audio.ctx.currentTime - tr.t0 - (audio.ctx.outputLatency || audio.ctx.baseLatency || 0);
      // stay on the audio clock but never jump backwards
      if (this.synced == null) this.synced = true;
      this.song = Math.max(this.song, at);
    } else this.song += dt;
  }

  update(dt, inp) {
    this.t += dt;
    this.stepFx(dt);
    this.myMoveT -= dt; this.rvMoveT -= dt;
    for (let i = 0; i < 4; i++) this.flashLane[i] = Math.max(0, this.flashLane[i] - dt * 4);
    if (this.done) { this.endT += dt; return; }
    if (this.countdown > 0) {
      this.tickCountdown(dt);
      this.song = -Math.max(0, this.countdown);
      if (this.countdown <= 0 && audio.track) { audio.stopMusic(); audio.playMusic({ ...this.music, seed: this.music.seed + 1 }); }
      return;
    }
    this.songTime(dt);
    const s = this.song;
    // player input
    LANES.forEach((a, lane) => {
      if (!inp.pressed(a)) return;
      this.flashLane[lane] = 1;
      let best = null, bd = 1e9;
      for (const n of this.notes) {
        if (n.lane !== lane || n.hit) continue;
        const d = Math.abs(n.t - s);
        if (d < bd) { bd = d; best = n; }
        if (n.t - s > 0.3) break;
      }
      if (best && bd < 0.2) {
        const q = bd < 0.055 ? 'perfect' : bd < 0.11 ? 'great' : 'good';
        best.hit = q;
        this.combo++; this.maxCombo = Math.max(this.maxCombo, this.combo);
        const pts = { perfect: 300, great: 200, good: 100 }[q] * (1 + Math.min(this.combo, 50) / 50);
        this.score += Math.round(pts);
        this.hype = clamp(this.hype + 0.02, 0, 1);
        this.judge = { q, t: 0.6 };
        this.myMove = lane; this.myMoveT = 0.3;
        audio.sfx('note', { f: 440 * Math.pow(2, [0, 4, 7, 12][lane] / 12) });
        this.burst(this.g.view.w * 0.24, this.g.view.h - 250, q === 'perfect' ? 4 : 2, 'note', [LANE_COL[lane]]);
      } else { this.combo = 0; this.score = Math.max(0, this.score - 20); this.judge = { q: 'oops', t: 0.4 }; }
    });
    // misses and the rival
    for (const n of this.notes) {
      if (!n.hit && s - n.t > 0.2) { n.hit = 'miss'; this.combo = 0; this.hype = clamp(this.hype - 0.04, 0, 1); this.judge = { q: 'miss', t: 0.6 }; audio.sfx('miss'); }
      if (n.rival == null && s >= n.t) {
        const roll = this.r();
        n.rival = roll < this.rivalSkill * 0.55 ? 'perfect' : roll < this.rivalSkill * 0.85 ? 'great' : roll < this.rivalSkill ? 'good' : 'miss';
        if (n.rival === 'miss') this.rivalCombo = 0; else { this.rivalCombo++; this.rivalScore += Math.round({ perfect: 300, great: 200, good: 100 }[n.rival] * (1 + Math.min(this.rivalCombo, 50) / 50)); this.rvMove = n.lane; this.rvMoveT = 0.3; }
      }
    }
    if (this.judge) { this.judge.t -= dt; if (this.judge.t <= 0) this.judge = null; }
    if (s >= this.songEnd) {
      const win = this.score > this.rivalScore;
      this.points = Math.round(this.score / 3) + (win ? 800 : 0);
      this.done = { win, reason: win ? 'champion' : 'outdanced', food: 0, kos: 0, chaos: 0, timeBonus: this.maxCombo * 10, noDamage: 0, base: this.points, time: this.t };
      audio.sfx(win ? 'win' : 'lose');
      if (win) this.burst(this.g.view.w * 0.25, this.g.view.h - 300, 24, 'star', ['#ffe14d', '#ff5fa2', '#4fc3ff']);
    }
  }

  render(ctx) {
    const v = this.g.view;
    const fy = this.drawStage(ctx);
    const beatPh = this.song > 0 ? (this.song / this.beat) % 1 : 0;
    const pulse = 1 - beatPh;
    // dim + dance floor + spotlights
    ctx.fillStyle = 'rgba(10,6,30,0.45)'; ctx.fillRect(0, 0, v.w, v.h);
    const tiles = 12, tw = v.w / tiles;
    for (let i = 0; i < tiles; i++) for (let j = 0; j < 2; j++) {
      const on = (i + j + Math.floor(this.song / this.beat)) % 3 === 0;
      ctx.fillStyle = on ? rgba(LANE_COL[(i + j) % 4], 0.35 + pulse * 0.3) : 'rgba(30,20,60,0.6)';
      ctx.fillRect(i * tw, fy - 6 + j * 38, tw - 2, 36);
    }
    for (const [sx, col] of [[0.18, '#ff5fa2'], [0.82, '#4fc3ff']]) {
      const a = Math.sin(this.t * 0.8 + sx * 9) * 0.25;
      const g = ctx.createRadialGradient(v.w * sx, 0, 10, v.w * sx, 0, v.h);
      g.addColorStop(0, rgba(col, 0.35)); g.addColorStop(1, rgba(col, 0));
      ctx.save(); ctx.translate(v.w * sx, 0); ctx.rotate(a); ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(14, 0); ctx.lineTo(160, v.h); ctx.lineTo(-160, v.h); ctx.closePath(); ctx.fill(); ctx.restore();
    }
    // crowd silhouettes bobbing on the beat
    for (const c of this.crowd) {
      const x = c.x * v.w;
      ctx.save(); ctx.globalAlpha = 0.85;
      drawRaccoon(ctx, { x, y: v.h + 60 - pulse * 8, s: 1.1, anim: this.done ? 'cheer' : 'idle', t: this.t + c.ph, look: c.look, shadow: false, facing: c.x < 0.5 ? 1 : -1 });
      ctx.restore();
    }
    // dancers
    const pm = this.done ? -1 : this.myMoveT > 0 ? this.myMove : -1;
    const rm = this.done ? -1 : this.rvMoveT > 0 ? this.rvMove : -1;
    const songT = Math.max(0, this.song);
    const meAnim = this.done ? (this.done.win ? 'cheer' : 'sit') : 'dance';
    const rvAnim = this.done ? (this.done.win ? 'sit' : 'taunt') : 'dance';
    drawRaccoon(ctx, { x: v.w * 0.24, y: fy, s: 1.7, facing: 1, anim: meAnim, t: songT * (this.bpm / 120), move: pm, look: this.per.look });
    drawRaccoon(ctx, { x: v.w * 0.76, y: fy, s: 1.7, facing: -1, anim: rvAnim, t: songT * (this.bpm / 120) + 0.25, move: rm, look: this.rivalLook });
    ctx.font = font(22); ctx.textAlign = 'center';
    outlined(ctx, t(`persona.${this.per.id}.name`), v.w * 0.24, fy + 52, '#ffb43b', 4);
    outlined(ctx, t('mini.dancer', { gang: t(`gang.${this.L.gang || 'alley'}`) }), v.w * 0.76, fy + 52, '#fff', 4);
    // note highway
    const hw = Math.min(360, v.w * 0.34), hx = v.w / 2 - hw / 2, top = 90, hitY = Math.min(fy - 60, v.h * 0.72), lw = hw / 4;
    ctx.fillStyle = 'rgba(8,6,20,0.72)'; rrect(ctx, hx - 10, top - 10, hw + 20, hitY - top + 70, 18); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 2;
    for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(hx + i * lw, top); ctx.lineTo(hx + i * lw, hitY + 50); ctx.stroke(); }
    // beat lines
    const pxs = (hitY - top) / this.travel;
    for (let b = Math.ceil((this.song - 0.3) / this.beat); b * this.beat < this.song + this.travel; b++) {
      const y = hitY - (b * this.beat - this.song) * pxs;
      ctx.strokeStyle = b % 4 === 0 ? 'rgba(255,255,255,0.25)' : 'rgba(255,255,255,0.08)';
      ctx.beginPath(); ctx.moveTo(hx, y); ctx.lineTo(hx + hw, y); ctx.stroke();
    }
    // receptors
    for (let i = 0; i < 4; i++) {
      const cx = hx + lw * (i + 0.5);
      this.arrow(ctx, cx, hitY, lw * 0.38, i, false, 0.5 + this.flashLane[i] * 0.5 + pulse * 0.1);
    }
    for (const n of this.notes) {
      if (n.hit && n.hit !== 'miss') continue;
      const dtn = n.t - this.song;
      if (dtn > this.travel || dtn < -0.4) continue;
      const y = hitY - dtn * pxs;
      ctx.globalAlpha = n.hit === 'miss' ? 0.3 : 1;
      this.arrow(ctx, hx + lw * (n.lane + 0.5), y, lw * 0.36, n.lane, true, 1);
      ctx.globalAlpha = 1;
    }
    // judgement and combo
    if (this.judge) {
      const col = { perfect: '#ffe14d', great: '#6ee36e', good: '#4fc3ff', miss: '#ff5f5f', oops: '#ff9f5f' }[this.judge.q];
      ctx.font = font(40 + this.judge.t * 20); ctx.textAlign = 'center';
      outlined(ctx, t(`mini.${this.judge.q}`), v.w / 2, hitY - 120, col, 6);
    }
    if (this.combo > 3) { ctx.font = font(26); outlined(ctx, `${this.combo} ${t('mini.combo')}`, v.w / 2, hitY - 76, '#fff', 4); }
    // score boards
    ctx.font = font(30); ctx.textAlign = 'center';
    outlined(ctx, String(this.score), v.w * 0.24, 150, '#ffb43b', 6);
    outlined(ctx, String(this.rivalScore), v.w * 0.76, 150, '#fff', 6);
    ctx.font = font(18, '600');
    outlined(ctx, t('hud.you'), v.w * 0.24, 118, '#ffb43b', 4);
    outlined(ctx, t('hud.rival'), v.w * 0.76, 118, '#fff', 4);
    this.drawFx(ctx);
    if (this.countdown > 0) { ctx.font = font(22, '600'); outlined(ctx, t('mini.rhythm.help'), v.w / 2, v.h * 0.6, '#fff', 4); }
    this.drawCountdown(ctx);
  }

  arrow(ctx, x, y, r, lane, filled, a) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ARROW_ROT[lane]); ctx.globalAlpha *= a;
    ctx.beginPath();
    ctx.moveTo(r, 0); ctx.lineTo(0, -r); ctx.lineTo(0, -r * 0.45); ctx.lineTo(-r, -r * 0.45); ctx.lineTo(-r, r * 0.45); ctx.lineTo(0, r * 0.45); ctx.lineTo(0, r); ctx.closePath();
    if (filled) {
      const g = ctx.createLinearGradient(-r, -r, r, r); g.addColorStop(0, '#fff'); g.addColorStop(0.35, LANE_COL[lane]); g.addColorStop(1, LANE_COL[lane]);
      ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#1a1030'; ctx.stroke();
    } else { ctx.lineWidth = 4; ctx.strokeStyle = LANE_COL[lane]; ctx.stroke(); ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fill(); }
    ctx.restore();
  }

  hud() {
    const prog = clamp(this.song / this.songEnd, 0, 1);
    return { time: Math.max(0, this.songEnd - Math.max(0, this.song)), timeMax: this.songEnd, obj: `${t('hud.you')} ${this.score} · ${t('hud.rival')} ${this.rivalScore}`, objP: prog, points: this.score };
  }

  autopilot(bot, dt) {
    bot.step();
    for (const k of LANES) bot.set(k, false);
    for (const n of this.notes) {
      if (n.hit || n.ap) continue;
      const d = n.t - this.song;
      if (d > 0.1) break;
      if (d < 0.03) { n.ap = true; if (this.r() < 0.93) bot.set(LANES[n.lane], true); }
    }
    bot.sync();
  }
}
