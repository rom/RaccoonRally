// Everything else that moves: dogs, wind-up mechanical mice, laser dots,
// toys on strings, rival cats' yarn, treats, cucumbers, the robot vacuum,
// cars, and the breakable things cats love to push off tables.
//
// Same conventions as cats.js: feet on y = 0, up is -y, facing +x, the
// caller sets position, scale and facing.

import { shade, mix, ink, ellipse, alpha, roundRect, star, hash } from './paint.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

function of(ctx, fill, line, lw) {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.lineWidth = lw;
  ctx.strokeStyle = line;
  ctx.stroke();
  ctx.fillStyle = fill;
  ctx.fill();
}

// --- dogs ------------------------------------------------------------------------

export const DOGS = {
  corgi: { fur: '#e8913f', belly: '#fff6ea', ears: 'up', legs: 0.55, len: 1.15, tail: 'stub', snout: 0.9, eyes: '#3a2414', name: 'Corgi' },
  poodle: { fur: '#f4efe8', belly: '#ffffff', ears: 'pom', legs: 1.1, len: 0.95, tail: 'pom', snout: 1.0, fluffy: true, eyes: '#2a1a12', bow: '#ff6fa8', name: 'Poodle' },
  dachshund: { fur: '#8a4a24', belly: '#b36a3a', ears: 'flop', legs: 0.45, len: 1.5, tail: 'thin', snout: 1.25, eyes: '#2a1408', name: 'Dachshund' },
  pug: { fur: '#e3c79a', belly: '#f0dcb8', ears: 'fold', legs: 0.7, len: 0.9, tail: 'curl', snout: 0.35, mask: '#3a2c26', eyes: '#1c120c', name: 'Pug' },
  dalmatian: { fur: '#fbfbf8', belly: '#ffffff', ears: 'flop', legs: 1.05, len: 1.1, tail: 'thin', snout: 1.1, spots: '#1e1e22', eyes: '#3b2414', name: 'Dalmatian' },
  husky: { fur: '#6f7886', belly: '#f4f6fa', ears: 'up', legs: 1.0, len: 1.1, tail: 'curl', snout: 1.05, mask2: true, eyes: '#73c3ff', name: 'Husky' },
  bulldog: { fur: '#c99a6a', belly: '#f0dcc0', ears: 'fold', legs: 0.7, len: 1.05, tail: 'stub', snout: 0.45, jowls: true, eyes: '#2a1408', chonk: 1.35, name: 'Bulldog' },
};
export const DOG_IDS = ['corgi', 'poodle', 'dachshund', 'pug', 'dalmatian', 'husky'];

/**
 * Draw a dog. pose: { action: idle|walk|run|bark|scared|flee|pant|sleep, t, walk, mood }.
 */
export function drawDog(ctx, kind, pose = {}) {
  const d = typeof kind === 'string' ? DOGS[kind] || DOGS.corgi : kind;
  const t = pose.t || 0;
  const act = pose.action || 'idle';
  const line = d.line || ink(d.fur);
  const lw = 1.4 / (pose.scale || 1);
  const ch = d.chonk || 1;
  const L = 74 * d.len, H = 34 * ch;
  const legH = 34 * d.legs;
  const run = act === 'run' || act === 'flee' || act === 'charge';
  const p = pose.walk || 0;
  let by = -(legH + H * 0.35);
  let rot = 0;
  if (run) { by -= Math.abs(Math.sin(p)) * 6; rot = Math.sin(p) * 0.07; }
  if (act === 'scared') { by += 6; rot = 0.12; }
  if (act === 'sleep') { by = -H * 0.5; }
  ctx.save();
  // legs
  const legsDef = [
    [L * 0.3, true, 0], [-L * 0.3, true, Math.PI], [L * 0.32, false, 0.6], [-L * 0.28, false, Math.PI + 0.6],
  ];
  const drawLegs = (far) => {
    for (const [lx, isFar, ph] of legsDef) {
      if (isFar !== far || act === 'sleep') continue;
      const amp = run ? 0.7 : act === 'walk' ? 0.4 : 0;
      const a = Math.sin(p + ph) * amp;
      const x0 = lx, y0 = by + H * 0.25;
      const len = -y0;
      const fx = x0 + Math.sin(a) * len, fy = Math.min(0, y0 + Math.cos(a) * len);
      ctx.beginPath();
      ctx.moveTo(x0 - 6 * ch, y0);
      ctx.lineTo(fx - 5, fy - 4);
      ctx.lineTo(fx + 5, fy - 4);
      ctx.lineTo(x0 + 6 * ch, y0);
      ctx.closePath();
      of(ctx, far ? shade(d.fur, -0.22) : d.fur, line, lw * 2);
      ellipse(ctx, fx + 3, fy - 3.5, 8, 4.5);
      of(ctx, far ? shade(d.belly, -0.2) : d.belly, line, lw * 1.6);
    }
  };
  drawLegs(true);
  ctx.save();
  ctx.translate(0, by);
  ctx.rotate(rot);
  // tail
  const wag = act === 'scared' || act === 'flee' ? 0 : Math.sin(t * (act === 'idle' ? 10 : 16)) * 0.6;
  ctx.save();
  ctx.translate(-L * 0.48, -H * 0.2);
  ctx.rotate(-0.9 + wag * 0.5 + (act === 'scared' || act === 'flee' ? 1.6 : 0));
  if (d.tail === 'stub') {
    ellipse(ctx, -4, 0, 8, 5);
    of(ctx, d.fur, line, lw * 2);
  } else if (d.tail === 'pom') {
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-20, 0);
    ctx.lineWidth = 4; ctx.strokeStyle = line; ctx.stroke();
    ctx.beginPath(); ctx.arc(-24, 0, 10, 0, TAU);
    of(ctx, d.fur, line, lw * 2);
  } else if (d.tail === 'curl') {
    ctx.beginPath();
    ctx.arc(-10, -8, 10, Math.PI * 0.5, Math.PI * 2.1);
    ctx.lineWidth = 9; ctx.strokeStyle = line; ctx.stroke();
    ctx.lineWidth = 6; ctx.strokeStyle = d.fur; ctx.stroke();
  } else {
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-16, -6, -30, 4);
    ctx.lineWidth = 7; ctx.strokeStyle = line; ctx.stroke();
    ctx.lineWidth = 4.5; ctx.strokeStyle = d.fur; ctx.stroke();
  }
  ctx.restore();
  // body
  ctx.beginPath();
  if (d.fluffy) {
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * TAU;
      const rr = 1 + (i % 2 ? 0.08 : -0.02);
      ctx.lineTo(Math.cos(a) * L * 0.52 * rr, Math.sin(a) * H * 0.55 * rr);
    }
    ctx.closePath();
  } else {
    ctx.moveTo(L * 0.5, -H * 0.1);
    ctx.bezierCurveTo(L * 0.5, -H * 0.6, -L * 0.4, -H * 0.62, -L * 0.52, -H * 0.15);
    ctx.bezierCurveTo(-L * 0.6, H * 0.4, -L * 0.2, H * 0.55, L * 0.05, H * 0.5);
    ctx.bezierCurveTo(L * 0.4, H * 0.48, L * 0.55, H * 0.3, L * 0.5, -H * 0.1);
    ctx.closePath();
  }
  ctx.lineWidth = lw * 2;
  ctx.strokeStyle = line;
  ctx.stroke();
  const g = ctx.createLinearGradient(0, -H * 0.6, 0, H * 0.6);
  g.addColorStop(0, shade(d.fur, 0.2));
  g.addColorStop(0.5, d.fur);
  g.addColorStop(1, shade(d.fur, -0.25));
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = d.belly;
  ellipse(ctx, L * 0.1, H * 0.48, L * 0.4, H * 0.28);
  ctx.fill();
  if (d.spots) {
    ctx.fillStyle = d.spots;
    for (let i = 0; i < 9; i++) {
      ellipse(ctx, (hash(i * 5 + 1) - 0.5) * L * 0.9, (hash(i * 9 + 2) - 0.6) * H * 0.8, 4 + hash(i) * 4, 3 + hash(i + 4) * 3);
      ctx.fill();
    }
  }
  if (d.mask2) {
    ctx.fillStyle = shade(d.fur, -0.25);
    ellipse(ctx, -L * 0.05, -H * 0.45, L * 0.45, H * 0.3);
    ctx.fill();
  }
  ctx.restore();
  // collar
  ctx.save();
  ctx.translate(L * 0.42, -H * 0.15);
  ctx.rotate(-0.25);
  roundRect(ctx, -4, -H * 0.45, 8, H * 0.9, 3);
  of(ctx, d.collar || '#2f7de1', line, lw);
  ctx.beginPath();
  ctx.arc(2, H * 0.48, 4.5, 0, TAU);
  of(ctx, '#f2c533', '#6b4a06', lw);
  ctx.restore();
  // head
  ctx.save();
  const hx = L * 0.52, hy = -H * 0.45;
  ctx.translate(hx, hy + (act === 'scared' ? 6 : 0) + (run ? Math.sin(p * 2) * 1.5 : 0));
  ctx.rotate(act === 'bark' ? -0.15 + Math.sin(t * 20) * 0.04 : act === 'sleep' ? 0.3 : 0);
  const R = 22 * (d.chonk ? 1.1 : 1);
  // far ear
  drawDogEar(ctx, d, R, false, line, lw, t, act);
  // skull
  ellipse(ctx, 0, 0, R * 1.05, R * 0.95);
  of(ctx, d.fur, line, lw * 2);
  // snout
  const sl = R * (0.55 + d.snout * 0.6);
  ctx.beginPath();
  ctx.moveTo(R * 0.4, -R * 0.2);
  ctx.quadraticCurveTo(R * 0.4 + sl, -R * 0.3, R * 0.4 + sl, R * 0.15);
  ctx.quadraticCurveTo(R * 0.4 + sl, R * 0.55, R * 0.3, R * 0.55);
  ctx.closePath();
  of(ctx, d.mask || d.belly, line, lw * 2);
  if (d.jowls) {
    ctx.beginPath();
    ctx.moveTo(R * 0.4, R * 0.3);
    ctx.quadraticCurveTo(R * 0.9, R * 1.1, R * 1.3, R * 0.4);
    of(ctx, d.belly, line, lw * 1.6);
  }
  // nose
  const nx = R * 0.4 + sl;
  ellipse(ctx, nx - 2, -R * 0.08, R * 0.22, R * 0.16);
  of(ctx, '#1c1418', '#000', lw);
  ctx.fillStyle = alpha('#ffffff', 0.6);
  ellipse(ctx, nx - 4, -R * 0.13, R * 0.07, R * 0.04);
  ctx.fill();
  // mouth
  const open = act === 'bark' ? Math.abs(Math.sin(t * 14)) : act === 'pant' || act === 'run' || act === 'charge' ? 0.5 : act === 'scared' ? 0.25 : 0;
  ctx.strokeStyle = line;
  ctx.lineWidth = lw * 1.4;
  if (open > 0.1) {
    ctx.beginPath();
    ctx.moveTo(R * 0.5, R * 0.3);
    ctx.quadraticCurveTo(nx - R * 0.2, R * 0.3 + open * R * 0.9, nx - R * 0.1, R * 0.28);
    ctx.closePath();
    ctx.fillStyle = '#6a1626';
    ctx.fill();
    ctx.stroke();
    if (act !== 'bark') {
      ctx.fillStyle = '#ff7f95';
      ellipse(ctx, nx - R * 0.45, R * 0.45 + open * R * 0.6, R * 0.18, R * 0.3, 0.2);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = '#fff';
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(R * 0.7 + i * R * 0.3, R * 0.3);
        ctx.lineTo(R * 0.8 + i * R * 0.3, R * 0.42);
        ctx.lineTo(R * 0.9 + i * R * 0.3, R * 0.3);
        ctx.fill();
      }
    }
  } else {
    ctx.beginPath();
    ctx.moveTo(nx - 2, R * 0.08);
    ctx.lineTo(nx - 2, R * 0.25);
    ctx.quadraticCurveTo(nx - R * 0.3, R * 0.45, R * 0.55, R * 0.3);
    ctx.stroke();
  }
  // eye
  const ex = R * 0.35, ey = -R * 0.3;
  if (act === 'sleep') {
    ctx.beginPath();
    ctx.arc(ex, ey, R * 0.18, 0.2, Math.PI - 0.2);
    ctx.stroke();
  } else {
    const big = act === 'scared' || act === 'flee' ? 1.4 : 1;
    ellipse(ctx, ex, ey, R * 0.2 * big, R * 0.24 * big);
    of(ctx, '#fff', line, lw);
    ellipse(ctx, ex + R * 0.05, ey + R * 0.02, R * 0.13, R * 0.16);
    ctx.fillStyle = d.eyes;
    ctx.fill();
    ellipse(ctx, ex + R * 0.06, ey + R * 0.02, R * 0.07, R * 0.09);
    ctx.fillStyle = '#000';
    ctx.fill();
    ctx.fillStyle = '#fff';
    ellipse(ctx, ex + R * 0.01, ey - R * 0.05, R * 0.05, R * 0.05);
    ctx.fill();
    // brows
    ctx.beginPath();
    const ang = act === 'bark' || act === 'charge' ? 0.4 : act === 'scared' || act === 'flee' ? -0.5 : 0;
    ctx.moveTo(ex - R * 0.22, ey - R * 0.35 - ang * 4);
    ctx.lineTo(ex + R * 0.22, ey - R * 0.35 + ang * 4);
    ctx.lineWidth = lw * 2;
    ctx.stroke();
  }
  if (act === 'scared' || act === 'flee') {
    // sweat drop
    ctx.fillStyle = '#9fd8ff';
    ctx.beginPath();
    ctx.moveTo(-R * 0.6, -R * 1.1);
    ctx.quadraticCurveTo(-R * 0.35, -R * 0.75, -R * 0.6, -R * 0.65);
    ctx.quadraticCurveTo(-R * 0.85, -R * 0.75, -R * 0.6, -R * 1.1);
    ctx.fill();
    ctx.strokeStyle = '#2a6ea8';
    ctx.lineWidth = lw;
    ctx.stroke();
  }
  drawDogEar(ctx, d, R, true, line, lw, t, act);
  if (d.bow) {
    ctx.save();
    ctx.translate(-R * 0.2, -R * 0.95);
    ctx.fillStyle = d.bow;
    for (const sx of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(sx * 10, -10, sx * 12, 0);
      ctx.quadraticCurveTo(sx * 10, 8, 0, 0);
      of(ctx, d.bow, line, lw);
    }
    ctx.restore();
  }
  if (pose.hat === 'tophat') {
    ctx.save();
    ctx.translate(-R * 0.1, -R * 0.85);
    ctx.rotate(-0.15);
    roundRect(ctx, -R * 0.75, -4, R * 1.5, 8, 3);
    of(ctx, '#1d1b26', '#000', lw);
    roundRect(ctx, -R * 0.5, -R * 1.0, R * 1.0, R * 1.0, 4);
    of(ctx, '#2a2733', '#000', lw);
    ctx.fillStyle = '#c0283e';
    ctx.fillRect(-R * 0.5, -R * 0.3, R, R * 0.2);
    ctx.restore();
    // monocle
    ctx.strokeStyle = '#d6a21c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ex, ey, R * 0.3, 0, TAU);
    ctx.moveTo(ex + R * 0.1, ey + R * 0.3);
    ctx.quadraticCurveTo(ex + R * 0.2, ey + R, ex - R * 0.2, ey + R * 1.4);
    ctx.stroke();
  }
  ctx.restore();
  ctx.restore();
  drawLegs(false);
  ctx.restore();
}

function drawDogEar(ctx, d, R, near, line, lw, t, act) {
  ctx.save();
  const back = act === 'scared' || act === 'flee' ? 0.8 : 0;
  ctx.translate(near ? -R * 0.1 : -R * 0.45, -R * 0.6);
  const flap = Math.sin(t * 9) * (act === 'run' || act === 'flee' ? 0.25 : 0.05);
  const col = near ? (d.mask && d.ears === 'fold' ? d.mask : shade(d.fur, d.ears === 'flop' ? -0.25 : 0)) : shade(d.fur, -0.3);
  ctx.beginPath();
  if (d.ears === 'up') {
    ctx.rotate(-0.2 - back);
    ctx.moveTo(-10, 4);
    ctx.lineTo(-3, -R * 0.95);
    ctx.lineTo(10, 4);
    ctx.closePath();
    of(ctx, col, line, lw * 2);
    ctx.beginPath();
    ctx.moveTo(-5, 1);
    ctx.lineTo(-2, -R * 0.65);
    ctx.lineTo(5, 1);
    ctx.fillStyle = '#f2a9b4';
    ctx.fill();
  } else if (d.ears === 'pom') {
    ctx.rotate(0.2 + flap);
    ellipse(ctx, -6, 14, 11, 17);
    of(ctx, col, line, lw * 2);
  } else if (d.ears === 'fold') {
    ctx.rotate(-0.3 - back + flap);
    ctx.moveTo(-8, 2);
    ctx.quadraticCurveTo(0, -12, 12, -4);
    ctx.quadraticCurveTo(8, 6, -8, 2);
    of(ctx, col, line, lw * 1.8);
  } else {
    ctx.rotate(0.35 + back + flap);
    ctx.moveTo(-6, -2);
    ctx.quadraticCurveTo(-16, 18, -6, 30);
    ctx.quadraticCurveTo(6, 30, 8, 0);
    ctx.closePath();
    of(ctx, col, line, lw * 2);
  }
  ctx.restore();
}

// --- mechanical mice -------------------------------------------------------------

/** A wind-up mouse; kind: 'grey' | 'white' | 'gold' | 'mega' (boss minions). */
export function drawMouse(ctx, kind = 'grey', t = 0, moving = true, scared = false) {
  const col = kind === 'gold' ? '#f2c533' : kind === 'white' ? '#eef0f6' : kind === 'mega' ? '#9aa4b8' : '#9ea3ad';
  const line = kind === 'gold' ? '#6b4a06' : '#2c2f3a';
  const lw = 1.3;
  const bob = moving ? Math.abs(Math.sin(t * 30)) * 1.2 : 0;
  ctx.save();
  ctx.translate(0, -bob);
  // wheels
  for (const wx of [-8, 8]) {
    ctx.beginPath();
    ctx.arc(wx, -4, 4, 0, TAU);
    of(ctx, '#3b3f4b', '#111', lw);
    ctx.strokeStyle = '#aab';
    ctx.lineWidth = 1;
    ctx.beginPath();
    const a = t * 20;
    ctx.moveTo(wx + Math.cos(a) * 3, -4 + Math.sin(a) * 3);
    ctx.lineTo(wx - Math.cos(a) * 3, -4 - Math.sin(a) * 3);
    ctx.stroke();
  }
  // tail: a coiled spring wire
  ctx.strokeStyle = line;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-18, -8);
  for (let i = 0; i <= 20; i++) {
    const u = i / 20;
    ctx.lineTo(-18 - u * 22, -8 + Math.sin(u * 14 + t * 8) * 3 - u * 4);
  }
  ctx.stroke();
  // body: a metal teardrop
  ctx.beginPath();
  ctx.moveTo(20, -7);
  ctx.bezierCurveTo(16, -22, -10, -24, -19, -12);
  ctx.bezierCurveTo(-22, -6, -18, -3, -12, -3);
  ctx.lineTo(14, -3);
  ctx.quadraticCurveTo(22, -3, 20, -7);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, -24, 0, -3);
  g.addColorStop(0, shade(col, 0.55));
  g.addColorStop(0.35, col);
  g.addColorStop(0.7, shade(col, -0.35));
  g.addColorStop(1, shade(col, -0.1));
  of(ctx, g, line, lw * 1.6);
  // rivets and seam
  ctx.strokeStyle = alpha(line, 0.6);
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(-14, -12);
  ctx.quadraticCurveTo(2, -18, 16, -8);
  ctx.stroke();
  ctx.fillStyle = shade(col, 0.6);
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.arc(-10 + i * 7, -13.5 - Math.sin(i) * 1.5, 0.9, 0, TAU);
    ctx.fill();
  }
  // ear
  ctx.beginPath();
  ctx.arc(8, -19, 5.5, 0, TAU);
  of(ctx, '#f3a5b5', line, lw);
  ctx.beginPath();
  ctx.arc(8, -19, 3, 0, TAU);
  ctx.fillStyle = '#e57a90';
  ctx.fill();
  // eye
  ctx.beginPath();
  ctx.arc(14, -12, scared ? 2.6 : 2, 0, TAU);
  ctx.fillStyle = kind === 'mega' ? '#ff3344' : '#151515';
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(14.5, -12.8, 0.7, 0, TAU);
  ctx.fill();
  // nose and whiskers
  ctx.beginPath();
  ctx.arc(20.5, -7, 2, 0, TAU);
  of(ctx, '#e8577a', line, 0.8);
  ctx.strokeStyle = alpha('#222', 0.7);
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.moveTo(19, -7); ctx.lineTo(27, -10);
  ctx.moveTo(19, -6); ctx.lineTo(27, -5);
  ctx.stroke();
  // the wind-up key turns while it runs
  ctx.save();
  ctx.translate(-4, -21);
  ctx.strokeStyle = '#6b4a06';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(0, -5);
  ctx.stroke();
  ctx.translate(0, -8);
  ctx.scale(Math.cos(t * (moving ? 9 : 1)), 1);
  ctx.beginPath();
  ctx.ellipse(-4, 0, 4, 3, 0, 0, TAU);
  ctx.ellipse(4, 0, 4, 3, 0, 0, TAU);
  ctx.fillStyle = '#e2b23a';
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
  if (kind === 'gold') {
    ctx.fillStyle = alpha('#fffbe0', 0.8 * (0.5 + 0.5 * Math.sin(t * 6)));
    star(ctx, 4, -26, 4, 1.5, 4);
    ctx.fill();
  }
  ctx.restore();
}

// --- laser dot -------------------------------------------------------------------

/** The laser dot, drawn at the origin. col: '#ff2a3a' by default. */
export function drawLaserDot(ctx, t, col = '#ff2a3a', size = 1, trail = null) {
  ctx.save();
  if (trail && trail.length > 1) {
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < trail.length; i++) {
      const [x, y] = trail[i];
      const u = i / trail.length;
      ctx.fillStyle = alpha(col, 0.12 * u);
      ctx.beginPath();
      ctx.arc(x, y, (2 + u * 6) * size, 0, TAU);
      ctx.fill();
    }
  }
  ctx.globalCompositeOperation = 'lighter';
  const pulse = 1 + Math.sin(t * 25) * 0.12;
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 26 * size * pulse);
  g.addColorStop(0, alpha('#ffffff', 0.95));
  g.addColorStop(0.12, alpha(col, 0.95));
  g.addColorStop(0.35, alpha(col, 0.35));
  g.addColorStop(1, alpha(col, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, 26 * size * pulse, 0, TAU);
  ctx.fill();
  // speckle
  ctx.fillStyle = alpha('#ffffff', 0.7);
  for (let i = 0; i < 4; i++) {
    const a = t * 7 + i * 1.7;
    ctx.fillRect(Math.cos(a) * 5 * size, Math.sin(a * 1.3) * 3 * size, 1.4, 1.4);
  }
  ctx.restore();
}

// --- toys on a string -----------------------------------------------------------

/** A toy hanging at the end of a string (origin = toy centre). kind: bird|fish|mouse|butterfly. */
export function drawToy(ctx, kind, t, swing = 0) {
  ctx.save();
  ctx.rotate(swing * 0.5);
  const lw = 1.4;
  if (kind === 'fish') {
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.quadraticCurveTo(6, -14, -10, -2);
    ctx.lineTo(-20, -10);
    ctx.lineTo(-18, 0);
    ctx.lineTo(-20, 10);
    ctx.lineTo(-10, 2);
    ctx.quadraticCurveTo(6, 14, 18, 0);
    of(ctx, '#4fb0ff', '#173a66', lw);
    ctx.fillStyle = '#ffd54a';
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(2 - i * 6, 0, 2, 0, TAU); ctx.fill(); }
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(11, -3, 2.6, 0, TAU); ctx.fill();
    ctx.fillStyle = '#000';
    ctx.beginPath(); ctx.arc(11.6, -3, 1.3, 0, TAU); ctx.fill();
  } else if (kind === 'mouse') {
    ellipse(ctx, 0, 0, 14, 9);
    of(ctx, '#c9a77a', '#4a3216', lw);
    ctx.beginPath(); ctx.arc(6, -8, 5, 0, TAU);
    of(ctx, '#e3b6a0', '#4a3216', lw);
    ctx.fillStyle = '#000';
    ctx.beginPath(); ctx.arc(10, -2, 1.5, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-14, 0); ctx.quadraticCurveTo(-24, 8, -30, -2);
    ctx.strokeStyle = '#4a3216'; ctx.stroke();
    // bell
    ctx.beginPath(); ctx.arc(0, 11, 3.5, 0, TAU);
    of(ctx, '#f2c533', '#6b4a06', 1);
  } else if (kind === 'butterfly') {
    const f = Math.abs(Math.sin(t * 14));
    for (const sy of [-1, 1]) {
      ctx.save();
      ctx.scale(1, sy * (0.3 + f * 0.7));
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(-18, -22, 14, -26, 2, 0);
      of(ctx, '#ff7bc0', '#5a1a40', lw);
      ctx.fillStyle = '#ffe36b';
      ctx.beginPath(); ctx.arc(-2, -12, 3.5, 0, TAU); ctx.fill();
      ctx.restore();
    }
    ellipse(ctx, 0, 0, 3, 9);
    of(ctx, '#3a2440', '#1a0e1e', 1);
  } else {
    // feather bird: a ball of feathers with a beak
    const fe = ['#ff4f6e', '#ffb43a', '#4fd1c5', '#7a6bff', '#ff4f6e'];
    for (let i = 0; i < 5; i++) {
      ctx.save();
      ctx.rotate(-1.2 + i * 0.6 + Math.sin(t * 8 + i) * 0.1);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(-6, -22, 0, -34);
      ctx.quadraticCurveTo(6, -22, 0, 0);
      of(ctx, fe[i], shade(fe[i], -0.55), 1);
      ctx.strokeStyle = alpha('#fff', 0.6);
      ctx.beginPath(); ctx.moveTo(0, -4); ctx.lineTo(0, -30); ctx.stroke();
      ctx.restore();
    }
    ctx.beginPath(); ctx.arc(0, 0, 10, 0, TAU);
    of(ctx, '#ffd54a', '#7a5408', lw);
    ctx.beginPath(); ctx.moveTo(8, -2); ctx.lineTo(16, 1); ctx.lineTo(8, 4);
    of(ctx, '#ff8a2a', '#7a3408', 1);
    ctx.fillStyle = '#000';
    ctx.beginPath(); ctx.arc(4, -3, 1.8, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

/** A wand with a string; (0,0) = hand, (dx, dy) = toy position relative to hand. */
export function drawWandString(ctx, tipX, tipY, dx, dy) {
  ctx.strokeStyle = '#7a4a1e';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(tipX, tipY);
  ctx.stroke();
  ctx.strokeStyle = alpha('#ffffff', 0.85);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(tipX, tipY);
  ctx.quadraticCurveTo((tipX + dx) / 2, (tipY + dy) / 2 + 12, dx, dy);
  ctx.stroke();
}

// --- small things -----------------------------------------------------------------

export function drawYarn(ctx, t, col = '#e8577a') {
  ctx.save();
  ctx.translate(0, -11);
  ctx.rotate(t * 3);
  ctx.beginPath();
  ctx.arc(0, 0, 11, 0, TAU);
  of(ctx, col, shade(col, -0.55), 1.4);
  ctx.strokeStyle = shade(col, 0.35);
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.ellipse(0, 0, 10, 4 + i * 2, i * 0.8, 0, TAU);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawTreat(ctx, t) {
  ctx.save();
  ctx.translate(0, -8 - Math.sin(t * 4) * 3);
  ctx.rotate(Math.sin(t * 3) * 0.2);
  ctx.beginPath();
  ctx.moveTo(12, 0);
  ctx.quadraticCurveTo(2, -9, -8, -1);
  ctx.lineTo(-14, -7);
  ctx.lineTo(-12, 0);
  ctx.lineTo(-14, 7);
  ctx.lineTo(-8, 1);
  ctx.quadraticCurveTo(2, 9, 12, 0);
  const g = ctx.createLinearGradient(0, -8, 0, 8);
  g.addColorStop(0, '#ffcf7a');
  g.addColorStop(1, '#d9862a');
  of(ctx, g, '#6b3a0a', 1.3);
  ctx.fillStyle = '#3a1a06';
  ctx.beginPath(); ctx.arc(6, -1.5, 1.3, 0, TAU); ctx.fill();
  ctx.fillStyle = alpha('#fff', 0.7 + 0.3 * Math.sin(t * 6));
  star(ctx, -2, -12, 3.5, 1.2, 4);
  ctx.fill();
  ctx.restore();
}

export function drawCucumber(ctx) {
  ctx.save();
  ctx.translate(0, -7);
  ctx.rotate(-0.08);
  ctx.beginPath();
  ctx.ellipse(0, 0, 26, 7.5, 0, 0, TAU);
  const g = ctx.createLinearGradient(0, -8, 0, 8);
  g.addColorStop(0, '#6fcf4a');
  g.addColorStop(0.5, '#2f8a2a');
  g.addColorStop(1, '#1a5a1a');
  of(ctx, g, '#0e3a10', 1.5);
  ctx.fillStyle = alpha('#d8ffb0', 0.7);
  for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.arc(-18 + i * 6, -2 + (i % 2) * 3, 0.9, 0, TAU); ctx.fill(); }
  ctx.restore();
}

export function drawPuddle(ctx, rx, ry, t) {
  ctx.save();
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, alpha('#bfe6ff', 0.75));
  g.addColorStop(1, alpha('#5aa0d8', 0.55));
  ctx.fillStyle = g;
  ctx.beginPath();
  for (let i = 0; i <= 16; i++) {
    const a = (i / 16) * TAU;
    const rr = 1 + Math.sin(a * 3) * 0.08;
    ctx.lineTo(Math.cos(a) * rx * rr, Math.sin(a) * ry * rr);
  }
  ctx.fill();
  ctx.strokeStyle = alpha('#ffffff', 0.5);
  ctx.lineWidth = 1.5;
  const u = (((t * 0.6) % 1) + 1) % 1;
  ctx.beginPath();
  ctx.ellipse(rx * 0.2, 0, Math.abs(rx * 0.5 * u), Math.abs(ry * 0.5 * u), 0, 0, TAU);
  ctx.globalAlpha = 1 - u;
  ctx.stroke();
  ctx.restore();
}

/** A robot vacuum (the small hazard version; the boss is drawn in bosses.js). */
export function drawVacuum(ctx, t, angry = false, size = 1) {
  ctx.save();
  ctx.scale(size, size);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ellipse(ctx, 0, 0, 44, 10);
  ctx.fill();
  // side brushes spin
  for (const sx of [-1, 1]) {
    ctx.save();
    ctx.translate(sx * 30, -3);
    ctx.scale(1, 0.3);
    ctx.rotate(t * 18 * sx);
    ctx.strokeStyle = '#555';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) { ctx.rotate(TAU / 3); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(14, 0); ctx.stroke(); }
    ctx.restore();
  }
  ctx.beginPath();
  ctx.ellipse(0, -10, 42, 14, 0, 0, Math.PI);
  ctx.lineTo(-42, -16);
  ctx.ellipse(0, -16, 42, 14, 0, Math.PI, 0);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, -30, 0, 0);
  g.addColorStop(0, '#5b6478');
  g.addColorStop(1, '#1e2230');
  of(ctx, g, '#0b0d14', 1.6);
  ctx.beginPath();
  ctx.ellipse(0, -16, 42, 14, 0, 0, TAU);
  const g2 = ctx.createRadialGradient(-12, -22, 2, 0, -16, 44);
  g2.addColorStop(0, '#9aa6c0');
  g2.addColorStop(1, '#2d3446');
  of(ctx, g2, '#0b0d14', 1.6);
  ctx.beginPath();
  ctx.ellipse(0, -17, 14, 5, 0, 0, TAU);
  ctx.fillStyle = angry ? '#ff3355' : '#53e0ff';
  ctx.shadowColor = ctx.fillStyle;
  ctx.shadowBlur = 8;
  ctx.fill();
  ctx.shadowBlur = 0;
  if (angry) {
    ctx.strokeStyle = '#1a0008';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-8, -20); ctx.lineTo(-3, -17);
    ctx.moveTo(8, -20); ctx.lineTo(3, -17);
    ctx.stroke();
  }
  ctx.restore();
}

/** A cartoon car seen from the side, ~200 long, facing +x. */
export function drawCar(ctx, col, t, kind = 0) {
  ctx.save();
  const line = ink(col);
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ellipse(ctx, 0, 0, 100, 12);
  ctx.fill();
  ctx.beginPath();
  if (kind === 1) {
    // a van
    roundRect(ctx, -95, -92, 190, 80, 16);
  } else {
    ctx.moveTo(-95, -18);
    ctx.lineTo(-92, -46);
    ctx.quadraticCurveTo(-60, -52, -45, -54);
    ctx.lineTo(-25, -84);
    ctx.quadraticCurveTo(20, -90, 45, -54);
    ctx.quadraticCurveTo(90, -50, 96, -36);
    ctx.lineTo(96, -18);
    ctx.closePath();
  }
  const g = ctx.createLinearGradient(0, -90, 0, -10);
  g.addColorStop(0, shade(col, 0.35));
  g.addColorStop(0.6, col);
  g.addColorStop(1, shade(col, -0.35));
  of(ctx, g, line, 2.5);
  // windows
  ctx.fillStyle = '#bfe3ff';
  ctx.beginPath();
  if (kind === 1) { roundRect(ctx, 30, -82, 55, 30, 6); }
  else { ctx.moveTo(-20, -78); ctx.quadraticCurveTo(15, -84, 36, -56); ctx.lineTo(-38, -56); ctx.closePath(); }
  ctx.fill();
  ctx.strokeStyle = line;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = alpha('#ffffff', 0.6);
  ctx.beginPath(); ctx.moveTo(-10, -74); ctx.lineTo(0, -74); ctx.lineTo(-14, -60); ctx.lineTo(-24, -60); ctx.fill();
  // lights
  ctx.fillStyle = '#fff6b0';
  ellipse(ctx, 92, -34, 5, 6); ctx.fill();
  ctx.fillStyle = '#ff4444';
  ellipse(ctx, -93, -36, 3, 6); ctx.fill();
  // wheels
  for (const wx of [-58, 58]) {
    ctx.save();
    ctx.translate(wx, -18);
    ctx.beginPath(); ctx.arc(0, 0, 17, 0, TAU);
    of(ctx, '#1d1d22', '#000', 2);
    ctx.beginPath(); ctx.arc(0, 0, 8, 0, TAU);
    ctx.fillStyle = '#c8ccd6'; ctx.fill();
    ctx.rotate(t * 12);
    ctx.strokeStyle = '#666';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(8, 0); ctx.moveTo(0, -8); ctx.lineTo(0, 8); ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

// --- breakables (mischief) --------------------------------------------------------

export const ITEM_KINDS = ['cup', 'vase', 'plant', 'books', 'glass', 'lamp', 'teapot', 'jar', 'paper'];

/** A breakable item standing on y = 0; broken = 0..1 shatter progress. */
export function drawItem(ctx, kind, t, broken = 0, seed = 1) {
  ctx.save();
  const lw = 1.4;
  if (broken > 0) {
    // shards fly apart
    const n = 7;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI + hash(seed + i) * 0.4;
      const d = broken * (20 + hash(seed * 3 + i) * 30);
      ctx.save();
      ctx.translate(-Math.cos(a) * d, -Math.sin(a) * d * 0.6 + broken * broken * 30 - 6);
      ctx.rotate(broken * 8 + i);
      ctx.globalAlpha = 1 - broken * 0.7;
      ctx.beginPath();
      ctx.moveTo(-4, -3); ctx.lineTo(5, -2); ctx.lineTo(1, 4);
      ctx.closePath();
      of(ctx, itemColor(kind, seed), '#2a1630', 1);
      ctx.restore();
    }
    ctx.restore();
    return;
  }
  const col = itemColor(kind, seed);
  const line = ink(col);
  switch (kind) {
    case 'cup': {
      ctx.beginPath();
      ctx.moveTo(-10, -22); ctx.lineTo(10, -22); ctx.lineTo(8, -2); ctx.quadraticCurveTo(0, 2, -8, -2); ctx.closePath();
      of(ctx, col, line, lw);
      ctx.beginPath(); ctx.arc(12, -13, 5, -1.4, 1.4);
      ctx.lineWidth = 3; ctx.strokeStyle = line; ctx.stroke();
      ctx.fillStyle = '#5a3216';
      ellipse(ctx, 0, -21.5, 9, 2.2); ctx.fill();
      // steam
      ctx.strokeStyle = alpha('#ffffff', 0.6);
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 2; i++) {
        ctx.beginPath();
        const ph = t * 2 + i * 2;
        ctx.moveTo(-3 + i * 6, -26);
        ctx.bezierCurveTo(-7 + i * 6 + Math.sin(ph) * 3, -32, 1 + i * 6, -36, -3 + i * 6 + Math.sin(ph + 1) * 3, -42);
        ctx.stroke();
      }
      break;
    }
    case 'glass': {
      ctx.beginPath();
      ctx.moveTo(-8, -30); ctx.lineTo(8, -30); ctx.lineTo(6, 0); ctx.lineTo(-6, 0); ctx.closePath();
      of(ctx, alpha('#d8f0ff', 0.55), '#4a6a88', lw);
      ctx.fillStyle = alpha(col, 0.7);
      ctx.fillRect(-6.5, -18, 13, 17);
      ctx.strokeStyle = alpha('#fff', 0.8);
      ctx.beginPath(); ctx.moveTo(-4, -27); ctx.lineTo(-3, -4); ctx.stroke();
      break;
    }
    case 'vase': {
      ctx.beginPath();
      ctx.moveTo(-6, -40); ctx.lineTo(6, -40);
      ctx.quadraticCurveTo(4, -32, 12, -20); ctx.quadraticCurveTo(16, -4, 6, 0);
      ctx.lineTo(-6, 0); ctx.quadraticCurveTo(-16, -4, -12, -20); ctx.quadraticCurveTo(-4, -32, -6, -40);
      const g = ctx.createLinearGradient(-14, 0, 14, 0);
      g.addColorStop(0, shade(col, -0.3)); g.addColorStop(0.35, shade(col, 0.4)); g.addColorStop(1, shade(col, -0.35));
      of(ctx, g, line, lw);
      ctx.strokeStyle = alpha('#fff', 0.7);
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-10, -16); ctx.quadraticCurveTo(0, -10, 10, -16); ctx.stroke();
      // a flower
      ctx.strokeStyle = '#2f8a2a';
      ctx.beginPath(); ctx.moveTo(0, -40); ctx.lineTo(-4, -56); ctx.stroke();
      ctx.fillStyle = '#ff6fa8';
      for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + t * 0.2; ctx.beginPath(); ctx.arc(-4 + Math.cos(a) * 4, -58 + Math.sin(a) * 4, 3, 0, TAU); ctx.fill(); }
      ctx.fillStyle = '#ffe14d'; ctx.beginPath(); ctx.arc(-4, -58, 2.4, 0, TAU); ctx.fill();
      break;
    }
    case 'plant': {
      ctx.beginPath();
      ctx.moveTo(-13, -20); ctx.lineTo(13, -20); ctx.lineTo(9, 0); ctx.lineTo(-9, 0); ctx.closePath();
      of(ctx, '#c4602e', '#5a240a', lw);
      ctx.fillStyle = '#a84d22'; ctx.fillRect(-14, -22, 28, 5);
      for (let i = 0; i < 6; i++) {
        ctx.save();
        ctx.translate(0, -21);
        ctx.rotate(-1.2 + i * 0.48 + Math.sin(t * 1.5 + i) * 0.05);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(-7, -16, 0, -30);
        ctx.quadraticCurveTo(7, -16, 0, 0);
        of(ctx, i % 2 ? '#3fae4a' : '#2f8a3a', '#14401a', 1);
        ctx.restore();
      }
      break;
    }
    case 'books': {
      const cs = [col, '#3a7bd5', '#e8c33a'];
      for (let i = 0; i < 3; i++) {
        roundRect(ctx, -16 + i * 2, -10 - i * 10, 30 - i * 4, 10, 2);
        of(ctx, cs[i], ink(cs[i]), lw);
        ctx.fillStyle = '#fffbe9';
        ctx.fillRect(10 - i * 2, -8 - i * 10, 3, 6);
      }
      break;
    }
    case 'lamp': {
      ctx.beginPath(); ctx.ellipse(0, -2, 12, 3, 0, 0, TAU); of(ctx, '#b48a3a', '#4a3008', lw);
      ctx.strokeStyle = '#4a3008'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(0, -2); ctx.lineTo(0, -30); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-14, -28); ctx.lineTo(14, -28); ctx.lineTo(9, -46); ctx.lineTo(-9, -46); ctx.closePath();
      of(ctx, col, line, lw);
      ctx.fillStyle = alpha('#fff6b0', 0.25 + 0.05 * Math.sin(t * 3));
      ctx.beginPath(); ctx.moveTo(-14, -28); ctx.lineTo(14, -28); ctx.lineTo(26, 0); ctx.lineTo(-26, 0); ctx.fill();
      break;
    }
    case 'teapot': {
      ctx.beginPath(); ctx.ellipse(0, -13, 15, 12, 0, 0, TAU);
      of(ctx, col, line, lw);
      ctx.beginPath(); ctx.moveTo(13, -14); ctx.quadraticCurveTo(24, -16, 26, -26); ctx.lineTo(22, -26); ctx.quadraticCurveTo(20, -18, 12, -10);
      of(ctx, col, line, lw);
      ctx.beginPath(); ctx.arc(-15, -14, 6, Math.PI * 0.5, Math.PI * 1.5);
      ctx.lineWidth = 3; ctx.strokeStyle = line; ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -26, 4, 0, TAU); of(ctx, shade(col, 0.3), line, lw);
      ctx.fillStyle = '#fff';
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(-6 + i * 6, -12, 2, 0, TAU); ctx.fill(); }
      break;
    }
    case 'jar': {
      roundRect(ctx, -11, -28, 22, 28, 5);
      of(ctx, alpha('#e9f6ff', 0.6), '#4a6a88', lw);
      ctx.fillStyle = col;
      for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(-5 + (i % 3) * 5, -6 - Math.floor(i / 3) * 6, 3, 0, TAU); ctx.fill(); }
      roundRect(ctx, -12, -33, 24, 6, 2);
      of(ctx, '#d64545', '#5a1010', lw);
      break;
    }
    default: {
      // a toilet paper roll: the ultimate mischief target
      ctx.beginPath(); ctx.ellipse(0, -14, 12, 14, 0, 0, TAU);
      of(ctx, '#ffffff', '#7a7a8a', lw);
      ctx.beginPath(); ctx.ellipse(-2, -14, 4, 5, 0, 0, TAU);
      of(ctx, '#c9a77a', '#6a4a20', 1);
      ctx.beginPath(); ctx.moveTo(10, -6); ctx.quadraticCurveTo(22, 0, 30, -2 + Math.sin(t * 2) * 2);
      ctx.lineTo(30, 0); ctx.lineTo(10, 0); ctx.closePath();
      of(ctx, '#ffffff', '#7a7a8a', 1);
    }
  }
  ctx.restore();
}

function itemColor(kind, seed) {
  const pal = ['#e8577a', '#4fb0ff', '#ffd54a', '#7ad36a', '#b07aff', '#ff8a3d', '#4fd1c5'];
  if (kind === 'paper') return '#ffffff';
  if (kind === 'cup') return ['#ffffff', '#ffe9d0', '#d6ecff', '#ffd6e5'][seed % 4];
  return pal[seed % pal.length];
}

/** A spray of water drops (from a spray bottle), length along +x. */
export function drawSpray(ctx, len, t) {
  ctx.save();
  for (let i = 0; i < 18; i++) {
    const u = ((i / 18) + t * 3) % 1;
    const x = u * len;
    const y = Math.sin(i * 7.3) * u * 16;
    ctx.fillStyle = alpha('#9fdcff', 0.85 * (1 - u * 0.6));
    ctx.beginPath();
    ctx.arc(x, y, 2 + u * 2.5, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

export { clamp, mix };
