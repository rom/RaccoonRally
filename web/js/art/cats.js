// The cat renderer. Every cat in Laser Cats (the player, rival cats,
// kittens, the cats in the film sequences) is drawn by drawCat() from a
// "spec" (breed colours, pattern, eyes, accessories) and a "pose" (action,
// time, gait phase, expression).
//
// Cats walk on four paws but act like little people: huge expressive eyes
// that dilate when they spot a laser dot, eyebrows, a mouth that grins,
// gasps and pants, and tricks such as high-fives and backflips.
//
// Model space: the paws are on y = 0, up is -y, the cat faces +x. An adult
// cat is about 120 units long and 80 tall. The caller sets the transform
// (position, scale, facing with scale(-1, 1)).

import { shade, mix, ink, ellipse, alpha, hash } from './paint.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);

// --- breeds --------------------------------------------------------------------

/** The playable cats. Stats are small biases on top of the profile. */
export const BREEDS = {
  tabby: {
    fur: '#b4875a', belly: '#ecd9bd', muzzle: '#f3e6d2', eyes: '#8fcf4a', nose: '#d9776f',
    pattern: { type: 'tabby', c: '#5e3f25' }, stat: { speed: 1, stamina: 1, strength: 1 },
  },
  ginger: {
    fur: '#f0913a', belly: '#fde3c3', muzzle: '#fff1de', eyes: '#f2c033', nose: '#ef7d7d',
    pattern: { type: 'mackerel', c: '#c25a17' }, stat: { speed: 1.05, stamina: 0.95, strength: 1 },
  },
  tuxedo: {
    fur: '#2a2a33', belly: '#f7f5f0', muzzle: '#fbfaf6', eyes: '#b6e04a', nose: '#e6889a',
    pattern: { type: 'tuxedo', c: '#f7f5f0' }, stat: { speed: 1, stamina: 1.05, strength: 0.95 },
  },
  siamese: {
    fur: '#f1e3c8', belly: '#fbf3e3', muzzle: '#5a3f2e', eyes: '#5fb6f2', nose: '#3b2a22',
    pattern: { type: 'points', c: '#4e372a' }, stat: { speed: 1.08, stamina: 0.95, strength: 0.95 },
  },
  calico: {
    fur: '#fbf6ee', belly: '#ffffff', muzzle: '#ffffff', eyes: '#e9a53a', nose: '#f19aa6',
    pattern: { type: 'calico', c: '#e9893a', c2: '#2f2a2a' }, stat: { speed: 1, stamina: 1, strength: 1 },
  },
  black: {
    fur: '#1e1c25', belly: '#2b2934', muzzle: '#2d2b36', eyes: '#f5c518', nose: '#3a3440',
    pattern: { type: 'sheen', c: '#5a6aa0' }, line: '#07060a', stat: { speed: 1.03, stamina: 1, strength: 0.97 },
  },
  white: {
    fur: '#fbfbff', belly: '#ffffff', muzzle: '#ffffff', eyes: '#56b4f0', eyes2: '#f0b43a', nose: '#f4a0b0',
    pattern: { type: 'none' }, line: '#4d4a63', stat: { speed: 0.98, stamina: 1.05, strength: 0.97 },
  },
  grey: {
    fur: '#8b929f', belly: '#c9ced8', muzzle: '#d9dde5', eyes: '#62d27a', nose: '#6b6f7d',
    pattern: { type: 'tabby', c: '#5f6573', faint: true }, stat: { speed: 0.96, stamina: 1, strength: 1.08 },
  },
};

export const BREED_IDS = Object.keys(BREEDS);

/** A spec for a breed; extra fields (collar, hat, kitten...) override. */
export function breedSpec(id, extra = {}) {
  const b = BREEDS[id] || BREEDS.tabby;
  return prepare({ breed: id, ...b, pattern: { ...b.pattern }, ...extra });
}

/** Fill in derived colours once; returns the same object. */
export function prepare(s) {
  if (s._ready) return s;
  s.furLight = s.furLight || shade(s.fur, 0.22);
  s.furDark = s.furDark || shade(s.fur, -0.3);
  s.line = s.line || ink(s.fur);
  s.belly = s.belly || shade(s.fur, 0.45);
  s.muzzle = s.muzzle || s.belly;
  s.nose = s.nose || '#e87a8e';
  s.innerEar = s.innerEar || '#f4a8b4';
  s.eyes = s.eyes || '#8fcf4a';
  s.pattern = s.pattern || { type: 'none' };
  s.seed = s.seed ?? Math.floor(Math.random() * 1000);
  s.size = s.kitten ? 0.62 : s.size || 1;
  s.chonk = s.chonk || 1;
  s._ready = true;
  return s;
}

// --- the rig --------------------------------------------------------------------
//
// rig() turns a pose into a skeleton: body centre/tilt, four legs (each a
// hip/shoulder, knee and paw in model space), the neck/head transform and
// the tail curve. Everything after that is just painting.

function leg(ax, ay, kx, ky, px, py, r1, r2, r3, toes = false) {
  return { ax, ay, kx, ky, px, py, r1, r2, r3, toes };
}

/** Place a two-segment leg hanging from (ax, ay) with angles a1, a2 (0 = straight down). */
function hang(ax, ay, l1, l2, a1, a2, r1, r2, r3, toes) {
  const kx = ax + Math.sin(a1) * l1, ky = ay + Math.cos(a1) * l1;
  const px = kx + Math.sin(a1 + a2) * l2, py = ky + Math.cos(a1 + a2) * l2;
  return leg(ax, ay, kx, ky, px, py, r1, r2, r3, toes);
}

/** Two-segment leg whose paw is planted at (px, py): solve the knee. */
function plant(ax, ay, px, py, l1, l2, bend, r1, r2, r3) {
  const dx = px - ax, dy = py - ay;
  let d = Math.hypot(dx, dy);
  const max = l1 + l2 - 0.01;
  if (d > max) { px = ax + (dx / d) * max; py = ay + (dy / d) * max; d = max; }
  const a = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
  const base = Math.atan2(dy, dx);
  const ka = base + a * bend;
  return leg(ax, ay, ax + Math.cos(ka) * l1, ay + Math.sin(ka) * l1, px, py, r1, r2, r3);
}

function rig(spec, pose) {
  const t = pose.t || 0;
  const k = spec.kitten;
  const L = (k ? 56 : 70) * (0.92 + 0.08 * spec.chonk);
  const H = (k ? 30 : 36) * spec.chonk;
  const legF = k ? 22 : 30, legB = k ? 24 : 32;
  const R = k ? 30 : 27; // head radius
  const r = {
    L, H, R, k,
    bx: 0, by: -(legF + H * 0.32), rot: 0, // body centre and tilt
    stretch: 1, // horizontal stretch of the body (pounce)
    puff: 0, // fur puffed (startled)
    hx: 0, hy: 0, hrot: 0, hscale: 1, // head offsets from the neck
    tail: { a: -0.9, curl: 0.6, wave: Math.sin(t * 2.2) * 0.25, len: k ? 46 : 62, brush: 0 },
    ears: 0, // >0 pricked forward, <0 flattened
    eye: { open: 1, pupil: pose.pupil ?? 0.45, look: 0.4, lookY: 0, angry: 0, happy: 0, sad: 0 },
    mouth: pose.mouth || 'closed',
    whisk: Math.sin(t * 3.1) * 0.05,
    spin: 0, // whole-body rotation (tricks)
    liftZ: 0, // extra lift in model units (tricks)
    upright: 0, // 0 = four legs, 1 = standing on hind legs
    paws: null,
    blush: 0,
    zzz: false,
  };
  const legs = {};
  // default: a standing cat
  // shoulder and hip in world (model) space: the body may be tilted
  const toWorld = (lx, ly) => {
    const c = Math.cos(r.rot), sn = Math.sin(r.rot);
    return { x: r.bx + lx * c - ly * sn, y: r.by + lx * sn + ly * c };
  };
  const sh = () => toWorld(L * 0.3 * r.stretch, H * 0.1);
  const hp = () => toWorld(-L * 0.32 * r.stretch, H * 0.05);

  // blinking: a different rhythm per cat
  const bt = (t + spec.seed * 0.37) % 4.1;
  const blink = bt < 0.13 ? 1 - Math.abs(bt - 0.065) / 0.065 : 0;

  const action = pose.action || 'idle';
  const a = pose.actionT || 0; // 0..1 progress for one-shot actions
  const gait = pose.walk || 0;

  const standLegs = (spread = 1, lift = [0, 0, 0, 0]) => {
    const s = sh(), h = hp();
    legs.fn = plant(s.x + 2, s.y, s.x + 6 * spread, -lift[0], legF * 0.55, legF * 0.55, -1, 7, 5.5, 6);
    legs.ff = plant(s.x - 4, s.y, s.x - 2 * spread, -lift[1], legF * 0.55, legF * 0.55, -1, 6.5, 5, 5.6);
    legs.bn = plant(h.x + 2, h.y, h.x + 2 * spread, -lift[2], legB * 0.58, legB * 0.58, 1, 11, 6, 6.4);
    legs.bf = plant(h.x - 4, h.y, h.x - 6 * spread, -lift[3], legB * 0.58, legB * 0.58, 1, 10, 5.5, 6);
  };

  switch (action) {
    case 'walk':
    case 'run':
    case 'sprint': {
      const run = action !== 'walk';
      const amp = action === 'sprint' ? 1.25 : run ? 1 : 0.55;
      const p = gait;
      r.by += run ? -Math.abs(Math.sin(p)) * 6 * amp : -Math.abs(Math.sin(p * 2)) * 1.6;
      r.rot = run ? Math.sin(p) * 0.09 * amp : 0;
      r.stretch = run ? 1 + Math.sin(p) * 0.08 * amp : 1;
      const s = sh(), h = hp();
      const sw = (ph, len) => [Math.sin(ph) * len, Math.max(0, -Math.cos(ph)) * len * 0.45];
      const off = run ? 0.6 : Math.PI;
      const st = run ? 22 * amp : 14;
      const [f1, l1] = sw(p, st), [f2, l2] = sw(p + off, st), [b1, m1] = sw(p + Math.PI, st), [b2, m2] = sw(p + Math.PI + off, st);
      legs.fn = plant(s.x + 2, s.y, s.x + 4 + f1, -l1, legF * 0.55, legF * 0.55, -1, 7, 5.5, 6);
      legs.ff = plant(s.x - 4, s.y, s.x - 2 + f2, -l2, legF * 0.55, legF * 0.55, -1, 6.5, 5, 5.6);
      legs.bn = plant(h.x + 2, h.y, h.x + b1, -m1, legB * 0.58, legB * 0.58, 1, 11, 6, 6.4);
      legs.bf = plant(h.x - 4, h.y, h.x - 4 + b2, -m2, legB * 0.58, legB * 0.58, 1, 10, 5.5, 6);
      r.tail = { a: run ? -0.35 : -1.0, curl: run ? 0.15 : 0.55, wave: Math.sin(p) * (run ? 0.12 : 0.25), len: r.tail.len, brush: 0 };
      r.hy = run ? Math.sin(p * 2) * 1.5 : Math.sin(p * 2) * 0.8;
      r.hrot = run ? 0.08 : 0;
      r.ears = run ? -0.2 : 0.1;
      r.eye.look = 0.8;
      if (action === 'sprint') { r.ears = -0.5; r.eye.angry = 0.3; }
      break;
    }
    case 'crouch': {
      // the hunting crouch with the famous butt wiggle
      const w = Math.sin(t * 16) * (pose.wiggle ?? 1);
      r.by = -(legF * 0.55 + H * 0.3);
      r.rot = 0.12;
      const s = sh(), h = hp();
      legs.fn = plant(s.x + 4, s.y, s.x + 14, 0, legF * 0.55, legF * 0.55, -1, 7, 5.5, 6);
      legs.ff = plant(s.x - 2, s.y, s.x + 6, 0, legF * 0.55, legF * 0.55, -1, 6.5, 5, 5.6);
      r.bx += 0;
      legs.bn = plant(h.x + 2 + w * 2, h.y - 2, h.x + 2, 0, legB * 0.58, legB * 0.58, 1, 11, 6, 6.4);
      legs.bf = plant(h.x - 4 + w * 2, h.y - 2, h.x - 4, 0, legB * 0.58, legB * 0.58, 1, 10, 5.5, 6);
      r.tail = { a: -0.15, curl: 0.05, wave: Math.sin(t * 9) * 0.25, len: r.tail.len, brush: 0 };
      r.hy = 6; r.hx = 4; r.hrot = 0.1;
      r.ears = 1;
      r.eye.pupil = 0.95; r.eye.look = 1;
      r.mouth = 'closed';
      break;
    }
    case 'pounce': {
      // airborne: stretched out, front paws reaching with toe beans out
      const vz = pose.vz ?? 0;
      r.rot = clamp(-vz * 0.0011, -0.45, 0.45);
      r.stretch = 1.22;
      r.by = -legF - 6;
      const s = sh(), h = hp();
      legs.fn = hang(s.x + 6, s.y, legF * 0.6, legF * 0.6, 1.25, 0.25, 7, 5.5, 7, true);
      legs.ff = hang(s.x, s.y, legF * 0.6, legF * 0.6, 1.0, 0.45, 6.5, 5, 6.5, true);
      legs.bn = hang(h.x + 2, h.y, legB * 0.58, legB * 0.58, -1.25, -0.25, 11, 6, 6.4);
      legs.bf = hang(h.x - 4, h.y, legB * 0.58, legB * 0.58, -1.45, -0.15, 10, 5.5, 6);
      r.tail = { a: -0.05, curl: -0.05, wave: Math.sin(t * 12) * 0.08, len: r.tail.len, brush: 0 };
      r.ears = 0.8;
      r.eye.pupil = 1; r.eye.look = 1;
      r.mouth = pose.mouth || 'open';
      r.hrot = -0.05;
      r.hy = -4;
      r.frontOver = true;
      break;
    }
    case 'swat': {
      standLegs();
      const sw = Math.sin(a * Math.PI);
      const s = sh();
      legs.fn = hang(s.x + 3, s.y, legF * 0.55, legF * 0.55, 0.6 + sw * 1.9, -0.4 * sw, 7, 5.5, 7, sw > 0.4);
      r.rot = -0.06 * sw;
      r.ears = 0.6; r.eye.pupil = 0.85; r.eye.angry = 0.2;
      r.mouth = sw > 0.5 ? 'grin' : 'closed';
      break;
    }
    case 'sit':
    case 'beg':
    case 'meow':
    case 'idle': {
      if (action === 'idle') {
        standLegs();
        const br = Math.sin(t * 2.2);
        r.by += br * 0.7;
        r.hrot = Math.sin(t * 0.7) * 0.06;
        r.tail.wave = Math.sin(t * 1.6) * 0.35;
        r.eye.look = 0.35 + Math.sin(t * 0.5) * 0.3;
        break;
      }
      // sitting upright-ish
      const up = action === 'beg' ? 1 : 0;
      r.rot = -0.62 - up * 0.42;
      r.by = -(legF * 0.75 + H * 0.5) - up * 12;
      r.bx = -6;
      const s = sh(), h = hp();
      if (up) {
        legs.fn = hang(s.x + 2, s.y, legF * 0.5, legF * 0.5, 1.5, -1.9, 7, 5.5, 6);
        legs.ff = hang(s.x - 3, s.y, legF * 0.5, legF * 0.5, 1.3, -1.7, 6.5, 5, 5.6);
      } else {
        legs.fn = plant(s.x + 2, s.y, s.x + 6, 0, legF * 0.62, legF * 0.62, -1, 7, 5.5, 6);
        legs.ff = plant(s.x - 4, s.y, s.x - 1, 0, legF * 0.62, legF * 0.62, -1, 6.5, 5, 5.6);
      }
      legs.bn = leg(h.x + 4, h.y, h.x + 14, -6, h.x + 18, 0, 14, 8, 6.4);
      legs.bf = leg(h.x - 2, h.y, h.x + 8, -6, h.x + 12, 0, 12, 7, 6);
      legs.haunch = true;
      r.tail = { a: 0.25, curl: -0.9, wave: Math.sin(t * 1.4) * 0.12, len: r.tail.len, brush: 0, ground: true };
      r.hrot = Math.sin(t * 0.8) * 0.05 + (up ? -0.05 : 0.02);
      r.hx = up ? 10 : 8; r.hy = up ? -6 : -6;
      r.eye.look = 0.45;
      if (action === 'beg') { r.mouth = 'smile'; r.eye.happy = 0.6; r.ears = 0.3; }
      if (action === 'meow') {
        const m = Math.sin(clamp(a, 0, 1) * Math.PI);
        r.mouth = m > 0.25 ? 'open' : 'smile';
        r.hrot -= m * 0.3;
        r.eye.happy = m * 0.8;
        r.ears = -0.1;
      }
      break;
    }
    case 'roll': {
      // trick: a full roll on the floor
      standLegs(0.6, [6, 6, 4, 4]);
      r.by = -(legF * 0.6 + H * 0.28);
      r.spin = ease(a) * TAU;
      r.tucked = true;
      r.eye.happy = 1; r.mouth = 'smile';
      r.tail = { a: -0.2, curl: 1.2, wave: 0, len: r.tail.len, brush: 0 };
      break;
    }
    case 'backflip': {
      standLegs(0.7, [10, 10, 6, 6]);
      r.spin = -ease(a) * TAU;
      r.liftZ = Math.sin(a * Math.PI) * 70;
      r.tucked = a > 0.1 && a < 0.9;
      r.eye.happy = 1; r.mouth = 'grin'; r.ears = -0.3;
      r.tail = { a: -0.3, curl: 0.8, wave: 0, len: r.tail.len, brush: 0 };
      break;
    }
    case 'highfive':
    case 'celebrate':
    case 'dance': {
      // stand on the hind legs like a person
      const hf = action === 'highfive';
      const bounce = action === 'dance' ? Math.abs(Math.sin(t * 6)) * 6 : action === 'celebrate' ? Math.abs(Math.sin(t * 8)) * 8 : 0;
      r.upright = 1;
      r.rot = -1.35;
      r.by = -(legB * 0.95 + L * 0.38) - bounce;
      r.bx = -12;
      const h = hp(), s = sh();
      legs.bn = plant(h.x + 2, h.y, h.x + 8, 0, legB * 0.58, legB * 0.58, 1, 11, 6, 6.4);
      legs.bf = plant(h.x - 4, h.y, h.x - 6, 0, legB * 0.58, legB * 0.58, 1, 10, 5.5, 6);
      const raise = hf ? Math.sin(clamp(a, 0, 1) * Math.PI) : 1;
      const sway = action === 'dance' ? Math.sin(t * 6) * 0.6 : action === 'celebrate' ? Math.sin(t * 8) * 0.3 : 0;
      legs.fn = hang(s.x + 2, s.y, legF * 0.55, legF * 0.55, lerp(0.8, 2.75, raise) + sway, -0.2, 7, 5.5, 7, raise > 0.5);
      legs.ff = hang(s.x - 2, s.y, legF * 0.55, legF * 0.55, hf ? 0.9 : 2.65 - sway, hf ? -0.9 : -0.25, 6.5, 5, 6, !hf);
      r.tail = { a: 0.4, curl: -0.6, wave: Math.sin(t * 3) * 0.3, len: r.tail.len, brush: 0, ground: true };
      r.hrot = Math.sin(t * 4) * (action === 'dance' ? 0.14 : 0.05);
      r.hx = 10; r.hy = -6;
      r.hx = 0; r.hy = 0;
      r.eye.happy = 1; r.mouth = action === 'dance' ? 'smile' : 'grin'; r.ears = 0.4;
      r.blush = 0.5;
      break;
    }
    case 'hurt':
    case 'startled': {
      // the halloween-cat arch: puffed fur, bottlebrush tail
      const s0 = clamp(a * 4, 0, 1);
      standLegs(0.8);
      r.by -= 8 * s0;
      r.rot = 0;
      r.arch = 14 * s0;
      r.puff = s0;
      r.tail = { a: -1.45, curl: 0.25, wave: Math.sin(t * 30) * 0.05, len: r.tail.len, brush: s0 };
      r.ears = -1;
      r.eye.pupil = 0.12; r.eye.open = 1.15; r.eye.angry = action === 'hurt' ? 0 : 0.6;
      r.mouth = action === 'hurt' ? 'o' : 'hiss';
      r.hrot = 0.1;
      break;
    }
    case 'tired': {
      standLegs(1.1);
      r.by += 3 + Math.sin(t * 9) * 1.2;
      r.hy = 6; r.hrot = 0.18;
      r.tail = { a: 0.2, curl: -0.2, wave: Math.sin(t * 2) * 0.05, len: r.tail.len, brush: 0, droop: true };
      r.mouth = 'pant';
      r.eye.open = 0.55; r.eye.sad = 0.4;
      r.ears = -0.6;
      break;
    }
    case 'sleep': {
      // a loaf curled up
      r.by = -H * 0.55;
      r.loaf = true;
      r.eye.open = 0; r.mouth = 'smile';
      r.zzz = true;
      r.hx = 6; r.hy = 10; r.hrot = 0.25;
      r.tail = { a: 0.6, curl: -1.6, wave: 0, len: r.tail.len, brush: 0, ground: true };
      const s = sh(), h = hp();
      legs.fn = leg(s.x, s.y, s.x + 10, -4, s.x + 22, -2, 6, 5, 5.5);
      legs.ff = leg(s.x - 4, s.y, s.x + 6, -3, s.x + 16, -1, 6, 5, 5.2);
      legs.bn = leg(h.x + 4, h.y, h.x + 14, -6, h.x + 18, 0, 14, 8, 6.4);
      legs.bf = leg(h.x - 2, h.y, h.x + 8, -6, h.x + 12, 0, 12, 7, 6);
      legs.haunch = true;
      break;
    }
    default:
      standLegs();
  }

  // expression overrides from the game
  if (pose.mood === 'happy') { r.eye.happy = Math.max(r.eye.happy, 0.8); if (r.mouth === 'closed') r.mouth = 'smile'; }
  if (pose.mood === 'angry') r.eye.angry = Math.max(r.eye.angry, 0.8);
  if (pose.mood === 'smug') { r.eye.open = 0.6; r.mouth = 'smile'; }
  if (pose.mood === 'hunt') { r.eye.pupil = Math.max(r.eye.pupil, 0.9); r.ears = Math.max(r.ears, 0.6); }
  if (pose.mood === 'sad') { r.eye.sad = 0.8; r.ears = -0.7; }
  if (pose.lookAt !== undefined) r.eye.look = pose.lookAt;
  if (r.eye.open > 0) r.eye.open *= 1 - blink;
  r.legs = legs;
  return r;
}

// --- painting -------------------------------------------------------------------

function outlineFill(ctx, fill, line, lw) {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.lineWidth = lw;
  ctx.strokeStyle = line;
  ctx.stroke();
  ctx.fillStyle = fill;
  ctx.fill();
}

/** A tapered limb (two capsules), first the outline then the fill. */
function limbPath(ctx, g) {
  ctx.beginPath();
  capsuleSub(ctx, g.ax, g.ay, g.kx, g.ky, g.r1, g.r2);
  capsuleSub(ctx, g.kx, g.ky, g.px, g.py - g.r3 * 0.4, g.r2, g.r3 * 0.85);
}
function capsuleSub(ctx, x1, y1, x2, y2, r1, r2) {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const p = Math.PI / 2;
  ctx.moveTo(x1 + Math.cos(a + p) * r1, y1 + Math.sin(a + p) * r1);
  ctx.arc(x1, y1, r1, a + p, a - p);
  ctx.arc(x2, y2, r2, a - p, a + p);
  ctx.closePath();
}

function drawLeg(ctx, s, g, far, lw, r) {
  const fur = far ? s.furDark : s.fur;
  const pt = s.pattern.type;
  const point = pt === 'points';
  const sock = pt === 'tuxedo' || pt === 'calico';
  ctx.save();
  limbPath(ctx, g);
  ctx.lineWidth = lw * 2;
  ctx.strokeStyle = s.line;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.fillStyle = point ? mix(fur, s.pattern.c, far ? 0.75 : 0.55) : fur;
  ctx.fill();
  // stripes on tabby legs
  if ((pt === 'tabby' || pt === 'mackerel') && !s.pattern.faint) {
    ctx.clip();
    ctx.strokeStyle = alpha(far ? shade(s.pattern.c, -0.2) : s.pattern.c, 0.55);
    ctx.lineWidth = 3.2;
    for (let i = 1; i <= 3; i++) {
      const u = i / 4;
      const x = lerp(g.ax, g.px, u), y = lerp(g.ay, g.py, u);
      const nx = -(g.py - g.ay), ny = g.px - g.ax, nl = Math.hypot(nx, ny) || 1;
      ctx.beginPath();
      ctx.moveTo(x - (nx / nl) * 9, y - (ny / nl) * 9);
      ctx.lineTo(x + (nx / nl) * 9, y + (ny / nl) * 9);
      ctx.stroke();
    }
  }
  ctx.restore();
  // paw
  const pr = g.r3;
  ctx.save();
  ctx.translate(g.px, g.py - pr * 0.45);
  const pawCol = sock ? s.pattern.type === 'tuxedo' ? s.pattern.c : '#ffffff' : point ? s.pattern.c : fur;
  ellipse(ctx, 1.5, 0, pr * 1.25, pr * 0.85);
  outlineFill(ctx, far ? shade(pawCol, -0.15) : pawCol, s.line, lw * 1.6);
  if (g.toes && !far) {
    // toe beans!
    ctx.fillStyle = shade(s.nose, 0.2);
    ellipse(ctx, 1.5, 1.2, pr * 0.55, pr * 0.42);
    ctx.fill();
    for (let i = -1; i <= 1; i++) {
      ellipse(ctx, 1.5 + i * pr * 0.6, -pr * 0.55, pr * 0.24, pr * 0.22);
      ctx.fill();
    }
  } else {
    ctx.strokeStyle = alpha(s.line, 0.6);
    ctx.lineWidth = lw * 0.7;
    ctx.beginPath();
    ctx.moveTo(pr * 0.25, pr * 0.1); ctx.lineTo(pr * 0.35, pr * 0.75);
    ctx.moveTo(pr * 0.95, 0); ctx.lineTo(pr * 1.0, pr * 0.65);
    ctx.stroke();
  }
  ctx.restore();
}

function tailPoints(r, t) {
  const tl = r.tail;
  const pts = [];
  const n = 14;
  let x = -r.L * 0.5 * r.stretch, y = -r.H * 0.15;
  let ang = Math.PI + tl.a; // pointing backwards, raised by a
  const seg = tl.len / n;
  for (let i = 0; i <= n; i++) {
    pts.push([x, y]);
    const u = i / n;
    ang += (tl.curl * 0.18 + Math.sin(t * 2.6 - u * 4) * tl.wave * 0.35) * (0.4 + u);
    if (tl.droop) ang += 0.06;
    x += Math.cos(ang) * seg;
    y += Math.sin(ang) * seg;
    if (tl.ground && y > -r.by - 3) y = -r.by - 3;
  }
  return pts;
}

function drawTail(ctx, s, r, t, lw) {
  const pts = tailPoints(r, t);
  const n = pts.length;
  const w0 = (r.k ? 6.5 : 8) * (1 + r.tail.brush * 0.9), w1 = (r.k ? 4.5 : 5.5) * (1 + r.tail.brush * 1.2);
  const left = [], right = [];
  for (let i = 0; i < n; i++) {
    const [x, y] = pts[i];
    const [x2, y2] = pts[Math.min(n - 1, i + 1)];
    const [x0, y0] = pts[Math.max(0, i - 1)];
    const a = Math.atan2(y2 - y0, x2 - x0) + Math.PI / 2;
    const u = i / (n - 1);
    const w = lerp(w0, w1, u) * (u > 0.85 ? Math.sqrt(Math.max(0, (1 - u) / 0.15)) * 0.6 + 0.4 : 1);
    const fz = r.tail.brush ? 1 + Math.sin(i * 2.7) * 0.25 * r.tail.brush : 1;
    left.push([x + Math.cos(a) * w * fz, y + Math.sin(a) * w * fz]);
    right.push([x - Math.cos(a) * w * fz, y - Math.sin(a) * w * fz]);
  }
  ctx.beginPath();
  ctx.moveTo(left[0][0], left[0][1]);
  for (let i = 1; i < n; i++) ctx.lineTo(left[i][0], left[i][1]);
  const [ex, ey] = pts[n - 1];
  ctx.quadraticCurveTo(ex + (ex - pts[n - 2][0]) * 1.2, ey + (ey - pts[n - 2][1]) * 1.2, right[n - 1][0], right[n - 1][1]);
  for (let i = n - 1; i >= 0; i--) ctx.lineTo(right[i][0], right[i][1]);
  ctx.closePath();
  ctx.lineWidth = lw * 2;
  ctx.strokeStyle = s.line;
  ctx.lineJoin = 'round';
  ctx.stroke();
  const pt = s.pattern.type;
  ctx.fillStyle = pt === 'points' ? s.pattern.c : pt === 'calico' ? s.pattern.c2 : s.fur;
  ctx.fill();
  // rings / tip
  ctx.save();
  ctx.clip();
  if (pt === 'tabby' || pt === 'mackerel' || pt === 'calico') {
    ctx.strokeStyle = alpha(pt === 'calico' ? s.pattern.c : s.pattern.c, s.pattern.faint ? 0.3 : 0.85);
    ctx.lineWidth = 4.5;
    for (let i = 3; i < n - 1; i += 3) {
      const [x, y] = pts[i];
      ctx.beginPath();
      ctx.arc(x, y, 9 * (1 + r.tail.brush), 0, TAU);
      ctx.stroke();
    }
  }
  if (pt === 'tuxedo') {
    // a white tip
    ctx.fillStyle = s.pattern.c;
    ctx.beginPath();
    ctx.arc(ex, ey, 10, 0, TAU);
    ctx.fill();
  }
  // soft highlight along the top edge
  ctx.strokeStyle = alpha('#ffffff', 0.18);
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (let i = 1; i < n - 2; i++) ctx.lineTo(left[i][0] * 0.6 + pts[i][0] * 0.4, left[i][1] * 0.6 + pts[i][1] * 0.4);
  ctx.stroke();
  ctx.restore();
  // fluffy outline nicks
  if (r.tail.brush > 0.2) {
    ctx.strokeStyle = s.line;
    ctx.lineWidth = lw;
    for (let i = 2; i < n; i += 2) {
      const [x, y] = left[i];
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(i) * 5, y - 5);
      ctx.stroke();
    }
  }
}

function bodyPath(ctx, r) {
  const L = r.L * r.stretch, H = r.H * (1 + r.puff * 0.2);
  const arch = r.arch || 0;
  ctx.beginPath();
  ctx.moveTo(L * 0.5, H * 0.08);
  ctx.bezierCurveTo(L * 0.56, -H * 0.3, L * 0.42, -H * 0.55, L * 0.18, -H * 0.52);
  ctx.bezierCurveTo(L * 0.02, -H * 0.5 - arch, -L * 0.2, -H * 0.5 - arch, -L * 0.36, -H * 0.5);
  ctx.bezierCurveTo(-L * 0.56, -H * 0.48, -L * 0.62, -H * 0.05, -L * 0.52, H * 0.22);
  ctx.bezierCurveTo(-L * 0.46, H * 0.48, -L * 0.25, H * 0.52, -L * 0.05, H * 0.52 + (r.k ? 0 : 3));
  ctx.bezierCurveTo(L * 0.22, H * 0.55, L * 0.44, H * 0.44, L * 0.5, H * 0.08);
  ctx.closePath();
}

function drawBody(ctx, s, r, lw) {
  const L = r.L * r.stretch, H = r.H;
  bodyPath(ctx, r);
  ctx.lineWidth = lw * 2;
  ctx.strokeStyle = s.line;
  ctx.lineJoin = 'round';
  ctx.stroke();
  // base shading: lit from the top left
  const g = ctx.createLinearGradient(0, -H * 0.6, 0, H * 0.6);
  g.addColorStop(0, s.furLight);
  g.addColorStop(0.45, s.fur);
  g.addColorStop(1, s.furDark);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  ctx.clip();
  const pt = s.pattern.type;
  // belly
  ctx.fillStyle = pt === 'tuxedo' ? s.pattern.c : s.belly;
  ellipse(ctx, L * 0.12, H * 0.5, L * 0.38, H * (pt === 'tuxedo' ? 0.42 : 0.3));
  ctx.fill();
  if (pt === 'tuxedo' || pt === 'calico' || pt === 'mackerel') {
    ctx.fillStyle = pt === 'tuxedo' ? s.pattern.c : s.belly;
    ellipse(ctx, L * 0.46, H * 0.2, L * 0.16, H * 0.46, -0.3);
    ctx.fill();
  }
  if (pt === 'tabby' || pt === 'mackerel') {
    ctx.strokeStyle = alpha(s.pattern.c, s.pattern.faint ? 0.28 : 0.75);
    ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const x = -L * 0.42 + i * L * 0.15;
      ctx.lineWidth = pt === 'tabby' ? 5 : 3.5;
      ctx.beginPath();
      ctx.moveTo(x, -H * 0.62);
      ctx.bezierCurveTo(x + 6, -H * 0.2, x - 5, H * 0.05, x + 3, H * 0.22);
      ctx.stroke();
    }
    // spine stripe
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(-L * 0.45, -H * 0.5);
    ctx.quadraticCurveTo(0, -H * 0.58, L * 0.3, -H * 0.5);
    ctx.stroke();
  } else if (pt === 'calico') {
    const blobs = [[-L * 0.28, -H * 0.3, L * 0.2, H * 0.35, s.pattern.c], [L * 0.1, -H * 0.42, L * 0.16, H * 0.28, s.pattern.c2], [-L * 0.05, -H * 0.05, L * 0.1, H * 0.16, s.pattern.c], [L * 0.32, -H * 0.3, L * 0.09, H * 0.16, s.pattern.c]];
    for (const [x, y, rx, ry, c] of blobs) {
      ctx.fillStyle = c;
      ctx.beginPath();
      for (let i = 0; i <= 12; i++) {
        const a = (i / 12) * TAU;
        const rr = 1 + hash(i * 7 + (x | 0)) * 0.3;
        ctx.lineTo(x + Math.cos(a) * rx * rr, y + Math.sin(a) * ry * rr);
      }
      ctx.fill();
    }
  } else if (pt === 'points') {
    const pg = ctx.createRadialGradient(-L * 0.5, -H * 0.1, 2, -L * 0.5, -H * 0.1, L * 0.35);
    pg.addColorStop(0, alpha(s.pattern.c, 0.45));
    pg.addColorStop(1, alpha(s.pattern.c, 0));
    ctx.fillStyle = pg;
    ctx.fillRect(-L, -H, L * 2, H * 2);
  } else if (pt === 'sheen') {
    ctx.strokeStyle = alpha(s.pattern.c, 0.45);
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-L * 0.4, -H * 0.3);
    ctx.quadraticCurveTo(0, -H * 0.48, L * 0.35, -H * 0.3);
    ctx.stroke();
  }
  // rim light and a soft core shadow
  ctx.strokeStyle = alpha('#ffffff', 0.22);
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-L * 0.38, -H * 0.4);
  ctx.quadraticCurveTo(0, -H * 0.55, L * 0.3, -H * 0.45);
  ctx.stroke();
  ctx.fillStyle = alpha('#000000', 0.1);
  ellipse(ctx, -L * 0.08, H * 0.62, L * 0.5, H * 0.22);
  ctx.fill();
  // fur texture: tiny strokes
  ctx.strokeStyle = alpha(s.line, 0.18);
  ctx.lineWidth = 1.1;
  for (let i = 0; i < 26; i++) {
    const x = (hash(i * 13 + 5) - 0.5) * L * 0.9, y = (hash(i * 29 + 3) - 0.5) * H * 0.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - 4, y + 2.5);
    ctx.stroke();
  }
  ctx.restore();
  // chest fluff tuft
  ctx.fillStyle = pt === 'tuxedo' ? s.pattern.c : s.belly;
  ctx.strokeStyle = s.line;
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.moveTo(L * 0.5, -H * 0.05);
  ctx.lineTo(L * 0.58, H * 0.05);
  ctx.lineTo(L * 0.52, H * 0.12);
  ctx.lineTo(L * 0.58, H * 0.22);
  ctx.lineTo(L * 0.47, H * 0.3);
  ctx.stroke();
  // puffed fur spikes along the back
  if (r.puff > 0.1) {
    ctx.beginPath();
    for (let i = 0; i <= 10; i++) {
      const u = i / 10;
      const x = lerp(-L * 0.45, L * 0.3, u);
      const y = -H * 0.55 - (r.arch || 0) * Math.sin(u * Math.PI) - 2;
      ctx.moveTo(x - 3, y + 2);
      ctx.lineTo(x + 1, y - 7 * r.puff);
      ctx.lineTo(x + 4, y + 2);
    }
    ctx.fillStyle = s.fur;
    ctx.fill();
    ctx.stroke();
  }
}

function drawCollar(ctx, s, r, lw) {
  if (!s.collar) return;
  const L = r.L * r.stretch, H = r.H;
  ctx.save();
  ctx.translate(L * 0.44, -H * 0.2);
  ctx.rotate(-0.35);
  ctx.beginPath();
  ctx.ellipse(0, 0, 6, H * 0.48, 0, -Math.PI / 2, Math.PI / 2);
  ctx.lineWidth = 6;
  ctx.strokeStyle = s.line;
  ctx.stroke();
  ctx.lineWidth = 4;
  ctx.strokeStyle = s.collar;
  ctx.stroke();
  // bell
  const bx = 5, by = H * 0.48;
  const bg = ctx.createRadialGradient(bx - 2, by - 2, 0.5, bx, by, 6);
  bg.addColorStop(0, '#fff8c8');
  bg.addColorStop(0.5, '#f2c533');
  bg.addColorStop(1, '#a8740e');
  ctx.beginPath();
  ctx.arc(bx, by + 2, 5, 0, TAU);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.lineWidth = lw;
  ctx.strokeStyle = '#5a3c08';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(bx - 4, by + 2); ctx.lineTo(bx + 4, by + 2);
  ctx.moveTo(bx, by + 3); ctx.lineTo(bx, by + 6);
  ctx.stroke();
  ctx.restore();
}

// --- the head -------------------------------------------------------------------

function drawEar(ctx, s, r, x, near, lw) {
  const R = r.R;
  const flat = r.ears; // -1 flat .. 1 pricked
  ctx.save();
  ctx.translate(x, -R * 0.62);
  ctx.rotate((near ? 0.28 : -0.32) + (flat < 0 ? -flat * (near ? 0.9 : -0.9) : 0) + Math.sin(r.t * 0.7 + x) * 0.03);
  const h = R * (0.82 - Math.max(0, -flat) * 0.25) * (r.k ? 1.05 : 1);
  const w = R * 0.42;
  const pt = s.pattern.type;
  const col = pt === 'points' ? s.pattern.c : pt === 'calico' ? (near ? s.pattern.c : s.pattern.c2) : near ? s.fur : s.furDark;
  ctx.beginPath();
  ctx.moveTo(-w, 4);
  ctx.quadraticCurveTo(-w * 0.55, -h * 0.6, -w * 0.08, -h);
  ctx.quadraticCurveTo(w * 0.15, -h * 1.02, w * 0.25, -h * 0.9);
  ctx.quadraticCurveTo(w * 0.85, -h * 0.4, w, 4);
  ctx.closePath();
  outlineFill(ctx, col, s.line, lw * 2);
  // inner ear
  ctx.beginPath();
  ctx.moveTo(-w * 0.55, 0);
  ctx.quadraticCurveTo(-w * 0.35, -h * 0.55, -w * 0.02, -h * 0.8);
  ctx.quadraticCurveTo(w * 0.5, -h * 0.4, w * 0.6, 0);
  ctx.closePath();
  const ig = ctx.createLinearGradient(0, 0, 0, -h);
  ig.addColorStop(0, shade(s.innerEar, -0.15));
  ig.addColorStop(1, s.innerEar);
  ctx.fillStyle = near ? ig : shade(s.innerEar, -0.25);
  ctx.fill();
  // ear fur tufts
  ctx.strokeStyle = alpha(pt === 'black' ? '#ffffff' : '#ffffff', 0.85);
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const yy = -h * (0.1 + i * 0.12);
    ctx.moveTo(-w * 0.4 + i * 3, yy);
    ctx.lineTo(-w * 0.05 + i * 2, yy - h * 0.18);
  }
  ctx.stroke();
  ctx.restore();
}

function drawEye(ctx, s, r, x, y, rx, ry, near, col) {
  const e = r.eye;
  const open = clamp(e.open, 0, 1.2);
  ctx.save();
  ctx.translate(x, y);
  if (open < 0.08) {
    // closed: a happy arc or a sleepy line
    ctx.strokeStyle = s.line;
    ctx.lineWidth = r.lw * 1.6;
    ctx.beginPath();
    if (e.happy > 0.3 || r.zzz) ctx.arc(0, ry * 0.2, rx * 0.8, Math.PI * 1.1, Math.PI * 1.9);
    else { ctx.moveTo(-rx, 0); ctx.quadraticCurveTo(0, ry * 0.4, rx, 0); }
    ctx.stroke();
    ctx.restore();
    return;
  }
  if (e.happy > 0.85 && r.mouth !== 'o') {
    // ^ ^ happy eyes
    ctx.strokeStyle = s.line;
    ctx.lineWidth = r.lw * 1.9;
    ctx.beginPath();
    ctx.moveTo(-rx * 0.9, ry * 0.25);
    ctx.quadraticCurveTo(0, -ry * 0.9, rx * 0.9, ry * 0.25);
    ctx.stroke();
    ctx.restore();
    return;
  }
  const oy = ry * open;
  // eye socket shadow
  ctx.fillStyle = alpha(s.line, 0.15);
  ellipse(ctx, 0, 1, rx * 1.15, oy * 1.12);
  ctx.fill();
  // sclera
  ellipse(ctx, 0, 0, rx, oy);
  ctx.fillStyle = '#fffdf6';
  ctx.fill();
  ctx.save();
  ctx.clip();
  // iris with a radial gradient
  const lx = (e.look - 0.5) * rx * 0.55 + (near ? rx * 0.08 : 0);
  const ly = e.lookY * ry * 0.3;
  const ir = rx * 0.86;
  const ig = ctx.createRadialGradient(lx, ly, ir * 0.1, lx, ly, ir);
  ig.addColorStop(0, shade(col, 0.45));
  ig.addColorStop(0.55, col);
  ig.addColorStop(1, shade(col, -0.45));
  ctx.fillStyle = ig;
  ellipse(ctx, lx, ly, ir, ry * 0.95);
  ctx.fill();
  // iris fibres
  ctx.strokeStyle = alpha(shade(col, -0.3), 0.5);
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    ctx.moveTo(lx + Math.cos(a) * ir * 0.35, ly + Math.sin(a) * ry * 0.35);
    ctx.lineTo(lx + Math.cos(a) * ir * 0.85, ly + Math.sin(a) * ry * 0.85);
  }
  ctx.stroke();
  // pupil: a slit when calm, a full moon when hunting
  const pw = lerp(rx * 0.14, rx * 0.66, clamp(e.pupil, 0, 1));
  ctx.fillStyle = '#0d0a12';
  ellipse(ctx, lx, ly, pw, ry * lerp(0.82, 0.7, e.pupil));
  ctx.fill();
  // highlights
  ctx.fillStyle = '#ffffff';
  ellipse(ctx, lx - rx * 0.28, ly - ry * 0.35, rx * 0.26, ry * 0.2, -0.4);
  ctx.fill();
  ellipse(ctx, lx + rx * 0.28, ly + ry * 0.38, rx * 0.11, ry * 0.08);
  ctx.fill();
  // upper lid shade
  ctx.fillStyle = alpha(s.line, 0.18);
  ellipse(ctx, 0, -oy * 1.1, rx * 1.2, oy * 0.55);
  ctx.fill();
  ctx.restore();
  // outline and lash line
  ctx.strokeStyle = s.line;
  ctx.lineWidth = r.lw * 1.1;
  ellipse(ctx, 0, 0, rx, oy);
  ctx.stroke();
  ctx.lineWidth = r.lw * 2.2;
  ctx.beginPath();
  ctx.ellipse(0, 0, Math.abs(rx), Math.abs(oy), 0, Math.PI * 1.08, Math.PI * 1.92);
  ctx.stroke();
  // lids for anger / sadness
  if (e.angry > 0.05 || e.sad > 0.05) {
    ctx.fillStyle = r.lidCol;
    ctx.beginPath();
    const tilt = (e.angry - e.sad) * (near ? 1 : -1);
    ctx.moveTo(-rx * 1.3, -oy * 1.3 - tilt * oy * 0.3);
    ctx.lineTo(rx * 1.3, -oy * 1.3 + tilt * oy * 0.3);
    ctx.lineTo(rx * 1.3, -oy * (1 - 0.7 * Math.max(e.angry, e.sad)) + tilt * oy * 0.6);
    ctx.lineTo(-rx * 1.3, -oy * (1 - 0.7 * Math.max(e.angry, e.sad)) - tilt * oy * 0.6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = s.line;
    ctx.lineWidth = r.lw * 1.6;
    ctx.beginPath();
    ctx.moveTo(-rx * 1.1, -oy * (1 - 0.7 * Math.max(e.angry, e.sad)) - tilt * oy * 0.6);
    ctx.lineTo(rx * 1.1, -oy * (1 - 0.7 * Math.max(e.angry, e.sad)) + tilt * oy * 0.6);
    ctx.stroke();
  }
  ctx.restore();
}

function drawMouth(ctx, s, r, mx, my, lw) {
  const R = r.R;
  const m = r.mouth;
  ctx.strokeStyle = s.line;
  ctx.lineWidth = lw * 1.3;
  ctx.lineCap = 'round';
  if (m === 'open' || m === 'hiss' || m === 'o' || m === 'pant' || m === 'grin') {
    const w = m === 'o' ? R * 0.14 : m === 'grin' ? R * 0.3 : R * 0.22;
    const h = m === 'o' ? R * 0.2 : m === 'pant' ? R * 0.2 : m === 'grin' ? R * 0.18 : R * 0.3;
    ctx.beginPath();
    if (m === 'grin') {
      ctx.moveTo(mx - w, my);
      ctx.quadraticCurveTo(mx, my + h * 0.2, mx + w, my - h * 0.2);
      ctx.quadraticCurveTo(mx + w * 0.2, my + h * 1.6, mx - w, my);
    } else {
      ctx.ellipse(mx, my + h * 0.55, w, h, 0, 0, TAU);
    }
    ctx.fillStyle = '#6e1f2e';
    ctx.fill();
    ctx.save();
    ctx.clip();
    // tongue
    ctx.fillStyle = '#ef7d8f';
    ellipse(ctx, mx + w * 0.1, my + h * 1.35, w * 0.8, h * 0.6);
    ctx.fill();
    ctx.restore();
    ctx.stroke();
    if (m === 'pant') {
      // tongue hanging out
      ctx.fillStyle = '#ef7d8f';
      ctx.beginPath();
      ctx.ellipse(mx + w * 0.3, my + h * 1.5, w * 0.45, h * 0.75, 0.2, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(mx + w * 0.3, my + h * 1.0);
      ctx.lineTo(mx + w * 0.35, my + h * 1.8);
      ctx.lineWidth = lw * 0.6;
      ctx.stroke();
    }
    if (m === 'hiss' || m === 'open' || m === 'grin') {
      // fangs
      ctx.fillStyle = '#ffffff';
      ctx.lineWidth = lw * 0.6;
      for (const fx of [-w * 0.55, w * 0.55]) {
        ctx.beginPath();
        ctx.moveTo(mx + fx - 2.2, my + 0.5);
        ctx.lineTo(mx + fx, my + 5.5);
        ctx.lineTo(mx + fx + 2.2, my + 0.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }
    return;
  }
  // closed / smile: the classic w
  const sm = m === 'smile' ? 1 : 0;
  ctx.beginPath();
  ctx.moveTo(mx, my - 3);
  ctx.lineTo(mx, my);
  ctx.moveTo(mx - R * 0.2, my - 1 + sm * -2);
  ctx.quadraticCurveTo(mx - R * 0.1, my + 4 + sm * 3, mx, my);
  ctx.quadraticCurveTo(mx + R * 0.1, my + 4 + sm * 3, mx + R * 0.2, my - 1 + sm * -2);
  ctx.stroke();
}

function drawHead(ctx, s, r, lw) {
  const R = r.R;
  const pt = s.pattern.type;
  const t = r.t;
  // far ear
  drawEar(ctx, s, r, -R * 0.42, false, lw);
  // head shape with cheek fluff
  ctx.beginPath();
  const n = 28;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * TAU;
    let rr = R;
    const sn = Math.sin(a);
    if (sn > 0.25) rr *= 1 + 0.1 * sn; // full cheeks
    const tuft = sn > 0.35 && Math.abs(Math.cos(a)) > 0.35 ? (i % 2 ? 0.07 : -0.01) : 0;
    rr *= 1 + tuft + r.puff * (i % 2 ? 0.06 : 0);
    const x = Math.cos(a) * rr * 1.08, y = sn * rr * 0.92;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.lineWidth = lw * 2;
  ctx.strokeStyle = s.line;
  ctx.lineJoin = 'round';
  ctx.stroke();
  const hg = ctx.createRadialGradient(-R * 0.3, -R * 0.45, R * 0.1, 0, 0, R * 1.2);
  hg.addColorStop(0, s.furLight);
  hg.addColorStop(0.6, s.fur);
  hg.addColorStop(1, s.furDark);
  ctx.fillStyle = hg;
  ctx.fill();
  ctx.save();
  ctx.clip();
  // face markings
  if (pt === 'points') {
    const mg = ctx.createRadialGradient(R * 0.45, R * 0.25, R * 0.05, R * 0.35, R * 0.2, R * 0.85);
    mg.addColorStop(0, s.pattern.c);
    mg.addColorStop(0.55, alpha(s.pattern.c, 0.85));
    mg.addColorStop(1, alpha(s.pattern.c, 0));
    ctx.fillStyle = mg;
    ctx.fillRect(-R * 2, -R * 2, R * 4, R * 4);
  } else if (pt === 'tuxedo') {
    ctx.fillStyle = s.pattern.c;
    ctx.beginPath();
    ctx.moveTo(R * 0.34, -R * 0.2);
    ctx.quadraticCurveTo(R * 0.15, R * 0.3, -R * 0.2, R * 1.1);
    ctx.lineTo(R * 1.3, R * 1.1);
    ctx.quadraticCurveTo(R * 0.6, R * 0.3, R * 0.34, -R * 0.2);
    ctx.fill();
  } else if (pt === 'calico') {
    ctx.fillStyle = s.pattern.c2;
    ellipse(ctx, -R * 0.55, -R * 0.45, R * 0.6, R * 0.5, 0.4);
    ctx.fill();
    ctx.fillStyle = s.pattern.c;
    ellipse(ctx, R * 0.85, -R * 0.55, R * 0.45, R * 0.4, -0.4);
    ctx.fill();
  } else if (pt === 'tabby' || pt === 'mackerel') {
    // the famous M on the forehead and cheek stripes
    ctx.strokeStyle = alpha(s.pattern.c, s.pattern.faint ? 0.3 : 0.8);
    ctx.lineWidth = 3;
    ctx.beginPath();
    const fx = R * 0.3;
    ctx.moveTo(fx - R * 0.32, -R * 0.4);
    ctx.lineTo(fx - R * 0.2, -R * 0.75);
    ctx.lineTo(fx, -R * 0.5);
    ctx.lineTo(fx + R * 0.2, -R * 0.75);
    ctx.lineTo(fx + R * 0.32, -R * 0.4);
    ctx.moveTo(fx, -R * 0.5);
    ctx.lineTo(fx, -R * 0.95);
    ctx.stroke();
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      ctx.moveTo(-R * 0.95, R * (0.05 + i * 0.16));
      ctx.quadraticCurveTo(-R * 0.6, R * (0.0 + i * 0.16), -R * 0.38, R * (0.12 + i * 0.12));
    }
    ctx.stroke();
  } else if (pt === 'mackerel' || pt === 'sheen') {
    ctx.strokeStyle = alpha(s.pattern.c, 0.4);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(-R * 0.2, -R * 0.2, R * 0.8, -2.4, -1.4);
    ctx.stroke();
  }
  ctx.restore();
  // muzzle puffs
  const mx = R * 0.52, my = R * 0.3;
  ctx.fillStyle = s.muzzle;
  ctx.strokeStyle = alpha(s.line, 0.55);
  ctx.lineWidth = lw * 0.8;
  for (const [ox, rr] of [[-R * 0.17, R * 0.24], [R * 0.17, R * 0.24]]) {
    ellipse(ctx, mx + ox, my + R * 0.06, rr, rr * 0.8);
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = s.muzzle;
  ellipse(ctx, mx, my + R * 0.06, R * 0.3, R * 0.17);
  ctx.fill();
  // whisker dots
  ctx.fillStyle = alpha(s.line, 0.55);
  for (let i = 0; i < 3; i++) {
    for (const sx of [-1, 1]) {
      ellipse(ctx, mx + sx * R * (0.13 + i * 0.06), my + R * (0.04 + i * 0.05), 0.9, 0.9);
      ctx.fill();
    }
  }
  // blush
  if (r.blush > 0) {
    ctx.fillStyle = alpha('#ff7f9f', 0.35 * r.blush);
    ellipse(ctx, -R * 0.15, R * 0.3, R * 0.2, R * 0.12);
    ctx.fill();
    ellipse(ctx, R * 0.92, R * 0.22, R * 0.16, R * 0.1);
    ctx.fill();
  }
  // eyes (3/4 view: both visible, the far one smaller)
  const ey = -R * 0.06;
  r.lidCol = s.fur;
  const eyes2 = s.eyes2 || s.eyes;
  drawEye(ctx, s, r, R * 0.02, ey, R * 0.25, R * 0.29, false, eyes2);
  drawEye(ctx, s, r, R * 0.68, ey, R * 0.27, R * 0.31, true, s.eyes);
  // brows
  const e = r.eye;
  ctx.strokeStyle = s.line;
  ctx.lineWidth = lw * 1.5;
  ctx.lineCap = 'round';
  const browY = ey - R * 0.42 - (e.open > 1 ? 4 : 0);
  const tilt = e.angry * 5 - e.sad * 4;
  ctx.beginPath();
  ctx.moveTo(-R * 0.15, browY - tilt * 0.4);
  ctx.quadraticCurveTo(R * 0.03, browY - 3, R * 0.2, browY + tilt);
  ctx.moveTo(R * 0.5, browY + tilt);
  ctx.quadraticCurveTo(R * 0.7, browY - 3, R * 0.88, browY - tilt * 0.4);
  ctx.stroke();
  // nose
  ctx.beginPath();
  ctx.moveTo(mx - R * 0.1, my - R * 0.1);
  ctx.quadraticCurveTo(mx, my - R * 0.15, mx + R * 0.1, my - R * 0.1);
  ctx.quadraticCurveTo(mx + R * 0.02, my + R * 0.02, mx, my + R * 0.02);
  ctx.quadraticCurveTo(mx - R * 0.02, my + R * 0.02, mx - R * 0.1, my - R * 0.1);
  ctx.closePath();
  ctx.fillStyle = s.nose;
  ctx.fill();
  ctx.lineWidth = lw * 0.8;
  ctx.stroke();
  ctx.fillStyle = alpha('#ffffff', 0.6);
  ellipse(ctx, mx - R * 0.03, my - R * 0.09, R * 0.035, R * 0.02);
  ctx.fill();
  drawMouth(ctx, s, r, mx, my + R * 0.06, lw);
  // whiskers (they twitch)
  ctx.strokeStyle = alpha(pt === 'black' || pt === 'tuxedo' ? '#e8e8f0' : '#ffffff', 0.95);
  ctx.lineWidth = lw * 0.7;
  const w = r.whisk;
  ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const a = -0.22 + i * 0.2 + w;
    ctx.moveTo(mx + R * 0.25, my + R * 0.08 + i * 2);
    ctx.quadraticCurveTo(mx + R * 0.7, my + R * 0.05 + i * 3 + Math.sin(a) * R * 0.4, mx + R * 1.15, my + Math.sin(a) * R * 0.9);
  }
  for (let i = 0; i < 2; i++) {
    ctx.moveTo(mx - R * 0.25, my + R * 0.08 + i * 3);
    ctx.quadraticCurveTo(mx - R * 0.55, my + R * 0.02 + i * 4, mx - R * 0.85, my - R * 0.08 + i * 7 - w * 10);
  }
  ctx.stroke();
  ctx.strokeStyle = alpha(s.line, 0.35);
  ctx.lineWidth = lw * 0.5;
  ctx.stroke();
  // near ear on top
  drawEar(ctx, s, r, R * 0.48, true, lw);
  drawHat(ctx, s, r, lw);
  // zzz
  if (r.zzz) {
    ctx.fillStyle = alpha('#ffffff', 0.9);
    ctx.font = `bold ${R * 0.5}px "Lilita One", sans-serif`;
    for (let i = 0; i < 3; i++) {
      const u = (t * 0.5 + i / 3) % 1;
      ctx.globalAlpha = Math.sin(u * Math.PI);
      ctx.fillText('z', R * 0.8 + u * R * 0.8, -R * 0.9 - u * R * 1.4);
    }
    ctx.globalAlpha = 1;
  }
}

function drawHat(ctx, s, r, lw) {
  const R = r.R;
  if (!s.hat) return;
  ctx.save();
  if (s.hat === 'bow') {
    ctx.translate(R * 0.9, -R * 0.68);
    ctx.fillStyle = s.hatColor || '#ff5d8f';
    ctx.strokeStyle = s.line;
    ctx.lineWidth = lw;
    for (const sx of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(sx * 12, -12, sx * 14, 0);
      ctx.quadraticCurveTo(sx * 12, 10, 0, 0);
      ctx.fill();
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, 0, 3.5, 0, TAU);
    ctx.fill();
    ctx.stroke();
  } else if (s.hat === 'party') {
    ctx.translate(R * 0.15, -R * 0.9);
    ctx.rotate(-0.2);
    ctx.beginPath();
    ctx.moveTo(-R * 0.35, 0);
    ctx.lineTo(0, -R * 1.0);
    ctx.lineTo(R * 0.35, 0);
    ctx.closePath();
    ctx.fillStyle = s.hatColor || '#6ad1ff';
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = '#ffe14d';
    ctx.lineWidth = 4;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(-R, -i * R * 0.28);
      ctx.lineTo(R, -i * R * 0.28 - R * 0.3);
      ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = s.line;
    ctx.lineWidth = lw;
    ctx.stroke();
    ctx.fillStyle = '#ff5d8f';
    ctx.beginPath();
    ctx.arc(0, -R * 1.0, 4, 0, TAU);
    ctx.fill();
    ctx.stroke();
  } else if (s.hat === 'bandana') {
    ctx.translate(R * 0.3, -R * 0.55);
    ctx.rotate(-0.15);
    ctx.fillStyle = s.hatColor || '#d33a3a';
    ctx.strokeStyle = s.line;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(-R * 1.05, R * 0.1);
    ctx.quadraticCurveTo(0, -R * 0.55, R * 1.0, R * 0.05);
    ctx.quadraticCurveTo(0, -R * 0.15, -R * 1.05, R * 0.1);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-R * 1.0, R * 0.1);
    ctx.lineTo(-R * 1.45, R * 0.35 + Math.sin(r.t * 6) * 3);
    ctx.lineTo(-R * 1.2, R * 0.0);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(-R * 0.55 + i * R * 0.38, -R * 0.12 - Math.sin(i) * 2, 1.6, 0, TAU);
      ctx.fill();
    }
  } else if (s.hat === 'shades') {
    ctx.translate(R * 0.35, -R * 0.08);
    ctx.fillStyle = '#121218';
    ctx.strokeStyle = '#000';
    ctx.lineWidth = lw;
    for (const ex of [-R * 0.33, R * 0.33]) {
      ctx.beginPath();
      ctx.ellipse(ex, 0, R * 0.3, R * 0.22, 0, 0, TAU);
      ctx.fill();
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(-R * 0.05, -2); ctx.lineTo(R * 0.05, -2);
    ctx.moveTo(-R * 0.62, -3); ctx.lineTo(-R * 1.0, -6);
    ctx.stroke();
    ctx.fillStyle = alpha('#ffffff', 0.5);
    ellipse(ctx, R * 0.23, -R * 0.06, R * 0.08, R * 0.04, -0.4);
    ctx.fill();
  } else if (s.hat === 'crown') {
    ctx.translate(R * 0.25, -R * 0.88);
    ctx.rotate(-0.12);
    ctx.beginPath();
    ctx.moveTo(-R * 0.45, 0);
    ctx.lineTo(-R * 0.5, -R * 0.45);
    ctx.lineTo(-R * 0.22, -R * 0.2);
    ctx.lineTo(0, -R * 0.55);
    ctx.lineTo(R * 0.22, -R * 0.2);
    ctx.lineTo(R * 0.5, -R * 0.45);
    ctx.lineTo(R * 0.45, 0);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, -R * 0.55, 0, 0);
    g.addColorStop(0, '#fff3a0');
    g.addColorStop(1, '#d59b16');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = '#6b4a06';
    ctx.lineWidth = lw;
    ctx.stroke();
    ctx.fillStyle = '#e8344e';
    ctx.beginPath();
    ctx.arc(0, -R * 0.12, 3, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

// --- assembling the cat ----------------------------------------------------------

/**
 * Draw a cat. pose: { action, t, walk, actionT, vz, mood, pupil, mouth, lookAt }.
 * Actions: idle, walk, run, sprint, crouch, pounce, swat, sit, beg, meow,
 * roll, backflip, highfive, celebrate, dance, hurt, startled, tired, sleep.
 */
export function drawCat(ctx, spec, pose = {}) {
  const s = prepare(spec);
  const r = rig(s, pose);
  r.t = pose.t || 0;
  const lw = (s.kitten ? 1.5 : 1.3) / s.size;
  r.lw = lw;
  ctx.save();
  ctx.scale(s.size, s.size);
  if (pose.flash) ctx.filter = 'brightness(1.8)';
  ctx.translate(0, -r.liftZ);
  if (r.spin) {
    // rotate around the body centre
    ctx.translate(r.bx, r.by);
    ctx.rotate(r.spin);
    ctx.translate(-r.bx, -r.by);
  }
  const L = r.legs;
  const rotated = (fn) => {
    ctx.save();
    ctx.translate(r.bx, r.by);
    ctx.rotate(r.rot);
    fn();
    ctx.restore();
  };
  // far legs, tail, body, near legs, head
  if (L.bf) drawLeg(ctx, s, L.bf, true, lw, r);
  if (L.ff && !r.upright) drawLeg(ctx, s, L.ff, true, lw, r);
  rotated(() => {
    drawTail(ctx, s, r, r.t, lw);
    drawBody(ctx, s, r, lw);
  });
  if (L.haunch) {
    // folded hind leg seen from the side
    const h = L.bn;
    ctx.save();
    ctx.translate(h.ax + 6, h.ay + 2);
    ctx.rotate(-0.5);
    ellipse(ctx, 0, 0, r.L * 0.25, r.H * 0.4);
    ctx.lineWidth = lw * 2;
    ctx.strokeStyle = s.line;
    ctx.stroke();
    const hg = ctx.createRadialGradient(-4, -6, 2, 0, 0, r.L * 0.26);
    hg.addColorStop(0, s.furLight);
    hg.addColorStop(1, s.pattern.type === 'points' ? mix(s.fur, s.pattern.c, 0.35) : s.fur);
    ctx.fillStyle = hg;
    ctx.fill();
    ctx.save();
    ctx.clip();
    if (s.pattern.type === 'tabby' || s.pattern.type === 'mackerel') {
      ctx.strokeStyle = alpha(s.pattern.c, s.pattern.faint ? 0.3 : 0.7);
      ctx.lineWidth = 4;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(-4, 4, 8 + i * 6, -2.4, -0.6);
        ctx.stroke();
      }
    } else if (s.pattern.type === 'calico') {
      ctx.fillStyle = s.pattern.c;
      ellipse(ctx, -6, -8, 10, 8);
      ctx.fill();
    }
    ctx.restore();
    ctx.restore();
    // paw in front of the haunch
    ctx.save();
    ctx.translate(h.px, h.py - h.r3 * 0.45);
    ellipse(ctx, 1.5, 0, h.r3 * 1.4, h.r3 * 0.8);
    const pc = s.pattern.type === 'tuxedo' ? s.pattern.c : s.pattern.type === 'points' ? s.pattern.c : s.pattern.type === 'calico' ? '#fff' : s.fur;
    outlineFill(ctx, pc, s.line, lw * 1.6);
    ctx.restore();
  } else if (L.bn) drawLeg(ctx, s, L.bn, false, lw, r);
  if (L.ff && r.upright) drawLeg(ctx, s, L.ff, true, lw, r);
  if (L.fn && !r.frontOver) drawLeg(ctx, s, L.fn, false, lw, r);
  rotated(() => {
    drawCollar(ctx, s, r, lw);
    const neckX = r.L * r.stretch * 0.42, neckY = -r.H * 0.42;
    ctx.translate(neckX + r.hx, neckY + r.hy);
    ctx.rotate(-r.rot + r.hrot);
    ctx.translate(r.R * 0.25, -r.R * 0.35);
    ctx.scale(r.hscale, r.hscale);
    drawHead(ctx, s, r, lw);
  });
  if (L.fn && r.frontOver) drawLeg(ctx, s, L.fn, false, lw, r);
  ctx.restore();
}

/** A small head-only portrait (for HUD and menus), centred at 0,0, radius ~30. */
export function drawCatPortrait(ctx, spec, t = 0, mood) {
  const s = prepare(spec);
  const r = rig(s, { action: 'idle', t, mood });
  r.t = t;
  r.lw = 1.3;
  ctx.save();
  ctx.translate(-r.R * 0.3, r.R * 0.15);
  drawHead(ctx, s, r, 1.3);
  ctx.restore();
}

/** The model-space bounds of a cat (for hit boxes and labels). */
export function catHeight(spec) {
  const s = prepare(spec);
  return (s.kitten ? 70 : 100) * s.size;
}
