// The places: thirteen scenes, each with a painted back wall (or skyline),
// a painted floor, and furniture/props that stand in the world. The wall
// and floor are painted once per level into offscreen canvases (see
// render.js); props are drawn every frame so they can sit in front of and
// behind the characters.
//
// World: x 0..W (left to right), y 0..D (0 = against the back wall, D =
// nearest the camera), z = height. The wall texture is W x WALL_H, the
// floor texture W x D (top-down; the renderer squashes or projects it).

import { shade, mix, ink, ellipse, alpha, roundRect, hash, star } from './paint.js';

export const W = 1800;
export const D = 900;
export const WALL_H = 560;
const TAU = Math.PI * 2;

/** A tiny deterministic random generator. */
export function rng(seed) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

function of(ctx, fill, line, lw = 2) {
  ctx.lineJoin = 'round';
  ctx.lineWidth = lw;
  ctx.strokeStyle = line;
  ctx.stroke();
  ctx.fillStyle = fill;
  ctx.fill();
}

function lingrad(ctx, x0, y0, x1, y1, stops) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  stops.forEach(([o, c]) => g.addColorStop(o, c));
  return g;
}

// --- painting helpers ----------------------------------------------------------------

function bricks(ctx, x, y, w, h, col, r, bw = 64, bh = 26) {
  ctx.fillStyle = shade(col, -0.35);
  ctx.fillRect(x, y, w, h);
  for (let row = 0; row * bh < h; row++) {
    const off = row % 2 ? bw / 2 : 0;
    for (let cx = -off; cx < w; cx += bw) {
      const v = (r() - 0.5) * 0.22;
      ctx.fillStyle = shade(col, v);
      ctx.fillRect(x + cx + 2, y + row * bh + 2, bw - 4, bh - 4);
      ctx.fillStyle = alpha('#ffffff', 0.07);
      ctx.fillRect(x + cx + 2, y + row * bh + 2, bw - 4, 3);
      if (r() < 0.06) {
        ctx.fillStyle = alpha('#000', 0.15);
        ctx.fillRect(x + cx + 8, y + row * bh + 8, 10, 6);
      }
    }
  }
}

function planks(ctx, x, y, w, h, col, r, pw = 46, vertical = false) {
  ctx.fillStyle = col;
  ctx.fillRect(x, y, w, h);
  const n = Math.ceil((vertical ? w : h) / pw);
  for (let i = 0; i < n; i++) {
    const v = (r() - 0.5) * 0.16;
    ctx.fillStyle = shade(col, v);
    if (vertical) ctx.fillRect(x + i * pw, y, pw - 2, h);
    else ctx.fillRect(x, y + i * pw, w, pw - 2);
    // wood grain
    ctx.strokeStyle = alpha(shade(col, -0.35), 0.3);
    ctx.lineWidth = 1;
    for (let g = 0; g < 4; g++) {
      ctx.beginPath();
      if (vertical) {
        const gx = x + i * pw + 6 + g * 10;
        ctx.moveTo(gx, y);
        for (let yy = 0; yy < h; yy += 40) ctx.lineTo(gx + Math.sin(yy * 0.02 + g + i) * 3, y + yy);
      } else {
        const gy = y + i * pw + 6 + g * 10;
        ctx.moveTo(x, gy);
        for (let xx = 0; xx < w; xx += 40) ctx.lineTo(x + xx, gy + Math.sin(xx * 0.013 + g + i) * 3);
      }
      ctx.stroke();
    }
    // plank joints
    ctx.fillStyle = alpha('#000', 0.25);
    for (let k = 0; k < 3; k++) {
      const p = r() * (vertical ? h : w);
      if (vertical) ctx.fillRect(x + i * pw, y + p, pw - 2, 2);
      else ctx.fillRect(x + p, y + i * pw, 2, pw - 2);
    }
  }
}

function tiles(ctx, x, y, w, h, c1, c2, size, r, grout = '#00000033') {
  for (let ty = 0; ty * size < h; ty++) {
    for (let tx = 0; tx * size < w; tx++) {
      const c = (tx + ty) % 2 ? c1 : c2;
      ctx.fillStyle = shade(c, (r() - 0.5) * 0.06);
      ctx.fillRect(x + tx * size, y + ty * size, size, size);
      ctx.fillStyle = alpha('#ffffff', 0.08);
      ctx.fillRect(x + tx * size + 2, y + ty * size + 2, size * 0.5, 3);
    }
  }
  ctx.strokeStyle = grout;
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let tx = 0; tx * size <= w; tx++) { ctx.moveTo(x + tx * size, y); ctx.lineTo(x + tx * size, y + h); }
  for (let ty = 0; ty * size <= h; ty++) { ctx.moveTo(x, y + ty * size); ctx.lineTo(x + w, y + ty * size); }
  ctx.stroke();
}

function noise(ctx, x, y, w, h, r, n, col, size = 2) {
  ctx.fillStyle = col;
  for (let i = 0; i < n; i++) ctx.fillRect(x + r() * w, y + r() * h, size * (0.5 + r()), size * (0.5 + r()));
}

function sky(ctx, w, h, night, r, opts = {}) {
  ctx.fillStyle = night ? lingrad(ctx, 0, 0, 0, h, [[0, '#0b0b2a'], [0.6, '#2a1f5a'], [1, '#5a3a7a']])
    : lingrad(ctx, 0, 0, 0, h, [[0, opts.top || '#5fb4ff'], [1, opts.bottom || '#cdeeff']]);
  ctx.fillRect(0, 0, w, h);
  if (night) {
    for (let i = 0; i < 160; i++) {
      const a = r();
      ctx.fillStyle = alpha('#ffffff', 0.4 + a * 0.6);
      const s = a > 0.92 ? 2.4 : 1.3;
      ctx.fillRect(r() * w, r() * h * 0.8, s, s);
    }
    // moon
    const mx = w * (opts.moonX || 0.78), my = h * 0.22;
    const g = ctx.createRadialGradient(mx, my, 10, mx, my, 120);
    g.addColorStop(0, alpha('#fff6d8', 0.5));
    g.addColorStop(1, alpha('#fff6d8', 0));
    ctx.fillStyle = g;
    ctx.fillRect(mx - 120, my - 120, 240, 240);
    ctx.fillStyle = '#fff4cf';
    ctx.beginPath(); ctx.arc(mx, my, 38, 0, TAU); ctx.fill();
    ctx.fillStyle = alpha('#d8cfa8', 0.6);
    for (const [dx, dy, rr] of [[-10, -8, 8], [12, 6, 6], [-4, 16, 5]]) { ctx.beginPath(); ctx.arc(mx + dx, my + dy, rr, 0, TAU); ctx.fill(); }
  } else {
    // clouds
    for (let i = 0; i < 7; i++) cloud(ctx, r() * w, 40 + r() * h * 0.35, 50 + r() * 60, r);
    const sx = w * 0.15, sy = h * 0.15;
    const g = ctx.createRadialGradient(sx, sy, 10, sx, sy, 200);
    g.addColorStop(0, alpha('#fffbe0', 0.9));
    g.addColorStop(0.2, alpha('#fff4b0', 0.5));
    g.addColorStop(1, alpha('#fff4b0', 0));
    ctx.fillStyle = g;
    ctx.fillRect(sx - 200, sy - 200, 400, 400);
  }
}

function cloud(ctx, x, y, s, r) {
  ctx.fillStyle = alpha('#ffffff', 0.92);
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.arc(x + (i - 2) * s * 0.45, y - Math.sin((i / 4) * Math.PI) * s * 0.35, s * (0.38 + r() * 0.15), 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = alpha('#c8dcef', 0.6);
  ctx.fillRect(x - s * 1.1, y, s * 2.2, s * 0.12);
}

function windowFrame(ctx, x, y, w, h, opts = {}) {
  const night = opts.night;
  ctx.save();
  // sill shadow
  ctx.fillStyle = alpha('#000', 0.2);
  ctx.fillRect(x - 8, y + h + 6, w + 16, 10);
  ctx.beginPath();
  if (opts.arch) {
    ctx.moveTo(x, y + h);
    ctx.lineTo(x, y + w / 2);
    ctx.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0);
    ctx.lineTo(x + w, y + h);
    ctx.closePath();
  } else ctx.rect(x, y, w, h);
  ctx.save();
  ctx.clip();
  ctx.fillStyle = night ? lingrad(ctx, 0, y, 0, y + h, [[0, '#101040'], [1, '#3a2a6a']]) : lingrad(ctx, 0, y, 0, y + h, [[0, '#7cc6ff'], [1, '#d8f1ff']]);
  ctx.fillRect(x, y, w, h);
  if (night) {
    ctx.fillStyle = '#fff4cf';
    ctx.beginPath(); ctx.arc(x + w * 0.7, y + h * 0.3, Math.min(w, h) * 0.12, 0, TAU); ctx.fill();
    ctx.fillStyle = '#101040';
    ctx.beginPath(); ctx.arc(x + w * 0.7 + 8, y + h * 0.3 - 4, Math.min(w, h) * 0.11, 0, TAU); ctx.fill();
    for (let i = 0; i < 12; i++) { ctx.fillStyle = '#fff'; ctx.fillRect(x + hash(i * 3 + x) * w, y + hash(i * 7 + y) * h * 0.7, 1.5, 1.5); }
  } else {
    cloud(ctx, x + w * 0.35, y + h * 0.35, Math.min(w, h) * 0.18, () => 0.5);
    if (opts.view === 'trees') {
      ctx.fillStyle = '#4fae5a';
      for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(x + i * w * 0.33, y + h, w * 0.25, 0, TAU); ctx.fill(); }
    }
  }
  // glass reflection
  ctx.fillStyle = alpha('#ffffff', 0.18);
  ctx.beginPath();
  ctx.moveTo(x + w * 0.1, y + h); ctx.lineTo(x + w * 0.45, y); ctx.lineTo(x + w * 0.6, y); ctx.lineTo(x + w * 0.25, y + h);
  ctx.fill();
  ctx.restore();
  const fc = opts.frame || '#f4efe6';
  ctx.lineWidth = 10;
  ctx.strokeStyle = ink(fc);
  ctx.stroke();
  ctx.lineWidth = 7;
  ctx.strokeStyle = fc;
  ctx.stroke();
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y + (opts.arch ? 0 : 0)); ctx.lineTo(x + w / 2, y + h);
  ctx.moveTo(x, y + h * 0.55); ctx.lineTo(x + w, y + h * 0.55);
  ctx.stroke();
  // sill
  roundRect(ctx, x - 12, y + h - 2, w + 24, 12, 3);
  of(ctx, fc, ink(fc), 2);
  if (opts.curtains) {
    for (const side of [0, 1]) {
      ctx.beginPath();
      const cx = side ? x + w + 10 : x - 10;
      ctx.moveTo(cx, y - 18);
      ctx.lineTo(cx + (side ? -w * 0.28 : w * 0.28), y - 18);
      ctx.quadraticCurveTo(cx + (side ? -w * 0.05 : w * 0.05), y + h * 0.5, cx + (side ? -w * 0.18 : w * 0.18), y + h + 10);
      ctx.lineTo(cx, y + h + 10);
      ctx.closePath();
      of(ctx, opts.curtains, ink(opts.curtains), 2);
      ctx.strokeStyle = alpha(shade(opts.curtains, -0.3), 0.6);
      for (let i = 1; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(cx + (side ? -1 : 1) * i * w * 0.06, y - 16);
        ctx.quadraticCurveTo(cx + (side ? -1 : 1) * i * w * 0.02, y + h * 0.5, cx + (side ? -1 : 1) * i * w * 0.045, y + h + 8);
        ctx.stroke();
      }
    }
    ctx.fillStyle = '#8a5a2a';
    ctx.fillRect(x - 30, y - 24, w + 60, 8);
  }
  ctx.restore();
}

function frame(ctx, x, y, w, h, painter) {
  ctx.fillStyle = alpha('#000', 0.2);
  ctx.fillRect(x + 5, y + 6, w, h);
  roundRect(ctx, x - 6, y - 6, w + 12, h + 12, 3);
  of(ctx, '#c9973a', '#5a3a08', 2);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  painter(ctx, x, y, w, h);
  ctx.restore();
}

function sign(ctx, x, y, w, h, text, bg, fg, font = 'Lilita One') {
  roundRect(ctx, x, y, w, h, 10);
  of(ctx, bg, ink(bg), 3);
  ctx.fillStyle = fg;
  ctx.font = `${h * 0.55}px "${font}", "Trebuchet MS", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + w / 2, y + h / 2 + 2);
}

function shelfRow(ctx, x, y, w, r, kind = 'mixed') {
  roundRect(ctx, x, y, w, 12, 2);
  of(ctx, '#9a6a3a', '#4a2a10', 2);
  ctx.fillStyle = alpha('#000', 0.2);
  ctx.fillRect(x, y + 12, w, 6);
  let cx = x + 8;
  while (cx < x + w - 24) {
    const t = kind === 'books' ? 0 : Math.floor(r() * 4);
    if (t === 0) {
      // books
      const bh = 34 + r() * 26, bw = 9 + r() * 9;
      const c = ['#c0392b', '#3a7bd5', '#2e9e5a', '#e8c33a', '#8a4fd0', '#e8577a', '#6a4a2a'][Math.floor(r() * 7)];
      ctx.fillStyle = c;
      ctx.fillRect(cx, y - bh, bw, bh);
      ctx.fillStyle = alpha('#fff', 0.4);
      ctx.fillRect(cx + 2, y - bh + 6, bw - 4, 2);
      ctx.fillRect(cx + 2, y - 10, bw - 4, 2);
      ctx.strokeStyle = ink(c);
      ctx.lineWidth = 1;
      ctx.strokeRect(cx, y - bh, bw, bh);
      cx += bw + 1;
    } else if (t === 1) {
      // jar
      roundRect(ctx, cx, y - 30, 22, 30, 5);
      of(ctx, alpha('#e9f6ff', 0.7), '#4a6a88', 1.5);
      ctx.fillStyle = ['#e8577a', '#ffd54a', '#7ad36a'][Math.floor(r() * 3)];
      ctx.fillRect(cx + 3, y - 18, 16, 15);
      cx += 28;
    } else if (t === 2) {
      // plant
      ctx.beginPath(); ctx.moveTo(cx, y - 16); ctx.lineTo(cx + 20, y - 16); ctx.lineTo(cx + 16, y); ctx.lineTo(cx + 4, y); ctx.closePath();
      of(ctx, '#c4602e', '#5a240a', 1.5);
      ctx.fillStyle = '#3fae4a';
      for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.ellipse(cx + 10 + (i - 1.5) * 5, y - 26, 4, 11, (i - 1.5) * 0.4, 0, TAU); ctx.fill(); }
      cx += 28;
    } else {
      // a box / can
      const c = ['#ff8a3d', '#4fb0ff', '#ffd54a', '#e8577a', '#7ad36a'][Math.floor(r() * 5)];
      const bh = 22 + r() * 20;
      roundRect(ctx, cx, y - bh, 24, bh, 3);
      of(ctx, c, ink(c), 1.5);
      ctx.fillStyle = '#fff';
      ctx.fillRect(cx + 4, y - bh + 6, 16, 8);
      cx += 30;
    }
    if (r() < 0.12) cx += 20;
  }
}

function door(ctx, x, y, w, h, col, label) {
  ctx.fillStyle = alpha('#000', 0.25);
  ctx.fillRect(x - 10, y - 10, w + 20, h + 10);
  roundRect(ctx, x, y, w, h, 4);
  of(ctx, lingrad(ctx, x, 0, x + w, 0, [[0, shade(col, 0.1)], [1, shade(col, -0.2)]]), ink(col), 3);
  ctx.strokeStyle = alpha(ink(col), 0.5);
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 14, y + 16, w - 28, h * 0.35);
  ctx.strokeRect(x + 14, y + h * 0.5, w - 28, h * 0.42);
  ctx.fillStyle = '#e2b23a';
  ctx.beginPath(); ctx.arc(x + w - 18, y + h * 0.5, 6, 0, TAU); ctx.fill();
  if (label) {
    ctx.fillStyle = '#e2b23a';
    ctx.font = '22px "Lilita One", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, x + w / 2, y + 40);
  }
}

function baseboard(ctx, w, h, col) {
  ctx.fillStyle = col;
  ctx.fillRect(0, h - 26, w, 26);
  ctx.fillStyle = alpha('#fff', 0.2);
  ctx.fillRect(0, h - 26, w, 4);
  ctx.fillStyle = alpha('#000', 0.25);
  ctx.fillRect(0, h - 4, w, 4);
}

function treeSilhouette(ctx, x, base, h, col, r) {
  ctx.fillStyle = shade(col, -0.35);
  ctx.fillRect(x - h * 0.04, base - h * 0.45, h * 0.08, h * 0.45);
  ctx.fillStyle = col;
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.arc(x + (r() - 0.5) * h * 0.35, base - h * 0.55 - r() * h * 0.35, h * (0.16 + r() * 0.1), 0, TAU);
    ctx.fill();
  }
}

function pine(ctx, x, base, h, col) {
  ctx.fillStyle = shade(col, -0.45);
  ctx.fillRect(x - h * 0.03, base - h * 0.2, h * 0.06, h * 0.2);
  for (let i = 0; i < 4; i++) {
    const y = base - h * 0.15 - i * h * 0.2;
    const w = h * (0.32 - i * 0.06);
    ctx.fillStyle = shade(col, i * 0.05);
    ctx.beginPath();
    ctx.moveTo(x - w, y);
    ctx.lineTo(x, y - h * 0.32);
    ctx.lineTo(x + w, y);
    ctx.closePath();
    ctx.fill();
  }
}

function skyline(ctx, w, base, night, r, col) {
  let x = -20;
  while (x < w) {
    const bw = 60 + r() * 110, bh = 120 + r() * 260;
    const c = shade(col, (r() - 0.5) * 0.25);
    ctx.fillStyle = c;
    ctx.fillRect(x, base - bh, bw, bh);
    if (r() < 0.3) { ctx.fillRect(x + bw * 0.4, base - bh - 40, 6, 40); }
    // windows
    for (let wy = base - bh + 14; wy < base - 20; wy += 22) {
      for (let wx = x + 10; wx < x + bw - 14; wx += 18) {
        const lit = night ? r() < 0.4 : r() < 0.15;
        ctx.fillStyle = lit ? (night ? alpha('#ffd56b', 0.9) : alpha('#cfe9ff', 0.7)) : alpha('#000', night ? 0.3 : 0.12);
        ctx.fillRect(wx, wy, 9, 12);
      }
    }
    x += bw + 6;
  }
}

function graffiti(ctx, x, y, text, col) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.06);
  ctx.font = '72px "Lilita One", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 16;
  ctx.strokeStyle = '#1a1a22';
  ctx.strokeText(text, 0, 0);
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#ffffff';
  ctx.strokeText(text, 0, 0);
  const g = ctx.createLinearGradient(0, -40, 0, 40);
  g.addColorStop(0, col);
  g.addColorStop(1, shade(col, -0.4));
  ctx.fillStyle = g;
  ctx.fillText(text, 0, 0);
  // drips
  ctx.fillStyle = col;
  for (let i = 0; i < 6; i++) ctx.fillRect(-200 + i * 70 + (i % 2) * 20, 20, 5, 20 + (i * 17) % 30);
  ctx.restore();
}

function catPoster(ctx, x, y, w, h, title, col) {
  ctx.fillStyle = alpha('#000', 0.2);
  ctx.fillRect(x + 4, y + 5, w, h);
  ctx.fillStyle = '#fffbe9';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = col;
  ctx.fillRect(x + 6, y + 6, w - 12, h * 0.6);
  // a simple cat silhouette
  ctx.fillStyle = '#1d1d24';
  const cx = x + w / 2, cy = y + h * 0.42;
  ctx.beginPath();
  ctx.arc(cx, cy, w * 0.18, 0, TAU);
  ctx.moveTo(cx - w * 0.16, cy - w * 0.08); ctx.lineTo(cx - w * 0.14, cy - w * 0.28); ctx.lineTo(cx - w * 0.04, cy - w * 0.16);
  ctx.moveTo(cx + w * 0.16, cy - w * 0.08); ctx.lineTo(cx + w * 0.14, cy - w * 0.28); ctx.lineTo(cx + w * 0.04, cy - w * 0.16);
  ctx.fill();
  ctx.fillStyle = '#ff2a3a';
  ctx.beginPath(); ctx.arc(x + w * 0.8, y + h * 0.2, 5, 0, TAU); ctx.fill();
  ctx.fillStyle = '#2a1630';
  ctx.font = `${Math.floor(w * 0.16)}px "Lilita One", sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(title, x + w / 2, y + h * 0.82);
  // tape
  ctx.fillStyle = alpha('#fff6c0', 0.8);
  ctx.fillRect(x + w / 2 - 14, y - 6, 28, 12);
}

// --- scene definitions ------------------------------------------------------------------
//
// wall(ctx, r): paint the W x WALL_H wall. floor(ctx, r): paint the W x D floor.
// props(r): the furniture. Each prop: { type, x, y, w, d, h (surface height
// or 0), solid, items (slots for breakables) }.

export const SCENES = {
  bedroom: {
    night: true, light: '#ffd9a0', floorCol: '#a8743a', music: 'lullaby',
    wall(ctx, r) {
      ctx.fillStyle = '#6a5a9a';
      ctx.fillRect(0, 0, W, WALL_H);
      // wallpaper stripes with tiny stars
      for (let x = 0; x < W; x += 60) {
        ctx.fillStyle = alpha('#ffffff', 0.06);
        ctx.fillRect(x, 0, 30, WALL_H);
      }
      ctx.fillStyle = alpha('#ffe9a8', 0.4);
      for (let i = 0; i < 90; i++) { star(ctx, r() * W, r() * (WALL_H - 60), 5, 2, 5); ctx.fill(); }
      windowFrame(ctx, 760, 80, 240, 250, { night: true, curtains: '#e8577a' });
      frame(ctx, 220, 110, 150, 120, (c, x, y, w, h) => {
        c.fillStyle = '#ffd56b'; c.fillRect(x, y, w, h);
        c.fillStyle = '#f0913a'; c.beginPath(); c.arc(x + w / 2, y + h * 0.6, 36, 0, TAU); c.fill();
        c.beginPath(); c.moveTo(x + w / 2 - 30, y + h * 0.45); c.lineTo(x + w / 2 - 24, y + 14); c.lineTo(x + w / 2 - 8, y + h * 0.35);
        c.moveTo(x + w / 2 + 30, y + h * 0.45); c.lineTo(x + w / 2 + 24, y + 14); c.lineTo(x + w / 2 + 8, y + h * 0.35); c.fill();
        c.fillStyle = '#000'; c.beginPath(); c.arc(x + w / 2 - 12, y + h * 0.58, 4, 0, TAU); c.arc(x + w / 2 + 12, y + h * 0.58, 4, 0, TAU); c.fill();
      });
      frame(ctx, 1240, 140, 110, 90, (c, x, y, w, h) => {
        c.fillStyle = '#7cc6ff'; c.fillRect(x, y, w, h);
        c.fillStyle = '#4fae5a'; c.beginPath(); c.moveTo(x, y + h); c.lineTo(x + w * 0.4, y + h * 0.4); c.lineTo(x + w * 0.7, y + h * 0.7); c.lineTo(x + w, y + h * 0.3); c.lineTo(x + w, y + h); c.fill();
      });
      catPoster(ctx, 1500, 90, 130, 170, 'PURR', '#4fd1c5');
      shelfRow(ctx, 1180, 330, 280, r);
      // wardrobe painted against the wall
      roundRect(ctx, 30, 120, 150, WALL_H - 130, 8);
      of(ctx, lingrad(ctx, 30, 0, 180, 0, [[0, '#b07a42'], [1, '#7a4a22']]), '#3a200a', 3);
      ctx.strokeStyle = '#3a200a'; ctx.beginPath(); ctx.moveTo(105, 130); ctx.lineTo(105, WALL_H - 20); ctx.stroke();
      ctx.fillStyle = '#e2b23a'; ctx.beginPath(); ctx.arc(95, 300, 5, 0, TAU); ctx.arc(115, 300, 5, 0, TAU); ctx.fill();
      baseboard(ctx, W, WALL_H, '#f4efe6');
    },
    floor(ctx, r) {
      planks(ctx, 0, 0, W, D, '#a8743a', r, 52, true);
      // rug
      ctx.save();
      ctx.translate(900, 470);
      ctx.scale(1, 0.55);
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = ['#c0392b', '#ffd54a', '#3a7bd5', '#e8577a', '#2e9e5a', '#fffbe9'][i];
        ctx.beginPath(); ctx.arc(0, 0, 520 - i * 80, 0, TAU); ctx.fill();
      }
      ctx.restore();
      noise(ctx, 0, 0, W, D, r, 400, alpha('#000', 0.05), 3);
    },
    props(r) {
      return [
        { type: 'bed', x: 380, y: 140, w: 420, d: 200, h: 62, solid: true, items: 2 },
        { type: 'nightstand', x: 650, y: 90, w: 90, d: 70, h: 70, solid: true, items: 1 },
        { type: 'toychest', x: 1500, y: 120, w: 160, d: 90, h: 70, solid: true, items: 2 },
        { type: 'beanbag', x: 1280, y: 640, w: 150, d: 110, h: 50, solid: true },
        { type: 'plantpot', x: 1720, y: 90, w: 70, d: 70, h: 0, solid: true },
        { type: 'dresser', x: 1100, y: 80, w: 200, d: 80, h: 95, solid: true, items: 3 },
      ];
    },
  },

  alley: {
    night: true, light: '#ffb45a', floorCol: '#4a4a55', music: 'funk', rain: true,
    wall(ctx, r) {
      bricks(ctx, 0, 0, W, WALL_H, '#9a4a3a', r);
      // pipes
      ctx.strokeStyle = '#3a3a44'; ctx.lineWidth = 16;
      ctx.beginPath(); ctx.moveTo(320, 0); ctx.lineTo(320, 300); ctx.lineTo(380, 340); ctx.lineTo(380, WALL_H); ctx.stroke();
      ctx.strokeStyle = '#6a6a78'; ctx.lineWidth = 10; ctx.stroke();
      // fire escape
      ctx.strokeStyle = '#2a2a30'; ctx.lineWidth = 5;
      for (let i = 0; i < 2; i++) {
        const y = 120 + i * 150;
        ctx.strokeRect(1180, y, 320, 12);
        for (let x = 1180; x <= 1500; x += 20) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 50); ctx.stroke(); }
        ctx.beginPath(); ctx.moveTo(1180, y - 50); ctx.lineTo(1500, y - 50); ctx.stroke();
      }
      ctx.beginPath(); ctx.moveTo(1230, 132); ctx.lineTo(1330, 270); ctx.moveTo(1250, 132); ctx.lineTo(1350, 270); ctx.stroke();
      for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.moveTo(1232 + i * 14, 140 + i * 19); ctx.lineTo(1252 + i * 14, 140 + i * 19); ctx.stroke(); }
      windowFrame(ctx, 1240, 0, 160, 100, { night: true, frame: '#5a5a66' });
      graffiti(ctx, 760, 220, 'LASER CATS', '#ff4fa0');
      door(ctx, 1600, WALL_H - 260, 120, 236, '#3a6a5a', '');
      // door lamp glow
      const g = ctx.createRadialGradient(1660, 270, 5, 1660, 270, 220);
      g.addColorStop(0, alpha('#ffd56b', 0.55)); g.addColorStop(1, alpha('#ffd56b', 0));
      ctx.fillStyle = g; ctx.fillRect(1440, 50, 440, 440);
      ctx.fillStyle = '#ffe9a8'; ctx.beginPath(); ctx.arc(1660, 270, 12, 0, TAU); ctx.fill();
      catPoster(ctx, 520, 340, 100, 130, 'LOST?', '#ffd54a');
      catPoster(ctx, 120, 300, 110, 140, 'GIG!', '#4fd1c5');
      ctx.fillStyle = alpha('#000', 0.35);
      ctx.fillRect(0, WALL_H - 30, W, 30);
    },
    floor(ctx, r) {
      ctx.fillStyle = '#4a4a55';
      ctx.fillRect(0, 0, W, D);
      for (let y = 0; y < D; y += 36) for (let x = (y / 36) % 2 ? -20 : 0; x < W; x += 40) {
        ctx.fillStyle = shade('#5a5a66', (r() - 0.5) * 0.25);
        roundRect(ctx, x + 2, y + 2, 36, 32, 8);
        ctx.fill();
      }
      // manhole
      ctx.fillStyle = '#2a2a30'; ctx.beginPath(); ctx.arc(900, 600, 70, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#4a4a55'; ctx.lineWidth = 4;
      for (let i = -50; i <= 50; i += 20) { ctx.beginPath(); ctx.moveTo(900 - 60, 600 + i); ctx.lineTo(900 + 60, 600 + i); ctx.stroke(); }
      // wet shine
      for (let i = 0; i < 14; i++) {
        ctx.fillStyle = alpha('#8ab4ff', 0.12);
        ellipse(ctx, r() * W, r() * D, 60 + r() * 90, 20 + r() * 30);
        ctx.fill();
      }
      noise(ctx, 0, 0, W, D, r, 600, alpha('#000', 0.15), 3);
    },
    props(r) {
      return [
        { type: 'dumpster', x: 200, y: 110, w: 260, d: 120, h: 105, solid: true, items: 1 },
        { type: 'trashcan', x: 480, y: 80, w: 70, d: 70, h: 80, solid: true, items: 1 },
        { type: 'trashcan', x: 1050, y: 90, w: 70, d: 70, h: 80, solid: true },
        { type: 'crate', x: 1450, y: 110, w: 110, d: 100, h: 80, solid: true, items: 1 },
        { type: 'crate', x: 1560, y: 120, w: 90, d: 90, h: 70, solid: true },
        { type: 'boxes', x: 700, y: 820, w: 140, d: 80, h: 60, solid: true },
        { type: 'crate', x: 1300, y: 760, w: 100, d: 90, h: 75, solid: true, items: 1 },
      ];
    },
  },

  cafe: {
    night: false, light: '#ffe9c0', floorCol: '#e9e0d0', music: 'jazz',
    wall(ctx, r) {
      tiles(ctx, 0, 0, W, 300, '#f4ede0', '#efe6d6', 40, r);
      planks(ctx, 0, 300, W, WALL_H - 300, '#7a4a28', r, 40, true);
      ctx.fillStyle = '#5a3018'; ctx.fillRect(0, 296, W, 12);
      windowFrame(ctx, 120, 60, 300, 220, { frame: '#2e5a46', view: 'trees' });
      windowFrame(ctx, 1380, 60, 300, 220, { frame: '#2e5a46', view: 'trees' });
      // chalkboard menu
      roundRect(ctx, 640, 50, 420, 230, 6);
      of(ctx, '#2a3a32', '#6a4a28', 10);
      ctx.fillStyle = '#f4efe6';
      ctx.font = '34px "Lilita One", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('~ PURRISTA ~', 850, 100);
      ctx.font = '22px "Lilita One", sans-serif'; ctx.textAlign = 'left';
      const menu = [['Catpuccino', '3.50'], ['Meowcha latte', '4.20'], ['Tuna toastie', '5.90'], ['Purrfect pie', '3.10']];
      menu.forEach(([a, b], i) => { ctx.fillText(a, 680, 145 + i * 32); ctx.textAlign = 'right'; ctx.fillText(b, 1020, 145 + i * 32); ctx.textAlign = 'left'; });
      // pendant lamps
      for (const x of [500, 1200]) {
        ctx.strokeStyle = '#222'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 80); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x - 30, 110); ctx.quadraticCurveTo(x, 60, x + 30, 110); ctx.closePath();
        of(ctx, '#2e5a46', '#122a20', 2);
        const g = ctx.createRadialGradient(x, 115, 4, x, 115, 160);
        g.addColorStop(0, alpha('#fff2b0', 0.7)); g.addColorStop(1, alpha('#fff2b0', 0));
        ctx.fillStyle = g; ctx.fillRect(x - 160, 110, 320, 260);
      }
      shelfRow(ctx, 1100, 280, 220, r);
      baseboard(ctx, W, WALL_H, '#3a2010');
    },
    floor(ctx, r) {
      tiles(ctx, 0, 0, W, D, '#2a2a30', '#f4efe6', 60, r);
    },
    props(r) {
      return [
        { type: 'counter', x: 1450, y: 110, w: 500, d: 110, h: 100, solid: true, items: 3, espresso: true },
        { type: 'cafetable', x: 300, y: 380, w: 130, d: 120, h: 78, solid: true, items: 2 },
        { type: 'cafetable', x: 700, y: 640, w: 130, d: 120, h: 78, solid: true, items: 2 },
        { type: 'cafetable', x: 1100, y: 420, w: 130, d: 120, h: 78, solid: true, items: 2 },
        { type: 'cafetable', x: 1500, y: 720, w: 130, d: 120, h: 78, solid: true, items: 1 },
        { type: 'chair', x: 200, y: 390, w: 60, d: 60, h: 48, solid: true },
        { type: 'chair', x: 820, y: 650, w: 60, d: 60, h: 48, solid: true },
        { type: 'plantpot', x: 60, y: 120, w: 70, d: 70, h: 0, solid: true },
      ];
    },
  },

  street: {
    night: false, light: '#ffffff', floorCol: '#9a9aa6', music: 'pop', road: { y0: 520, y1: 820 },
    wall(ctx, r) {
      sky(ctx, W, WALL_H, false, r);
      // shop fronts
      const shops = [['BAKERY', '#e8577a', '#fff0d8'], ['BOOKS', '#3a7bd5', '#e0ecff'], ['PET SHOP', '#2e9e5a', '#e0ffe8'], ['FLOWERS', '#b07aff', '#f6e6ff']];
      shops.forEach(([name, c, inner], i) => {
        const x = i * 450, y = 70;
        bricks(ctx, x, y, 450, WALL_H - y, i % 2 ? '#c9a27a' : '#b06a52', r, 48, 22);
        // cornice
        ctx.fillStyle = shade(c, -0.3); ctx.fillRect(x, y - 10, 450, 22);
        // display window
        roundRect(ctx, x + 40, 250, 260, 220, 6);
        of(ctx, lingrad(ctx, 0, 250, 0, 470, [[0, inner], [1, shade(inner, -0.15)]]), '#2a2a30', 6);
        ctx.fillStyle = alpha('#ffffff', 0.3);
        ctx.beginPath(); ctx.moveTo(x + 60, 470); ctx.lineTo(x + 140, 250); ctx.lineTo(x + 180, 250); ctx.lineTo(x + 100, 470); ctx.fill();
        // goods in the window
        for (let k = 0; k < 4; k++) {
          ctx.fillStyle = ['#ffd54a', '#ff8a3d', c, '#ffffff'][k];
          ctx.beginPath(); ctx.arc(x + 80 + k * 55, 440, 18, Math.PI, 0); ctx.fill();
        }
        door(ctx, x + 330, 300, 90, WALL_H - 316, shade(c, -0.1), '');
        // awning with stripes
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(x + 20, 190); ctx.lineTo(x + 430, 190); ctx.lineTo(x + 450, 250); ctx.lineTo(x, 250); ctx.closePath();
        ctx.clip();
        for (let k = 0; k < 12; k++) { ctx.fillStyle = k % 2 ? c : '#ffffff'; ctx.fillRect(x + k * 40, 180, 40, 80); }
        ctx.restore();
        for (let k = 0; k < 12; k++) { ctx.fillStyle = k % 2 ? c : '#ffffff'; ctx.beginPath(); ctx.arc(x + 19 + k * 38, 250, 19, 0, Math.PI); ctx.fill(); }
        sign(ctx, x + 110, 110, 230, 60, name, '#fffbe9', shade(c, -0.2));
      });
      ctx.fillStyle = alpha('#000', 0.18);
      ctx.fillRect(0, WALL_H - 14, W, 14);
    },
    floor(ctx, r) {
      // sidewalk
      tiles(ctx, 0, 0, W, 520, '#c9c4bc', '#bdb8b0', 90, r, '#00000022');
      ctx.fillStyle = '#8a8680'; ctx.fillRect(0, 500, W, 24);
      // road
      ctx.fillStyle = '#3a3a44'; ctx.fillRect(0, 524, W, D - 524);
      noise(ctx, 0, 524, W, D - 524, r, 900, alpha('#ffffff', 0.05), 3);
      ctx.fillStyle = '#ffd54a';
      for (let x = 20; x < W; x += 140) ctx.fillRect(x, 700, 80, 10);
      // crosswalk
      ctx.fillStyle = alpha('#ffffff', 0.85);
      for (let i = 0; i < 6; i++) ctx.fillRect(1200, 540 + i * 58, 220, 30);
    },
    props(r) {
      return [
        { type: 'lamppost', x: 300, y: 470, w: 30, d: 30, h: 0, solid: true },
        { type: 'lamppost', x: 1500, y: 470, w: 30, d: 30, h: 0, solid: true },
        { type: 'hydrant', x: 820, y: 470, w: 40, d: 40, h: 50, solid: true },
        { type: 'bench', x: 560, y: 200, w: 200, d: 70, h: 48, solid: true, items: 1 },
        { type: 'mailbox', x: 1080, y: 160, w: 60, d: 50, h: 95, solid: true, items: 1 },
        { type: 'planter', x: 1720, y: 180, w: 90, d: 90, h: 50, solid: true },
        { type: 'planter', x: 80, y: 180, w: 90, d: 90, h: 50, solid: true },
      ];
    },
  },

  shop: {
    night: false, light: '#ffffff', floorCol: '#dfe9e2', music: 'bossa',
    wall(ctx, r) {
      ctx.fillStyle = '#bfe8d4'; ctx.fillRect(0, 0, W, WALL_H);
      ctx.fillStyle = alpha('#ffffff', 0.25);
      for (let x = 0; x < W; x += 80) ctx.fillRect(x, 0, 40, WALL_H);
      sign(ctx, 640, 24, 520, 80, 'WHISKERS PET SHOP', '#2e9e5a', '#ffffff');
      for (let row = 0; row < 3; row++) {
        shelfRow(ctx, 60, 200 + row * 110, 520, r);
        shelfRow(ctx, 1220, 200 + row * 110, 520, r);
      }
      // fish tanks
      for (let i = 0; i < 2; i++) {
        const x = 700 + i * 220, y = 160;
        roundRect(ctx, x, y, 190, 150, 6);
        of(ctx, lingrad(ctx, 0, y, 0, y + 150, [[0, '#7fd4ff'], [1, '#2a6aa8']]), '#2a2a30', 5);
        ctx.fillStyle = '#e8c76a'; ctx.fillRect(x + 4, y + 125, 182, 21);
        for (let k = 0; k < 5; k++) {
          const fx = x + 30 + r() * 130, fy = y + 30 + r() * 80;
          ctx.fillStyle = ['#ff8a3d', '#ffd54a', '#e8577a', '#4fd1c5'][k % 4];
          ctx.beginPath(); ctx.ellipse(fx, fy, 12, 7, 0, 0, TAU); ctx.fill();
          ctx.beginPath(); ctx.moveTo(fx - 10, fy); ctx.lineTo(fx - 20, fy - 7); ctx.lineTo(fx - 20, fy + 7); ctx.fill();
        }
        ctx.fillStyle = '#3fae4a';
        for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.ellipse(x + 20 + k * 45, y + 110, 6, 26, Math.sin(k) * 0.3, 0, TAU); ctx.fill(); }
        ctx.fillStyle = alpha('#ffffff', 0.6);
        for (let k = 0; k < 6; k++) { ctx.beginPath(); ctx.arc(x + 160, y + 120 - k * 18, 3 + k * 0.5, 0, TAU); ctx.fill(); }
      }
      catPoster(ctx, 760, 350, 120, 150, 'SALE!', '#ff8a3d');
      catPoster(ctx, 930, 350, 120, 150, 'TOYS', '#4fb0ff');
      baseboard(ctx, W, WALL_H, '#2e7d5a');
    },
    floor(ctx, r) {
      tiles(ctx, 0, 0, W, D, '#e8f0ea', '#d4e4da', 75, r, '#00000018');
    },
    props(r) {
      return [
        { type: 'gondola', x: 420, y: 420, w: 360, d: 90, h: 110, solid: true, items: 3 },
        { type: 'gondola', x: 1300, y: 420, w: 360, d: 90, h: 110, solid: true, items: 3 },
        { type: 'counter', x: 880, y: 760, w: 380, d: 100, h: 100, solid: true, items: 2, register: true },
        { type: 'cattree', x: 120, y: 700, w: 140, d: 120, h: 130, solid: true },
        { type: 'plantpot', x: 1730, y: 760, w: 70, d: 70, h: 0, solid: true },
      ];
    },
  },

  school: {
    night: false, light: '#ffffff', floorCol: '#c49a6a', music: 'march',
    wall(ctx, r) {
      ctx.fillStyle = '#f2e2b8'; ctx.fillRect(0, 0, W, WALL_H);
      ctx.fillStyle = '#d9c49a'; ctx.fillRect(0, 330, W, WALL_H - 330);
      ctx.fillStyle = '#8a5a2a'; ctx.fillRect(0, 322, W, 14);
      // blackboard
      roundRect(ctx, 560, 60, 680, 250, 6);
      of(ctx, '#2a4a3a', '#8a5a2a', 14);
      ctx.strokeStyle = alpha('#ffffff', 0.85); ctx.fillStyle = alpha('#ffffff', 0.9);
      ctx.font = '40px "Lilita One", sans-serif'; ctx.textAlign = 'left';
      ctx.fillText('2 + 2 = 4 fish', 600, 130);
      ctx.fillText('Laser dots: NOT food', 600, 190);
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(1120, 220, 50, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(1085, 185); ctx.lineTo(1090, 150); ctx.lineTo(1105, 175); ctx.moveTo(1155, 185); ctx.lineTo(1150, 150); ctx.lineTo(1135, 175); ctx.stroke();
      ctx.fillStyle = '#f4efe6'; ctx.fillRect(600, 300, 60, 8);
      // alphabet banner
      const abc = 'ABCDEFGHIJKLM';
      for (let i = 0; i < abc.length; i++) {
        ctx.fillStyle = ['#e8577a', '#ffd54a', '#4fb0ff', '#7ad36a'][i % 4];
        ctx.beginPath(); ctx.moveTo(20 + i * 42, 14); ctx.lineTo(58 + i * 42, 14); ctx.lineTo(39 + i * 42, 56); ctx.fill();
        ctx.fillStyle = '#2a1630'; ctx.font = '20px "Lilita One", sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(abc[i], 39 + i * 42, 34);
      }
      windowFrame(ctx, 100, 100, 220, 200, { frame: '#ffffff', view: 'trees' });
      windowFrame(ctx, 1460, 100, 220, 200, { frame: '#ffffff', view: 'trees' });
      // clock
      ctx.beginPath(); ctx.arc(1340, 120, 44, 0, TAU); of(ctx, '#ffffff', '#2a2a30', 6);
      ctx.strokeStyle = '#2a2a30'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(1340, 120); ctx.lineTo(1340, 90); ctx.moveTo(1340, 120); ctx.lineTo(1362, 128); ctx.stroke();
      // kids' drawings
      for (let i = 0; i < 5; i++) {
        const x = 590 + i * 130, y = 380;
        ctx.fillStyle = '#ffffff'; ctx.fillRect(x, y, 100, 80);
        ctx.strokeStyle = ['#e8577a', '#3a7bd5', '#2e9e5a', '#ff8a3d', '#8a4fd0'][i]; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(x + 50, y + 45, 20, 0, TAU); ctx.moveTo(x + 35, y + 30); ctx.lineTo(x + 38, y + 15); ctx.lineTo(x + 45, y + 27); ctx.stroke();
        ctx.fillStyle = '#e8344e'; ctx.fillRect(x + 45, y - 4, 10, 10);
      }
      baseboard(ctx, W, WALL_H, '#6a4a2a');
    },
    floor(ctx, r) { planks(ctx, 0, 0, W, D, '#c49a6a', r, 40, true); },
    props(r) {
      const p = [{ type: 'teacherdesk', x: 900, y: 150, w: 260, d: 100, h: 82, solid: true, items: 3 }];
      for (let row = 0; row < 2; row++) for (let c = 0; c < 4; c++) {
        p.push({ type: 'desk', x: 330 + c * 380, y: 440 + row * 250, w: 140, d: 80, h: 68, solid: true, items: 1 });
      }
      p.push({ type: 'globe', x: 1650, y: 160, w: 70, d: 70, h: 0, solid: true });
      return p;
    },
  },

  woods: {
    night: false, light: '#f0ffe0', floorCol: '#5a8a3a', music: 'folk', leaves: true,
    wall(ctx, r) {
      sky(ctx, W, WALL_H, false, r, { top: '#8fd0ff', bottom: '#e6f8e0' });
      // distant hills
      ctx.fillStyle = '#9ccf8a';
      ctx.beginPath(); ctx.moveTo(0, 360);
      for (let x = 0; x <= W; x += 60) ctx.lineTo(x, 330 + Math.sin(x * 0.004) * 50);
      ctx.lineTo(W, WALL_H); ctx.lineTo(0, WALL_H); ctx.fill();
      for (let i = 0; i < 30; i++) pine(ctx, r() * W, 420 + r() * 30, 160 + r() * 80, '#4f9a5a');
      for (let i = 0; i < 18; i++) treeSilhouette(ctx, r() * W, WALL_H, 300 + r() * 200, '#3a7a3a', r);
      // light rays
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = alpha('#fffbe0', 0.07);
        const x = 200 + i * 280;
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 70, 0); ctx.lineTo(x + 260, WALL_H); ctx.lineTo(x + 140, WALL_H); ctx.fill();
      }
      ctx.restore();
      ctx.fillStyle = lingrad(ctx, 0, WALL_H - 120, 0, WALL_H, [[0, alpha('#2a5a2a', 0)], [1, alpha('#2a5a2a', 0.8)]]);
      ctx.fillRect(0, WALL_H - 120, W, 120);
    },
    floor(ctx, r) {
      ctx.fillStyle = lingrad(ctx, 0, 0, 0, D, [[0, '#4f8a3a'], [1, '#6aa84a']]);
      ctx.fillRect(0, 0, W, D);
      // a dirt path
      ctx.fillStyle = '#a8845a';
      ctx.beginPath(); ctx.moveTo(0, 520);
      for (let x = 0; x <= W; x += 50) ctx.lineTo(x, 470 + Math.sin(x * 0.005) * 90);
      for (let x = W; x >= 0; x -= 50) ctx.lineTo(x, 600 + Math.sin(x * 0.005) * 90);
      ctx.fill();
      noise(ctx, 0, 0, W, D, r, 900, alpha('#2a5a1a', 0.35), 4);
      noise(ctx, 0, 0, W, D, r, 300, alpha('#c8e070', 0.4), 3);
      // fallen leaves and flowers
      for (let i = 0; i < 120; i++) {
        ctx.fillStyle = ['#e8913a', '#d9542a', '#ffd54a', '#ffffff', '#ff8ac0'][Math.floor(r() * 5)];
        ellipse(ctx, r() * W, r() * D, 4, 2.5, r() * 3); ctx.fill();
      }
    },
    props(r) {
      return [
        { type: 'tree', x: 260, y: 160, w: 90, d: 80, h: 0, solid: true },
        { type: 'tree', x: 1500, y: 130, w: 100, d: 90, h: 0, solid: true },
        { type: 'tree', x: 900, y: 80, w: 80, d: 70, h: 0, solid: true },
        { type: 'log', x: 640, y: 760, w: 240, d: 60, h: 40, solid: true, items: 1 },
        { type: 'rock', x: 1250, y: 700, w: 120, d: 80, h: 50, solid: true, items: 1 },
        { type: 'stump', x: 420, y: 470, w: 90, d: 80, h: 45, solid: true, items: 1 },
        { type: 'bush', x: 1700, y: 600, w: 130, d: 90, h: 0, solid: true },
        { type: 'mushrooms', x: 1100, y: 300, w: 60, d: 40, h: 0, solid: false },
        { type: 'bush', x: 80, y: 700, w: 130, d: 90, h: 0, solid: true },
      ];
    },
  },

  stairs: {
    night: false, light: '#fff4dc', floorCol: '#e8e0d0', music: 'swing',
    wall(ctx, r) {
      ctx.fillStyle = '#e8c9a0'; ctx.fillRect(0, 0, W, WALL_H);
      // damask pattern
      ctx.fillStyle = alpha('#c99a6a', 0.35);
      for (let y = 20; y < WALL_H; y += 70) for (let x = (y / 70) % 2 ? 35 : 0; x < W; x += 70) { ctx.beginPath(); ctx.ellipse(x, y, 10, 18, 0, 0, TAU); ctx.fill(); }
      // the big staircase rising to the right
      ctx.save();
      for (let i = 0; i < 12; i++) {
        const x = 700 + i * 70, y = WALL_H - 30 - i * 38;
        ctx.fillStyle = shade('#a86a3a', i % 2 ? 0.05 : -0.05);
        ctx.fillRect(x, y, W - x, 38);
        ctx.fillStyle = '#c98a4a'; ctx.fillRect(x, y, W - x, 8);
        ctx.fillStyle = '#b02a3a'; ctx.fillRect(x + 20, y, 40, 38);
      }
      // banister
      ctx.strokeStyle = '#5a2a10'; ctx.lineWidth = 12; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(700, WALL_H - 120); ctx.lineTo(1540, WALL_H - 120 - 12 * 38 + 40); ctx.stroke();
      ctx.lineWidth = 5;
      for (let i = 0; i < 12; i++) { const x = 720 + i * 70; ctx.beginPath(); ctx.moveTo(x, WALL_H - 30 - i * 38); ctx.lineTo(x, WALL_H - 120 - i * 38 * 70 / 70 + 0); ctx.stroke(); }
      ctx.restore();
      door(ctx, 120, WALL_H - 290, 140, 266, '#5a3a8a', '1A');
      door(ctx, 380, WALL_H - 290, 140, 266, '#2e7d5a', '1B');
      // mailboxes
      for (let i = 0; i < 6; i++) { roundRect(ctx, 560 + (i % 2) * 54, 160 + Math.floor(i / 2) * 44, 48, 36, 3); of(ctx, '#c9a23a', '#5a4008', 2); }
      frame(ctx, 220, 60, 160, 110, (c, x, y, w, h) => { sky(c, w * 4, h * 4, false, () => 0.5); c.fillStyle = '#3a7a3a'; c.fillRect(x, y + h * 0.6, w, h); });
      baseboard(ctx, W, WALL_H, '#5a2a10');
    },
    floor(ctx, r) {
      tiles(ctx, 0, 0, W, D, '#f4efe6', '#3a3a44', 80, r);
      ctx.fillStyle = alpha('#b02a3a', 0.9);
      ctx.fillRect(140, 0, 260, D);
      ctx.fillStyle = '#e2b23a'; ctx.fillRect(140, 0, 8, D); ctx.fillRect(392, 0, 8, D);
    },
    props(r) {
      return [
        { type: 'steps', x: 1300, y: 90, w: 600, d: 160, h: 90, solid: true, items: 2 },
        { type: 'plantpot', x: 600, y: 90, w: 70, d: 70, h: 0, solid: true },
        { type: 'umbrellastand', x: 80, y: 120, w: 50, d: 50, h: 0, solid: true },
        { type: 'console', x: 560, y: 470, w: 200, d: 70, h: 80, solid: true, items: 2 },
        { type: 'shoerack', x: 1100, y: 720, w: 180, d: 60, h: 45, solid: true, items: 1 },
      ];
    },
  },

  park: {
    night: false, light: '#ffffff', floorCol: '#6ab04a', music: 'pop', leaves: true,
    wall(ctx, r) {
      sky(ctx, W, WALL_H, false, r);
      skyline(ctx, W, 380, false, r, '#9ab0c8');
      ctx.fillStyle = '#8ac86a';
      ctx.fillRect(0, 380, W, WALL_H - 380);
      for (let i = 0; i < 14; i++) treeSilhouette(ctx, r() * W, 470, 200 + r() * 100, '#4f9a4a', r);
      // the giant old tree
      const tx = 1100;
      ctx.fillStyle = lingrad(ctx, tx - 70, 0, tx + 70, 0, [[0, '#5a3a1a'], [0.5, '#8a5a2a'], [1, '#4a2a10']]);
      ctx.beginPath(); ctx.moveTo(tx - 80, WALL_H); ctx.quadraticCurveTo(tx - 40, 300, tx - 50, 160); ctx.lineTo(tx + 50, 160); ctx.quadraticCurveTo(tx + 40, 300, tx + 90, WALL_H); ctx.fill();
      ctx.strokeStyle = '#4a2a10'; ctx.lineWidth = 22; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(tx - 20, 220); ctx.quadraticCurveTo(tx - 180, 160, tx - 300, 170); ctx.moveTo(tx + 20, 200); ctx.quadraticCurveTo(tx + 160, 130, tx + 300, 150); ctx.stroke();
      for (let i = 0; i < 26; i++) {
        ctx.fillStyle = shade('#3f9a3a', (r() - 0.5) * 0.3);
        ctx.beginPath(); ctx.arc(tx + (r() - 0.5) * 760, 60 + r() * 190, 60 + r() * 60, 0, TAU); ctx.fill();
      }
      // a swing hanging from the branch
      ctx.strokeStyle = '#6a4a2a'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(tx + 200, 170); ctx.lineTo(tx + 190, 420); ctx.moveTo(tx + 260, 160); ctx.lineTo(tx + 250, 420); ctx.stroke();
      roundRect(ctx, tx + 175, 418, 90, 12, 3); of(ctx, '#c0392b', '#5a1010', 2);
      // kite
      ctx.fillStyle = '#ff4f6e'; ctx.beginPath(); ctx.moveTo(300, 80); ctx.lineTo(340, 130); ctx.lineTo(300, 200); ctx.lineTo(260, 130); ctx.fill();
      ctx.strokeStyle = '#444'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(300, 200); ctx.quadraticCurveTo(340, 320, 280, WALL_H); ctx.stroke();
    },
    floor(ctx, r) {
      ctx.fillStyle = lingrad(ctx, 0, 0, 0, D, [[0, '#5aa04a'], [1, '#78c05a']]);
      ctx.fillRect(0, 0, W, D);
      noise(ctx, 0, 0, W, D, r, 1200, alpha('#2a6a1a', 0.3), 4);
      // path
      ctx.fillStyle = '#d9c49a';
      ctx.beginPath(); ctx.ellipse(900, 520, 820, 120, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#6ab04a';
      ctx.beginPath(); ctx.ellipse(900, 520, 700, 60, 0, 0, TAU); ctx.fill();
      // pond
      ctx.fillStyle = '#4fa0d8';
      ctx.beginPath(); ctx.ellipse(1450, 760, 220, 90, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = alpha('#ffffff', 0.5); ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(1450, 760, 160, 60, 0, 0.3, 1.5); ctx.stroke();
      ctx.fillStyle = '#3fae4a';
      for (let i = 0; i < 5; i++) { ellipse(ctx, 1350 + i * 50, 740 + Math.sin(i) * 30, 16, 9); ctx.fill(); }
      for (let i = 0; i < 160; i++) {
        ctx.fillStyle = ['#ffffff', '#ffd54a', '#ff8ac0', '#b07aff'][Math.floor(r() * 4)];
        ctx.beginPath(); ctx.arc(r() * W, r() * D, 3, 0, TAU); ctx.fill();
      }
    },
    props(r) {
      return [
        { type: 'bench', x: 400, y: 160, w: 200, d: 70, h: 48, solid: true, items: 1 },
        { type: 'bench', x: 1500, y: 300, w: 200, d: 70, h: 48, solid: true, items: 1 },
        { type: 'tree', x: 150, y: 520, w: 90, d: 80, h: 0, solid: true },
        { type: 'fountain', x: 800, y: 700, w: 200, d: 140, h: 55, solid: true },
        { type: 'flowerbed', x: 1100, y: 140, w: 200, d: 70, h: 30, solid: true, items: 1 },
        { type: 'lamppost', x: 1750, y: 600, w: 30, d: 30, h: 0, solid: true },
      ];
    },
  },

  kitchen: {
    night: false, light: '#fff8e8', floorCol: '#e8e0d0', music: 'tango',
    wall(ctx, r) {
      ctx.fillStyle = '#ffe9b8'; ctx.fillRect(0, 0, W, WALL_H);
      tiles(ctx, 0, 200, W, WALL_H - 200, '#ffffff', '#d8f0f4', 36, r, '#00000018');
      // upper cabinets
      for (let i = 0; i < 6; i++) {
        if (i === 3) continue;
        const x = 40 + i * 290;
        roundRect(ctx, x, 30, 260, 150, 6);
        of(ctx, lingrad(ctx, 0, 30, 0, 180, [[0, '#ffffff'], [1, '#e0e6ea']]), '#7a8a96', 3);
        ctx.strokeStyle = '#a8b4be'; ctx.lineWidth = 2; ctx.strokeRect(x + 14, 44, 106, 122); ctx.strokeRect(x + 140, 44, 106, 122);
        ctx.fillStyle = '#7a8a96'; ctx.fillRect(x + 112, 140, 6, 22); ctx.fillRect(x + 142, 140, 6, 22);
      }
      windowFrame(ctx, 920, 40, 220, 170, { frame: '#ffffff', view: 'trees', curtains: '#ff8a3d' });
      // hanging pans
      for (let i = 0; i < 4; i++) {
        const x = 1250 + i * 60;
        ctx.strokeStyle = '#4a4a52'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x, 200); ctx.lineTo(x, 230); ctx.stroke();
        ctx.beginPath(); ctx.arc(x, 260, 26 - i * 2, 0, TAU); of(ctx, '#3a3a44', '#111', 2);
        ctx.fillStyle = '#c87a3a'; ctx.beginPath(); ctx.arc(x, 260, 18 - i * 2, 0, TAU); ctx.fill();
      }
      ctx.fillStyle = '#4a4a52'; ctx.fillRect(1220, 196, 260, 6);
      baseboard(ctx, W, WALL_H, '#7a8a96');
    },
    floor(ctx, r) { tiles(ctx, 0, 0, W, D, '#f4efe6', '#c94a3a', 70, r); },
    props(r) {
      return [
        { type: 'counter', x: 380, y: 100, w: 680, d: 110, h: 100, solid: true, items: 4, sink: true },
        { type: 'stove', x: 860, y: 100, w: 180, d: 110, h: 100, solid: true, items: 1 },
        { type: 'fridge', x: 1100, y: 100, w: 150, d: 110, h: 0, solid: true },
        { type: 'counter', x: 1520, y: 100, w: 440, d: 110, h: 100, solid: true, items: 3 },
        { type: 'kitchentable', x: 900, y: 600, w: 300, d: 150, h: 82, solid: true, items: 3 },
        { type: 'foodbowl', x: 300, y: 700, w: 60, d: 40, h: 0, solid: false },
      ];
    },
  },

  library: {
    night: false, light: '#ffe8c0', floorCol: '#8a2a2a', music: 'baroque',
    wall(ctx, r) {
      ctx.fillStyle = '#5a3a2a'; ctx.fillRect(0, 0, W, WALL_H);
      for (let b = 0; b < 4; b++) {
        if (b === 2) continue;
        const x = 30 + b * 450;
        roundRect(ctx, x, 20, 400, WALL_H - 30, 6);
        of(ctx, '#6a3a1a', '#2a1408', 4);
        for (let s = 0; s < 6; s++) shelfRow(ctx, x + 12, 100 + s * 78, 376, r, 'books');
      }
      windowFrame(ctx, 950, 60, 220, 340, { arch: true, frame: '#e8d0a0', view: 'trees' });
      ctx.fillStyle = '#e2b23a'; ctx.font = '36px "Lilita One", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('SILENCE, PLEASE', 1060, 460);
      ctx.font = '22px "Lilita One", sans-serif';
      ctx.fillText('(this means you, cats)', 1060, 492);
    },
    floor(ctx, r) {
      ctx.fillStyle = '#8a2a2a'; ctx.fillRect(0, 0, W, D);
      ctx.strokeStyle = alpha('#e2b23a', 0.35); ctx.lineWidth = 3;
      for (let y = 30; y < D; y += 90) for (let x = 30; x < W; x += 90) { ctx.beginPath(); ctx.moveTo(x, y - 14); ctx.lineTo(x + 14, y); ctx.lineTo(x, y + 14); ctx.lineTo(x - 14, y); ctx.closePath(); ctx.stroke(); }
      noise(ctx, 0, 0, W, D, r, 1200, alpha('#000', 0.08), 3);
    },
    props(r) {
      return [
        { type: 'readingtable', x: 500, y: 450, w: 300, d: 130, h: 80, solid: true, items: 3 },
        { type: 'readingtable', x: 1300, y: 450, w: 300, d: 130, h: 80, solid: true, items: 3 },
        { type: 'armchair', x: 950, y: 760, w: 140, d: 110, h: 55, solid: true },
        { type: 'globe', x: 1700, y: 760, w: 70, d: 70, h: 0, solid: true },
        { type: 'bookcart', x: 200, y: 780, w: 150, d: 70, h: 80, solid: true, items: 2 },
      ];
    },
  },

  rooftop: {
    night: true, light: '#c8d8ff', floorCol: '#5a5a66', music: 'synth',
    wall(ctx, r) {
      sky(ctx, W, WALL_H, true, r, { moonX: 0.2 });
      skyline(ctx, W, WALL_H - 40, true, r, '#2a2a4a');
      skyline(ctx, W, WALL_H, true, r, '#1a1a30');
      // parapet
      bricks(ctx, 0, WALL_H - 60, W, 60, '#6a4a5a', r, 50, 20);
      ctx.fillStyle = '#8a7a8a'; ctx.fillRect(0, WALL_H - 66, W, 10);
      // neon sign on a neighbour
      ctx.save();
      ctx.shadowColor = '#ff4fa0'; ctx.shadowBlur = 20;
      ctx.fillStyle = '#ff8ac8'; ctx.font = '54px "Lilita One", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('TUNA • 24H', 1350, 260);
      ctx.restore();
    },
    floor(ctx, r) {
      ctx.fillStyle = '#4a4a56'; ctx.fillRect(0, 0, W, D);
      noise(ctx, 0, 0, W, D, r, 3000, alpha('#8a8a96', 0.35), 3);
      noise(ctx, 0, 0, W, D, r, 1500, alpha('#000', 0.3), 3);
      ctx.strokeStyle = alpha('#000', 0.3); ctx.lineWidth = 3;
      for (let x = 0; x < W; x += 300) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, D); ctx.stroke(); }
    },
    props(r) {
      return [
        { type: 'chimney', x: 300, y: 120, w: 120, d: 90, h: 140, solid: true, items: 1 },
        { type: 'acunit', x: 800, y: 110, w: 180, d: 110, h: 95, solid: true, items: 1 },
        { type: 'chimney', x: 1500, y: 300, w: 110, d: 90, h: 140, solid: true },
        { type: 'antenna', x: 1150, y: 90, w: 40, d: 40, h: 0, solid: true },
        { type: 'skylight', x: 600, y: 600, w: 220, d: 130, h: 30, solid: true, items: 1 },
        { type: 'crate', x: 1600, y: 760, w: 110, d: 100, h: 80, solid: true, items: 1 },
      ];
    },
  },

  lab: {
    night: true, light: '#9af0ff', floorCol: '#3a4a5a', music: 'mega',
    wall(ctx, r) {
      ctx.fillStyle = lingrad(ctx, 0, 0, 0, WALL_H, [[0, '#14182a'], [1, '#2a3450']]);
      ctx.fillRect(0, 0, W, WALL_H);
      for (let x = 0; x < W; x += 120) {
        roundRect(ctx, x + 6, 20, 108, WALL_H - 40, 8);
        of(ctx, '#20283c', '#0a0e18', 3);
        ctx.fillStyle = alpha('#53e0ff', 0.25);
        ctx.fillRect(x + 20, 40, 80, 4);
      }
      // tubes with glowing liquid
      for (let i = 0; i < 4; i++) {
        const x = 120 + i * 120 + (i > 1 ? 1000 : 0);
        roundRect(ctx, x, 120, 70, 300, 30);
        of(ctx, alpha('#9af0ff', 0.15), '#7a8aa8', 4);
        ctx.fillStyle = alpha(['#7aff8a', '#ff5ad0', '#53e0ff', '#ffd54a'][i], 0.6);
        ctx.fillRect(x + 6, 220, 58, 190);
        for (let b = 0; b < 6; b++) { ctx.fillStyle = alpha('#ffffff', 0.6); ctx.beginPath(); ctx.arc(x + 20 + (b % 3) * 14, 380 - b * 28, 4, 0, TAU); ctx.fill(); }
      }
      // monitors
      for (let i = 0; i < 3; i++) {
        const x = 640 + i * 180;
        roundRect(ctx, x, 80, 160, 110, 6); of(ctx, '#0a1a20', '#5a6a8a', 5);
        ctx.strokeStyle = '#53e0ff'; ctx.lineWidth = 2; ctx.beginPath();
        for (let k = 0; k < 150; k += 5) ctx.lineTo(x + 5 + k, 135 + Math.sin(k * 0.1 + i) * 25);
        ctx.stroke();
      }
      ctx.save();
      ctx.shadowColor = '#ff2a3a'; ctx.shadowBlur = 24;
      ctx.fillStyle = '#ff5a6a'; ctx.font = '64px "Lilita One", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('LASER LAB', 900, 300);
      ctx.restore();
      ctx.fillStyle = '#ffd54a';
      for (let x = 0; x < W; x += 60) { ctx.beginPath(); ctx.moveTo(x, WALL_H - 30); ctx.lineTo(x + 30, WALL_H - 30); ctx.lineTo(x + 10, WALL_H); ctx.lineTo(x - 20, WALL_H); ctx.fill(); }
    },
    floor(ctx, r) {
      ctx.fillStyle = '#2a3442'; ctx.fillRect(0, 0, W, D);
      ctx.strokeStyle = '#3e4c60'; ctx.lineWidth = 3;
      for (let x = 0; x < W; x += 30) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, D); ctx.stroke(); }
      for (let y = 0; y < D; y += 30) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
      ctx.strokeStyle = alpha('#53e0ff', 0.4); ctx.lineWidth = 6;
      ctx.beginPath(); ctx.ellipse(900, 480, 420, 260, 0, 0, TAU); ctx.stroke();
    },
    props(r) {
      return [
        { type: 'consoledesk', x: 250, y: 110, w: 260, d: 100, h: 90, solid: true, items: 2 },
        { type: 'consoledesk', x: 1550, y: 110, w: 260, d: 100, h: 90, solid: true, items: 2 },
        { type: 'tesla', x: 120, y: 760, w: 80, d: 80, h: 0, solid: true },
        { type: 'tesla', x: 1680, y: 760, w: 80, d: 80, h: 0, solid: true },
      ];
    },
  },
};

export const SCENE_IDS = Object.keys(SCENES);

// --- props ------------------------------------------------------------------------------
//
// drawProp draws a prop in front view with its footprint centre-front at
// (0, 0). Width w and depth d come from the prop; the front face is drawn
// at y = 0 and the top at -h (the renderer passes a 'depth' squash so tops
// can show a bit of their surface).

export function drawProp(ctx, p, t, top = 0.35) {
  const w = p.w, h = p.h, dd = p.d * top;
  const lw = 2.5;
  switch (p.type) {
    case 'bed': {
      // headboard
      roundRect(ctx, -w / 2 - 10, -h - dd - 110, 40, h + dd + 110, 10); of(ctx, '#8a5a2a', '#3a200a', lw);
      // frame and mattress
      roundRect(ctx, -w / 2, -h + 10, w, h - 10, 6); of(ctx, '#a8743a', '#3a200a', lw);
      roundRect(ctx, -w / 2 + 4, -h - dd, w - 8, dd + 20, 12); of(ctx, '#fffbe9', '#8a8a9a', lw);
      // duvet
      ctx.beginPath(); ctx.moveTo(-w / 2 + 110, -h - dd + 4); ctx.lineTo(w / 2 - 4, -h - dd + 4); ctx.lineTo(w / 2 - 4, -h + 26); ctx.quadraticCurveTo(w / 4, -h + 36, -w / 2 + 110, -h + 26); ctx.closePath();
      of(ctx, '#4fb0ff', '#1a4a7a', lw);
      ctx.fillStyle = alpha('#ffffff', 0.5);
      for (let i = 0; i < 8; i++) { ctx.beginPath(); ctx.arc(-w / 2 + 140 + i * 34, -h - dd + 20 + (i % 2) * 14, 5, 0, TAU); ctx.fill(); }
      // pillow
      roundRect(ctx, -w / 2 + 20, -h - dd - 8, 80, 34, 14); of(ctx, '#ffffff', '#8a8a9a', lw);
      // legs
      ctx.fillStyle = '#3a200a'; ctx.fillRect(-w / 2 + 6, -12, 14, 12); ctx.fillRect(w / 2 - 20, -12, 14, 12);
      break;
    }
    case 'nightstand':
    case 'dresser':
    case 'console':
    case 'shoerack': {
      const col = p.type === 'console' ? '#5a2a10' : p.type === 'shoerack' ? '#8a8a96' : '#c98a4a';
      roundRect(ctx, -w / 2, -h, w, h - 6, 4); of(ctx, lingrad(ctx, -w / 2, 0, w / 2, 0, [[0, shade(col, 0.1)], [1, shade(col, -0.2)]]), ink(col), lw);
      ctx.beginPath(); ctx.rect(-w / 2 - 4, -h - dd, w + 8, dd); of(ctx, shade(col, 0.15), ink(col), lw);
      const rows = p.type === 'shoerack' ? 1 : Math.max(1, Math.floor(h / 34));
      for (let i = 0; i < rows; i++) {
        const y = -h + 8 + i * ((h - 14) / rows);
        ctx.strokeStyle = ink(col); ctx.lineWidth = 2;
        ctx.strokeRect(-w / 2 + 8, y, w - 16, (h - 14) / rows - 6);
        ctx.fillStyle = '#e2b23a'; ctx.beginPath(); ctx.arc(0, y + ((h - 14) / rows - 6) / 2, 4, 0, TAU); ctx.fill();
      }
      if (p.type === 'shoerack') {
        for (let i = 0; i < 4; i++) { ctx.fillStyle = ['#e8577a', '#3a7bd5', '#ffd54a', '#2a2a30'][i]; ellipse(ctx, -w / 2 + 25 + i * 42, -h + 20, 16, 8); ctx.fill(); }
      }
      ctx.fillStyle = ink(col); ctx.fillRect(-w / 2 + 4, -8, 8, 8); ctx.fillRect(w / 2 - 12, -8, 8, 8);
      break;
    }
    case 'toychest': {
      roundRect(ctx, -w / 2, -h, w, h, 6); of(ctx, lingrad(ctx, 0, -h, 0, 0, [[0, '#ff8a3d'], [1, '#c0562a']]), '#5a240a', lw);
      ctx.beginPath(); ctx.rect(-w / 2 - 4, -h - dd, w + 8, dd); of(ctx, '#ff9f5a', '#5a240a', lw);
      ctx.fillStyle = '#ffd54a'; ctx.font = '26px "Lilita One", sans-serif'; ctx.textAlign = 'center'; ctx.fillText('TOYS', 0, -h / 2 + 8);
      break;
    }
    case 'beanbag': {
      ctx.beginPath(); ctx.ellipse(0, -h * 0.5, w / 2, h * 0.8, 0, 0, TAU);
      of(ctx, lingrad(ctx, 0, -h * 1.3, 0, 0, [[0, '#ff6fa8'], [1, '#b02a6a']]), '#5a0a30', lw);
      ctx.fillStyle = alpha('#fff', 0.25); ellipse(ctx, -w * 0.15, -h * 0.9, w * 0.18, h * 0.2); ctx.fill();
      break;
    }
    case 'plantpot':
    case 'planter': {
      const ph = p.type === 'planter' ? 50 : 60;
      ctx.beginPath(); ctx.moveTo(-w / 2, -ph); ctx.lineTo(w / 2, -ph); ctx.lineTo(w / 2 - 10, 0); ctx.lineTo(-w / 2 + 10, 0); ctx.closePath();
      of(ctx, p.type === 'planter' ? '#8a8a96' : '#c4602e', '#3a1a0a', lw);
      for (let i = 0; i < 9; i++) {
        ctx.save(); ctx.translate(0, -ph); ctx.rotate(-1.3 + i * 0.32 + Math.sin(t + i) * 0.03);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-14, -40, 0, -80 - (i % 3) * 14); ctx.quadraticCurveTo(14, -40, 0, 0);
        of(ctx, i % 2 ? '#3fae4a' : '#2f8a3a', '#14401a', 1.5);
        ctx.restore();
      }
      break;
    }
    case 'dumpster': {
      roundRect(ctx, -w / 2, -h, w, h - 10, 6); of(ctx, lingrad(ctx, 0, -h, 0, 0, [[0, '#3f9a5a'], [1, '#1e5a32']]), '#0a2a14', lw);
      ctx.beginPath(); ctx.moveTo(-w / 2 - 6, -h); ctx.lineTo(w / 2 + 6, -h); ctx.lineTo(w / 2 - 4, -h - dd - 10); ctx.lineTo(-w / 2 + 4, -h - dd - 10); ctx.closePath(); of(ctx, '#2e7a46', '#0a2a14', lw);
      ctx.fillStyle = '#ffffff'; ctx.font = '22px "Lilita One", sans-serif'; ctx.textAlign = 'center'; ctx.fillText('TRASH', 0, -h / 2);
      ctx.fillStyle = '#1d1d24'; for (const x of [-w / 2 + 20, w / 2 - 20]) { ctx.beginPath(); ctx.arc(x, -6, 8, 0, TAU); ctx.fill(); }
      // a fish skeleton sticking out
      ctx.strokeStyle = '#f4efe6'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(30, -h - 4); ctx.lineTo(70, -h - 30);
      for (let i = 0; i < 4; i++) { ctx.moveTo(38 + i * 8, -h - 10 - i * 5); ctx.lineTo(44 + i * 8, -h - 2 - i * 5); }
      ctx.stroke();
      break;
    }
    case 'trashcan': {
      ctx.beginPath(); ctx.moveTo(-w / 2, -h); ctx.lineTo(w / 2, -h); ctx.lineTo(w / 2 - 6, 0); ctx.lineTo(-w / 2 + 6, 0); ctx.closePath();
      of(ctx, lingrad(ctx, -w / 2, 0, w / 2, 0, [[0, '#7a7a86'], [0.4, '#c8ccd6'], [1, '#5a5a66']]), '#2a2a30', lw);
      ctx.strokeStyle = '#5a5a66'; ctx.lineWidth = 2;
      for (let x = -w / 2 + 12; x < w / 2 - 6; x += 12) { ctx.beginPath(); ctx.moveTo(x, -h + 6); ctx.lineTo(x * 0.92, -4); ctx.stroke(); }
      ctx.beginPath(); ctx.ellipse(0, -h, w / 2 + 4, 8, 0, 0, TAU); of(ctx, '#9a9aa6', '#2a2a30', lw);
      break;
    }
    case 'crate':
    case 'boxes': {
      const col = p.type === 'boxes' ? '#c9a06a' : '#b07a42';
      roundRect(ctx, -w / 2, -h, w, h, 3); of(ctx, col, ink(col), lw);
      ctx.beginPath(); ctx.rect(-w / 2, -h - dd, w, dd); of(ctx, shade(col, 0.15), ink(col), lw);
      ctx.strokeStyle = ink(col); ctx.lineWidth = 2;
      if (p.type === 'crate') {
        for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(-w / 2, -h + (i * h) / 4); ctx.lineTo(w / 2, -h + (i * h) / 4); ctx.stroke(); }
        ctx.beginPath(); ctx.moveTo(-w / 2, 0); ctx.lineTo(w / 2, -h); ctx.stroke();
      } else {
        ctx.fillStyle = '#c0392b'; ctx.font = '16px "Lilita One", sans-serif'; ctx.textAlign = 'center'; ctx.fillText('FRAGILE', 0, -h / 2);
        ctx.fillStyle = alpha('#8a6a3a', 0.6); ctx.fillRect(-6, -h - dd, 12, dd);
      }
      break;
    }
    case 'cafetable':
    case 'readingtable':
    case 'kitchentable':
    case 'desk':
    case 'teacherdesk': {
      const col = p.type === 'cafetable' ? '#ffffff' : p.type === 'desk' ? '#d9b07a' : p.type === 'kitchentable' ? '#c98a4a' : '#8a5a2a';
      // legs
      ctx.fillStyle = ink(col);
      if (p.type === 'cafetable') {
        ctx.fillRect(-5, -h, 10, h);
        ctx.beginPath(); ctx.ellipse(0, -3, 30, 6, 0, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.ellipse(0, -h - dd / 2, w / 2, dd / 2 + 4, 0, 0, TAU);
        of(ctx, '#ffffff', '#8a8a9a', lw);
        // tablecloth
        ctx.beginPath(); ctx.ellipse(0, -h - dd / 2, w / 2 - 4, dd / 2, 0, 0, TAU); ctx.fillStyle = '#e8577a'; ctx.fill();
        ctx.beginPath(); ctx.moveTo(-w / 2 + 6, -h - dd / 2); ctx.lineTo(-w / 2 + 2, -h + 22); ctx.quadraticCurveTo(0, -h + 34, w / 2 - 2, -h + 22); ctx.lineTo(w / 2 - 6, -h - dd / 2);
        ctx.fillStyle = '#c93a64'; ctx.fill();
      } else {
        ctx.fillRect(-w / 2 + 6, -h, 10, h);
        ctx.fillRect(w / 2 - 16, -h, 10, h);
        if (p.type === 'teacherdesk') { roundRect(ctx, -w / 2 + 2, -h, w - 4, h - 10, 4); of(ctx, shade(col, -0.1), ink(col), lw); }
        if (p.type === 'desk') { ctx.fillStyle = shade(col, -0.25); ctx.fillRect(-w / 2 + 10, -h + 10, w - 20, 22); }
        ctx.beginPath(); ctx.rect(-w / 2, -h - dd, w, dd + 10);
        of(ctx, lingrad(ctx, 0, -h - dd, 0, -h + 10, [[0, shade(col, 0.15)], [1, col]]), ink(col), lw);
        ctx.fillStyle = shade(col, -0.2); ctx.fillRect(-w / 2, -h, w, 10);
        if (p.type === 'readingtable') {
          // green banker's lamp
          ctx.fillStyle = '#2a2a30'; ctx.fillRect(-4, -h - dd / 2 - 40, 8, 40);
          ctx.beginPath(); ctx.ellipse(0, -h - dd / 2 - 44, 30, 12, 0, Math.PI, 0); of(ctx, '#2e7d5a', '#0a2a14', 2);
          const g = ctx.createRadialGradient(0, -h - dd / 2 - 30, 2, 0, -h - dd / 2 - 20, 120);
          g.addColorStop(0, alpha('#fff2b0', 0.5)); g.addColorStop(1, alpha('#fff2b0', 0));
          ctx.fillStyle = g; ctx.fillRect(-120, -h - dd - 60, 240, 160);
        }
      }
      break;
    }
    case 'chair': {
      ctx.fillStyle = '#5a3a1a';
      ctx.fillRect(-w / 2 + 4, -h, 6, h); ctx.fillRect(w / 2 - 10, -h, 6, h);
      roundRect(ctx, -w / 2, -h - 8, w, 12, 3); of(ctx, '#8a5a2a', '#3a200a', lw);
      roundRect(ctx, -w / 2, -h - 70, 8, 70, 3); of(ctx, '#8a5a2a', '#3a200a', lw);
      roundRect(ctx, -w / 2, -h - 70, w, 14, 5); of(ctx, '#8a5a2a', '#3a200a', lw);
      break;
    }
    case 'counter':
    case 'gondola': {
      const col = p.type === 'gondola' ? '#e8e0d0' : p.sink ? '#ffffff' : '#8a5a2a';
      roundRect(ctx, -w / 2, -h, w, h, 4); of(ctx, lingrad(ctx, 0, -h, 0, 0, [[0, shade(col, 0.05)], [1, shade(col, -0.2)]]), ink(col), lw);
      ctx.beginPath(); ctx.rect(-w / 2 - 6, -h - dd, w + 12, dd + 8);
      of(ctx, p.type === 'gondola' ? '#c8c0b0' : '#e8e4dc', '#5a5a66', lw);
      if (p.type === 'gondola') {
        // goods on the lower shelves
        for (let s = 0; s < 2; s++) {
          ctx.fillStyle = '#9a9286'; ctx.fillRect(-w / 2 + 6, -h + 40 + s * 36, w - 12, 4);
          for (let i = 0; i < Math.floor(w / 30) - 1; i++) {
            ctx.fillStyle = ['#ff8a3d', '#4fb0ff', '#ffd54a', '#e8577a', '#7ad36a'][(i + s) % 5];
            roundRect(ctx, -w / 2 + 14 + i * 30, -h + 14 + s * 36, 22, 26, 3); ctx.fill();
          }
        }
      } else {
        ctx.strokeStyle = ink(col); ctx.lineWidth = 2;
        for (let x = -w / 2 + 10; x < w / 2 - 60; x += 110) ctx.strokeRect(x, -h + 14, 96, h - 26);
        ctx.fillStyle = '#c8ccd6';
        for (let x = -w / 2 + 10; x < w / 2 - 60; x += 110) ctx.fillRect(x + 40, -h + 20, 16, 4);
      }
      if (p.espresso) {
        const x = w / 2 - 110;
        roundRect(ctx, x, -h - dd - 70, 90, 70, 6); of(ctx, lingrad(ctx, x, 0, x + 90, 0, [[0, '#d0d4dc'], [0.5, '#ffffff'], [1, '#8a8e98']]), '#3a3a44', lw);
        ctx.fillStyle = '#2a2a30'; ctx.fillRect(x + 14, -h - dd - 24, 60, 8);
        ctx.fillStyle = '#e8344e'; ctx.beginPath(); ctx.arc(x + 20, -h - dd - 52, 5, 0, TAU); ctx.fill();
        ctx.strokeStyle = alpha('#ffffff', 0.7); ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(x + 45, -h - dd - 74); ctx.quadraticCurveTo(x + 35 + Math.sin(t * 3) * 6, -h - dd - 100, x + 50, -h - dd - 120); ctx.stroke();
      }
      if (p.register) {
        roundRect(ctx, -60, -h - dd - 50, 90, 50, 6); of(ctx, '#3a3a44', '#111', lw);
        ctx.fillStyle = '#53e0ff'; ctx.fillRect(-50, -h - dd - 42, 70, 16);
      }
      if (p.sink) {
        ctx.fillStyle = '#c8ccd6'; ellipse(ctx, -w / 4, -h - dd / 2, 70, dd / 3); ctx.fill();
        ctx.strokeStyle = '#8a8e98'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(-w / 4, -h - dd); ctx.lineTo(-w / 4, -h - dd - 40); ctx.lineTo(-w / 4 + 26, -h - dd - 40); ctx.stroke();
      }
      break;
    }
    case 'stove': {
      roundRect(ctx, -w / 2, -h, w, h, 4); of(ctx, lingrad(ctx, 0, -h, 0, 0, [[0, '#f4f6fa'], [1, '#c8ccd6']]), '#3a3a44', lw);
      roundRect(ctx, -w / 2 + 16, -h + 26, w - 32, h - 40, 6); of(ctx, '#2a2a30', '#111', lw);
      ctx.fillStyle = alpha('#ff8a3d', 0.4 + 0.2 * Math.sin(t * 4)); ctx.fillRect(-w / 2 + 24, -h + 34, w - 48, h - 56);
      ctx.beginPath(); ctx.rect(-w / 2, -h - dd, w, dd); of(ctx, '#2a2a30', '#111', lw);
      for (const x of [-w / 4, w / 4]) { ctx.strokeStyle = '#e8344e'; ctx.lineWidth = 3; ellipse(ctx, x, -h - dd / 2, 26, dd / 4); ctx.stroke(); }
      // a pot with steam
      roundRect(ctx, w / 4 - 30, -h - dd / 2 - 40, 60, 40, 6); of(ctx, '#8a8e98', '#2a2a30', lw);
      ctx.strokeStyle = alpha('#ffffff', 0.6); ctx.lineWidth = 3;
      for (let i = 0; i < 2; i++) { ctx.beginPath(); ctx.moveTo(w / 4 - 10 + i * 20, -h - dd / 2 - 44); ctx.quadraticCurveTo(w / 4 - 20 + i * 20 + Math.sin(t * 3 + i) * 8, -h - dd / 2 - 70, w / 4 - 8 + i * 20, -h - dd / 2 - 96); ctx.stroke(); }
      break;
    }
    case 'fridge': {
      const fh = 280;
      roundRect(ctx, -w / 2, -fh, w, fh, 14); of(ctx, lingrad(ctx, -w / 2, 0, w / 2, 0, [[0, '#e0e6ea'], [0.4, '#ffffff'], [1, '#b8c0c8']]), '#5a6470', lw);
      ctx.strokeStyle = '#5a6470'; ctx.beginPath(); ctx.moveTo(-w / 2, -fh * 0.62); ctx.lineTo(w / 2, -fh * 0.62); ctx.stroke();
      ctx.fillStyle = '#8a929c'; ctx.fillRect(w / 2 - 22, -fh + 30, 8, 60); ctx.fillRect(w / 2 - 22, -fh * 0.55, 8, 70);
      // magnets and a cat drawing
      ctx.fillStyle = '#ffffff'; ctx.fillRect(-w / 2 + 20, -fh + 40, 70, 60);
      ctx.strokeStyle = '#ff6b3d'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(-w / 2 + 55, -fh + 74, 16, 0, TAU); ctx.stroke();
      ctx.fillStyle = '#e8344e'; ctx.beginPath(); ctx.arc(-w / 2 + 55, -fh + 40, 6, 0, TAU); ctx.fill();
      ctx.fillStyle = '#4fb0ff'; ctx.beginPath(); ctx.arc(-w / 2 + 30, -fh * 0.5, 7, 0, TAU); ctx.fill();
      break;
    }
    case 'foodbowl': {
      ctx.beginPath(); ctx.ellipse(0, -8, 30, 10, 0, 0, TAU); of(ctx, '#e8577a', '#5a0a30', lw);
      ctx.fillStyle = '#c9862a';
      for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.arc(-18 + i * 4.5, -12 - (i % 3) * 2, 4, 0, TAU); ctx.fill(); }
      ctx.fillStyle = '#ffffff'; ctx.font = '12px "Lilita One", sans-serif'; ctx.textAlign = 'center'; ctx.fillText('CAT', 0, -2);
      break;
    }
    case 'cattree': {
      ctx.fillStyle = '#d9c49a';
      ctx.fillRect(-10, -h - 40, 20, h + 40);
      ctx.fillRect(w / 4 - 8, -h * 0.6, 16, h * 0.6);
      for (const [x, y, ww] of [[0, -h - 40, w * 0.7], [w / 4, -h * 0.6, w * 0.5], [0, -10, w]]) {
        roundRect(ctx, x - ww / 2, y - 10, ww, 16, 6); of(ctx, '#8a6aa8', '#3a1a5a', lw);
      }
      ctx.beginPath(); ctx.arc(0, -h - 60, 22, 0, TAU); of(ctx, '#8a6aa8', '#3a1a5a', lw);
      ctx.fillStyle = '#2a1a3a'; ctx.beginPath(); ctx.arc(0, -h - 60, 12, 0, TAU); ctx.fill();
      // dangling pompom
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-w * 0.3, -h - 40); ctx.lineTo(-w * 0.3 + Math.sin(t * 2) * 6, -h + 10); ctx.stroke();
      ctx.fillStyle = '#ffd54a'; ctx.beginPath(); ctx.arc(-w * 0.3 + Math.sin(t * 2) * 6, -h + 14, 8, 0, TAU); ctx.fill();
      break;
    }
    case 'lamppost': {
      ctx.fillStyle = '#2a2a30'; roundRect(ctx, -14, -24, 28, 24, 4); ctx.fill();
      ctx.fillRect(-5, -300, 10, 280);
      ctx.beginPath(); ctx.moveTo(-26, -300); ctx.lineTo(26, -300); ctx.lineTo(16, -340); ctx.lineTo(-16, -340); ctx.closePath(); of(ctx, '#2a2a30', '#000', 2);
      ctx.fillStyle = alpha('#fff2b0', 0.9); ctx.fillRect(-14, -334, 28, 28);
      break;
    }
    case 'hydrant': {
      roundRect(ctx, -16, -48, 32, 48, 6); of(ctx, lingrad(ctx, -16, 0, 16, 0, [[0, '#e8344e'], [0.5, '#ff6a7a'], [1, '#a81a2e']]), '#4a0a14', lw);
      ctx.beginPath(); ctx.arc(0, -50, 16, Math.PI, 0); of(ctx, '#e8344e', '#4a0a14', lw);
      roundRect(ctx, -24, -34, 48, 12, 4); of(ctx, '#c82a3e', '#4a0a14', lw);
      break;
    }
    case 'bench': {
      ctx.fillStyle = '#2a2a30'; ctx.fillRect(-w / 2 + 10, -h, 8, h); ctx.fillRect(w / 2 - 18, -h, 8, h);
      for (let i = 0; i < 3; i++) { roundRect(ctx, -w / 2, -h - dd + i * (dd / 3), w, dd / 3 - 2, 3); of(ctx, '#a8743a', '#3a200a', 2); }
      for (let i = 0; i < 3; i++) { roundRect(ctx, -w / 2, -h - dd - 70 + i * 20, w, 14, 3); of(ctx, '#b8844a', '#3a200a', 2); }
      ctx.fillStyle = '#2a2a30'; ctx.fillRect(-w / 2 + 10, -h - dd - 76, 8, 76); ctx.fillRect(w / 2 - 18, -h - dd - 76, 8, 76);
      break;
    }
    case 'mailbox': {
      roundRect(ctx, -w / 2, -h, w, h * 0.7, 6); of(ctx, '#3a6ad8', '#0a1a4a', lw);
      ctx.beginPath(); ctx.arc(0, -h, w / 2, Math.PI, 0); of(ctx, '#3a6ad8', '#0a1a4a', lw);
      ctx.fillStyle = '#0a1a4a'; ctx.fillRect(-w / 3, -h + 14, w * 0.66, 6);
      ctx.fillStyle = '#3a6ad8'; ctx.fillRect(-6, -h * 0.3, 12, h * 0.3);
      break;
    }
    case 'tree': {
      ctx.fillStyle = lingrad(ctx, -w / 2, 0, w / 2, 0, [[0, '#4a2a10'], [0.5, '#8a5a2a'], [1, '#3a200a']]);
      ctx.beginPath(); ctx.moveTo(-w / 2 - 14, 0); ctx.quadraticCurveTo(-w / 2 + 6, -120, -w / 3, -340); ctx.lineTo(w / 3, -340); ctx.quadraticCurveTo(w / 2 - 6, -120, w / 2 + 14, 0); ctx.closePath();
      ctx.fill(); ctx.strokeStyle = '#2a1408'; ctx.lineWidth = 2; ctx.stroke();
      ctx.strokeStyle = alpha('#2a1408', 0.5);
      for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(-w / 4 + i * 10, -20 - i * 30); ctx.quadraticCurveTo(-w / 4 + i * 12, -120 - i * 20, -w / 6 + i * 8, -300); ctx.stroke(); }
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU;
        ctx.fillStyle = shade('#3f9a3a', Math.sin(i) * 0.15);
        ctx.beginPath(); ctx.arc(Math.cos(a) * 110, -400 + Math.sin(a) * 70, 80, 0, TAU); ctx.fill();
      }
      ctx.fillStyle = '#4fae4a'; ctx.beginPath(); ctx.arc(-30, -440, 90, 0, TAU); ctx.fill();
      ctx.fillStyle = alpha('#ffffff', 0.12); ctx.beginPath(); ctx.arc(-60, -480, 50, 0, TAU); ctx.fill();
      break;
    }
    case 'bush':
    case 'flowerbed': {
      if (p.type === 'flowerbed') { roundRect(ctx, -w / 2, -h, w, h, 6); of(ctx, '#8a5a2a', '#3a200a', lw); }
      for (let i = 0; i < 7; i++) {
        ctx.fillStyle = shade('#3f9a3a', (i % 3) * 0.08 - 0.08);
        ctx.beginPath(); ctx.arc(-w / 2 + 15 + i * (w - 30) / 6, -(p.type === 'flowerbed' ? h : 0) - 30 - (i % 2) * 18, 34, 0, TAU); ctx.fill();
      }
      ctx.fillStyle = ['#ff6fa8', '#ffd54a', '#ffffff'][p.x % 3];
      for (let i = 0; i < 10; i++) { ctx.beginPath(); ctx.arc(-w / 2 + 12 + i * (w - 24) / 9, -(p.type === 'flowerbed' ? h : 0) - 40 - (i % 3) * 14, 6, 0, TAU); ctx.fill(); }
      break;
    }
    case 'log': {
      roundRect(ctx, -w / 2, -h, w, h, h / 2); of(ctx, lingrad(ctx, 0, -h, 0, 0, [[0, '#a8743a'], [1, '#5a3a1a']]), '#2a1408', lw);
      ctx.beginPath(); ctx.ellipse(w / 2 - h / 4, -h / 2, h / 4, h / 2, 0, 0, TAU); of(ctx, '#e8c78a', '#5a3a1a', lw);
      ctx.strokeStyle = '#a8743a'; for (let i = 1; i < 3; i++) { ctx.beginPath(); ctx.ellipse(w / 2 - h / 4, -h / 2, h / 4 / i, h / 2 / i, 0, 0, TAU); ctx.stroke(); }
      ctx.fillStyle = '#3fae4a'; ctx.beginPath(); ctx.arc(-w / 4, -h, 10, Math.PI, 0); ctx.fill();
      break;
    }
    case 'stump': {
      ctx.beginPath(); ctx.moveTo(-w / 2, 0); ctx.lineTo(-w / 2 + 6, -h); ctx.lineTo(w / 2 - 6, -h); ctx.lineTo(w / 2, 0); ctx.closePath();
      of(ctx, lingrad(ctx, -w / 2, 0, w / 2, 0, [[0, '#5a3a1a'], [0.5, '#8a5a2a'], [1, '#4a2a10']]), '#2a1408', lw);
      ctx.beginPath(); ctx.ellipse(0, -h, w / 2 - 6, dd / 2 + 4, 0, 0, TAU); of(ctx, '#e8c78a', '#5a3a1a', lw);
      ctx.strokeStyle = '#a8743a'; ctx.beginPath(); ctx.ellipse(0, -h, w / 4, dd / 4, 0, 0, TAU); ctx.stroke();
      break;
    }
    case 'rock': {
      ctx.beginPath(); ctx.moveTo(-w / 2, 0); ctx.quadraticCurveTo(-w / 2, -h * 1.2, -w / 6, -h * 1.1); ctx.quadraticCurveTo(w / 3, -h * 1.4, w / 2, 0); ctx.closePath();
      of(ctx, lingrad(ctx, 0, -h, 0, 0, [[0, '#b8b8c0'], [1, '#6a6a76']]), '#2a2a30', lw);
      ctx.fillStyle = alpha('#3fae4a', 0.7); ellipse(ctx, -w / 6, -h * 1.0, 20, 6); ctx.fill();
      break;
    }
    case 'mushrooms': {
      for (let i = 0; i < 3; i++) {
        const x = -20 + i * 20, s = 1 - i * 0.2;
        ctx.fillStyle = '#fffbe9'; ctx.fillRect(x - 4 * s, -24 * s, 8 * s, 24 * s);
        ctx.beginPath(); ctx.arc(x, -24 * s, 16 * s, Math.PI, 0); of(ctx, '#e8344e', '#5a0a14', 2);
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x - 6 * s, -30 * s, 3 * s, 0, TAU); ctx.arc(x + 5 * s, -33 * s, 2.5 * s, 0, TAU); ctx.fill();
      }
      break;
    }
    case 'fountain': {
      ctx.beginPath(); ctx.ellipse(0, -h, w / 2, dd / 2 + 6, 0, 0, TAU); of(ctx, '#c8c4bc', '#4a4a52', lw);
      ctx.beginPath(); ctx.ellipse(0, -h, w / 2 - 12, dd / 2 - 4, 0, 0, TAU); ctx.fillStyle = '#4fa0d8'; ctx.fill();
      ctx.beginPath(); ctx.moveTo(-w / 2, -h); ctx.lineTo(-w / 2, -6); ctx.quadraticCurveTo(0, 10, w / 2, -6); ctx.lineTo(w / 2, -h); ctx.quadraticCurveTo(0, -h + dd / 2 + 6, -w / 2, -h);
      of(ctx, lingrad(ctx, 0, -h, 0, 0, [[0, '#d8d4cc'], [1, '#9a9690']]), '#4a4a52', lw);
      ctx.fillStyle = '#c8c4bc'; ctx.fillRect(-8, -h - 60, 16, 60);
      ctx.strokeStyle = alpha('#bfe6ff', 0.9); ctx.lineWidth = 3;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU + t;
        ctx.beginPath(); ctx.moveTo(0, -h - 60); ctx.quadraticCurveTo(Math.cos(a) * 30, -h - 100, Math.cos(a) * 50, -h - 6 + Math.sin(a) * 6); ctx.stroke();
      }
      break;
    }
    case 'globe': {
      ctx.fillStyle = '#5a3a1a'; ctx.fillRect(-4, -70, 8, 70); ctx.fillRect(-20, -6, 40, 6);
      ctx.beginPath(); ctx.arc(0, -100, 32, 0, TAU); of(ctx, '#4fa0d8', '#0a2a4a', lw);
      ctx.save(); ctx.clip();
      ctx.fillStyle = '#7ad36a';
      const o = (t * 10) % 64;
      for (let i = -1; i < 2; i++) { ctx.beginPath(); ctx.ellipse(-20 + i * 64 + o, -105, 14, 20, 0.4, 0, TAU); ctx.ellipse(10 + i * 64 + o, -90, 10, 8, 0, 0, TAU); ctx.fill(); }
      ctx.restore();
      ctx.strokeStyle = '#c9973a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, -100, 38, -2, 1.6); ctx.stroke();
      break;
    }
    case 'steps': {
      const n = 5;
      for (let i = 0; i < n; i++) {
        const sw = w - i * (w / n) * 0.9, sh = h / n;
        roundRect(ctx, w / 2 - sw, -sh * (i + 1), sw, sh, 2);
        of(ctx, shade('#a86a3a', i * 0.04), '#3a200a', 2);
        ctx.fillStyle = '#b02a3a'; ctx.fillRect(w / 2 - sw + 20, -sh * (i + 1), 50, sh);
      }
      break;
    }
    case 'umbrellastand': {
      roundRect(ctx, -w / 2, -60, w, 60, 6); of(ctx, '#3a3a44', '#111', lw);
      for (let i = 0; i < 3; i++) {
        ctx.strokeStyle = ['#e8344e', '#3a7bd5', '#ffd54a'][i]; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.moveTo(-10 + i * 10, -50); ctx.lineTo(-14 + i * 14, -130); ctx.stroke();
        ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(-20 + i * 14, -130, 6, Math.PI, 0); ctx.stroke();
      }
      break;
    }
    case 'armchair': {
      roundRect(ctx, -w / 2, -h - 70, w, 80, 24); of(ctx, '#8a2a3a', '#3a0a14', lw);
      roundRect(ctx, -w / 2 + 10, -h - 10, w - 20, h + 10, 10); of(ctx, '#a83a4a', '#3a0a14', lw);
      roundRect(ctx, -w / 2 - 10, -h - 20, 30, h + 20, 12); of(ctx, '#8a2a3a', '#3a0a14', lw);
      roundRect(ctx, w / 2 - 20, -h - 20, 30, h + 20, 12); of(ctx, '#8a2a3a', '#3a0a14', lw);
      break;
    }
    case 'bookcart': {
      ctx.fillStyle = '#2a2a30'; ctx.beginPath(); ctx.arc(-w / 2 + 16, -8, 8, 0, TAU); ctx.arc(w / 2 - 16, -8, 8, 0, TAU); ctx.fill();
      roundRect(ctx, -w / 2, -h, w, h - 14, 4); of(ctx, '#6a3a1a', '#2a1408', lw);
      for (let i = 0; i < 9; i++) { ctx.fillStyle = ['#c0392b', '#3a7bd5', '#2e9e5a', '#e8c33a'][i % 4]; ctx.fillRect(-w / 2 + 8 + i * 15, -h + 8, 12, 34); }
      break;
    }
    case 'chimney': {
      bricksMini(ctx, -w / 2, -h, w, h);
      roundRect(ctx, -w / 2 - 8, -h - 14, w + 16, 16, 3); of(ctx, '#6a6a76', '#2a2a30', lw);
      // smoke
      for (let i = 0; i < 4; i++) {
        const u = (t * 0.25 + i / 4) % 1;
        ctx.fillStyle = alpha('#c8ccd6', 0.35 * (1 - u));
        ctx.beginPath(); ctx.arc(Math.sin(u * 6 + i) * 14, -h - 30 - u * 160, 16 + u * 30, 0, TAU); ctx.fill();
      }
      break;
    }
    case 'acunit': {
      roundRect(ctx, -w / 2, -h, w, h, 6); of(ctx, lingrad(ctx, 0, -h, 0, 0, [[0, '#d8dce4'], [1, '#8a8e98']]), '#2a2a30', lw);
      ctx.beginPath(); ctx.arc(0, -h / 2, h * 0.36, 0, TAU); of(ctx, '#3a3a44', '#111', 2);
      ctx.save(); ctx.translate(0, -h / 2); ctx.rotate(t * 8);
      ctx.fillStyle = '#9aa0aa'; for (let i = 0; i < 4; i++) { ctx.rotate(TAU / 4); ctx.beginPath(); ctx.ellipse(h * 0.16, 0, h * 0.16, h * 0.06, 0, 0, TAU); ctx.fill(); }
      ctx.restore();
      break;
    }
    case 'antenna': {
      ctx.strokeStyle = '#8a8e98'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -260); ctx.stroke();
      ctx.lineWidth = 3;
      for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(-40 + i * 6, -200 + i * 26); ctx.lineTo(40 - i * 6, -200 + i * 26); ctx.stroke(); }
      ctx.fillStyle = Math.sin(t * 3) > 0 ? '#ff3344' : '#5a1a20'; ctx.beginPath(); ctx.arc(0, -264, 6, 0, TAU); ctx.fill();
      break;
    }
    case 'skylight': {
      ctx.beginPath(); ctx.rect(-w / 2, -h, w, h); of(ctx, '#6a6a76', '#2a2a30', lw);
      ctx.beginPath(); ctx.rect(-w / 2 + 6, -h - dd, w - 12, dd); of(ctx, alpha('#bfe6ff', 0.6), '#2a2a30', lw);
      ctx.fillStyle = alpha('#ffe9a8', 0.5); ctx.fillRect(-w / 2 + 10, -h - dd + 4, w - 20, dd - 8);
      break;
    }
    case 'consoledesk': {
      roundRect(ctx, -w / 2, -h, w, h, 6); of(ctx, lingrad(ctx, 0, -h, 0, 0, [[0, '#3a4a60'], [1, '#1a2230']]), '#0a0e18', lw);
      ctx.beginPath(); ctx.rect(-w / 2 - 4, -h - dd, w + 8, dd); of(ctx, '#2a3448', '#0a0e18', lw);
      for (let i = 0; i < 10; i++) {
        ctx.fillStyle = ['#ff3344', '#53e0ff', '#7aff8a', '#ffd54a'][i % 4];
        ctx.globalAlpha = 0.5 + 0.5 * Math.sin(t * 5 + i * 1.7);
        ctx.beginPath(); ctx.arc(-w / 2 + 20 + i * 22, -h + 24, 5, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;
      break;
    }
    case 'tesla': {
      ctx.fillStyle = '#3a3a44'; roundRect(ctx, -30, -30, 60, 30, 6); ctx.fill();
      ctx.strokeStyle = '#c87a3a'; ctx.lineWidth = 3;
      for (let y = -40; y > -200; y -= 8) { ctx.beginPath(); ctx.ellipse(0, y, 14, 4, 0, 0, TAU); ctx.stroke(); }
      ctx.beginPath(); ctx.arc(0, -220, 26, 0, TAU); of(ctx, '#c8ccd6', '#3a3a44', 2);
      ctx.strokeStyle = alpha('#9af0ff', 0.9); ctx.lineWidth = 2;
      for (let k = 0; k < 3; k++) {
        ctx.beginPath(); ctx.moveTo(0, -220);
        let x = 0, y = -220;
        const a = t * 7 + k * 2.1;
        for (let s = 0; s < 6; s++) { x += Math.cos(a + s) * 14 + Math.sin(t * 40 + s * k) * 6; y += Math.sin(a + s * 0.7) * 12; ctx.lineTo(x, y); }
        ctx.stroke();
      }
      break;
    }
    default: {
      roundRect(ctx, -w / 2, -Math.max(20, h), w, Math.max(20, h), 6); of(ctx, '#8a8a96', '#2a2a30', lw);
    }
  }
}

function bricksMini(ctx, x, y, w, h) {
  ctx.fillStyle = '#7a3a2a'; ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#4a1a10'; ctx.lineWidth = 2; ctx.strokeRect(x, y, w, h);
  ctx.fillStyle = '#a84a3a';
  for (let r = 0; r * 18 < h; r++) for (let c = (r % 2 ? -15 : 0); c < w; c += 30) ctx.fillRect(x + Math.max(0, c) + 2, y + r * 18 + 2, Math.min(26, w - Math.max(0, c) - 4), 14);
}

/** The heights of surfaces items can sit on; items rest at prop.h. */
export function surfaceSlots(p) {
  const n = p.items || 0;
  const out = [];
  for (let i = 0; i < n; i++) {
    const u = n === 1 ? 0.5 : 0.18 + (i / (n - 1)) * 0.64;
    out.push({ x: p.x - p.w / 2 + p.w * u, y: p.y - p.d * 0.15, z: p.h });
  }
  return out;
}
