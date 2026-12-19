// Drawing a level: the camera, the 2D (three-quarter) and 3D (perspective)
// views, the painted wall and floor, props, characters (depth sorted),
// lighting, weather and particles. Text HUD lives in the DOM (main.js).

import { W, D, WALL_H, SCENES, rng, drawProp } from './art/scenes.js';
import { drawCat, breedSpec } from './art/cats.js';
import { drawDog, drawMouse, drawLaserDot, drawToy, drawWandString, drawYarn, drawTreat, drawCucumber, drawPuddle, drawVacuum, drawCar, drawItem, drawSpray } from './art/critters.js';
import { drawHuman, drawBubble } from './art/humans.js';
import { drawBoss } from './art/bosses.js';
import { ellipse, alpha, outlinedText, shade, roundRect } from './art/paint.js';

const TAU = Math.PI * 2;
const K = 0.56; // depth squash of the 2D view
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.view = '2d';
    this.res = 1;
    this.cam = { x: W / 2, y: D / 2, shake: 0 };
    this.level = null;
    this.weather = [];
    this.specs = new Map();
  }

  /** Paint the wall and floor of a scene once (res = texture pixels per unit). */
  prepare(game, res = 1) {
    this.res = res;
    const sc = game.scene;
    const mk = (w, h) => {
      const c = document.createElement('canvas');
      c.width = Math.round(w * res);
      c.height = Math.round(h * res);
      const x = c.getContext('2d');
      x.scale(res, res);
      return [c, x];
    };
    const [wc, wx] = mk(W, WALL_H);
    sc.wall(wx, rng(game.level.seed + 11));
    const [fc, fx] = mk(W, D);
    sc.floor(fx, rng(game.level.seed + 23));
    // soft contact shadow where the floor meets the wall
    const g = fx.createLinearGradient(0, 0, 0, 70);
    g.addColorStop(0, 'rgba(0,0,0,0.35)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    fx.fillStyle = g;
    fx.fillRect(0, 0, W, 70);
    this.wallTex = wc;
    this.floorTex = fc;
    // average edge colours for the 3D side walls
    const sample = (c, x, y) => { try { const d = c.getContext('2d').getImageData(x, y, 1, 1).data; return `rgb(${d[0]},${d[1]},${d[2]})`; } catch { return '#555'; } };
    this.sideCol = sample(wc, 4, Math.floor(wc.height * 0.6));
    this.sideCol2 = sample(wc, wc.width - 4, Math.floor(wc.height * 0.6));
    this.floorEdge = sample(fc, 4, Math.floor(fc.height * 0.5));
    this.level = game.level.n;
    this.weather = [];
    this.cam.x = game.player.x;
    this.cam.y = game.player.y;
    this.cam.shake = 0;
  }

  spec(key, make) {
    let s = this.specs.get(key);
    if (!s) { s = make(); this.specs.set(key, s); }
    return s;
  }

  // --- projection -----------------------------------------------------------------------

  setupCamera(game, dt) {
    const cw = this.canvas.width, ch = this.canvas.height;
    const p = game.player;
    const k = 1 - Math.exp(-dt * 5);
    this.cam.x += (p.x - this.cam.x) * k;
    this.cam.y += (p.y - this.cam.y) * k;
    this.cam.shake = Math.max(0, this.cam.shake - dt * 30);
    this.sx = (Math.random() - 0.5) * this.cam.shake * (cw / 1000);
    this.sy = (Math.random() - 0.5) * this.cam.shake * (cw / 1000);
    if (this.view === '3d') {
      this.f = ch * 0.95;
      this.dist = 640;
      this.camH = 340;
      this.hy = ch * 0.2;
      const viewHalf = (cw / 2) * 1150 / this.f;
      this.cx = clamp(this.cam.x, Math.min(W / 2, viewHalf * 0.55), Math.max(W / 2, W - viewHalf * 0.55));
      this.cy = clamp(this.cam.y, 300, D) + this.dist;
      // never look past the front edge of the floor
      const bottomDepth = (this.camH * this.f) / (ch - this.hy);
      this.cy = Math.min(this.cy, D + bottomDepth);
    } else {
      const s = Math.max(cw / 1500, Math.min(ch / (D * K + WALL_H * 0.62), cw / 560));
      this.s = s;
      const viewW = cw / s;
      this.ox = cw / 2 - (viewW >= W ? W / 2 : clamp(this.cam.x, viewW / 2, W - viewW / 2)) * s;
      const hc = (WALL_H + D * K) * s;
      if (hc <= ch) this.oy = (ch - hc) / 2 + WALL_H * s;
      else this.oy = clamp(ch * 0.62 - this.cam.y * K * s, ch - D * K * s, WALL_H * s);
    }
  }

  /** World (x, y, z) to screen {x, y, s}; null if behind the camera. */
  project(x, y, z = 0) {
    if (this.view === '3d') {
      const depth = this.cy - y;
      if (depth < 60) return null;
      const sc = this.f / depth;
      return { x: this.canvas.width / 2 + (x - this.cx) * sc + this.sx, y: this.hy + (this.camH - z) * sc + this.sy, s: sc };
    }
    return { x: this.ox + x * this.s + this.sx, y: this.oy + y * K * this.s - z * this.s + this.sy, s: this.s };
  }

  // --- background -----------------------------------------------------------------------

  drawBackground(ctx, game) {
    const cw = this.canvas.width, ch = this.canvas.height;
    const sc = game.scene;
    ctx.fillStyle = sc.night ? '#0c0a1e' : '#2a2238';
    ctx.fillRect(0, 0, cw, ch);
    if (this.view === '3d') {
      // sky / ceiling above the wall
      const g = ctx.createLinearGradient(0, 0, 0, ch * 0.5);
      g.addColorStop(0, sc.night ? '#05050f' : shade(this.sideCol, -0.45));
      g.addColorStop(1, sc.night ? '#1a1430' : shade(this.sideCol, -0.25));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, cw, ch);
      // floor, drawn in horizontal strips (perspective texture mapping)
      const top = this.project(0, 0, 0).y;
      ctx.fillStyle = shade(this.floorEdge, -0.35);
      ctx.fillRect(0, top, cw, ch - top);
      const step = Math.max(2, Math.round(ch / 360));
      const r = this.res;
      ctx.imageSmoothingEnabled = true;
      for (let syy = Math.floor(top); syy < ch; syy += step) {
        const depth = (this.camH * this.f) / (syy - this.sy - this.hy + step / 2);
        const wy = this.cy - depth;
        if (wy < 0 || wy > D) continue;
        const x0 = this.cx + (0 - cw / 2 - this.sx) * depth / this.f;
        const x1 = this.cx + (cw / 2 - this.sx) * depth / this.f;
        const a = Math.max(0, x0), b = Math.min(W, x1);
        if (b <= a) continue;
        const dx0 = ((a - x0) / (x1 - x0)) * cw, dx1 = ((b - x0) / (x1 - x0)) * cw;
        const dy = Math.max(1, (depth * depth * step) / (this.camH * this.f));
        ctx.drawImage(this.floorTex, a * r, wy * r, (b - a) * r, Math.max(1, dy * r), dx0, syy, dx1 - dx0 + 1, step + 1);
      }
      // distance haze on the far floor
      const fog = ctx.createLinearGradient(0, top, 0, top + ch * 0.25);
      fog.addColorStop(0, alpha(sc.night ? '#000000' : '#ffffff', sc.night ? 0.35 : 0.12));
      fog.addColorStop(1, alpha('#000000', 0));
      ctx.fillStyle = fog;
      ctx.fillRect(0, top, cw, ch * 0.25);
      // the back wall: a plane parallel to the screen
      const a = this.project(0, 0, WALL_H), b = this.project(W, 0, 0);
      ctx.drawImage(this.wallTex, a.x, a.y, b.x - a.x, b.y - a.y);
      // side walls: perspective-mapped vertical slices of the wall texture
      // (the room continues around the corner), shaded darker
      const near = this.cy - 70;
      const side = (x, col) => {
        const p1 = this.project(x, 0, 0), p2 = this.project(x, 0, WALL_H), p3 = this.project(x, near, WALL_H), p4 = this.project(x, near, 0);
        if (!p1 || !p3) return;
        const left = x < W / 2;
        const xs0 = left ? Math.max(0, Math.floor(p4.x)) : Math.ceil(p1.x);
        const xs1 = left ? Math.floor(p1.x) : Math.min(cw, Math.ceil(p4.x));
        const stepX = Math.max(2, Math.round(cw / 640));
        const r = this.res;
        for (let xs = xs0; xs < xs1; xs += stepX) {
          const den = xs + stepX / 2 - cw / 2 - this.sx;
          if (Math.abs(den) < 1e-3) continue;
          const depth = ((x - this.cx) * this.f) / den;
          if (depth < 60) continue;
          const wy = this.cy - depth;
          if (wy < 0) continue;
          const top = this.hy + (this.camH - WALL_H) * this.f / depth + this.sy;
          const bot = this.hy + this.camH * this.f / depth + this.sy;
          const u = left ? (wy * 0.9) % W : W - ((wy * 0.9) % W) - 2;
          ctx.drawImage(this.wallTex, u * r, 0, 2 * r, WALL_H * r, xs, top, stepX + 1, bot - top);
        }
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.lineTo(p3.x, p3.y); ctx.lineTo(p4.x, p4.y); ctx.closePath();
        const g2 = ctx.createLinearGradient(p1.x, 0, p4.x, 0);
        g2.addColorStop(0, alpha('#000000', 0.18));
        g2.addColorStop(1, alpha('#000000', 0.5));
        ctx.fillStyle = g2;
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.35)';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
        void col;
      };
      side(0, this.sideCol);
      side(W, this.sideCol2);
    } else {
      const s = this.s;
      const top = this.oy - WALL_H * s + this.sy;
      ctx.drawImage(this.wallTex, this.ox + this.sx, top, W * s, WALL_H * s);
      ctx.drawImage(this.floorTex, this.ox + this.sx, this.oy + this.sy, W * s, D * K * s);
      // a slight shadow line at the base of the wall
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(this.ox + this.sx, this.oy + this.sy - 2 * s, W * s, 4 * s);
    }
  }

  // --- the frame ----------------------------------------------------------------------------

  draw(game, dt, opts = {}) {
    const ctx = this.ctx;
    const cw = this.canvas.width, ch = this.canvas.height;
    for (const e of game.events) if (e.type === 'shake' && !opts.reduceMotion) this.cam.shake = Math.max(this.cam.shake, e.amount);
    this.setupCamera(game, dt);
    ctx.save();
    ctx.imageSmoothingQuality = 'high';
    this.drawBackground(ctx, game);
    const t = game.t;

    // flat things on the floor
    for (const q of game.puddles) this.at(ctx, q.x, q.y, 0, (c) => { c.scale(1, this.view === '3d' ? 0.5 : K); drawPuddle(c, q.rx, q.ry / K * 0.55, t); });
    if (game.basket) this.drawBasket(ctx, game);
    for (const r of game.rings) this.drawRing(ctx, r);
    for (const b of game.beams) this.drawBeam(ctx, b, t);

    // shadows
    const shadow = (x, y, z, rx) => {
      const p = this.project(x, y, z);
      if (!p) return;
      ctx.fillStyle = 'rgba(15,8,25,0.28)';
      ellipse(ctx, p.x, p.y, rx * p.s, rx * p.s * (this.view === '3d' ? 0.28 : 0.32));
      ctx.fill();
    };
    const pl = game.player;
    const groundZ = (e) => (e.onProp ? e.onProp.h : 0);
    shadow(pl.x, pl.y, groundZ(pl), 52 * (1 - Math.min(0.5, (pl.z - groundZ(pl)) / 400)));
    for (const h of game.humans) shadow(h.x, h.y, 0, 60);
    for (const d of game.dogs) shadow(d.x, d.y, 0, 56);
    for (const k of game.kittens) shadow(k.x, k.y, 0, 30);
    for (const r of game.rivals) shadow(r.x, r.y, 0, 48);
    for (const m of game.mice) shadow(m.x, m.y, 0, 20);
    for (const toy of game.toys) shadow(toy.x, toy.y, 0, 16 * (1 - toy.z / 400));
    if (game.boss && game.boss.mode !== 'dead') shadow(game.boss.x, game.boss.y, 0, game.boss.id === 'phantom' ? 70 : 130);

    // everything that stands, depth sorted
    const list = [];
    for (const p of game.props) list.push({ k: p.y + p.d / 2, f: () => this.drawPropAt(ctx, p, t) });
    for (const it of game.items) {
      const key = it.state === 'rest' ? it.prop.y + it.prop.d / 2 + 0.5 : it.y;
      list.push({ k: key, f: () => this.at(ctx, it.x, it.state === 'rest' ? it.prop.y + it.prop.d / 2 - 6 : it.y, it.z, (c) => { if (it.rot) c.rotate(it.rot); drawItem(c, it.type, t, it.broken, it.seed); }, 1.3) });
    }
    for (const c of game.cucumbers) list.push({ k: c.y, f: () => this.at(ctx, c.x, c.y, 0, (cc) => { cc.rotate(c.rot * 0.2); drawCucumber(cc); }, 1.2) });
    for (const tr of game.treats) if (!tr.got) list.push({ k: tr.y, f: () => this.at(ctx, tr.x, tr.y, 0, (c) => drawTreat(c, t + tr.t0), 1.4) });
    for (const v of game.vacuums) list.push({ k: v.y, f: () => this.at(ctx, v.x, v.y, 0, (c) => drawVacuum(c, t, true), 1) });
    for (const c of game.cars) list.push({ k: c.y, f: () => this.at(ctx, c.x, c.y, 0, (cc) => { cc.scale(c.dir, 1); drawCar(cc, c.col, t, c.kind); }, 1.25) });
    for (const m of game.mice) list.push({ k: m.y, f: () => this.at(ctx, m.x, m.y, 0, (c) => {
      if (m.broken) { c.globalAlpha = Math.max(0, 1 - m.broken * 1.2); c.translate(0, -m.broken * 60); c.rotate(m.broken * 8); }
      c.scale(Math.cos(m.a) < 0 ? -1 : 1, 1);
      drawMouse(c, m.kindName, t + m.t0, true, false);
    }, 1.3) });
    for (const m of game.minions) list.push({ k: m.y, f: () => this.at(ctx, m.x, m.y, 0, (c) => { c.scale(game.player.x < m.x ? -1 : 1, 1); drawMouse(c, 'mega', t + m.t0, true); }, 1.1) });
    for (const d of game.dogs) list.push({ k: d.y, f: () => this.at(ctx, d.x, d.y, 0, (c) => {
      c.scale(d.face, 1);
      if (d.inv > 0) c.filter = 'brightness(1.6)';
      const act = d.mode === 'wander' ? 'walk' : d.mode === 'bark' ? 'bark' : d.mode === 'charge' ? 'charge' : d.mode === 'flee' || d.mode === 'leave' ? 'flee' : d.mode === 'confused' ? 'scared' : 'idle';
      drawDog(c, d.breed, { action: act, t, walk: d.walk, scale: 1 });
      c.filter = 'none';
      if (d.mode === 'confused') this.dizzy(c, 0, -90, t);
    }, 1.05) });
    for (const k of game.kittens) list.push({ k: k.y, f: () => this.at(ctx, k.x, k.y, k.z, (c) => {
      c.scale(k.face, 1);
      const spec = this.spec('kit' + k.breed + k.seed, () => breedSpec(k.breed, { kitten: true, hat: 'bow', hatColor: ['#ff5d8f', '#6ad1ff', '#ffd54a'][k.seed % 3], seed: k.seed * 7 }));
      const v = Math.hypot(k.vx, k.vy);
      drawCat(c, spec, { action: k.done ? (Math.sin(t * 2 + k.seed) > 0 ? 'sit' : 'sleep') : v > 160 ? 'run' : v > 20 ? 'walk' : 'sit', t: t + k.seed, walk: k.walk, mood: k.mode === 'follow' ? 'happy' : null });
    }) });
    for (const rv of game.rivals) list.push({ k: rv.y, f: () => this.at(ctx, rv.x, rv.y, 0, (c) => {
      c.scale(rv.face, 1);
      const spec = this.spec('rival' + rv.breed + rv.hat, () => breedSpec(rv.breed, { hat: rv.hat, hatColor: '#d33a3a', seed: 77 }));
      const v = Math.hypot(rv.vx, rv.vy);
      drawCat(c, spec, { action: rv.sulk > 0 ? 'sit' : v > 200 ? 'run' : v > 20 ? 'walk' : 'idle', t, walk: rv.walk, mood: rv.sulk > 0 ? 'sad' : rv.chase > 0 ? 'angry' : 'smug' });
      if (rv.yarn) { c.save(); c.translate(70, -4); drawYarn(c, t, '#ff6fa8'); c.restore(); }
    }) });
    for (const h of game.humans) list.push({ k: h.y, f: () => this.drawHumanAt(ctx, game, h, t) });
    for (const toy of game.toys) list.push({ k: toy.y, f: () => this.drawToyAt(ctx, toy, t) });
    if (game.boss) {
      const b = game.boss;
      list.push({ k: b.y, f: () => this.at(ctx, b.x, b.y, b.z || 0, (c) => {
        c.scale(b.face, 1);
        if (b.mode === 'dead') { c.globalAlpha = Math.max(0, 1 - b.dead / 1.6); c.rotate(b.dead * 0.3); c.translate(0, b.dead * 30); }
        if (b.inv > 0) c.filter = 'brightness(1.8)';
        drawBoss(c, b.id, { t: b.t, mode: b.mode, phase: b.phase, hp01: b.hp / b.hpMax });
        c.filter = 'none';
      }) });
    }
    // the player
    const pk = pl.onProp ? Math.max(pl.y, pl.onProp.y + pl.onProp.d / 2 + 1) : pl.y;
    list.push({ k: pk, f: () => this.at(ctx, pl.x, pl.y, pl.z, (c) => {
      c.scale(pl.face, 1);
      if (pl.inv > 0 && Math.floor(t * 14) % 2) c.globalAlpha = 0.45;
      drawCat(c, opts.playerSpec, { action: pl.action, t, walk: pl.walk, actionT: pl.actionDur ? pl.actionT / pl.actionDur : pl.actionT, vz: pl.vz, mood: pl.mood || (game.lasers.length && pl.action !== 'pounce' ? 'hunt' : null) });
      if (pl.stun > 0 && pl.action !== 'hurt') this.dizzy(c, 30, -110, t);
    }) });
    // lasers on the floor and on surfaces sort with the rest; on the wall they are drawn first
    for (const l of game.lasers) {
      if (l.off > 0) continue;
      const onWall = l.y < 8 && l.z > 0;
      const pr = !onWall && l.z > 0 ? game.propAt(l.x, l.y) : null;
      list.push({ k: onWall ? -1 : pr ? pr.y + pr.d / 2 + 0.6 : l.y, f: () => this.drawLaser(ctx, l, t) });
    }
    list.sort((a, b) => a.k - b.k);
    for (const e of list) e.f();

    // sprays
    for (const s of game.sprays) this.drawSprayFx(ctx, s, t);
    // particles
    for (const f of game.fx) {
      const p = this.project(f.x, f.y, f.z);
      if (!p) continue;
      const a = 1 - f.t / f.life;
      ctx.globalAlpha = Math.max(0, a);
      ctx.fillStyle = f.col;
      if (f.kind === 'puff') { ctx.beginPath(); ctx.arc(p.x, p.y, f.size * p.s * (1 + f.t * 2), 0, TAU); ctx.fill(); }
      else if (f.kind === 'star') { this.starAt(ctx, p.x, p.y, f.size * p.s * 1.4, f.t * 6); }
      else { ctx.beginPath(); ctx.arc(p.x, p.y, f.size * p.s, 0, TAU); ctx.fill(); }
      ctx.globalAlpha = 1;
    }
    // light and weather
    this.lighting(ctx, game, t, opts);
    this.drawWeather(ctx, game, dt, opts);
    // floating texts
    for (const f of game.floaters) {
      const p = this.project(f.x, f.y, f.z);
      if (!p) continue;
      ctx.globalAlpha = Math.min(1, (1.3 - f.t) * 2.5);
      const size = (f.big ? 34 : 24 + Math.min(f.combo || 0, 5) * 2) * Math.max(0.7, p.s) * (f.t < 0.12 ? 0.6 + f.t * 3.3 : 1);
      outlinedText(ctx, f.text, p.x, p.y, size, f.col, '#2a1630');
      ctx.globalAlpha = 1;
    }
    // countdown
    if (game.state === 'intro' && !game.opts.demo) {
      const n = Math.ceil(game.introT * 1.4);
      const u = game.introT * 1.4 % 1;
      outlinedText(ctx, n >= 3 ? opts.readyText || 'READY?' : String(n), cw / 2, ch * 0.42, ch * 0.09 * (1 + u * 0.3), '#ffd54a', '#2a1630');
    }
    ctx.restore();
  }

  /** Run a drawing function at a world position, scaled to the projection. */
  at(ctx, x, y, z, fn, mul = 1) {
    const p = this.project(x, y, z);
    if (!p) return;
    if (p.x < -400 || p.x > this.canvas.width + 400) return;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(p.s * mul, p.s * mul);
    fn(ctx, p);
    ctx.restore();
  }

  drawPropAt(ctx, p, t) {
    const front = this.project(p.x, p.y + p.d / 2, 0);
    if (!front) return;
    let top = K;
    if (this.view === '3d') {
      const a = this.project(p.x, p.y + p.d / 2, p.h || 40), b = this.project(p.x, p.y - p.d / 2, p.h || 40);
      top = b && a ? clamp((a.y - b.y) / (a.s * p.d), 0.05, 0.8) : 0.3;
    }
    ctx.save();
    ctx.translate(front.x, front.y);
    ctx.scale(front.s, front.s);
    drawProp(ctx, p, t, top);
    ctx.restore();
  }

  drawHumanAt(ctx, game, h, t) {
    const toy = game.toys.find((q) => q.owner === h);
    let action = h.action, holding = null, aim;
    if (h.role === 'pointer') {
      holding = 'pointer';
      const l = game.lasers[0];
      action = 'point';
      if (l) aim = clamp(1.1 + (h.y - l.y) / 900 + Math.abs(l.x - h.x) / 2400, 0.6, 2.2);
    } else if (h.role === 'wand') { action = 'dangle'; }
    else if (h.role === 'grump') { holding = 'spray'; action = h.walking ? 'walk' : 'idle'; }
    else if (h.role === 'trick' && h.request) { action = 'offer'; holding = 'treat'; }
    if (h.mood === 'laugh') action = 'laugh';
    else if (h.mood === 'clap') action = 'clap';
    else if (h.mood === 'surprised') action = 'surprised';
    else if (h.mood === 'think') action = 'think';
    else if (h.mood === 'spray') { action = 'spray'; holding = 'spray'; aim = 1.4; }
    else if (h.mood === 'happy') action = 'wave';
    if (h.role === 'grump' && h.anger > 0.5 && !h.mood) action = 'angry';
    const p = this.project(h.x, h.y, 0);
    if (!p) return;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(p.s, p.s);
    ctx.save();
    ctx.scale(h.face, 1);
    drawHuman(ctx, h.spec, { action, t: t + h.t0, holding, aim, mood: h.mood === 'clap' ? 'happy' : null, look: h.face > 0 ? 0.8 : 0.2, walk: (t + h.t0) * 6 });
    ctx.restore();
    // trick request bubble with a little cat doing the trick
    if (h.request && game.state === 'play') {
      ctx.save();
      ctx.translate(0, -(h.spec.kid ? 215 : 290));
      const pulse = Math.max(0, Math.sin(t * 6));
      drawBubble(ctx, 120, 100, (c) => {
        c.save();
        c.translate(-6, 34);
        c.scale(0.55, 0.55);
        const spec = this.spec('bubblecat', () => breedSpec('ginger', { seed: 3 }));
        drawCat(c, spec, { action: h.request, t, actionT: (t * 0.9) % 1 });
        c.restore();
      }, pulse);
      ctx.restore();
    }
    if (h.role === 'grump' && h.anger > 0.3) {
      ctx.fillStyle = '#ff4f4f';
      ctx.font = 'bold 40px "Lilita One", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(h.anger > 1 ? '!!' : '!', 50, -300);
    }
    ctx.restore();
  }

  drawToyAt(ctx, toy, t) {
    const h = toy.owner;
    const hand = this.project(toy.x - (toy.x - h.x) * 0.4, h.y + 10, h.spec.kid ? 240 : 330);
    const tp = this.project(toy.x, toy.y, toy.z + 26);
    if (!hand || !tp) return;
    ctx.save();
    ctx.translate(hand.x, hand.y);
    const s = tp.s;
    ctx.scale(s, s);
    drawWandString(ctx, (tp.x - hand.x) / s * 0.3, -40, (tp.x - hand.x) / s, (tp.y - hand.y) / s);
    ctx.restore();
    ctx.save();
    ctx.translate(tp.x, tp.y);
    ctx.scale(s * 1.3, s * 1.3);
    drawToy(ctx, toy.type, t, toy.swing);
    ctx.restore();
  }

  drawLaser(ctx, l, t) {
    const p = this.project(l.x, l.y, l.z);
    if (!p) return;
    const trail = l.trail.map(([x, y, z]) => { const q = this.project(x, y, z); return q ? [(q.x - p.x) / p.s, (q.y - p.y) / p.s] : [0, 0]; });
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(p.s, p.s * (l.z > 0 && l.y < 8 ? 1 : this.view === '3d' ? 0.6 : 0.7));
    drawLaserDot(ctx, t + l.t0, l.col, l.decoy ? 0.9 : 1, trail);
    ctx.restore();
  }

  drawBasket(ctx, game) {
    const b = game.basket;
    this.at(ctx, b.x, b.y, 0, (c) => {
      c.save();
      c.scale(1, this.view === '3d' ? 0.5 : K);
      c.fillStyle = alpha('#ffd54a', 0.18 + 0.08 * Math.sin(game.t * 4));
      c.beginPath(); c.arc(0, 0, b.r, 0, TAU); c.fill();
      c.strokeStyle = alpha('#ffd54a', 0.7);
      c.setLineDash([14, 10]);
      c.lineWidth = 4;
      c.stroke();
      c.restore();
      // a wicker basket with a cushion
      c.beginPath();
      c.moveTo(-60, -40); c.lineTo(60, -40); c.lineTo(48, 0); c.lineTo(-48, 0); c.closePath();
      c.fillStyle = '#c99a5a'; c.fill();
      c.strokeStyle = '#6a4a1a'; c.lineWidth = 3; c.stroke();
      c.strokeStyle = '#8a6a2a'; c.lineWidth = 2;
      for (let i = -50; i < 60; i += 12) { c.beginPath(); c.moveTo(i, -40); c.lineTo(i * 0.8, 0); c.stroke(); }
      for (let y = -32; y < 0; y += 10) { c.beginPath(); c.moveTo(-58 + (y + 40) * 0.3, y); c.lineTo(58 - (y + 40) * 0.3, y); c.stroke(); }
      c.beginPath(); c.ellipse(0, -40, 60, 12, 0, 0, TAU); c.fillStyle = '#e8577a'; c.fill(); c.stroke();
    });
  }

  drawRing(ctx, r) {
    ctx.save();
    ctx.strokeStyle = alpha(r.col, Math.max(0, 0.9 - r.r / r.max));
    ctx.lineWidth = 8 * (this.view === '3d' ? 1 : this.s);
    ctx.beginPath();
    for (let i = 0; i <= 48; i++) {
      const a = (i / 48) * TAU;
      const p = this.project(r.x + Math.cos(a) * r.r, r.y + Math.sin(a) * r.r * 0.7, 4);
      if (!p) continue;
      if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
    ctx.restore();
  }

  drawBeam(ctx, b, t) {
    const warn = b.t < b.warn;
    const a = warn ? b.a0 : b.a;
    const p0 = this.project(b.x, b.y, 8);
    const len = 2200;
    let x1 = b.x + Math.cos(a) * len, y1 = b.y + Math.sin(a) * len;
    // clip the far end to the floor so the projection stays valid
    const k = Math.min(1, ((this.view === '3d' ? this.cy - 80 : D + 400) - b.y) / Math.max(1, (y1 - b.y)));
    if (y1 > b.y && k < 1) { x1 = b.x + (x1 - b.x) * k; y1 = b.y + (y1 - b.y) * k; }
    const p1 = this.project(x1, y1, 8);
    if (!p0 || !p1) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    if (warn) {
      ctx.strokeStyle = alpha(b.col, 0.25 + 0.25 * Math.sin(t * 30));
      ctx.lineWidth = 3;
      ctx.setLineDash([12, 10]);
      ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
    } else {
      for (const [w, al] of [[26, 0.15], [12, 0.4], [4, 1]]) {
        ctx.strokeStyle = alpha(w === 4 ? '#ffffff' : b.col, al);
        ctx.lineWidth = w * p0.s;
        ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
      }
    }
    ctx.restore();
  }

  drawSprayFx(ctx, s, t) {
    const p0 = this.project(s.x, s.y, 210);
    const p1 = this.project(s.ax, s.ay, 30);
    if (!p0 || !p1) return;
    ctx.save();
    if (s.t < s.warn) {
      // telegraph: a wobbling aim line
      ctx.strokeStyle = alpha('#9fdcff', 0.5);
      ctx.setLineDash([8, 8]);
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
    } else {
      ctx.translate(p0.x, p0.y);
      ctx.rotate(Math.atan2(p1.y - p0.y, p1.x - p0.x));
      ctx.scale(p0.s, p0.s);
      drawSpray(ctx, Math.hypot(p1.x - p0.x, p1.y - p0.y) / p0.s, t);
    }
    ctx.restore();
  }

  dizzy(c, x, y, t) {
    for (let i = 0; i < 3; i++) {
      const a = t * 5 + (i / 3) * TAU;
      c.fillStyle = '#ffd54a';
      this.starAt(c, x + Math.cos(a) * 26, y + Math.sin(a) * 8, 7, a);
    }
  }

  starAt(ctx, x, y, r, rot = 0) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = rot - Math.PI / 2 + (i * Math.PI) / 5;
      const rr = i % 2 ? r * 0.45 : r;
      ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
  }

  lighting(ctx, game, t, opts) {
    const cw = this.canvas.width, ch = this.canvas.height;
    const sc = game.scene;
    if (sc.night) {
      // darkness with a soft pool of light around the cat
      const p = this.project(game.player.x, game.player.y, 40) || { x: cw / 2, y: ch / 2 };
      const g = ctx.createRadialGradient(p.x, p.y, ch * 0.12, p.x, p.y, ch * 0.95);
      g.addColorStop(0, 'rgba(10,8,40,0)');
      g.addColorStop(1, 'rgba(10,8,40,0.55)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, cw, ch);
    }
    // the lasers glow (additive, above the darkness)
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const l of game.lasers) {
      if (l.off > 0) continue;
      const p = this.project(l.x, l.y, l.z);
      if (!p) continue;
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 90 * p.s);
      g.addColorStop(0, alpha(l.col, sc.night ? 0.35 : 0.18));
      g.addColorStop(1, alpha(l.col, 0));
      ctx.fillStyle = g;
      ctx.fillRect(p.x - 90 * p.s, p.y - 90 * p.s, 180 * p.s, 180 * p.s);
    }
    ctx.restore();
    // vignette
    const v = ctx.createRadialGradient(cw / 2, ch / 2, ch * 0.45, cw / 2, ch / 2, ch * 1.0);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, 'rgba(0,0,0,0.35)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, cw, ch);
  }

  drawWeather(ctx, game, dt, opts) {
    const cw = this.canvas.width, ch = this.canvas.height;
    const sc = game.scene;
    const kind = sc.rain ? 'rain' : sc.leaves ? 'leaves' : sc.night ? 'motes' : null;
    if (!kind || opts.reduceMotion) return;
    const want = kind === 'rain' ? 140 : kind === 'leaves' ? 26 : 30;
    while (this.weather.length < want) this.weather.push({ x: Math.random() * cw, y: Math.random() * ch, v: 0.5 + Math.random(), a: Math.random() * TAU, c: Math.floor(Math.random() * 4) });
    const u = ch / 1000;
    ctx.save();
    for (const w of this.weather) {
      if (kind === 'rain') {
        w.y += 1400 * u * w.v * dt; w.x -= 200 * u * dt;
        ctx.strokeStyle = 'rgba(180,200,255,0.45)';
        ctx.lineWidth = 1.5 * u;
        ctx.beginPath(); ctx.moveTo(w.x, w.y); ctx.lineTo(w.x - 6 * u, w.y + 26 * u * w.v); ctx.stroke();
      } else if (kind === 'leaves') {
        w.y += 70 * u * w.v * dt; w.x += Math.sin(w.a + game.t) * 40 * u * dt; w.a += dt * w.v;
        ctx.save();
        ctx.translate(w.x, w.y);
        ctx.rotate(w.a * 2);
        ctx.fillStyle = ['#e8913a', '#d9542a', '#ffd54a', '#8ac84a'][w.c];
        ellipse(ctx, 0, 0, 9 * u, 4 * u);
        ctx.fill();
        ctx.restore();
      } else {
        w.y -= 12 * u * w.v * dt; w.x += Math.sin(w.a + game.t * 0.7) * 10 * u * dt;
        ctx.fillStyle = `rgba(255,240,180,${0.25 + 0.25 * Math.sin(game.t * 2 + w.a)})`;
        ctx.beginPath(); ctx.arc(w.x, w.y, 2.2 * u, 0, TAU); ctx.fill();
      }
      if (w.y > ch + 30) { w.y = -30; w.x = Math.random() * cw * 1.2; }
      if (w.y < -30) { w.y = ch + 20; }
      if (w.x < -30) w.x = cw + 20;
    }
    ctx.restore();
  }
}

/** Draw a standalone scene preview (title screen, level select) into ctx. */
export function drawScenePreview(ctx, sceneId, w, h, seed = 1, t = 0) {
  const sc = SCENES[sceneId];
  const s = Math.min(w / W, h / (WALL_H + D * K));
  ctx.save();
  ctx.scale(s, s);
  sc.wall(ctx, rng(seed + 11));
  ctx.save();
  ctx.translate(0, WALL_H);
  ctx.scale(1, K);
  sc.floor(ctx, rng(seed + 23));
  ctx.restore();
  for (const p of sc.props(rng(seed)).sort((a, b) => a.y - b.y)) {
    ctx.save();
    ctx.translate(p.x, WALL_H + (p.y + p.d / 2) * K);
    drawProp(ctx, p, t, K);
    ctx.restore();
  }
  ctx.restore();
}

export { roundRect };
