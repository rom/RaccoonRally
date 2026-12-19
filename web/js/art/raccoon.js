// The raccoon renderer. Every raccoon in the game (the player, the gang, the
// rivals and the bosses) is drawn here from vector parts every frame, so it can
// be posed freely: a small skeleton (hips, knees, shoulders, elbows, head and a
// thirteen-segment physics-ish tail) is posed by the animation functions below
// and then skinned with layered fur shapes, gradients, tufts and outlines.
//
// drawRaccoon(ctx, {x, y, s, facing, anim, t, look, persona, ...})
//   x, y   feet position (ground contact) in the current transform
//   s      scale (1 = about 118 units tall)
//   anim   idle walk run sneak jump fall climb attack special hurt stuck
//          scared eat cheer drive ko dizzy wave taunt sit dance hang push
//   t      animation clock in seconds, actT = seconds since the action began

import { TAU, clamp, lerp, rng, shade, mix, rgba, capsule, furEllipse } from '../util.js';

const OUT = '#211d24';

// ----------------------------------------------------------------------------
// poses

function legCycle(ph, ampH, ampK) {
  return [0, 1].map((i) => {
    const phi = ph + i * Math.PI;
    return { hip: ampH * Math.sin(phi), knee: ampK * Math.max(0, Math.cos(phi)) + 0.12 };
  });
}

export function pose(anim, t, o = {}) {
  const P = {
    lean: 0, bob: 0, crouch: 0, rot: 0, jx: 0,
    legs: [{ hip: 0.05, knee: 0.12 }, { hip: -0.05, knee: 0.12 }],
    arms: [{ sh: 0.25, el: 0.55 }, { sh: 0.15, el: 0.5 }],
    head: { tilt: 0, dx: 0, dy: 0 },
    tail: { base: 0.55, amp: 0.08, speed: 1.6, curl: 0.13, puff: 1 },
    expr: 'neutral', mouth: 0, ears: 0, fist: false, stars: false, spin: 0,
  };
  const at = o.actT ?? t;
  const sp = o.speed ?? 1;
  switch (anim) {
    case 'idle': {
      P.bob = Math.sin(t * 2.1) * 0.9;
      P.arms = [{ sh: 0.35 + Math.sin(t * 2.1) * 0.04, el: 0.9 }, { sh: 0.25, el: 0.85 }];
      P.head.tilt = Math.sin(t * 0.7) * 0.06 + (Math.sin(t * 0.31) > 0.85 ? 0.12 : 0);
      P.expr = o.expr || 'neutral';
      break;
    }
    case 'walk': {
      const ph = t * TAU * 1.7 * sp;
      P.legs = legCycle(ph, 0.55, 0.8);
      P.arms = [{ sh: -0.45 * Math.sin(ph) + 0.15, el: 0.55 }, { sh: 0.45 * Math.sin(ph) + 0.15, el: 0.55 }];
      P.bob = -Math.abs(Math.cos(ph)) * 2.2 + 1;
      P.lean = 0.08;
      P.tail = { base: 0.45, amp: 0.14, speed: 3.4 * sp, curl: 0.12, puff: 1 };
      P.head.tilt = Math.sin(ph * 2) * 0.03;
      P.expr = o.expr || 'neutral';
      break;
    }
    case 'run': {
      const ph = t * TAU * 2.7 * sp;
      P.legs = legCycle(ph, 0.95, 1.5);
      P.arms = [{ sh: -0.95 * Math.sin(ph) + 0.25, el: 1.35 }, { sh: 0.95 * Math.sin(ph) + 0.25, el: 1.35 }];
      P.bob = -Math.abs(Math.cos(ph)) * 5 + 2;
      P.lean = 0.32;
      P.tail = { base: 0.15, amp: 0.1, speed: 7, curl: 0.06, puff: 1.05 };
      P.head.dy = 2;
      P.expr = o.expr || 'determined';
      break;
    }
    case 'sneak': {
      const ph = t * TAU * 1.0 * sp;
      P.crouch = 0.45;
      P.legs = legCycle(ph, 0.5, 1.4).map((l) => ({ hip: l.hip + 0.35, knee: l.knee + 0.6 }));
      const w = Math.sin(t * 9) * 0.08;
      P.arms = [{ sh: 1.45 + w, el: 1.35 }, { sh: 1.25 - w, el: 1.45 }];
      P.lean = 0.2;
      P.bob = -Math.abs(Math.sin(ph)) * 2.5;
      P.head = { tilt: -0.08, dx: 3, dy: 3 };
      P.tail = { base: 0.7, amp: 0.05, speed: 1, curl: 0.2, puff: 1 };
      P.expr = 'sneaky';
      break;
    }
    case 'jump': {
      P.legs = [{ hip: 0.95, knee: 1.5 }, { hip: 0.35, knee: 1.1 }];
      P.arms = [{ sh: 2.6, el: 0.35 }, { sh: 2.3, el: 0.5 }];
      P.tail = { base: 0.9, amp: 0.05, speed: 2, curl: 0.05, puff: 1 };
      P.expr = o.expr || 'happy';
      P.mouth = 0.5;
      break;
    }
    case 'fall': {
      const f = Math.sin(t * 22) * 0.25;
      P.legs = [{ hip: 0.35 + f, knee: 0.4 }, { hip: -0.25 - f, knee: 0.5 }];
      P.arms = [{ sh: 2.75 + f, el: 0.2 }, { sh: 2.45 - f, el: 0.3 }];
      P.tail = { base: 1.3, amp: 0.25, speed: 9, curl: -0.05, puff: 1.15 };
      P.expr = o.expr || 'scared';
      P.mouth = 0.7;
      P.ears = -0.3;
      break;
    }
    case 'climb': {
      const ph = t * TAU * 1.6 * sp;
      const m = o.moving === false ? 0 : 1;
      P.lean = -0.05;
      P.arms = [{ sh: 2.65 + 0.35 * Math.sin(ph) * m, el: 0.55 }, { sh: 2.65 - 0.35 * Math.sin(ph) * m, el: 0.55 }];
      P.legs = [{ hip: 1.25 + 0.35 * Math.sin(ph + Math.PI) * m, knee: 1.8 }, { hip: 1.25 - 0.35 * Math.sin(ph + Math.PI) * m, knee: 1.8 }];
      P.crouch = 0.15;
      P.tail = { base: -0.2, amp: 0.15, speed: 2.5, curl: 0.15, puff: 1 };
      P.head = { tilt: -0.25, dx: 2, dy: 0 };
      P.expr = o.expr || 'determined';
      break;
    }
    case 'attack': {
      const u = clamp(at / 0.32, 0, 1);
      const strike = u < 0.35 ? -u / 0.35 : (u < 0.7 ? (u - 0.35) / 0.35 : 1 - (u - 0.7) / 0.3);
      P.arms = [{ sh: lerp(0.3, 1.65, strike) + (strike < 0 ? strike * 0.9 : 0), el: lerp(1.6, 0.05, Math.max(0, strike)) }, { sh: 0.9, el: 1.6 }];
      P.fist = true;
      P.lean = 0.18 + Math.max(0, strike) * 0.18;
      P.legs = [{ hip: 0.45, knee: 0.35 }, { hip: -0.35, knee: 0.15 }];
      P.expr = 'angry';
      P.mouth = 0.6;
      P.tail = { base: 0.4, amp: 0.2, speed: 8, curl: 0.1, puff: 1.1 };
      break;
    }
    case 'special': {
      const u = clamp(at / 0.6, 0, 1);
      P.spin = u * TAU * 2;
      P.arms = [{ sh: 1.6, el: 0.1 }, { sh: -1.6, el: 0.1 }];
      P.legs = [{ hip: 0.3, knee: 0.4 }, { hip: -0.3, knee: 0.4 }];
      P.tail = { base: 0.1, amp: 0.05, speed: 2, curl: 0.0, puff: 1.25 };
      P.expr = 'angry';
      P.mouth = 0.8;
      break;
    }
    case 'hurt': {
      P.lean = -0.35;
      P.arms = [{ sh: 2.2, el: 0.3 }, { sh: 1.9, el: 0.5 }];
      P.legs = [{ hip: 0.5, knee: 0.6 }, { hip: -0.1, knee: 0.3 }];
      P.expr = 'hurt';
      P.mouth = 0.9;
      P.ears = -0.4;
      P.tail = { base: 1.0, amp: 0.1, speed: 12, curl: -0.08, puff: 1.35 };
      break;
    }
    case 'stuck': {
      const k = Math.sin(t * 19);
      P.lean = 1.15;
      P.legs = [{ hip: -0.2 + k * 0.75, knee: 0.9 + k * 0.4 }, { hip: -0.2 - k * 0.75, knee: 0.9 - k * 0.4 }];
      P.arms = [{ sh: 1.9 + k * 0.4, el: 0.3 }, { sh: 1.6 - k * 0.4, el: 0.3 }];
      P.tail = { base: 1.05, amp: 0.5, speed: 16, curl: -0.04, puff: 1.3 };
      P.expr = 'determined';
      P.jx = k * 0.8;
      break;
    }
    case 'scared': {
      P.crouch = 0.5;
      P.jx = Math.sin(t * 48) * 0.9;
      P.arms = [{ sh: 1.4, el: 2.1 }, { sh: 1.2, el: 2.2 }];
      P.legs = [{ hip: 0.6, knee: 1.6 }, { hip: 0.35, knee: 1.5 }];
      P.tail = { base: 1.6, amp: 0.04, speed: 30, curl: 0.32, puff: 1.5 };
      P.head = { tilt: 0.18, dx: -1, dy: 4 };
      P.expr = 'scared';
      P.ears = -0.5;
      P.mouth = 0.35;
      break;
    }
    case 'eat': {
      const m = Math.sin(t * 15);
      P.arms = [{ sh: 2.0 + m * 0.06, el: 1.85 }, { sh: 1.85 - m * 0.06, el: 1.95 }];
      P.bob = Math.abs(m) * -1.2;
      P.mouth = 0.5 + 0.5 * m;
      P.expr = 'munch';
      P.head.tilt = 0.08 + m * 0.03;
      P.tail = { base: 0.55, amp: 0.18, speed: 5, curl: 0.13, puff: 1 };
      break;
    }
    case 'cheer': {
      const w = Math.sin(t * 11);
      P.arms = [{ sh: 2.85 + w * 0.3, el: 0.2 }, { sh: 2.85 - w * 0.3, el: 0.25 }];
      P.bob = -Math.abs(Math.sin(t * 6.5)) * 10;
      P.legs = P.bob < -5 ? [{ hip: 0.4, knee: 0.9 }, { hip: -0.2, knee: 0.6 }] : P.legs;
      P.expr = 'happy';
      P.mouth = 0.9;
      P.tail = { base: 0.8, amp: 0.3, speed: 9, curl: 0.12, puff: 1.1 };
      break;
    }
    case 'drive': {
      P.crouch = 0.42;
      P.legs = [{ hip: 1.45, knee: 0.9 }, { hip: 1.35, knee: 0.8 }];
      const st = o.steer || 0;
      P.arms = [{ sh: 1.35 + st * 0.15, el: 0.45 }, { sh: 1.3 - st * 0.15, el: 0.5 }];
      P.lean = -0.05 + st * 0.06;
      P.expr = o.expr || 'determined';
      P.mouth = 0.3;
      P.tail = { base: 0.2, amp: 0.15, speed: 6, curl: 0.1, puff: 1 };
      break;
    }
    case 'ko': {
      P.rot = -1.5;
      P.bob = 0;
      P.arms = [{ sh: 2.4, el: 0.2 }, { sh: 1.4, el: 0.2 }];
      P.legs = [{ hip: 0.2, knee: 0.1 }, { hip: -0.1, knee: 0.3 }];
      P.expr = 'ko';
      P.mouth = 0.4;
      P.tail = { base: 1.4, amp: 0.02, speed: 1, curl: 0.02, puff: 0.9 };
      P.stars = true;
      break;
    }
    case 'dizzy': {
      P.lean = Math.sin(t * 4) * 0.25;
      P.head.tilt = Math.sin(t * 4 + 1) * 0.25;
      P.arms = [{ sh: 0.8 + Math.sin(t * 4) * 0.4, el: 0.3 }, { sh: -0.6, el: 0.3 }];
      P.expr = 'dizzy';
      P.mouth = 0.4;
      P.stars = true;
      break;
    }
    case 'wave': {
      P.arms = [{ sh: 2.7, el: 0.6 + Math.sin(t * 12) * 0.45 }, { sh: 0.2, el: 0.6 }];
      P.expr = 'happy';
      P.mouth = 0.6;
      P.bob = Math.sin(t * 2) * 0.8;
      break;
    }
    case 'taunt': {
      P.arms = [{ sh: -0.4, el: -1.7 }, { sh: -0.2, el: -1.8 }];
      P.head.tilt = -0.15 + Math.sin(t * 5) * 0.06;
      P.lean = -0.1;
      P.expr = 'sneaky';
      P.mouth = 0.25;
      P.tail = { base: 0.7, amp: 0.25, speed: 5, curl: 0.15, puff: 1 };
      break;
    }
    case 'sit': {
      P.crouch = 0.55;
      P.legs = [{ hip: 1.5, knee: 0.3 }, { hip: 1.4, knee: 0.2 }];
      P.arms = [{ sh: 0.6, el: 0.8 }, { sh: 0.5, el: 0.9 }];
      P.bob = Math.sin(t * 2) * 0.6;
      P.expr = o.expr || 'neutral';
      break;
    }
    case 'hang': {
      // hanging from a ledge or branch, legs dangling
      P.arms = [{ sh: 3.0, el: 0.15 }, { sh: 3.05, el: 0.12 }];
      const d = Math.sin(t * 3) * 0.25;
      P.legs = [{ hip: 0.2 + d, knee: 0.4 }, { hip: -0.15 - d, knee: 0.5 }];
      P.tail = { base: 1.2, amp: 0.3, speed: 3, curl: 0.08, puff: 1.2 };
      P.expr = o.expr || 'scared';
      break;
    }
    case 'push': {
      const ph = t * TAU * 1.2;
      P.lean = 0.55;
      P.legs = legCycle(ph, 0.5, 0.9).map((l) => ({ hip: l.hip - 0.3, knee: l.knee + 0.2 }));
      P.arms = [{ sh: 1.55, el: 0.25 }, { sh: 1.45, el: 0.3 }];
      P.expr = 'determined';
      break;
    }
    case 'dance': {
      const mv = o.move || 0; // 0 left, 1 down, 2 up, 3 right, -1 groove
      const g = Math.sin(t * 8);
      P.bob = -Math.abs(g) * 4;
      P.tail = { base: 0.6, amp: 0.4, speed: 8, curl: 0.1, puff: 1.1 };
      P.expr = 'happy';
      P.mouth = 0.5;
      if (mv === 0) { P.arms = [{ sh: -1.5, el: 0.1 }, { sh: -1.2, el: 0.6 }]; P.lean = -0.25; }
      else if (mv === 3) { P.arms = [{ sh: 1.6, el: 0.1 }, { sh: 1.3, el: 0.6 }]; P.lean = 0.25; }
      else if (mv === 2) { P.arms = [{ sh: 3.0, el: 0.1 }, { sh: 2.8, el: 0.2 }]; P.bob -= 6; }
      else if (mv === 1) { P.crouch = 0.5; P.arms = [{ sh: 0.6, el: -1.2 }, { sh: 0.5, el: -1.3 }]; }
      else { P.arms = [{ sh: 1.2 + g * 0.5, el: 1.2 }, { sh: 1.2 - g * 0.5, el: 1.2 }]; P.lean = g * 0.12; }
      break;
    }
    default:
      break;
  }
  if (o.expr && anim !== 'ko' && anim !== 'dizzy') P.expr = o.expr;
  return P;
}

// ----------------------------------------------------------------------------
// palettes and personas

export function furPalette(look) {
  const fur = look.fur || '#8d8f96';
  return {
    fur,
    dark: look.furDark || shade(fur, -0.38),
    light: look.furLight || shade(fur, 0.42),
    belly: look.belly || mix(fur, '#f1e9dc', 0.62),
    white: look.white || '#f7f3ec',
    mask: look.mask || '#1c1a20',
    hand: look.hand || '#2c2a31',
    eye: look.eye || '#6b3f1d',
    nose: '#151217',
    out: look.outline || OUT,
  };
}

// ----------------------------------------------------------------------------
// part painters

function shadowEllipse(ctx, w) {
  ctx.save();
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, w);
  g.addColorStop(0, 'rgba(0,0,0,0.35)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.scale(1, 0.22);
  ctx.beginPath();
  ctx.arc(0, 0, w, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function hand(ctx, x, y, ang, C, fist, lw) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.fillStyle = C.hand;
  ctx.strokeStyle = C.out;
  ctx.lineWidth = lw;
  if (fist) {
    ctx.beginPath();
    ctx.ellipse(0, 1.5, 4.8, 4.4, 0, 0, TAU);
    ctx.fill(); ctx.stroke();
    ctx.strokeStyle = rgba('#ffffff', 0.18);
    ctx.lineWidth = lw * 0.6;
    for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(-2.5, 1.5 + i * 1.6); ctx.lineTo(2.5, 1.5 + i * 1.6); ctx.stroke(); }
  } else {
    // little dexterous fingers
    for (let i = 0; i < 5; i++) {
      const a = -0.9 + i * 0.45;
      const len = i === 0 ? 4.2 : 5.6;
      capsule(ctx, 0, 1.5, 1.3, Math.sin(a) * len, 1.5 + Math.cos(a) * len, 1.05);
      ctx.fill(); ctx.stroke();
    }
    ctx.beginPath();
    ctx.ellipse(0, 1.2, 3.9, 3.4, 0, 0, TAU);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = rgba('#ffffff', 0.12);
    ctx.beginPath(); ctx.ellipse(-1, 0, 1.8, 1.2, 0, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

function limb(ctx, x0, y0, a1, l1, r0, r1, a2, l2, r2, col1, col2, C, lw) {
  const x1 = x0 + Math.sin(a1) * l1, y1 = y0 + Math.cos(a1) * l1;
  const x2 = x1 + Math.sin(a2) * l2, y2 = y1 + Math.cos(a2) * l2;
  ctx.strokeStyle = C.out;
  ctx.lineWidth = lw;
  ctx.fillStyle = col2;
  capsule(ctx, x1, y1, r1, x2, y2, r2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = col1;
  capsule(ctx, x0, y0, r0, x1, y1, r1); ctx.fill(); ctx.stroke();
  // soft highlight along the upper segment
  ctx.strokeStyle = rgba('#ffffff', 0.16);
  ctx.lineWidth = r1 * 0.5;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x0 - 1, y0 + 1); ctx.lineTo(x1 - 1, y1 - 1); ctx.stroke();
  return [x1, y1, x2, y2];
}

function leg(ctx, hx, hy, L, C, lw, dark) {
  const a1 = L.hip, a2 = L.hip - L.knee;
  const c1 = dark ? shade(C.fur, -0.18) : C.fur;
  const [, , ax, ay] = limb(ctx, hx, hy, a1, 13, 9.6, 6.2, a2, 11.5, 4.4, c1, dark ? shade(C.dark, -0.15) : C.dark, C, lw);
  // foot
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(-a2 * 0.35);
  ctx.fillStyle = dark ? shade(C.hand, -0.2) : C.hand;
  ctx.strokeStyle = C.out;
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.ellipse(3.6, 1.6, 7.4, 3.6, 0, 0, TAU);
  ctx.fill(); ctx.stroke();
  ctx.lineWidth = lw * 0.6;
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(8 + i * 0.6, -0.5 + i * 1.5); ctx.lineTo(10.6, 0 + i * 1.6); ctx.stroke(); }
  ctx.restore();
}

function arm(ctx, sx, sy, A, C, lw, dark, fist) {
  const a1 = A.sh, a2 = A.sh + A.el;
  const c1 = dark ? shade(C.fur, -0.2) : C.fur;
  const [, , hx, hy] = limb(ctx, sx, sy, a1, 12.5, 5.2, 4.2, a2, 11.5, 3.4, c1, dark ? shade(C.dark, -0.1) : shade(C.dark, 0.1), C, lw);
  hand(ctx, hx, hy, -a2, C, fist, lw * 0.85);
  return [hx, hy];
}

function tail(ctx, bx, by, T, t, C, lw, seed) {
  const N = 14, seg = 4.1 * (T.len || 1);
  const pts = [];
  let a = Math.PI + T.base, x = bx, y = by;
  for (let i = 0; i <= N; i++) {
    pts.push([x, y, a]);
    const sw = Math.sin(t * T.speed - i * 0.45) * T.amp * (0.3 + i / N);
    a += -T.curl + sw * 0.35;
    x += Math.cos(a) * seg;
    y += Math.sin(a) * seg;
  }
  const W = (i) => {
    const u = i / N;
    return (8.5 + Math.sin(Math.min(1, u * 1.25) * Math.PI) * 6.5 - (u > 0.85 ? (u - 0.85) * 25 : 0)) * T.puff;
  };
  const L = [], R = [];
  for (let i = 0; i <= N; i++) {
    const [px, py, pa] = pts[i];
    const w = W(i);
    L.push([px + Math.cos(pa - Math.PI / 2) * w, py + Math.sin(pa - Math.PI / 2) * w]);
    R.push([px + Math.cos(pa + Math.PI / 2) * w, py + Math.sin(pa + Math.PI / 2) * w]);
  }
  const tip = pts[N];
  const outline = () => {
    ctx.beginPath();
    ctx.moveTo(L[0][0], L[0][1]);
    for (let i = 1; i <= N; i++) ctx.lineTo(L[i][0], L[i][1]);
    ctx.quadraticCurveTo(tip[0] + Math.cos(tip[2]) * 9, tip[1] + Math.sin(tip[2]) * 9, R[N][0], R[N][1]);
    for (let i = N - 1; i >= 0; i--) ctx.lineTo(R[i][0], R[i][1]);
    ctx.closePath();
  };
  ctx.lineJoin = 'round';
  ctx.strokeStyle = C.out;
  ctx.lineWidth = lw * 2;
  outline(); ctx.stroke();
  ctx.save();
  outline(); ctx.clip();
  // base colour (dark rings) then light bands
  ctx.fillStyle = shade(C.mask, 0.1);
  ctx.fillRect(-200, -200, 400, 400);
  const band = (i0, i1, col) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(L[i0][0], L[i0][1]);
    for (let i = i0 + 1; i <= i1; i++) ctx.lineTo(L[i][0], L[i][1]);
    for (let i = i1; i >= i0; i--) ctx.lineTo(R[i][0], R[i][1]);
    ctx.closePath();
    ctx.fill();
  };
  const lightC = mix(C.fur, C.belly, 0.35);
  for (const [i0, i1] of [[0, 2], [3, 5], [6, 8], [9, 11]]) band(i0, Math.min(i1, N), lightC);
  // shading: darker underside, light streak on top
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(0,0,0,0.22)';
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(R[0][0], R[0][1]); for (let i = 1; i <= N; i++) ctx.lineTo(R[i][0], R[i][1]); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let i = 0; i <= N; i++) {
    const [px, py, pa] = pts[i];
    const w = W(i) * 0.5;
    const X = px + Math.cos(pa - Math.PI / 2) * w, Y = py + Math.sin(pa - Math.PI / 2) * w;
    if (i === 0) ctx.moveTo(X, Y); else ctx.lineTo(X, Y);
  }
  ctx.stroke();
  ctx.restore();
  // fluffy tufts along the edges
  const r = rng(seed);
  ctx.strokeStyle = C.out;
  ctx.lineWidth = lw * 0.8;
  for (let i = 1; i < N; i += 1) {
    for (const side of [L, R]) {
      if (r() < 0.45) continue;
      const [ex, ey] = side[i];
      const [cx, cy] = pts[i];
      const dx = ex - cx, dy = ey - cy, d = Math.hypot(dx, dy) || 1;
      const k = 2.2 + r() * 2;
      ctx.beginPath();
      ctx.moveTo(ex - (dx / d) * 2, ey - (dy / d) * 2);
      ctx.quadraticCurveTo(ex + (dx / d) * k, ey + (dy / d) * k, ex + (dx / d) * k - Math.cos(pts[i][2]) * 3, ey + (dy / d) * k - Math.sin(pts[i][2]) * 3);
      ctx.stroke();
    }
  }
}

function furStrokes(ctx, seed, n, x0, y0, w, h, col, lw) {
  const r = rng(seed);
  ctx.strokeStyle = col;
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const x = x0 + r() * w, y = y0 + r() * h;
    const l = 2 + r() * 3.5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + l * 0.3, y + l * 0.6, x - l * 0.2, y + l);
    ctx.stroke();
  }
}

function eye(ctx, x, y, r, P, C, t, blink, look, near) {
  const ex = P.expr;
  ctx.save();
  ctx.translate(x, y);
  if (ex === 'ko') {
    ctx.strokeStyle = '#f2ede4'; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-r * 0.7, -r * 0.7); ctx.lineTo(r * 0.7, r * 0.7); ctx.moveTo(r * 0.7, -r * 0.7); ctx.lineTo(-r * 0.7, r * 0.7); ctx.stroke();
    ctx.restore(); return;
  }
  if (ex === 'dizzy') {
    ctx.strokeStyle = '#f2ede4'; ctx.lineWidth = 1.3;
    ctx.beginPath();
    for (let i = 0; i < 26; i++) { const a = i * 0.55 + t * 9, rr = (i / 26) * r; const px = Math.cos(a) * rr, py = Math.sin(a) * rr; if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); }
    ctx.stroke(); ctx.restore(); return;
  }
  if (ex === 'happy' || ex === 'munch' || blink > 0.85) {
    ctx.strokeStyle = '#f2ede4'; ctx.lineWidth = 1.7; ctx.lineCap = 'round';
    ctx.beginPath();
    if (ex === 'happy' || ex === 'munch') ctx.arc(0, r * 0.35, r * 0.75, Math.PI * 1.15, Math.PI * 1.85);
    else { ctx.moveTo(-r * 0.8, 0); ctx.quadraticCurveTo(0, r * 0.45, r * 0.8, 0); }
    ctx.stroke(); ctx.restore(); return;
  }
  const scared = ex === 'scared' || ex === 'hurt';
  const R = scared ? r * 1.18 : r;
  // eyeball (glossy dark eye, with a rim of white when scared)
  if (scared) { ctx.fillStyle = '#fbf8f2'; ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill(); }
  const ir = scared ? R * 0.42 : R * 0.92;
  const lx = clamp(look.x, -1, 1) * R * (scared ? 0.45 : 0.18), ly = clamp(look.y, -1, 1) * R * (scared ? 0.4 : 0.15);
  const g = ctx.createRadialGradient(lx - ir * 0.2, ly - ir * 0.3, ir * 0.1, lx, ly, ir);
  g.addColorStop(0, shade(C.eye, 0.35));
  g.addColorStop(0.55, C.eye);
  g.addColorStop(1, '#0c0807');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(lx, ly, ir, 0, TAU); ctx.fill();
  ctx.fillStyle = '#060405';
  ctx.beginPath(); ctx.arc(lx + ir * 0.05, ly + ir * 0.05, ir * (scared ? 0.55 : 0.5), 0, TAU); ctx.fill();
  // speculars
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(lx - ir * 0.32, ly - ir * 0.36, ir * 0.32, 0, TAU); ctx.fill();
  ctx.globalAlpha = 0.75;
  ctx.beginPath(); ctx.arc(lx + ir * 0.33, ly + ir * 0.3, ir * 0.14, 0, TAU); ctx.fill();
  ctx.globalAlpha = 1;
  // lids
  ctx.fillStyle = C.mask;
  const lidTop = blink > 0 ? blink : 0;
  if (ex === 'angry' || ex === 'determined') {
    ctx.beginPath();
    const k = ex === 'angry' ? 0.75 : 0.4;
    ctx.moveTo(-R * 1.3, -R * (1.2 - (near ? 0 : k * 0.4)));
    ctx.lineTo(R * 1.3, -R * 1.3);
    ctx.lineTo(R * 1.3, -R * (0.55 - k * 0.6));
    ctx.lineTo(-R * 1.3, -R * (0.1 + k * 0.3) + (near ? -R * 0.6 : 0));
    ctx.closePath();
    ctx.fill();
  } else if (ex === 'sneaky') {
    ctx.fillRect(-R * 1.3, -R * 1.3, R * 2.6, R * 1.15);
    ctx.fillRect(-R * 1.3, R * 0.62, R * 2.6, R);
  } else if (lidTop > 0) {
    ctx.fillRect(-R * 1.3, -R * 1.3, R * 2.6, R * 2.6 * lidTop);
  }
  ctx.restore();
}

function hat(ctx, look, C, lw, t) {
  const h = look.hat;
  if (!h) return;
  const col = look.hatColor || '#c0392b';
  ctx.lineWidth = lw;
  ctx.strokeStyle = C.out;
  switch (h) {
    case 'fedora': {
      ctx.fillStyle = shade(col, -0.1);
      ctx.beginPath(); ctx.ellipse(1, -16, 27, 5.5, -0.12, 0, TAU); ctx.fill(); ctx.stroke();
      const g = ctx.createLinearGradient(0, -36, 0, -16);
      g.addColorStop(0, shade(col, 0.15)); g.addColorStop(1, shade(col, -0.2));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(-15, -17); ctx.quadraticCurveTo(-16, -34, -4, -37); ctx.quadraticCurveTo(2, -33, 8, -37);
      ctx.quadraticCurveTo(19, -34, 17, -19); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = look.bandColor || '#1d1d1d';
      ctx.beginPath(); ctx.moveTo(-15.5, -20); ctx.lineTo(17.2, -22.5); ctx.lineTo(17, -18.5); ctx.lineTo(-15, -16.5); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e74c3c'; ctx.beginPath(); ctx.ellipse(-12, -23, 2.5, 5, -0.6, 0, TAU); ctx.fill();
      break;
    }
    case 'bandana': {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(-19, -6); ctx.quadraticCurveTo(-14, -26, 6, -24); ctx.quadraticCurveTo(20, -21, 21, -11);
      ctx.quadraticCurveTo(4, -15, -19, -6); ctx.closePath(); ctx.fill(); ctx.stroke();
      const w = Math.sin(t * 7) * 3;
      ctx.beginPath(); ctx.moveTo(-18, -9); ctx.quadraticCurveTo(-30, -12 + w, -36, -4 + w); ctx.lineTo(-30, -2 + w); ctx.quadraticCurveTo(-25, -7, -17, -5); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-18, -7); ctx.quadraticCurveTo(-28, -2 - w, -31, 7 - w); ctx.lineTo(-25, 6 - w); ctx.quadraticCurveTo(-22, 0, -16, -4); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(-12 + i * 5.5, -15 + Math.sin(i) * 2 + (i > 3 ? 2 : 0), 1.1, 0, TAU); ctx.fill(); }
      break;
    }
    case 'cap': {
      // backwards baseball cap
      const g = ctx.createLinearGradient(0, -30, 0, -10);
      g.addColorStop(0, shade(col, 0.2)); g.addColorStop(1, shade(col, -0.15));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(-18, -11); ctx.quadraticCurveTo(-16, -31, 3, -30); ctx.quadraticCurveTo(19, -28, 18, -13); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = shade(col, -0.25);
      ctx.beginPath(); ctx.moveTo(-16, -12); ctx.quadraticCurveTo(-28, -12, -32, -7); ctx.quadraticCurveTo(-24, -5, -15, -8); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(3, -30, 2, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.font = 'bold 9px sans-serif'; ctx.fillStyle = look.capText || '#ffd34d'; ctx.fillText(look.capLetter || 'B', 2, -16);
      break;
    }
    case 'goggles': {
      // mohawk tuft + goggles pushed up on the forehead
      ctx.fillStyle = look.hairColor || '#33d17a';
      ctx.beginPath();
      for (let i = 0; i < 5; i++) { const x = -12 + i * 6; ctx.moveTo(x - 4, -16); ctx.lineTo(x + 1 + Math.sin(t * 6 + i) * 0.8, -32 - (i === 2 ? 6 : i % 2 * 3)); ctx.lineTo(x + 5, -16); }
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#3a3a3a';
      ctx.fillRect(-20, -16, 40, 4.5);
      for (const gx of [-6, 9]) {
        const g = ctx.createRadialGradient(gx - 2, -17, 1, gx, -15, 7);
        g.addColorStop(0, '#d4f6ff'); g.addColorStop(0.6, '#4ab4e8'); g.addColorStop(1, '#1a4f7a');
        ctx.fillStyle = '#c47a2c'; ctx.beginPath(); ctx.arc(gx, -14.5, 7.2, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(gx, -14.5, 5.2, 0, TAU); ctx.fill();
      }
      break;
    }
    case 'beanie': {
      const g = ctx.createLinearGradient(0, -32, 0, -10);
      g.addColorStop(0, shade(col, 0.25)); g.addColorStop(1, shade(col, -0.15));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(-19, -10); ctx.quadraticCurveTo(-18, -33, 1, -33); ctx.quadraticCurveTo(19, -33, 19, -12); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = shade(col, -0.3); ctx.lineWidth = 1;
      for (let i = -15; i < 18; i += 3.5) { ctx.beginPath(); ctx.moveTo(i, -12); ctx.lineTo(i * 0.85, -30); ctx.stroke(); }
      ctx.strokeStyle = C.out; ctx.lineWidth = lw;
      ctx.fillStyle = shade(col, -0.1); ctx.beginPath(); ctx.ellipse(0, -11, 20, 4, -0.05, 0, TAU); ctx.fill(); ctx.stroke();
      if (look.propeller) {
        ctx.fillStyle = '#f1c40f'; ctx.fillRect(-1, -40, 2, 8);
        const a = t * 25;
        ctx.save(); ctx.translate(0, -40); ctx.scale(Math.cos(a), 1);
        ctx.fillStyle = '#e74c3c'; ctx.beginPath(); ctx.ellipse(-7, 0, 7, 2.2, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#3498db'; ctx.beginPath(); ctx.ellipse(7, 0, 7, 2.2, 0, 0, TAU); ctx.fill();
        ctx.restore();
      } else {
        ctx.fillStyle = look.pomColor || '#fff';
        ctx.beginPath(); ctx.arc(0, -35, 5, 0, TAU); ctx.fill(); ctx.stroke();
      }
      break;
    }
    case 'headband': {
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.moveTo(-21, -8); ctx.quadraticCurveTo(0, -22, 21, -12); ctx.lineTo(21, -6); ctx.quadraticCurveTo(0, -16, -21, -2); ctx.closePath(); ctx.fill(); ctx.stroke();
      const w = Math.sin(t * 8);
      ctx.beginPath(); ctx.moveTo(-20, -6); ctx.quadraticCurveTo(-34, -12 + w * 3, -46, -6 + w * 5); ctx.lineTo(-44, -2 + w * 5); ctx.quadraticCurveTo(-32, -6, -20, -2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-20, -4); ctx.quadraticCurveTo(-32, 0 - w * 2, -40, 8 - w * 3); ctx.lineTo(-37, 10 - w * 3); ctx.quadraticCurveTo(-30, 3, -19, -1); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(8, -13.5, 3, 0, TAU); ctx.fill();
      ctx.fillStyle = '#d0021b'; ctx.beginPath(); ctx.arc(8, -13.5, 1.6, 0, TAU); ctx.fill();
      break;
    }
    case 'crown': {
      const g = ctx.createLinearGradient(0, -40, 0, -15);
      g.addColorStop(0, '#fff3a8'); g.addColorStop(0.5, '#f7c531'); g.addColorStop(1, '#b07a0a');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(-16, -15); ctx.lineTo(-18, -36); ctx.lineTo(-9, -27); ctx.lineTo(-1, -40); ctx.lineTo(7, -27); ctx.lineTo(16, -37); ctx.lineTo(15, -16); ctx.closePath(); ctx.fill(); ctx.stroke();
      for (const [gx, gy, gc] of [[-9, -20, '#e74c3c'], [0, -21, '#3498db'], [8, -20, '#2ecc71']]) { ctx.fillStyle = gc; ctx.beginPath(); ctx.arc(gx, gy, 2.4, 0, TAU); ctx.fill(); }
      break;
    }
    case 'tophat': {
      ctx.fillStyle = '#1f1f24';
      ctx.beginPath(); ctx.ellipse(1, -16, 24, 4.5, -0.1, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillRect(-12, -46, 26, 30); ctx.strokeRect(-12, -46, 26, 30);
      ctx.fillStyle = col; ctx.fillRect(-12, -24, 26, 5);
      break;
    }
    case 'chef': {
      ctx.fillStyle = '#fafafa';
      ctx.beginPath(); ctx.moveTo(-14, -15); ctx.lineTo(-15, -28);
      ctx.arc(-9, -34, 8, Math.PI * 0.9, Math.PI * 1.9); ctx.arc(3, -38, 9, Math.PI * 1.05, Math.PI * 1.95); ctx.arc(13, -32, 7, Math.PI * 1.2, Math.PI * 0.2);
      ctx.lineTo(15, -15); ctx.closePath(); ctx.fill(); ctx.stroke();
      break;
    }
    default: break;
  }
}

function neckwear(ctx, look, C, lw, t) {
  const n = look.neck;
  if (!n) return;
  ctx.lineWidth = lw;
  ctx.strokeStyle = C.out;
  if (n === 'chain') {
    ctx.strokeStyle = '#c9971c'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(-6, -36); ctx.quadraticCurveTo(4, -18, 14, -34); ctx.stroke();
    ctx.strokeStyle = '#ffe37a'; ctx.lineWidth = 1; ctx.setLineDash([2, 2]);
    ctx.beginPath(); ctx.moveTo(-6, -36); ctx.quadraticCurveTo(4, -18, 14, -34); ctx.stroke();
    ctx.setLineDash([]);
    const g = ctx.createRadialGradient(4, -26, 1, 5, -24, 6);
    g.addColorStop(0, '#fff6c2'); g.addColorStop(1, '#c08a10');
    ctx.fillStyle = g; ctx.strokeStyle = '#7a5300'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(5, -24, 5, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#7a5300'; ctx.font = 'bold 6px sans-serif'; ctx.fillText(look.chainLetter || '$', 3, -22);
  } else if (n === 'bowtie') {
    ctx.fillStyle = look.neckColor || '#c0392b';
    ctx.beginPath(); ctx.moveTo(6, -35); ctx.lineTo(-2, -40); ctx.lineTo(-2, -30); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(6, -35); ctx.lineTo(14, -40); ctx.lineTo(14, -30); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(6, -35, 2.4, 0, TAU); ctx.fill(); ctx.stroke();
  } else if (n === 'scarf' || n === 'shawl') {
    const col = look.neckColor || '#8e44ad';
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.moveTo(-12, -40); ctx.quadraticCurveTo(4, -30, 16, -40); ctx.lineTo(17, -33); ctx.quadraticCurveTo(3, -22, -13, -33); ctx.closePath(); ctx.fill(); ctx.stroke();
    const w = Math.sin(t * 5) * 2;
    if (n === 'scarf') { ctx.beginPath(); ctx.moveTo(-10, -36); ctx.lineTo(-24, -26 + w); ctx.lineTo(-20, -21 + w); ctx.lineTo(-6, -32); ctx.fill(); ctx.stroke(); }
    else {
      ctx.beginPath(); ctx.moveTo(-14, -36); ctx.quadraticCurveTo(-19, -14, -10, -6); ctx.lineTo(18, -14); ctx.quadraticCurveTo(15, -26, 16, -34); ctx.closePath(); ctx.globalAlpha = 0.92; ctx.fill(); ctx.stroke(); ctx.globalAlpha = 1;
      ctx.strokeStyle = shade(col, 0.35); ctx.lineWidth = 1;
      for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(-12 + i * 6, -30 + i); ctx.lineTo(-8 + i * 6, -12 + i * 0.4); ctx.stroke(); }
    }
    ctx.strokeStyle = shade(col, -0.3); ctx.lineWidth = 0.8;
    for (let i = -8; i < 14; i += 4) { ctx.beginPath(); ctx.moveTo(i, -37); ctx.lineTo(i + 1, -31); ctx.stroke(); }
  } else if (n === 'belt') {
    ctx.fillStyle = look.neckColor || '#111';
    ctx.beginPath(); ctx.moveTo(-17, -8); ctx.lineTo(18, -10); ctx.lineTo(18, -4); ctx.lineTo(-17, -2); ctx.closePath(); ctx.fill(); ctx.stroke();
    const w = Math.sin(t * 8) * 2;
    ctx.beginPath(); ctx.moveTo(-15, -5); ctx.lineTo(-26, 4 + w); ctx.lineTo(-22, 6 + w); ctx.lineTo(-12, -3); ctx.fill(); ctx.stroke();
  }
}

function bodywear(ctx, look, C, lw, girth) {
  if (look.hoodie) {
    const col = look.hoodie;
    const g = ctx.createLinearGradient(-20, -40, 20, 0);
    g.addColorStop(0, shade(col, 0.2)); g.addColorStop(1, shade(col, -0.2));
    ctx.fillStyle = g; ctx.strokeStyle = C.out; ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(-15 * girth, -36); ctx.quadraticCurveTo(-24 * girth, -18, -19 * girth, 0);
    ctx.quadraticCurveTo(0, 6, 19 * girth, 0); ctx.quadraticCurveTo(23 * girth, -20, 14 * girth, -38);
    ctx.quadraticCurveTo(0, -43, -15 * girth, -36); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = shade(col, -0.15);
    ctx.beginPath(); ctx.moveTo(-8, -10); ctx.lineTo(12, -10); ctx.lineTo(10, -2); ctx.lineTo(-6, -2); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(3, -36); ctx.lineTo(4, -24); ctx.moveTo(8, -36); ctx.lineTo(9, -26); ctx.stroke();
  }
  if (look.vest) {
    ctx.fillStyle = look.vest; ctx.strokeStyle = C.out; ctx.lineWidth = lw;
    ctx.beginPath(); ctx.moveTo(-14 * girth, -37); ctx.quadraticCurveTo(-21 * girth, -18, -16 * girth, -4); ctx.lineTo(-2, -4); ctx.lineTo(2, -34); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(14 * girth, -38); ctx.quadraticCurveTo(20 * girth, -18, 16 * girth, -6); ctx.lineTo(8, -6); ctx.lineTo(6, -34); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
}

function faceGear(ctx, look, C, lw) {
  if (look.glasses) {
    ctx.strokeStyle = look.glassesColor || '#c0a060'; ctx.lineWidth = 1.6;
    ctx.fillStyle = 'rgba(220,240,255,0.22)';
    ctx.beginPath(); ctx.arc(8, -3, 6.4, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(21, -4, 5, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(14.4, -4); ctx.lineTo(16, -4); ctx.moveTo(1.6, -3); ctx.lineTo(-10, -4); ctx.stroke();
  }
  if (look.monocle) {
    ctx.strokeStyle = '#d4af37'; ctx.lineWidth = 1.8;
    ctx.fillStyle = 'rgba(230,245,255,0.25)';
    ctx.beginPath(); ctx.arc(8, -3, 7.2, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(4, 3); ctx.quadraticCurveTo(-2, 18, -8, 24); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.ellipse(5, -6, 2, 1, -0.6, 0, TAU); ctx.fill();
  }
  if (look.eyepatch) {
    ctx.fillStyle = '#111'; ctx.strokeStyle = '#111'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.ellipse(8, -3, 6.5, 5.5, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.moveTo(2, -6); ctx.lineTo(-12, -14); ctx.moveTo(14, -6); ctx.lineTo(18, -16); ctx.stroke();
  }
  if (look.shades) {
    ctx.fillStyle = '#111'; ctx.strokeStyle = C.out; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(27, -9); ctx.lineTo(25, -1); ctx.quadraticCurveTo(20, 2, 16, -2); ctx.quadraticCurveTo(10, 3, 3, -1); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(4, -6); ctx.lineTo(8, -6); ctx.moveTo(18, -7); ctx.lineTo(21, -7); ctx.stroke();
  }
  if (look.toothpick) {
    ctx.strokeStyle = '#e8c88a'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(22, 11); ctx.lineTo(33, 14); ctx.stroke();
  }
  if (look.scar) {
    ctx.strokeStyle = '#d9a5a5'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(2, -13); ctx.lineTo(9, 4); ctx.moveTo(3, -9); ctx.lineTo(6, -10); ctx.moveTo(5, -4); ctx.lineTo(8, -5); ctx.stroke();
  }
}

function head(ctx, P, look, C, t, lw, seed, blink, lookDir) {
  const r = rng(seed + 7);
  const earBack = P.ears;
  // far ear
  const ear = (x, y, rot, scale, dark) => {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(rot + earBack); ctx.scale(scale, scale);
    ctx.fillStyle = dark ? shade(C.dark, -0.2) : C.dark;
    ctx.strokeStyle = C.out; ctx.lineWidth = lw;
    ctx.beginPath(); ctx.moveTo(-8, 4); ctx.quadraticCurveTo(-9, -12, 0, -15); ctx.quadraticCurveTo(9, -12, 8, 4); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = dark ? shade(C.belly, -0.25) : C.belly;
    ctx.beginPath(); ctx.moveTo(-5, 3); ctx.quadraticCurveTo(-5.5, -8, 0, -11); ctx.quadraticCurveTo(5.5, -8, 5, 3); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#d99a9a';
    ctx.globalAlpha = 0.6;
    ctx.beginPath(); ctx.ellipse(0, -2, 2.6, 6, 0, 0, TAU); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = C.white;
    ctx.beginPath(); ctx.moveTo(-8, -6); ctx.quadraticCurveTo(-6, -14, 0, -15.5); ctx.quadraticCurveTo(-4, -12, -6, -4); ctx.closePath(); ctx.fill();
    ctx.restore();
  };
  ear(-12, -16, -0.55, 0.95, true);
  // head base with fur tufts
  const hg = ctx.createRadialGradient(-2, -10, 3, 0, 0, 26);
  hg.addColorStop(0, shade(C.fur, 0.25));
  hg.addColorStop(0.7, C.fur);
  hg.addColorStop(1, shade(C.fur, -0.25));
  ctx.fillStyle = hg;
  ctx.strokeStyle = C.out;
  ctx.lineWidth = lw;
  furEllipse(ctx, -1, 0, 22, 20, 0, 16, 0.07, seed);
  ctx.fill(); ctx.stroke();
  // cheek ruff (lighter, tufty, lower back)
  ctx.fillStyle = mix(C.fur, C.white, 0.55);
  furEllipse(ctx, -6, 9, 15, 10, -0.2, 12, 0.18, seed + 3);
  ctx.fill(); ctx.stroke();
  // snout/muzzle (white)
  const mg = ctx.createLinearGradient(10, -4, 22, 16);
  mg.addColorStop(0, '#ffffff'); mg.addColorStop(1, shade(C.white, -0.12));
  ctx.fillStyle = mg;
  ctx.beginPath();
  ctx.moveTo(4, 2); ctx.quadraticCurveTo(10, -8, 22, -3); ctx.quadraticCurveTo(33, 0, 31, 7);
  ctx.quadraticCurveTo(27, 15, 16, 15); ctx.quadraticCurveTo(5, 14, 4, 2); ctx.closePath();
  ctx.fill(); ctx.stroke();
  // white brows above the mask
  ctx.fillStyle = C.white;
  ctx.beginPath(); ctx.ellipse(6, -11, 9, 4.4, -0.12, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(19, -11, 5.5, 3.4, 0.15, 0, TAU); ctx.fill();
  // the bandit mask
  ctx.fillStyle = C.mask;
  ctx.beginPath();
  ctx.moveTo(-13, 7);
  ctx.quadraticCurveTo(-8, -6, 3, -8.5);
  ctx.quadraticCurveTo(11, -10, 15, -7.5);
  ctx.quadraticCurveTo(20, -10, 25, -6.5);
  ctx.quadraticCurveTo(28, -2.5, 25, 0.5);
  ctx.quadraticCurveTo(20, 2, 16, 1);
  ctx.quadraticCurveTo(13, 5, 7, 5.5);
  ctx.quadraticCurveTo(-3, 7, -13, 7);
  ctx.closePath();
  ctx.fill();
  // dark stripe on the nose bridge and forehead
  ctx.beginPath();
  ctx.moveTo(11, -8); ctx.quadraticCurveTo(13, -18, 9, -21); ctx.quadraticCurveTo(15, -18, 17, -8); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = shade(C.mask, 0.25); ctx.lineWidth = 2.2; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(20, -2); ctx.quadraticCurveTo(25, 0, 29, 1.5); ctx.stroke();
  // eyes
  eye(ctx, 21, -3.8, 3.5, P, C, t, blink, lookDir, false);
  eye(ctx, 8, -2.4, 4.7, P, C, t, blink, lookDir, true);
  // brows for expressions (white fur tufts tilt)
  if (P.expr === 'angry' || P.expr === 'determined') {
    ctx.strokeStyle = C.white; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(1, -12); ctx.lineTo(13, -8.5); ctx.moveTo(17, -9.5); ctx.lineTo(24, -11); ctx.stroke();
  } else if (P.expr === 'scared' || P.expr === 'hurt') {
    ctx.strokeStyle = C.white; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(1, -12); ctx.quadraticCurveTo(7, -16, 13, -14); ctx.moveTo(17, -14); ctx.lineTo(23, -12); ctx.stroke();
  }
  // nose
  const ng = ctx.createRadialGradient(30, 0, 0.5, 31, 2, 5);
  ng.addColorStop(0, '#5b5357'); ng.addColorStop(1, C.nose);
  ctx.fillStyle = ng; ctx.strokeStyle = C.out; ctx.lineWidth = lw * 0.6;
  ctx.beginPath(); ctx.moveTo(26, 1); ctx.quadraticCurveTo(28, -3, 33, -1.5); ctx.quadraticCurveTo(36.5, 1, 34, 4.5); ctx.quadraticCurveTo(29, 6, 26, 1); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.beginPath(); ctx.ellipse(31, -0.6, 1.8, 0.9, -0.3, 0, TAU); ctx.fill();
  // mouth
  ctx.strokeStyle = C.out; ctx.lineWidth = 1.2;
  const mo = P.mouth;
  if (mo > 0.15) {
    ctx.fillStyle = '#5a1f27';
    ctx.beginPath(); ctx.moveTo(19, 10); ctx.quadraticCurveTo(25, 9.5, 30, 8); ctx.quadraticCurveTo(27, 10 + mo * 7, 21, 10 + mo * 6); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#e88a97'; ctx.beginPath(); ctx.ellipse(24, 10 + mo * 4.5, 3.2, 1.6 * mo + 0.4, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillRect(26.5, 8.3, 1.6, 1.8); ctx.fillRect(23.5, 8.8, 1.6, 1.6);
  } else {
    ctx.beginPath();
    if (P.expr === 'happy' || P.expr === 'sneaky') { ctx.moveTo(19, 9.5); ctx.quadraticCurveTo(24, 13, 30, 7.5); }
    else if (P.expr === 'scared' || P.expr === 'hurt') { ctx.moveTo(20, 11); ctx.quadraticCurveTo(24, 8.5, 29, 10); }
    else { ctx.moveTo(29, 7); ctx.lineTo(30, 7.5); ctx.moveTo(20, 10); ctx.quadraticCurveTo(25, 11, 30, 7.5); }
    ctx.stroke();
  }
  ctx.beginPath(); ctx.moveTo(30.5, 4.5); ctx.lineTo(29.5, 7.5); ctx.stroke();
  // whiskers
  ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 0.6;
  for (let i = 0; i < 3; i++) {
    const wv = Math.sin(t * 2 + i) * 0.6;
    ctx.beginPath(); ctx.moveTo(24, 5 + i * 1.5); ctx.quadraticCurveTo(34, 3 + i * 3 + wv, 41, 3 + i * 4.5 + wv); ctx.stroke();
  }
  // whisker dots
  ctx.fillStyle = shade(C.white, -0.35);
  for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(21 + (i % 2) * 3, 5 + Math.floor(i / 2) * 2.4, 0.5, 0, TAU); ctx.fill(); }
  // fur texture on crown
  ctx.save();
  furEllipse(ctx, -1, 0, 22, 20, 0, 16, 0.07, seed); ctx.clip();
  furStrokes(ctx, seed + 11, 10, -18, -18, 20, 14, rgba('#000000', 0.18), 0.9);
  furStrokes(ctx, seed + 12, 8, -16, -14, 18, 12, rgba('#ffffff', 0.18), 0.9);
  ctx.restore();
  // near ear on top
  ear(2, -18, 0.18, 1.0, false);
  // accessories on the face and head
  faceGear(ctx, look, C, lw);
  hat(ctx, look, C, lw, t);
  if (look.bun) {
    ctx.fillStyle = look.hairColor || '#ddd'; ctx.strokeStyle = C.out; ctx.lineWidth = lw;
    ctx.beginPath(); ctx.arc(-19, -9, 8, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#a87'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-27, -14); ctx.lineTo(-11, -4); ctx.stroke();
  }
  void r;
}

function torso(ctx, C, look, lw, seed, girth, t) {
  // pear-shaped body: belly + chest
  const g = ctx.createRadialGradient(-6, -28, 4, 0, -18, 32);
  g.addColorStop(0, shade(C.fur, 0.18));
  g.addColorStop(0.6, C.fur);
  g.addColorStop(1, shade(C.fur, -0.3));
  ctx.fillStyle = g;
  ctx.strokeStyle = C.out;
  ctx.lineWidth = lw;
  furEllipse(ctx, 0, -15, 20.5 * girth, 21, 0, 14, 0.06, seed + 1);
  ctx.fill(); ctx.stroke();
  furEllipse(ctx, 2, -29, 16.5 * Math.sqrt(girth), 14, 0.15, 12, 0.07, seed + 2);
  ctx.fill(); ctx.stroke();
  // belly patch
  const bg = ctx.createLinearGradient(8, -38, 10, 0);
  bg.addColorStop(0, shade(C.belly, 0.1)); bg.addColorStop(1, shade(C.belly, -0.12));
  ctx.fillStyle = bg;
  furEllipse(ctx, 7 * girth, -18, 9.5 * girth, 15, 0.1, 11, 0.09, seed + 4);
  ctx.fill();
  ctx.save();
  furEllipse(ctx, 0, -15, 20.5 * girth, 21, 0, 14, 0.06, seed + 1); ctx.clip();
  furStrokes(ctx, seed + 21, 16, -18 * girth, -34, 30 * girth, 32, rgba('#000000', 0.16), 1);
  furStrokes(ctx, seed + 22, 10, -16 * girth, -36, 24 * girth, 28, rgba('#ffffff', 0.14), 1);
  // rim light
  ctx.strokeStyle = rgba('#ffffff', 0.18); ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(0, -15, 17 * girth, Math.PI * 1.1, Math.PI * 1.5); ctx.stroke();
  ctx.restore();
  bodywear(ctx, look, C, lw, girth);
  neckwear(ctx, look, C, lw, t);
}

// ----------------------------------------------------------------------------
// public: draw a raccoon

export function drawRaccoon(ctx, p) {
  const look = p.look || {};
  const C = p.palette || furPalette(look);
  const s = (p.s || 1) * (look.size || 1);
  const girth = look.girth || 1;
  const t = p.t || 0;
  const P = p.pose || pose(p.anim || 'idle', t, p);
  const seed = look.seed || 1234;
  const lw = 1.5;
  // blink: quick lid every few seconds
  const bt = (t + (seed % 97) * 0.13) % 3.7;
  const blink = p.anim === 'ko' ? 0 : bt < 0.13 ? Math.sin((bt / 0.13) * Math.PI) : 0;
  const lookDir = p.lookAt || { x: 0.3, y: 0 };

  ctx.save();
  ctx.translate(p.x, p.y);
  if (p.shadow !== false) { ctx.save(); ctx.scale(s, s); shadowEllipse(ctx, 26 * girth); ctx.restore(); }
  ctx.scale(s * (p.facing || 1), s * (p.squash ? 1 - p.squash : 1));
  if (p.squash) ctx.scale(1 + p.squash * 0.7, 1);
  if (p.alpha != null) ctx.globalAlpha = p.alpha;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const hipY = -27 * (1 - P.crouch * 0.38) + P.bob;
  ctx.translate(P.jx, 0);
  if (P.rot) { ctx.translate(0, -12); ctx.rotate(P.rot); ctx.translate(0, 12 + 8); }
  if (P.spin) { ctx.translate(0, -50); ctx.rotate(P.spin); ctx.translate(0, 50); }

  const hipX = 0;
  const lean = P.lean;
  const toBody = (x, y) => [hipX + x * Math.cos(lean) - y * Math.sin(lean), hipY + x * Math.sin(lean) + y * Math.cos(lean)];
  const shoulder = toBody(3, -31);
  const hip = [hipX, hipY];
  const tailBase = toBody(-15 * girth, -8);

  // far limbs
  leg(ctx, hip[0] - 3, hip[1] - 2, P.legs[1], C, lw, true);
  arm(ctx, shoulder[0] - 4, shoulder[1], P.arms[1], C, lw, true, P.fist);
  // tail behind body
  tail(ctx, tailBase[0], tailBase[1], { ...P.tail, len: look.tailLen || 1 }, t, C, lw, seed);
  // torso
  ctx.save();
  ctx.translate(hip[0], hip[1]);
  ctx.rotate(lean);
  torso(ctx, C, look, lw, seed, girth, t);
  ctx.restore();
  // near leg
  leg(ctx, hip[0] + 3, hip[1] - 1, P.legs[0], C, lw, false);
  // head
  const neck = toBody(4, -40);
  ctx.save();
  ctx.translate(neck[0] + P.head.dx, neck[1] + P.head.dy);
  ctx.rotate(lean * 0.55 + P.head.tilt);
  ctx.translate(4, -17);
  const hs = look.headSize || 1;
  ctx.scale(hs, hs);
  head(ctx, P, look, C, t, lw, seed, blink, lookDir);
  if (p.jar) {
    // a glass jar stuck on the head
    ctx.fillStyle = 'rgba(200,235,255,0.32)'; ctx.strokeStyle = 'rgba(230,250,255,0.9)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.ellipse(6, -2, 30, 26, 0.15, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.beginPath(); ctx.ellipse(-6, -14, 4, 10, 0.5, 0, TAU); ctx.fill();
    ctx.fillStyle = '#c0392b'; ctx.fillRect(-26, 8, 8, 10);
  }
  ctx.restore();
  // near arm in front
  const hand = arm(ctx, shoulder[0] + 2, shoulder[1] + 1, P.arms[0], C, lw, false, P.fist);
  if (p.hold) p.hold(ctx, hand[0], hand[1]);
  if (P.stars) {
    const hy = neck[1] - 50;
    for (let i = 0; i < 4; i++) {
      const a = t * 4 + (i / 4) * TAU;
      star(ctx, neck[0] + 8 + Math.cos(a) * 22, hy + Math.sin(a) * 6, 4, '#ffe14d');
    }
  }
  if (p.flash) {
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = `rgba(255,255,255,${p.flash})`;
    ctx.fillRect(-80, -160, 160, 180);
  }
  ctx.restore();
}

export function star(ctx, x, y, r, col) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = col;
  ctx.strokeStyle = '#7a5a00';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i / 10) * TAU;
    const rr = i % 2 ? r * 0.45 : r;
    ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

// Paws for first-person views: two raccoon hands gripping something,
// drawn big in screen space. kind: wheel | bar | run | grab
export function drawFpvPaws(ctx, w, h, look, t, o = {}) {
  const C = furPalette(look || {});
  const S = h / 720;
  const k = o.kind || 'run';
  const drawPaw = (x, y, ang, sc, flip) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.scale(sc * S * (flip ? -1 : 1), sc * S);
    // forearm coming from the bottom of the screen
    const g = ctx.createLinearGradient(-40, 0, 40, 0);
    g.addColorStop(0, shade(C.fur, -0.3)); g.addColorStop(0.5, shade(C.fur, 0.15)); g.addColorStop(1, shade(C.fur, -0.35));
    ctx.fillStyle = g; ctx.strokeStyle = C.out; ctx.lineWidth = 4; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(-46, 400); ctx.quadraticCurveTo(-52, 120, -34, 30); ctx.lineTo(34, 30); ctx.quadraticCurveTo(54, 140, 50, 400); ctx.closePath(); ctx.fill(); ctx.stroke();
    // fur rings on the arm
    ctx.save(); ctx.clip();
    ctx.strokeStyle = rgba('#000000', 0.18); ctx.lineWidth = 2.5;
    const rr = rng(17);
    for (let i = 0; i < 40; i++) { const x0 = -45 + rr() * 90, y0 = 30 + rr() * 330; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(x0 + 4, y0 + 8, x0 - 2, y0 + 16); ctx.stroke(); }
    ctx.restore();
    // wrist tuft
    ctx.fillStyle = shade(C.fur, 0.1);
    furEllipse(ctx, 0, 40, 44, 18, 0, 12, 0.25, 9); ctx.fill(); ctx.stroke();
    // paw
    ctx.fillStyle = C.hand;
    ctx.beginPath(); ctx.ellipse(0, 0, 38, 32, 0, 0, TAU); ctx.fill(); ctx.stroke();
    const curl = k === 'run' ? 0 : 1;
    for (let i = 0; i < 5; i++) {
      const fx = -30 + i * 15, fl = i === 0 ? 22 : 34;
      const fy = -18 - (curl ? 6 : 0);
      ctx.beginPath();
      if (i === 0) capsule(ctx, -30, 8, 9, -48, -8, 7);
      else capsule(ctx, fx, fy + 10, 8, fx + (i - 2.5) * 2, fy - fl * (curl ? 0.45 : 1), 6.5);
      ctx.fill(); ctx.stroke();
      // claws
      ctx.fillStyle = '#e6dccd';
      const cx = i === 0 ? -52 : fx + (i - 2.5) * 2, cy = i === 0 ? -12 : fy - fl * (curl ? 0.45 : 1) - 5;
      ctx.beginPath(); ctx.moveTo(cx - 3, cy + 2); ctx.lineTo(cx, cy - 6); ctx.lineTo(cx + 3, cy + 2); ctx.fill();
      ctx.fillStyle = C.hand;
    }
    ctx.fillStyle = rgba('#ffffff', 0.12);
    ctx.beginPath(); ctx.ellipse(-8, -6, 16, 9, -0.3, 0, TAU); ctx.fill();
    ctx.restore();
  };
  if (k === 'wheel') {
    const st = o.steer || 0;
    const cx = w / 2, cy = h + 170 * S, R = 330 * S;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(st * 0.6);
    ctx.lineWidth = 34 * S; ctx.strokeStyle = '#1d1b20';
    ctx.beginPath(); ctx.arc(0, 0, R, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
    ctx.lineWidth = 8 * S; ctx.strokeStyle = '#4a4650';
    ctx.beginPath(); ctx.arc(0, 0, R - 6 * S, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
    ctx.fillStyle = '#2b2830';
    ctx.fillRect(-14 * S, -R, 28 * S, R * 0.8);
    ctx.beginPath(); ctx.arc(0, -R * 0.25, 70 * S, 0, TAU); ctx.fill();
    ctx.fillStyle = o.badge || '#ffb43b'; ctx.beginPath(); ctx.arc(0, -R * 0.25, 22 * S, 0, TAU); ctx.fill();
    ctx.restore();
    const a = st * 0.6;
    const pL = [cx + Math.cos(Math.PI * 1.22 + a) * R, cy + Math.sin(Math.PI * 1.22 + a) * R];
    const pR = [cx + Math.cos(Math.PI * 1.78 + a) * R, cy + Math.sin(Math.PI * 1.78 + a) * R];
    drawPaw(pL[0], pL[1], -0.5 + a, 1.15, false);
    drawPaw(pR[0], pR[1], 0.5 + a, 1.15, true);
  } else if (k === 'bar') {
    const st = o.steer || 0;
    const y = h - 120 * S + Math.sin(t * 18) * 3 * S;
    ctx.save();
    ctx.translate(w / 2, y);
    ctx.rotate(st * 0.12);
    ctx.lineCap = 'round';
    ctx.strokeStyle = o.barColor || '#c9ced6'; ctx.lineWidth = 26 * S;
    ctx.beginPath(); ctx.moveTo(-w * 0.42, 0); ctx.lineTo(w * 0.42, 0); ctx.stroke();
    ctx.strokeStyle = rgba('#ffffff', 0.5); ctx.lineWidth = 6 * S;
    ctx.beginPath(); ctx.moveTo(-w * 0.42, -6 * S); ctx.lineTo(w * 0.42, -6 * S); ctx.stroke();
    if (o.grip) { ctx.strokeStyle = o.grip; ctx.lineWidth = 30 * S; ctx.beginPath(); ctx.moveTo(-w * 0.42, 0); ctx.lineTo(-w * 0.3, 0); ctx.moveTo(w * 0.3, 0); ctx.lineTo(w * 0.42, 0); ctx.stroke(); }
    ctx.restore();
    drawPaw(w / 2 - w * 0.24, y + 10 * S - st * 18 * S, -0.15, 1.0, false);
    drawPaw(w / 2 + w * 0.24, y + 10 * S + st * 18 * S, 0.15, 1.0, true);
  } else {
    const ph = t * (o.speed || 8);
    const a = Math.sin(ph), b = Math.sin(ph + Math.PI);
    drawPaw(w * 0.22 + a * 30 * S, h - 40 * S + Math.max(0, a) * 120 * S, -0.35 + a * 0.15, 1.0, false);
    drawPaw(w * 0.78 + b * 30 * S, h - 40 * S + Math.max(0, b) * 120 * S, 0.35 - b * 0.15, 1.0, true);
  }
}
