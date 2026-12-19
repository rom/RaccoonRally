// Film sequences drawn live on the canvas with the same vector art as the
// game: the intro film, a short intro for each boss and the ending.
// A film is a list of shots; each shot draws itself for a time u in 0..1
// and has a caption (an i18n key). Any key, click or tap skips a shot;
// Esc / the skip button skips the film.

import { SCENES, W, D, WALL_H, rng, drawProp } from './art/scenes.js';
import { drawCat, breedSpec } from './art/cats.js';
import { drawHuman, PEOPLE } from './art/humans.js';
import { drawLaserDot } from './art/critters.js';
import { drawBoss, BOSSES } from './art/bosses.js';
import { outlinedText, roundRect, alpha } from './art/paint.js';
import { t as tr } from './i18n.js';

const K = 0.56;
const TAU = Math.PI * 2;
const ease = (u) => u * u * (3 - 2 * u);
const lerp = (a, b, u) => a + (b - a) * u;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// --- stage: a scene backdrop scaled to cover the screen -------------------------------

const backdrops = new Map();

function backdrop(sceneId, w, h, seed) {
  const key = `${sceneId}:${w}x${h}:${seed}`;
  if (backdrops.has(key)) return backdrops.get(key);
  if (backdrops.size > 8) backdrops.clear();
  const sc = SCENES[sceneId];
  const fullH = WALL_H + D * K;
  const s = Math.max(w / W, h / fullH);
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  const x = c.getContext('2d');
  const ox = (w - W * s) / 2, oy = (h - fullH * s) / 2;
  x.translate(ox, oy);
  x.scale(s, s);
  sc.wall(x, rng(seed + 11));
  x.save();
  x.translate(0, WALL_H);
  x.scale(1, K);
  sc.floor(x, rng(seed + 23));
  x.restore();
  const props = sc.props(rng(seed)).sort((a, b) => a.y - b.y);
  for (const p of props) {
    x.save();
    x.translate(p.x, WALL_H + (p.y + p.d / 2) * K);
    drawProp(x, p, 0, K);
    x.restore();
  }
  const out = { c, s, ox, oy, night: sc.night };
  backdrops.set(key, out);
  return out;
}

/** Draw a scene and return a function placing things on its floor. */
function stage(ctx, sceneId, w, h, seed, cam = { zoom: 1, fx: 0.5, fy: 0.5 }) {
  const b = backdrop(sceneId, w, h, seed);
  ctx.save();
  // camera: zoom around a focus point (fractions of the screen)
  const z = cam.zoom || 1;
  const fx = (cam.fx ?? 0.5) * w, fy = (cam.fy ?? 0.5) * h;
  ctx.translate(w / 2, h / 2);
  ctx.scale(z, z);
  ctx.translate(-fx, -fy);
  ctx.drawImage(b.c, 0, 0);
  const put = (x, y, scale, fn) => {
    ctx.save();
    ctx.translate(b.ox + x * b.s, b.oy + (WALL_H + y * K) * b.s);
    ctx.scale(b.s * scale, b.s * scale);
    // soft shadow
    ctx.fillStyle = 'rgba(20,10,30,0.22)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 46, 12, 0, 0, TAU);
    ctx.fill();
    fn(ctx);
    ctx.restore();
  };
  const wallAt = (x, y) => ({ x: b.ox + x * b.s, y: b.oy + y * b.s });
  return { put, wallAt, done: () => ctx.restore(), s: b.s, b };
}

function vignette(ctx, w, h, a = 0.55) {
  const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.75);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, `rgba(10,4,20,${a})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

function letterbox(ctx, w, h, u) {
  const bar = h * 0.09 * clamp(u, 0, 1);
  ctx.fillStyle = '#07040c';
  ctx.fillRect(0, 0, w, bar);
  ctx.fillRect(0, h - bar, w, bar);
}

function caption(ctx, w, h, text, u) {
  if (!text) return;
  const a = clamp(Math.min(u * 6, (1 - u) * 6), 0, 1);
  ctx.save();
  ctx.globalAlpha = a;
  const size = clamp(h * 0.042, 16, 64);
  ctx.font = `800 ${size}px "Nunito", "Trebuchet MS", sans-serif`;
  const lines = wrap(ctx, text, w * 0.8);
  const lh = size * 1.25;
  const y0 = h * 0.86 - (lines.length - 1) * lh / 2;
  lines.forEach((l, i) => outlinedText(ctx, l, w / 2, y0 + i * lh, size, '#fff8ec', '#1a0d26', 'center', 'Nunito'));
  ctx.restore();
}

function wrap(ctx, text, maxW) {
  const words = text.split(' ');
  const lines = [];
  let cur = '';
  for (const wd of words) {
    const tryL = cur ? cur + ' ' + wd : wd;
    if (ctx.measureText(tryL).width > maxW && cur) { lines.push(cur); cur = wd; } else cur = tryL;
  }
  if (cur) lines.push(cur);
  return lines;
}

function logo(ctx, w, h, u, T) {
  const size = clamp(Math.min(w * 0.13, h * 0.2), 40, 260);
  const pop = u < 0.2 ? ease(u / 0.2) : 1;
  ctx.save();
  ctx.translate(w / 2, h * 0.4);
  ctx.scale(pop, pop);
  ctx.rotate(Math.sin(T * 2) * 0.02);
  outlinedText(ctx, 'LASER', 0, -size * 0.55, size, '#ff4a5a', '#2a1630');
  outlinedText(ctx, 'CATS', 0, size * 0.42, size * 1.1, '#ffd54a', '#2a1630');
  ctx.restore();
  // the dot circles the title
  const a = T * 2.4;
  ctx.save();
  ctx.translate(w / 2 + Math.cos(a) * size * 1.9, h * 0.4 + Math.sin(a) * size * 0.9);
  ctx.scale(size / 60, size / 60);
  drawLaserDot(ctx, T, '#ff2a3a', 1.3);
  ctx.restore();
}

// --- shots ---------------------------------------------------------------------------------

const HERO = () => breedSpec('ginger', { collar: '#e63946' });

function introShots(hero) {
  const tabby = breedSpec('tabby', { collar: '#2a9df4' });
  const siam = breedSpec('siamese', { collar: '#9b5de5' });
  const tux = breedSpec('tuxedo', { collar: '#43aa8b', hat: 'bow', hatColor: '#ff70a6' });
  return [
    {
      dur: 4.2, cap: 'film.1',
      draw(ctx, w, h, u, T) {
        const st = stage(ctx, 'street', w, h, 7, { zoom: lerp(1.25, 1.05, ease(u)), fx: lerp(0.35, 0.6, ease(u)), fy: 0.55 });
        st.put(lerp(300, 1000, u), 300, 1.2, (c) => drawHuman(c, PEOPLE.jogger, { action: 'walk', t: T, walk: T * 6 }));
        st.put(lerp(1500, 1100, ease(u)), 430, 1.15, (c) => { c.scale(-1, 1); drawCat(c, tabby, { action: 'walk', t: T, walk: T * 5 }); });
        st.put(700, 220, 1.0, (c) => drawCat(c, tux, { action: u > 0.6 ? 'meow' : 'sit', t: T, actionT: (u - 0.6) * 3 }));
        st.done();
      },
    },
    {
      dur: 4.6, cap: 'film.2',
      draw(ctx, w, h, u, T) {
        const st = stage(ctx, 'bedroom', w, h, 3, { zoom: 1.2, fx: 0.5, fy: 0.5 });
        // the dot on the wall
        const p = st.wallAt(lerp(600, 1200, u) + Math.sin(T * 5) * 60, 300 + Math.cos(T * 3.3) * 90);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.scale(st.s * 1.6, st.s * 1.6);
        drawLaserDot(ctx, T, '#ff2a3a', 1.2);
        ctx.restore();
        st.put(520, 330, 1.45, (c) => drawHuman(c, PEOPLE.kid, { action: 'point', holding: 'pointer', t: T, aim: 2.1, mood: 'happy' }));
        st.put(1150, 420, 1.5, (c) => { const look = u < 0.4; drawCat(c, hero, { action: look ? 'sit' : 'crouch', t: T, mood: 'hunt', lookAt: clamp((p.x - w * 0.6) / w * 2, -1, 1) }); });
        st.done();
      },
    },
    {
      dur: 4.0, cap: 'film.3',
      draw(ctx, w, h, u, T) {
        const st = stage(ctx, 'cafe', w, h, 5, { zoom: 1.1, fx: 0.5, fy: 0.55 });
        const dotX = lerp(1500, 200, ease(u));
        const p = st.wallAt(dotX, 420);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.scale(st.s * 1.5, st.s * 1.5);
        drawLaserDot(ctx, T, '#ff2a3a', 1);
        ctx.restore();
        const cats = [tabby, siam, tux];
        cats.forEach((c0, i) => {
          const start = 0.1 + i * 0.15;
          const run = u > start;
          const x = run ? lerp(1300 - i * 120, 300 - i * 80, ease(clamp((u - start) / (1 - start), 0, 1))) : 1300 - i * 120;
          st.put(x, 260 + i * 90, 1.2, (c) => { c.scale(-1, 1); drawCat(c, c0, { action: run ? 'sprint' : 'startled', t: T + i, walk: T * 9 + i, mood: 'hunt' }); });
        });
        st.put(1500, 420, 1.0, (c) => drawHuman(c, PEOPLE.barista, { action: u > 0.5 ? 'laugh' : 'surprised', t: T }));
        st.done();
      },
    },
    {
      dur: 5.0, cap: 'film.4',
      draw(ctx, w, h, u, T) {
        const st = stage(ctx, 'rooftop', w, h, 9, { zoom: lerp(1.1, 1.7, ease(u)), fx: 0.5, fy: 0.64 });
        st.put(W / 2, 450, 1.6, (c) => drawCat(c, hero, { action: u > 0.7 ? 'celebrate' : 'sit', t: T, actionT: (u - 0.7) * 3, mood: u > 0.7 ? 'happy' : 'smug' }));
        st.done();
        // twinkles
        for (let i = 0; i < 18; i++) {
          const a = i * 2.4 + T * 0.3;
          const r = Math.min(w, h) * (0.25 + (i % 5) * 0.06);
          ctx.fillStyle = alpha('#ffd54a', 0.25 + 0.25 * Math.sin(T * 3 + i));
          ctx.beginPath();
          ctx.arc(w / 2 + Math.cos(a) * r, h * 0.5 + Math.sin(a) * r * 0.6, 2 + (i % 3), 0, TAU);
          ctx.fill();
        }
      },
    },
    {
      dur: 4.2, cap: 'film.5',
      draw(ctx, w, h, u, T) {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#2a1446');
        g.addColorStop(1, '#ff6f91');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        // sun rays
        ctx.save();
        ctx.translate(w / 2, h * 0.4);
        ctx.rotate(T * 0.15);
        for (let i = 0; i < 16; i++) {
          ctx.rotate(TAU / 16);
          ctx.fillStyle = i % 2 ? 'rgba(255,214,90,0.08)' : 'rgba(255,255,255,0.05)';
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.max(w, h), -80);
          ctx.lineTo(Math.max(w, h), 80);
          ctx.fill();
        }
        ctx.restore();
        logo(ctx, w, h, u, T);
        const s = Math.min(w, h) / 600;
        ctx.save();
        ctx.translate(w * 0.8, h * 0.84);
        ctx.scale(s * 1.1, s * 1.1);
        drawCat(ctx, hero, { action: 'dance', t: T, mood: 'happy' });
        ctx.restore();
      },
    },
  ];
}

function bossShots(id) {
  const B = BOSSES[id];
  const sceneId = B.scene;
  const tip = 'bosstip.' + id;
  return [
    {
      dur: 4.2, cap: 'film.boss.' + id,
      draw(ctx, w, h, u, T) {
        const st = stage(ctx, sceneId, w, h, 21, { zoom: lerp(1.0, 1.3, ease(u)), fx: 0.5, fy: 0.6 });
        const enter = ease(clamp(u * 1.6, 0, 1));
        st.put(lerp(W + 300, W * 0.55, enter), 380, 1.3, (c) => drawBoss(c, id, { t: T, mode: u > 0.6 ? 'attack' : 'idle', phase: 1, hp01: 1 }));
        st.put(W * 0.22, 500, 1.25, (c) => drawCat(c, HERO(), { action: u > 0.5 ? 'startled' : 'idle', t: T, mood: 'angry' }));
        st.done();
        ctx.fillStyle = `rgba(30,0,40,${0.25 + 0.15 * Math.sin(T * 4)})`;
        ctx.fillRect(0, 0, w, h);
      },
    },
    {
      dur: 3.6, cap: tip,
      draw(ctx, w, h, u, T) {
        ctx.fillStyle = '#12081e';
        ctx.fillRect(0, 0, w, h);
        const g = ctx.createRadialGradient(w * 0.35, h * 0.5, 10, w * 0.35, h * 0.5, Math.max(w, h) * 0.6);
        g.addColorStop(0, alpha(B.color, 0.55));
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        const s = Math.min(w, h) / 520;
        ctx.save();
        ctx.translate(w * 0.27, h * 0.72);
        ctx.scale(s * 1.25, s * 1.25);
        drawBoss(ctx, id, { t: T, mode: 'idle', phase: 1, hp01: 1 });
        ctx.restore();
        const slide = ease(clamp(u * 3, 0, 1));
        const name = tr('boss.' + id);
        const size = clamp(Math.min(w * 0.065, h * 0.11), 26, 140);
        ctx.save();
        ctx.translate(lerp(w * 1.2, w * 0.7, slide), h * 0.3);
        ctx.rotate(-0.05);
        outlinedText(ctx, id === 'megamouse' ? 'MEGABOSS' : 'BOSS', 0, -size * 0.95, size * 0.5, '#ffd54a', '#1a0d26');
        outlinedText(ctx, name, 0, 0, size, '#ffffff', '#1a0d26');
        ctx.restore();
      },
    },
  ];
}

function endingShots(hero) {
  const crowned = breedSpec(hero.breed || 'ginger', { ...hero, hat: 'crown', hatColor: '#ffd54a', _ready: false });
  return [
    {
      dur: 5, cap: 'end.title',
      draw(ctx, w, h, u, T) {
        const st = stage(ctx, 'lab', w, h, 40, { zoom: 1.15, fx: 0.5, fy: 0.6 });
        // MegaMouse in bits
        st.put(W * 0.62, 330, 1.0, (c) => { c.rotate(0.3); c.globalAlpha = 0.9; drawBoss(c, 'megamouse', { t: 0, mode: 'dead', phase: 3, hp01: 0 }); });
        st.put(W * 0.38, 470, 1.5, (c) => drawCat(c, crowned, { action: 'celebrate', t: T, actionT: (T % 1.2) / 1.2, mood: 'happy' }));
        st.put(W * 0.15, 300, 1.1, (c) => drawHuman(c, PEOPLE.scientist, { action: 'clap', t: T, mood: 'happy' }));
        st.done();
        confetti(ctx, w, h, T);
      },
    },
    {
      dur: 7, cap: 'end.text',
      draw(ctx, w, h, u, T) {
        const st = stage(ctx, 'bedroom', w, h, 1, { zoom: 1.2, fx: 0.55, fy: 0.62 });
        const p = st.wallAt(1100 + Math.sin(T * 1.3) * 90, 280 + Math.cos(T) * 40);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.scale(st.s * 1.6, st.s * 1.6);
        drawLaserDot(ctx, T, '#ff2a3a', 1.2);
        ctx.restore();
        st.put(900, 440, 1.5, (c) => drawCat(c, crowned, { action: u > 0.5 ? 'sleep' : 'sit', t: T, mood: 'happy' }));
        st.put(1350, 400, 0.8, (c) => drawCat(c, breedSpec('calico', { kitten: true }), { action: 'sleep', t: T + 1 }));
        st.done();
      },
    },
    {
      dur: 5, cap: '',
      draw(ctx, w, h, u, T) {
        ctx.fillStyle = '#1a0d26';
        ctx.fillRect(0, 0, w, h);
        logo(ctx, w, h, u, T);
        confetti(ctx, w, h, T);
      },
    },
  ];
}

function confetti(ctx, w, h, T) {
  const cols = ['#ffd54a', '#ff6fa8', '#53e0ff', '#7ee081', '#ffffff'];
  for (let i = 0; i < 60; i++) {
    const x = ((i * 97.3 + T * (30 + (i % 7) * 9)) % (w + 40)) - 20;
    const y = ((i * 53.1 + T * (80 + (i % 5) * 25)) % (h + 40)) - 20;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(T * 3 + i);
    ctx.fillStyle = cols[i % cols.length];
    ctx.fillRect(-4, -2, 8, 4);
    ctx.restore();
  }
}

// --- player ----------------------------------------------------------------------------

export class Film {
  /** kind: 'intro' | 'boss:<id>' | 'ending'; hero: the player's cat spec. */
  constructor(kind, hero) {
    hero = hero || HERO();
    this.shots = kind === 'intro' ? introShots(hero) : kind === 'ending' ? endingShots(hero) : bossShots(kind.split(':')[1]);
    this.i = 0;
    this.t = 0;
    this.T = 0;
    this.done = false;
  }

  /** Skip the current shot. */
  next() {
    this.i++;
    this.t = 0;
    if (this.i >= this.shots.length) this.done = true;
  }

  update(dt) {
    if (this.done) return;
    this.t += dt;
    this.T += dt;
    if (this.t >= this.shots[this.i].dur) this.next();
  }

  draw(ctx, w, h) {
    ctx.save();
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    if (this.done) { ctx.restore(); return; }
    const s = this.shots[this.i];
    const u = clamp(this.t / s.dur, 0, 1);
    s.draw(ctx, w, h, u, this.T);
    vignette(ctx, w, h, 0.5);
    letterbox(ctx, w, h, 1);
    caption(ctx, w, h, s.cap ? tr(s.cap) : '', u);
    // fade between shots
    const f = Math.min(this.t / 0.35, (s.dur - this.t) / 0.35);
    if (f < 1) {
      ctx.fillStyle = `rgba(0,0,0,${1 - clamp(f, 0, 1)})`;
      ctx.fillRect(0, 0, w, h);
    }
    // progress pips
    const n = this.shots.length;
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = i === this.i ? '#ffd54a' : 'rgba(255,255,255,0.35)';
      roundRect(ctx, w / 2 - n * 14 + i * 28, h - h * 0.045, 20, 6, 3);
      ctx.fill();
    }
    ctx.restore();
  }
}

/** A poster: cats chasing the dot under the logo (arcade cover, README). */
export function drawCover(ctx, w, h, T = 2.3) {
  const st = stage(ctx, 'bedroom', w, h, 3, { zoom: 1.12, fx: 0.5, fy: 0.52 });
  const dot = st.wallAt(1230, 390);
  st.put(330, 360, 1.5, (c) => drawHuman(c, PEOPLE.girl, { action: 'point', holding: 'pointer', t: T, aim: 2.0, mood: 'happy' }));
  st.put(1500, 300, 1.1, (c) => { c.scale(-1, 1); drawCat(c, breedSpec('tuxedo', { collar: '#43aa8b', hat: 'bow', hatColor: '#ff70a6' }), { action: 'startled', t: T }); });
  st.put(780, 560, 1.45, (c) => drawCat(c, breedSpec('siamese', { collar: '#9b5de5' }), { action: 'sprint', t: T, walk: 3.1, mood: 'hunt' }));
  st.put(1080, 640, 1.6, (c) => { c.translate(0, -120); drawCat(c, breedSpec('ginger', { collar: '#e63946' }), { action: 'pounce', t: T, vz: 200, mood: 'hunt' }); });
  st.put(1420, 700, 1.35, (c) => { c.scale(-1, 1); drawCat(c, breedSpec('calico', { kitten: true, hat: 'party', hatColor: '#ffd54a' }), { action: 'run', t: T, walk: 2, mood: 'happy' }); });
  st.done();
  ctx.save();
  ctx.translate(dot.x, dot.y);
  ctx.scale(st.s * 2.2, st.s * 2.2);
  drawLaserDot(ctx, T, '#ff2a3a', 1.3);
  ctx.restore();
  vignette(ctx, w, h, 0.45);
  const size = clamp(Math.min(w * 0.12, h * 0.17), 30, 300);
  ctx.save();
  ctx.translate(w * 0.5, h * 0.2);
  ctx.rotate(-0.04);
  outlinedText(ctx, 'LASER CATS', 0, 0, size, '#ffd54a', '#2a1630');
  ctx.restore();
}
