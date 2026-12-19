// First-person missions: drive a stolen ride, chase a target or flee a
// pursuer. A segment-based pseudo-3D renderer draws the road with curves and
// hills, roadside props and traffic; the raccoon's own paws grip the
// steering wheel or handlebar in the foreground.

import { clamp, lerp, rng, rgba, shade, TAU, rrect } from '../util.js';
import { drawFpvPaws, drawRaccoon } from '../art/raccoon.js';
import { drawHuman, drawAnimal } from '../art/characters.js';
import { drawFood, propSprite, FOOD_POINTS } from '../art/props.js';
import { buildBackground } from '../art/scenery.js';
import { PERSONA } from './personas.js';
import { audio } from '../audio.js';
import { t } from '../i18n.js';

const SEG = 200, ROADW = 2000, DRAW = 160, DEPTH = 0.84;
const M = 50; // world units per metre

const VEHICLES = {
  foot: { max: 5400, accel: 3800, steer: 2.2, cam: 620, paws: 'run' },
  mower: { max: 4600, accel: 2600, steer: 1.7, cam: 820, paws: 'bar', bar: '#2e7d32', hood: 'mower' },
  cart: { max: 6000, accel: 3400, steer: 2.4, cam: 760, paws: 'bar', bar: '#c9ced6', grip: '#e53935', hood: 'cart', wobble: 1 },
  golf: { max: 7000, accel: 3600, steer: 1.9, cam: 900, paws: 'wheel', hood: 'golf' },
  icecream: { max: 6600, accel: 2900, steer: 1.6, cam: 1100, paws: 'wheel', hood: 'icecream' },
};

const THEMES = {
  woods: { grass: ['#3f7a35', '#4a8a3d'], road: ['#8a6a46', '#80623f'], rumble: ['#6b4f2f', '#5d4328'], lane: null, side: ['tree', 'pine', 'bush', 'rock', 'log', 'pine', 'tree', 'tent'] },
  suburbs: { grass: ['#5fae45', '#56a03f'], road: ['#6e7276', '#686c70'], rumble: ['#e0e0e0', '#c62828'], lane: '#f4d03f', side: ['house', 'tree', 'mailbox', 'hydrant', 'trashcan', 'bush', 'car', 'house', 'tree', 'fence'] },
  parking: { grass: ['#8e9399', '#868b91'], road: ['#55595e', '#505459'], rumble: ['#f5f5f5', '#f5f5f5'], lane: '#f5f5f5', side: ['car', 'car', 'lamp', 'cart', 'cone', 'trashcan', 'car', 'tires'] },
  city: { grass: ['#a7a9ac', '#9da0a3'], road: ['#5d6166', '#585c61'], rumble: ['#e0e0e0', '#9e9e9e'], lane: '#f4d03f', side: ['building', 'lamp', 'hydrant', 'trashcan', 'dumpster', 'bench', 'building', 'building', 'bags'] },
  backyard: { grass: ['#5fae45', '#56a03f'], road: ['#c9b48a', '#bfa97f'], rumble: ['#a1887f', '#8d6e63'], lane: null, side: ['fence', 'tree', 'bush', 'gnome', 'pot', 'house', 'grill'] },
  dump: { grass: ['#7a6650', '#6f5c48'], road: ['#5a4a3a', '#544536'], rumble: ['#3e3226', '#3e3226'], lane: null, side: ['junk', 'tires', 'bags', 'dumpster', 'junk', 'crate'] },
  school: { grass: ['#5fae45', '#56a03f'], road: ['#c0874f', '#b98048'], rumble: ['#fff', '#fff'], lane: '#fff', side: ['bench', 'trashcan', 'bush', 'tree', 'bus', 'hoop', 'cone'] },
};

const OBST = ['cone', 'trashcan', 'tires', 'puddle', 'box', 'carback', 'walker', 'cat', 'pothole', 'bags'];

export class SceneFPV {
  constructor(game, level) {
    this.g = game; this.L = level; this.D = game.diff;
    this.r = rng(level.n * 4441 + 3);
    this.V = VEHICLES[level.vehicle || 'foot'];
    this.theme = THEMES[level.env] || THEMES.suburbs;
    this.bg = buildBackground(level.env, level.tod, level.n * 1009 + 17, null);
    this.per = PERSONA[game.run.raccoon] || PERSONA.rocco;
    const hs = this.per.stats.handling;
    this.steerK = this.V.steer * (0.75 + hs * 0.05);
    this.maxSpeed = this.V.max * (0.92 + this.per.stats.speed * 0.012);
    this.goal = level.dist * M;
    this.time = Math.round(level.time * this.D.time);
    this.timeMax = this.time;
    this.buildTrack();
    this.pos = 0; this.speed = 0; this.px = 0; this.t = 0;
    this.hp = Math.round((90 + this.per.stats.stamina * 4 + game.run.stamina * 1.2) * this.D.hp); this.maxHp = this.hp;
    this.inv = 0; this.points = 0; this.food = 0; this.crashes = 0; this.hurtTaken = 0;
    this.jumpY = 0; this.jumpV = 0;
    this.texts = []; this.shakeT = 0; this.bgOff = 0;
    this.done = null; this.endT = 0;
    this.countdown = 3.2;
    if (level.type === 'chase') { this.target = { z: 15000 / Math.sqrt(this.D.enemySpeed), x: 0, speed: this.maxSpeed * 0.9, wob: 0, kind: level.target }; }
    if (level.type === 'flee') { this.chaser = { z: -4000, speed: this.maxSpeed * 0.5, kind: level.pursuer }; }
    audio.engineStart(level.vehicle || 'foot');
  }

  buildTrack() {
    const r = this.r;
    const n = Math.ceil(this.goal / SEG) + DRAW + 50;
    this.segs = [];
    let curve = 0, hill = 0, y = 0;
    let k = 0;
    while (this.segs.length < n) {
      // sections: straight, curve, hill
      const len = 25 + Math.floor(r() * 50);
      const c = r() < 0.65 ? (r() - 0.5) * (this.L.env === 'city' ? 5 : 7) : 0;
      const h = r() < 0.5 ? (r() - 0.5) * 60 : 0;
      for (let i = 0; i < len && this.segs.length < n; i++) {
        const u = i / len;
        const ease = Math.sin(u * Math.PI);
        curve = c * ease;
        hill = h * ease;
        y += hill;
        const s = { i: this.segs.length, curve, y, sprites: [], obs: null, food: null };
        if (this.segs.length > 12 && r() < 0.42) {
          const side = r() < 0.5 ? -1 : 1;
          const kind = r.pick(this.theme.side);
          const far = kind === 'house' || kind === 'building' || kind === 'bus' ? 2.4 : 1.35;
          s.sprites.push({ kind, x: side * (far + r() * 1.4), v: r.int(0, 7), flip: side > 0 });
        }
        this.segs.push(s);
      }
      k++;
    }
    // obstacles and food
    const density = 0.045 + this.L.n * 0.0011 * this.D.ai;
    for (let i = 40; i < this.segs.length - DRAW; i++) {
      const s = this.segs[i];
      if (r() < density) {
        let kind = r.pick(OBST);
        if (this.L.env === 'woods' && (kind === 'carback' || kind === 'walker')) kind = r.pick(['log', 'rock', 'puddle']);
        s.obs = { kind, x: (r() - 0.5) * 1.4, v: r.int(0, 7), vx: kind === 'walker' || kind === 'cat' ? (r() < 0.5 ? 0.35 : -0.35) : 0, speed: kind === 'carback' ? 2200 + r() * 1200 : 0, z: i * SEG, hit: false };
      } else if (r() < 0.06) s.food = { kind: r.pick(['pizza', 'donut', 'burger', 'icecream', 'hotdog', 'fries']), x: (r() - 0.5) * 1.2, taken: false };
      if (r() < 0.006) s.food = { kind: 'heart', x: (r() - 0.5) * 1.0, taken: false };
    }
    this.trackLen = this.segs.length * SEG;
    this.movers = this.segs.filter((s) => s.obs && (s.obs.speed || s.obs.vx)).map((s) => s.obs);
  }

  seg(z) { return this.segs[Math.floor(z / SEG) % this.segs.length]; }

  update(dt, inp) {
    if (this.done) { this.endT += dt; this.speed *= 0.97; this.pos += this.speed * dt; audio.engineSet(this.speed / this.maxSpeed * 0.5); return; }
    this.t += dt;
    if (this.countdown > 0) {
      const b = Math.ceil(this.countdown); this.countdown -= dt;
      if (Math.ceil(this.countdown) !== b && this.countdown > 0) audio.sfx('tick');
      if (this.countdown <= 0) audio.sfx('go');
      audio.engineSet(0.1 + Math.random() * 0.05);
      return;
    }
    const before = Math.ceil(this.time);
    this.time -= dt;
    if (this.time <= 10 && Math.ceil(this.time) !== before) audio.sfx('tick');
    if (this.time <= 0) { this.time = 0; this.finish(false, 'timeout'); return; }
    this.inv -= dt; this.shakeT -= dt;
    // throttle: auto-cruise at 75 %, up to boost, down to brake
    const foot = this.L.vehicle === 'foot';
    let target = this.maxSpeed * 0.78;
    if (inp.down('up') || inp.down('special')) target = this.maxSpeed;
    if (inp.down('down')) target = this.maxSpeed * 0.3;
    const s0 = this.seg(this.pos);
    const off = Math.abs(this.px) > 1.05;
    if (off) target *= 0.55;
    this.speed = lerp(this.speed, target, Math.min(1, dt * (this.speed < target ? this.V.accel / this.maxSpeed : 2.2)));
    // steering with centrifugal drift
    const steer = inp.axisX;
    const sp = this.speed / this.maxSpeed;
    this.px += steer * dt * this.steerK * (0.4 + sp * 0.8);
    this.px -= s0.curve * sp * sp * dt * 0.42;
    if (this.V.wobble) this.px += Math.sin(this.t * 7) * dt * 0.06 * sp;
    this.px = clamp(this.px, -1.7, 1.7);
    this.steer = lerp(this.steer || 0, steer, Math.min(1, dt * 8));
    // hop (on foot)
    if (foot && inp.pressed('jump') && this.jumpY === 0) { this.jumpV = 900; audio.sfx('jump'); }
    if (this.jumpY > 0 || this.jumpV > 0) { this.jumpY += this.jumpV * dt; this.jumpV -= 2600 * dt; if (this.jumpY <= 0) { this.jumpY = 0; this.jumpV = 0; audio.sfx('land'); } }
    if (!foot && inp.pressed('jump')) audio.sfx('honk', { pitch: this.L.vehicle === 'icecream' ? 1.3 : 1 });
    this.pos += this.speed * dt;
    this.bgOff += s0.curve * sp * dt * 60;
    audio.engineSet(sp);
    // movers (traffic, pedestrians)
    for (const o of this.movers) {
      if (o.hit) continue;
      if (o.speed) o.z += o.speed * dt;
      if (o.vx) { o.x += o.vx * dt; if (Math.abs(o.x) > 1.4) o.vx = -o.vx; }
    }
    this.collide();
    // pickups
    for (let i = 0; i < 2; i++) {
      const s = this.segs[(Math.floor(this.pos / SEG) + 1 + i) % this.segs.length];
      if (s.food && !s.food.taken && Math.abs(s.food.x - this.px) < 0.3 && this.jumpY < 150) {
        s.food.taken = true;
        if (s.food.kind === 'heart') { this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.3); audio.sfx('levelup'); this.addText(t('msg.heal'), '#ff8fb8'); }
        else { const pts = FOOD_POINTS[s.food.kind] || 100; this.points += pts; this.food++; audio.sfx('chomp'); this.addText(`+${pts}`, '#ffd84a'); this.speed = Math.min(this.maxSpeed * 1.1, this.speed + 600); }
      }
    }
    // missions
    if (this.target) {
      const T = this.target;
      const ts = this.maxSpeed * Math.min(0.975, (0.92 + this.L.n / 1000) * (1 + (this.D.enemySpeed - 1) * 0.06)) * (T.z - this.pos > 20000 ? 0.9 : 1); // close to full throttle; slight rubber band
      T.speed = lerp(T.speed, ts * (0.95 + Math.sin(this.t * 0.7) * 0.08), dt);
      T.z += T.speed * dt;
      T.wob += dt;
      T.x = Math.sin(T.wob * 0.8) * 0.6;
      const gap = T.z - this.pos;
      if (T.drop == null) T.drop = 3;
      T.drop -= dt;
      if (T.drop <= 0 && gap < 9000) { T.drop = 2.2 / this.D.ai + this.r() * 2; const si = Math.floor(T.z / SEG) + 2; const s = this.segs[si % this.segs.length]; if (s && !s.obs) { s.obs = { kind: T.kind === 'squirrel' ? 'acorns' : T.kind === 'limo' ? 'cone' : 'box', x: T.x, z: si * SEG, hit: false, v: 0 }; } }
      if (gap < 420 && Math.abs(T.x - this.px) < 0.45 && (inp.pressed('attack') || inp.pressed('interact') || gap < 160)) { this.points += 1200; this.finish(true, 'caught'); }
      if (T.z >= this.goal + 3000) this.finish(false, 'escaped');
      this.gap = gap;
    } else if (this.chaser) {
      const C = this.chaser;
      const cs = this.maxSpeed * Math.min(0.97, (0.8 + this.t / (this.L.time * 6)) * (1 + (this.D.enemySpeed - 1) * 0.3));
      C.speed = lerp(C.speed, cs, dt * 0.5);
      C.z += C.speed * dt;
      this.gap = this.pos - C.z;
      if (this.gap < 120) { this.hp = 0; this.finish(false, 'caught'); }
      if (this.pos >= this.goal) { this.points += 800; this.finish(true, 'escaped'); }
      if (Math.floor(this.t * 2) !== Math.floor((this.t - dt) * 2) && this.gap < 1200) audio.sfx(C.kind === 'tow' ? 'honk' : 'alarm', { pitch: 0.7 });
    } else if (this.pos >= this.goal) { this.points += 600; this.finish(true, 'arrived'); }
    for (const x of this.texts) { x.life -= dt; x.y -= 60 * dt; }
    this.texts = this.texts.filter((x) => x.life > 0);
  }

  collide() {
    if (this.inv > 0) return;
    const pz = this.pos + this.V.cam * 0.8;
    const check = (o) => {
      if (!o || o.hit) return;
      const dz = o.z - pz;
      if (dz < -40 || dz > 220) return;
      const w = o.kind === 'carback' ? 0.42 : o.kind === 'puddle' ? 0.35 : 0.24;
      if (Math.abs(o.x - this.px) > w) return;
      if (this.jumpY > 120 && o.kind !== 'carback' && o.kind !== 'walker') return;
      o.hit = true;
      if (o.kind === 'puddle') { this.speed *= 0.6; audio.sfx('splash'); this.addText(t('msg.splash'), '#9cf'); return; }
      const dmg = { carback: 22, walker: 10, cat: 8, cone: 6, trashcan: 10, tires: 14, pothole: 8, box: 8, bags: 6, acorns: 4, log: 14, rock: 16 }[o.kind] || 10;
      this.speed *= 0.35;
      this.inv = 1.1; this.shakeT = 0.4; this.crashes++;
      const d = Math.round(dmg * this.D.damage);
      this.hp -= d; this.hurtTaken += d;
      this.g.shake(10);
      audio.sfx(o.kind === 'walker' ? 'scream' : o.kind === 'cat' ? 'meow' : 'crash');
      this.addText(`-${d}`, '#ff6b6b');
      if (this.hp <= 0) { this.hp = 0; this.finish(false, 'wrecked'); }
    };
    for (let i = -1; i < 3; i++) check(this.segs[(Math.floor(pz / SEG) + i + this.segs.length) % this.segs.length].obs);
    for (const o of this.movers) if (o.speed) check(o);
  }

  finish(win, reason) {
    if (this.done) return;
    const tb = win ? Math.round(this.time * 15) : 0;
    const nd = win && this.hurtTaken === 0 ? 500 : 0;
    this.done = { win, reason, food: this.food, kos: 0, chaos: 0, timeBonus: tb, noDamage: nd, base: this.points, time: this.t };
    audio.sfx(win ? 'win' : 'lose');
    setTimeout(() => audio.engineStop(), 1500);
  }

  addText(s, c) { this.texts.push({ s, c, life: 1.2, y: 0 }); }

  // ------------------------------------------------------------------------

  render(ctx) {
    const v = this.g.view, W = v.w, H = v.h;
    const shx = this.shakeT > 0 ? (Math.random() - 0.5) * 16 : 0, shy = this.shakeT > 0 ? (Math.random() - 0.5) * 12 : 0;
    const foot = this.L.vehicle === 'foot';
    const bob = foot ? Math.abs(Math.sin(this.t * 9 * (this.speed / this.maxSpeed + 0.2))) * 14 : Math.sin(this.t * 20) * 1.5 * (this.speed / this.maxSpeed);
    const horizon = H * 0.5;
    ctx.save();
    ctx.translate(shx, shy);
    // sky + panorama (layers of the 2D backgrounds)
    const L = this.bg.layers;
    for (let i = 0; i < L.length; i++) {
      const lay = L[i];
      const sc = H / 720 * 1.15;
      const lw = lay.c.width * sc, lh = lay.c.height * sc;
      const off = (((this.bgOff * (i + 1) * 4) % lw) + lw) % lw;
      const y = horizon - lh * 0.86 + (i === 0 ? 0 : (i * 6));
      for (let x = -off; x < W; x += lw) ctx.drawImage(lay.c, x, y, lw, lh);
      if (i === 0 && y > 0) { ctx.fillStyle = shade('#000000', 0); ctx.drawImage(lay.c, 0, 0, lay.c.width, 2, 0, 0, W, y + 2); }
    }
    // road segments
    const base = Math.floor(this.pos / SEG);
    const camH = this.V.cam + this.jumpY + bob;
    const baseSeg = this.segs[base % this.segs.length];
    const pct = (this.pos % SEG) / SEG;
    const camY = camH + lerp(baseSeg.y, this.segs[(base + 1) % this.segs.length].y, pct);
    let x = 0, dx = -baseSeg.curve * pct;
    let maxY = H;
    const proj = [];
    for (let n = 0; n < DRAW; n++) {
      const s = this.segs[(base + n) % this.segs.length];
      const z1 = (n * SEG) - (this.pos % SEG), z2 = z1 + SEG;
      const p1 = this.project(this.px * ROADW - x, s.y - camY, z1, W, H);
      x += dx; dx += s.curve;
      const s2 = this.segs[(base + n + 1) % this.segs.length];
      const p2 = this.project(this.px * ROADW - x, s2.y - camY, z2, W, H);
      proj.push({ s, p1, p2, clip: maxY });
      if (z1 <= 1 || p2.y >= maxY || p2.y >= p1.y) continue;
      this.drawSegment(ctx, W, s.i, p1, p2, n);
      maxY = p2.y;
    }
    // sprites far to near
    for (let n = proj.length - 1; n >= 1; n--) {
      const { s, p1, clip } = proj[n];
      if (p1.scale <= 0) continue;
      if (n > 2) for (const sp of s.sprites) this.drawSpriteAt(ctx, sp, p1, clip, W, H);
      if (s.obs && !s.obs.hit && !s.obs.speed) this.drawObstacle(ctx, s.obs, p1, clip, W, H);
      if (s.food && !s.food.taken) { const fx = p1.x + p1.scale * s.food.x * ROADW * W / 2, fy = p1.y - p1.scale * 260 * H / 2 * 0.9; const sc = p1.scale * W * 2.4; if (sc > 0.08 && fy < clip) drawFood(ctx, s.food.kind, fx, fy + Math.sin(this.t * 4) * sc * 4, sc, this.t); }
      // moving traffic in this segment
      for (const o of this.movers) if (o.speed && !o.hit && Math.floor(o.z / SEG) === base + n) this.drawObstacle(ctx, o, p1, clip, W, H);
      if (this.target && Math.floor(this.target.z / SEG) === base + n) this.drawTarget(ctx, p1, clip, W, H);
    }
    // speed lines
    const sp = this.speed / this.maxSpeed;
    if (sp > 0.85) {
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2;
      for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU + this.t; const r1 = W * 0.35 + ((this.t * 900 + i * 97) % (W * 0.3)); ctx.beginPath(); ctx.moveTo(W / 2 + Math.cos(a) * r1, horizon + Math.sin(a) * r1 * 0.6); ctx.lineTo(W / 2 + Math.cos(a) * (r1 + 60), horizon + Math.sin(a) * (r1 + 60) * 0.6); ctx.stroke(); }
    }
    if (this.bg.tod === 'night' || this.bg.tod === 'dusk') {
      const g = ctx.createRadialGradient(W / 2, H * 0.7, 40, W / 2, H * 0.6, W * 0.7);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, this.bg.tod === 'night' ? 'rgba(5,8,30,0.6)' : 'rgba(40,10,40,0.25)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
    // cockpit
    this.drawHood(ctx, W, H, bob);
    drawFpvPaws(ctx, W, H + (foot ? bob * 2 : 0), this.per.look, this.t, { kind: this.V.paws, steer: this.steer, speed: 6 + sp * 10, barColor: this.V.bar, grip: this.V.grip });
    if (this.chaser) this.drawMirror(ctx, W, H);
    ctx.restore();
    // texts
    for (const tx of this.texts) {
      ctx.globalAlpha = Math.min(1, tx.life * 2);
      ctx.font = `bold ${Math.round(H * 0.05)}px ui-rounded, sans-serif`; ctx.textAlign = 'center';
      ctx.lineWidth = 6; ctx.strokeStyle = '#000'; ctx.strokeText(tx.s, W / 2, H * 0.4 + tx.y); ctx.fillStyle = tx.c; ctx.fillText(tx.s, W / 2, H * 0.4 + tx.y);
      ctx.globalAlpha = 1;
    }
    if (this.inv > 0 && Math.floor(this.inv * 10) % 2) { ctx.fillStyle = 'rgba(255,0,0,0.12)'; ctx.fillRect(0, 0, W, H); }
    if (this.countdown > 0) {
      ctx.font = `bold ${Math.round(H * 0.2)}px ui-rounded, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 10; ctx.strokeStyle = '#000'; ctx.fillStyle = '#ffb43b';
      const n = Math.ceil(this.countdown);
      ctx.strokeText(n, W / 2, H * 0.4); ctx.fillText(n, W / 2, H * 0.4);
      ctx.textBaseline = 'alphabetic';
    }
  }

  project(x, y, z, W, H) {
    const scale = z > 1 ? DEPTH / z : 0;
    return { x: W / 2 + scale * x * W / 2, y: H / 2 - scale * y * H / 2, w: scale * ROADW * W / 2, scale };
  }

  drawSegment(ctx, W, i, p1, p2, n) {
    const th = this.theme;
    const alt = Math.floor(i / 3) % 2;
    const fog = Math.min(1, n / DRAW);
    ctx.fillStyle = th.grass[alt];
    ctx.fillRect(0, p2.y, W, p1.y - p2.y + 1);
    const quad = (x1, y1, w1, x2, y2, w2, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(x1 - w1, y1); ctx.lineTo(x2 - w2, y2); ctx.lineTo(x2 + w2, y2); ctx.lineTo(x1 + w1, y1); ctx.closePath(); ctx.fill(); };
    const r1 = p1.w / 8, r2 = p2.w / 8;
    quad(p1.x, p1.y, p1.w + r1, p2.x, p2.y, p2.w + r2, th.rumble[alt]);
    quad(p1.x, p1.y, p1.w, p2.x, p2.y, p2.w, th.road[alt]);
    if (th.lane && alt) {
      const l1 = p1.w / 40, l2 = p2.w / 40;
      for (const k of [-1 / 3, 1 / 3]) quad(p1.x + p1.w * k * 2, p1.y, l1, p2.x + p2.w * k * 2, p2.y, l2, th.lane);
    }
    if (fog > 0.4) { ctx.fillStyle = rgba(this.bg.tod === 'night' ? '#0b1230' : '#c8dcf0', (fog - 0.4) * 0.8); ctx.fillRect(0, p2.y, W, p1.y - p2.y + 1); }
  }

  drawSpriteAt(ctx, sp, p, clip, W, H) {
    const spr = propSprite(sp.kind, sp.v);
    const m = spr.meta;
    const sc = p.scale * W * 2.2 * (sp.kind === 'house' || sp.kind === 'building' ? 1.8 : 1.3);
    const w = spr.width / m.K * sc, h = spr.height / m.K * sc;
    const x = p.x + p.scale * sp.x * ROADW * W / 2;
    const y = p.y;
    if (w < 2 || w > W * 1.1) return;
    const top = y - m.oy * sc;
    if (top >= clip) return;
    const visH = Math.min(h, clip - top);
    ctx.save();
    if (sp.flip) { ctx.translate(x, 0); ctx.scale(-1, 1); ctx.translate(-x, 0); }
    ctx.drawImage(spr, 0, 0, spr.width, spr.height * (visH / h), x - m.ox * sc, top, w, visH);
    ctx.restore();
  }

  drawObstacle(ctx, o, p, clip, W, H) {
    let pp = p;
    if (o.speed) {
      const dz = o.z - this.pos;
      if (dz < 20) return;
      pp = this.project((this.px - o.x) * ROADW, -this.V.cam, dz, W, H);
      pp.x = W / 2 + pp.scale * (o.x - this.px) * ROADW * W / 2 + (p.x - W / 2 - (p.scale * -this.px * ROADW * W / 2));
    }
    const sc = pp.scale * W * 2.2;
    if (sc < 0.05) return;
    const x = pp.x + (o.speed ? 0 : pp.scale * o.x * ROADW * W / 2);
    const y = o.speed ? p.y : pp.y;
    if (y - 60 * sc > clip) return;
    ctx.save();
    switch (o.kind) {
      case 'puddle': ctx.fillStyle = 'rgba(80,140,220,0.6)'; ctx.beginPath(); ctx.ellipse(x, y, 90 * sc, 16 * sc, 0, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.beginPath(); ctx.ellipse(x - 20 * sc, y - 3 * sc, 30 * sc, 4 * sc, 0, 0, TAU); ctx.fill(); break;
      case 'pothole': ctx.fillStyle = '#2a2a2a'; ctx.beginPath(); ctx.ellipse(x, y, 60 * sc, 12 * sc, 0, 0, TAU); ctx.fill(); break;
      case 'carback': this.drawCarBack(ctx, x, y, sc * 1.25, o.v); break;
      case 'walker': ctx.translate(x, y); drawHuman(ctx, { x: 0, y: 0, s: sc * 0.75, kind: ['jogger', 'mailman', 'kid', 'teacher', 'dad'][o.v % 5], anim: o.hit ? 'shocked' : 'walk', t: this.t, facing: Math.sign(o.vx) || 1 }); break;
      case 'cat': ctx.translate(x, y); drawAnimal(ctx, { x: 0, y: 0, s: sc * 1.1, kind: o.v % 2 ? 'cat' : 'ginger', anim: 'run', t: this.t, facing: Math.sign(o.vx) || 1 }); break;
      case 'acorns': for (let i = 0; i < 4; i++) drawFood(ctx, 'acorn', x + (i - 1.5) * 18 * sc, y - 8 * sc, sc * 1.2, 0, false); break;
      default: {
        const name = { box: 'box', tires: 'tires', cone: 'cone', trashcan: 'trashcan', bags: 'bags', log: 'log', rock: 'rock' }[o.kind] || 'cone';
        const spr = propSprite(name, o.v || 0);
        const m = spr.meta, s2 = sc * 1.3;
        ctx.drawImage(spr, x - m.ox * s2, y - m.oy * s2, spr.width / m.K * s2, spr.height / m.K * s2);
      }
    }
    ctx.restore();
  }

  drawCarBack(ctx, x, y, s, v) {
    const cols = ['#e53935', '#1e88e5', '#fdd835', '#43a047', '#8e24aa', '#f5f5f5', '#ff7043', '#455a64'];
    const c = cols[v % cols.length];
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    ctx.strokeStyle = '#231d26'; ctx.lineWidth = 3;
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(0, 0, 90, 12, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#1d1d1d'; ctx.fillRect(-80, -26, 26, 26); ctx.fillRect(54, -26, 26, 26);
    const g = ctx.createLinearGradient(0, -110, 0, -10); g.addColorStop(0, shade(c, 0.2)); g.addColorStop(1, shade(c, -0.3));
    ctx.fillStyle = g; rrect(ctx, -88, -78, 176, 62, 14); ctx.fill(); ctx.stroke();
    ctx.fillStyle = shade(c, 0.05); ctx.beginPath(); ctx.moveTo(-64, -78); ctx.lineTo(-48, -122); ctx.lineTo(48, -122); ctx.lineTo(64, -78); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#7fb9e6'; ctx.beginPath(); ctx.moveTo(-54, -82); ctx.lineTo(-42, -114); ctx.lineTo(42, -114); ctx.lineTo(54, -82); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ff2b2b'; rrect(ctx, -84, -66, 30, 14, 4); ctx.fill(); rrect(ctx, 54, -66, 30, 14, 4); ctx.fill();
    ctx.fillStyle = '#eee'; rrect(ctx, -24, -44, 48, 14, 3); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#333'; ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('RCN 123', 0, -33);
    ctx.restore();
  }

  drawTarget(ctx, p, clip, W, H) {
    const T = this.target;
    const dz = T.z - this.pos;
    if (dz < 50) return;
    const pp = this.project(0, 0, dz, W, H);
    const sc = pp.scale * W * 2.2;
    const x = p.x + p.scale * T.x * ROADW * W / 2, y = p.y;
    if (y - 100 * sc > clip) return;
    ctx.save(); ctx.translate(x, y);
    if (T.kind === 'pizza') {
      ctx.scale(sc * 1.1, sc * 1.1);
      ctx.fillStyle = '#e53935'; ctx.strokeStyle = '#231d26'; ctx.lineWidth = 3;
      rrect(ctx, -40, -70, 80, 50, 14); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#1d1d1d'; ctx.fillRect(-10, -24, 20, 24);
      ctx.fillStyle = '#f7f0e0'; rrect(ctx, -34, -118, 68, 44, 4); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#e53935'; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('PIZZA', 0, -90);
      drawHuman(ctx, { x: 0, y: -40, s: 0.55, kind: 'pizza', anim: 'sit', t: this.t, facing: 1, shadow: false });
      ctx.fillStyle = '#ff2b2b'; ctx.beginPath(); ctx.arc(0, -50, 6, 0, TAU); ctx.fill();
    } else if (T.kind === 'squirrel') {
      drawAnimal(ctx, { x: 0, y: 0, s: sc * 2.2, kind: 'squirrel', anim: 'run', t: this.t * 1.4, facing: Math.sin(T.wob) > 0 ? 1 : -1 });
      drawFood(ctx, 'acorn', 0, -60 * sc * 2.2, sc * 2, this.t, false);
    } else {
      // the Mayor's limousine from behind
      ctx.scale(sc * 1.3, sc * 1.3);
      ctx.fillStyle = '#111'; ctx.strokeStyle = '#000'; ctx.lineWidth = 3;
      rrect(ctx, -100, -90, 200, 74, 14); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#333'; ctx.beginPath(); ctx.moveTo(-74, -90); ctx.lineTo(-58, -130); ctx.lineTo(58, -130); ctx.lineTo(74, -90); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ff2b2b'; ctx.fillRect(-96, -70, 30, 12); ctx.fillRect(66, -70, 30, 12);
      ctx.fillStyle = '#f1c40f'; ctx.fillRect(-20, -40, 40, 12); ctx.fillStyle = '#000'; ctx.font = 'bold 9px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('MAYOR 1', 0, -31);
      ctx.fillStyle = '#c0392b'; ctx.fillRect(-90, -136, 6, 30); ctx.fillRect(84, -136, 6, 30);
      ctx.fillStyle = '#1d1d1d'; ctx.fillRect(-96, -24, 28, 24); ctx.fillRect(68, -24, 28, 24);
    }
    ctx.restore();
    // marker over the target
    ctx.fillStyle = '#ffb43b'; const my = y - 160 * sc * 1.2 - 30;
    ctx.beginPath(); ctx.moveTo(x - 12, my); ctx.lineTo(x + 12, my); ctx.lineTo(x, my + 16); ctx.closePath(); ctx.fill();
  }

  drawHood(ctx, W, H, bob) {
    const hood = this.V.hood, S = H / 720;
    if (!hood) return;
    ctx.save();
    ctx.strokeStyle = '#231d26'; ctx.lineWidth = 4 * S;
    if (hood === 'mower') {
      const g = ctx.createLinearGradient(0, H * 0.78, 0, H); g.addColorStop(0, '#43a047'); g.addColorStop(1, '#1b5e20');
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(W * 0.2, H); ctx.quadraticCurveTo(W * 0.25, H * 0.8 + bob, W * 0.5, H * 0.79 + bob); ctx.quadraticCurveTo(W * 0.75, H * 0.8 + bob, W * 0.8, H); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fdd835'; ctx.font = `bold ${Math.round(28 * S)}px sans-serif`; ctx.textAlign = 'center'; ctx.fillText('MOW-O-MATIC', W / 2, H * 0.88 + bob);
      ctx.strokeStyle = '#555'; ctx.lineWidth = 10 * S; ctx.beginPath(); ctx.moveTo(W * 0.3, H); ctx.lineTo(W * 0.27, H * 0.82 - 60 * S); ctx.moveTo(W * 0.7, H); ctx.lineTo(W * 0.73, H * 0.82 - 60 * S); ctx.stroke();
    } else if (hood === 'cart') {
      ctx.strokeStyle = '#b0bec5'; ctx.lineWidth = 6 * S;
      for (let i = 0; i < 14; i++) { const x = W * (0.12 + i * 0.055); ctx.beginPath(); ctx.moveTo(x, H); ctx.lineTo(W / 2 + (x - W / 2) * 0.8, H * 0.8 + bob); ctx.stroke(); }
      ctx.beginPath(); ctx.moveTo(W * 0.1, H * 0.8 + bob); ctx.lineTo(W * 0.9, H * 0.8 + bob); ctx.stroke();
      drawFood(ctx, 'cookie', W * 0.4, H * 0.92, 3 * S, 0, false); drawFood(ctx, 'banana', W * 0.6, H * 0.93, 3 * S, 0, false);
    } else if (hood === 'golf' || hood === 'icecream') {
      const col = hood === 'golf' ? '#f5f5f5' : '#ffb3d1';
      ctx.fillStyle = '#2a2a30'; ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(0, H * 0.78); ctx.quadraticCurveTo(W / 2, H * 0.72, W, H * 0.78); ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
      ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(W * 0.05, H * 0.8); ctx.quadraticCurveTo(W / 2, H * 0.68 + bob, W * 0.95, H * 0.8); ctx.lineTo(W * 0.95, H * 0.84); ctx.quadraticCurveTo(W / 2, H * 0.74 + bob, W * 0.05, H * 0.84); ctx.closePath(); ctx.fill(); ctx.stroke();
      // roof posts
      ctx.fillStyle = col; ctx.fillRect(0, 0, 26 * S, H * 0.8); ctx.fillRect(W - 26 * S, 0, 26 * S, H * 0.8);
      ctx.fillRect(0, 0, W, 16 * S);
      if (hood === 'icecream') {
        ctx.fillStyle = '#fff'; for (let x = 0; x < W; x += 60 * S) { ctx.beginPath(); ctx.arc(x + 30 * S, 16 * S, 14 * S, 0, Math.PI); ctx.fill(); }
        drawFood(ctx, 'icecream', W * 0.82, H * 0.72, 3.2 * S, this.t, false);
      } else { ctx.fillStyle = '#4caf50'; ctx.fillRect(W * 0.7, H * 0.84, W * 0.22, 22 * S); ctx.fillStyle = '#fff'; ctx.font = `bold ${Math.round(14 * S)}px sans-serif`; ctx.textAlign = 'center'; ctx.fillText('SUNNY HILLS GOLF CLUB', W * 0.81, H * 0.84 + 16 * S); }
      // dashboard speedo
      const sp = this.speed / this.maxSpeed;
      ctx.save(); ctx.translate(W * 0.16, H * 0.9);
      ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(0, 0, 60 * S, Math.PI, TAU); ctx.fill(); ctx.strokeStyle = '#ddd'; ctx.lineWidth = 3 * S; ctx.stroke();
      ctx.rotate(Math.PI + sp * Math.PI); ctx.strokeStyle = '#ff5252'; ctx.lineWidth = 5 * S; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(50 * S, 0); ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  drawMirror(ctx, W, H) {
    const S = H / 720;
    const mw = 280 * S, mh = 100 * S, mx = W - mw - 30 * S, my = 110 * S;
    ctx.save();
    ctx.fillStyle = '#222'; rrect(ctx, mx - 8 * S, my - 8 * S, mw + 16 * S, mh + 16 * S, 20 * S); ctx.fill();
    ctx.beginPath(); rrect(ctx, mx, my, mw, mh, 14 * S); ctx.clip();
    ctx.fillStyle = this.bg.tod === 'night' ? '#14204a' : '#9fd4ff'; ctx.fillRect(mx, my, mw, mh);
    ctx.fillStyle = this.theme.road[0]; ctx.beginPath(); ctx.moveTo(mx + mw * 0.35, my + mh * 0.45); ctx.lineTo(mx + mw * 0.65, my + mh * 0.45); ctx.lineTo(mx + mw, my + mh); ctx.lineTo(mx, my + mh); ctx.closePath(); ctx.fill();
    ctx.fillStyle = this.theme.grass[0]; ctx.fillRect(mx, my + mh * 0.45, mw * 0.35, mh); ctx.fillRect(mx + mw * 0.65, my + mh * 0.45, mw * 0.35, mh);
    const gap = Math.max(100, this.gap || 2000);
    const k = clamp(600 / gap, 0.15, 1.6);
    ctx.translate(mx + mw / 2, my + mh * 0.45 + 50 * k * S);
    ctx.scale(k * S, k * S);
    ctx.strokeStyle = '#231d26'; ctx.lineWidth = 3;
    const C = this.chaser.kind;
    ctx.fillStyle = C === 'tow' ? '#f39c12' : '#ffd84a';
    rrect(ctx, -70, -110, 140, 110, 12); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#7fb9e6'; rrect(ctx, -54, -96, 108, 40, 6); ctx.fill();
    ctx.fillStyle = '#fff59d'; ctx.beginPath(); ctx.arc(-46, -26, 10, 0, TAU); ctx.arc(46, -26, 10, 0, TAU); ctx.fill();
    ctx.fillStyle = Math.sin(this.t * 12) > 0 ? '#ff2b2b' : '#2b6bff'; ctx.fillRect(-30, -124, 60, 14);
    if (C === 'sweeper') { ctx.fillStyle = '#e0c060'; ctx.fillRect(-80, -10, 160, 16); }
    else { ctx.strokeStyle = '#555'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(0, -110); ctx.lineTo(0, -160); ctx.lineTo(30, -150); ctx.stroke(); }
    ctx.restore();
    ctx.fillStyle = '#fff'; ctx.font = `bold ${Math.round(16 * S)}px sans-serif`; ctx.textAlign = 'center';
    ctx.fillText(t('hud.mirror'), mx + mw / 2, my + mh + 26 * S);
  }

  hud() {
    const h = { hp: this.hp / this.maxHp, st: this.speed / this.maxSpeed, time: this.time, timeMax: this.timeMax, points: this.points, fpv: true };
    h.speed = Math.round(this.speed / M * 1.2);
    if (this.target) { h.obj = `${t('hud.gap')} ${Math.max(0, Math.round((this.gap || 0) / M))} m`; h.objP = clamp(1 - (this.gap || 0) / 15000, 0, 1); }
    else if (this.chaser) { h.obj = `${t('hud.lead')} ${Math.max(0, Math.round((this.gap || 0) / M))} m · ${Math.round(Math.min(1, this.pos / this.goal) * 100)}%`; h.objP = Math.min(1, this.pos / this.goal); }
    else { h.obj = `${Math.round(Math.min(this.pos, this.goal) / M)} / ${this.L.dist} m`; h.objP = Math.min(1, this.pos / this.goal); }
    return h;
  }

  autopilot(bot, dt) {
    bot.step();
    for (const k of ['left', 'right', 'up', 'down', 'jump', 'attack']) bot.set(k, false);
    // score a few candidate lanes by upcoming obstacles, snacks and the target
    const base = Math.floor(this.pos / SEG), pz = this.pos + this.V.cam * 0.8;
    const obs = [];
    for (let i = 0; i < 30; i++) { const sg = this.segs[(base + i) % this.segs.length]; if (sg.obs && !sg.obs.hit && !sg.obs.speed) obs.push(sg.obs); if (sg.food && !sg.food.taken && i < 14) obs.push({ food: true, x: sg.food.x, z: (base + i) * SEG }); }
    for (const m of this.movers) if (m.speed && !m.hit && m.z > pz - 100 && m.z < pz + 6000) obs.push(m);
    let best = this.px, bc = 1e9;
    for (let c = -0.9; c <= 0.91; c += 0.15) {
      let cost = Math.abs(c - this.px) * 0.6;
      if (this.target) cost += Math.abs(c - this.target.x) * (this.gap < 2500 ? 3 : 0.4);
      for (const o of obs) {
        const dz = Math.max(60, o.z - pz);
        const w = o.kind === 'carback' ? 0.55 : o.kind === 'puddle' ? 0.45 : 0.38;
        if (o.food) { if (Math.abs(o.x - c) < 0.2) cost -= 600 / dz; continue; }
        if (Math.abs(o.x - c) < w) cost += 30000 / dz;
      }
      if (cost < bc) { bc = cost; best = c; }
    }
    const d = best - this.px + this.seg(this.pos).curve * 0.05;
    if (d > 0.04) bot.set('right', true); else if (d < -0.04) bot.set('left', true);
    bot.set('up', true);
    // hop over low obstacles on foot when we can't steer around them
    if (this.L.vehicle === 'foot') for (const o of obs) if (!o.food && !o.speed && o.kind !== 'walker' && o.z - pz > 80 && o.z - pz < 300 && Math.abs(o.x - this.px) < 0.3) bot.set('jump', true);
    if (this.target && this.gap < 400) bot.set('attack', this.t % 0.2 < 0.1);
    bot.sync();
  }

  dispose() { audio.engineStop(); }
}

export { drawRaccoon };
