// Humans, pets, wild animals and the mechanical megaboss. Like the raccoons,
// they are posed vector drawings, so they can run, shriek, swing brooms and
// fall over in any direction.

import { TAU, clamp, lerp, rng, shade, mix, rgba, capsule, furEllipse, rrect } from '../util.js';
import { star } from './raccoon.js';

const OUT = '#221c22';

function shadow(ctx, w) {
  ctx.save();
  ctx.scale(1, 0.2);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, w);
  g.addColorStop(0, 'rgba(0,0,0,0.32)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, w, 0, TAU); ctx.fill();
  ctx.restore();
}

// ---------------------------------------------------------------------------
// humans

export const HUMANS = {
  homeowner: { skin: '#f2c7a5', hair: '#7a4b2a', style: 'curlers', top: '#f5a3c7', robe: true, bottom: '#f5a3c7', shoe: '#ff8fb8', item: 'broom' },
  dad: { skin: '#e8b48f', hair: '#3b2a20', style: 'bald', top: '#ffffff', bottom: '#5a6b8c', shoe: '#5a3d2b', item: 'spatula', apron: '#c0392b', belly: 1.25 },
  mailman: { skin: '#c68a62', hair: '#2a1d18', style: 'short', top: '#3d6fb5', bottom: '#2b4c7e', shoe: '#222', item: 'bag', cap: '#2b4c7e' },
  chef: { skin: '#f0c19a', hair: '#222', style: 'mustache', top: '#fafafa', bottom: '#333', shoe: '#222', item: 'cleaver', chef: true, belly: 1.2 },
  guard: { skin: '#8d5a3b', hair: '#111', style: 'short', top: '#2c3e50', bottom: '#1f2a36', shoe: '#111', item: 'flashlight', cap: '#1f2a36', badge: true },
  kid: { skin: '#f3c9a8', hair: '#e0a030', style: 'messy', top: '#e74c3c', stripes: '#ffffff', bottom: '#3d5a99', shoe: '#e74c3c', item: 'none', small: 0.68 },
  jogger: { skin: '#d9a07a', hair: '#c0392b', style: 'pony', top: '#2ecc71', bottom: '#222', shoe: '#fff', item: 'none', headband: '#fff' },
  janitor: { skin: '#b07b58', hair: '#777', style: 'short', top: '#7f8c5a', bottom: '#5d6b40', shoe: '#333', item: 'mop', cap: '#5d6b40' },
  teacher: { skin: '#f1c6a0', hair: '#a0522d', style: 'bob', top: '#8e44ad', bottom: '#4a2a5a', shoe: '#222', item: 'books', glasses: true },
  pizza: { skin: '#e0ac85', hair: '#222', style: 'short', top: '#e74c3c', bottom: '#333', shoe: '#222', item: 'pizza', cap: '#e74c3c' },
  gary: { skin: '#f0b890', hair: '#6b3a1e', style: 'mustache', top: '#b59a5a', bottom: '#6b5a3a', shoe: '#3a2a1a', item: 'net', cap: '#6b5a3a', badge: true, belly: 1.15 },
  mayor: { skin: '#f4c9a3', hair: '#ddd', style: 'combover', top: '#1d2b4f', bottom: '#1d2b4f', shoe: '#111', item: 'none', sash: '#c0392b', tophat: true, belly: 1.3 },
  driver: { skin: '#d9a07a', hair: '#555', style: 'short', top: '#f39c12', bottom: '#333', shoe: '#222', item: 'none', vest: '#f1c40f' },
};

function humanPose(anim, t, o) {
  const P = { lean: 0, bob: 0, legs: [0, 0], knees: [0.1, 0.1], arms: [{ sh: 0.15, el: 0.2 }, { sh: -0.1, el: 0.25 }], face: 'neutral', mouth: 0, rot: 0, hairUp: 0, jx: 0 };
  switch (anim) {
    case 'walk': case 'patrol': {
      const ph = t * TAU * 1.3;
      P.legs = [Math.sin(ph) * 0.45, -Math.sin(ph) * 0.45];
      P.knees = [Math.max(0, Math.cos(ph)) * 0.6 + 0.05, Math.max(0, -Math.cos(ph)) * 0.6 + 0.05];
      P.arms = [{ sh: -Math.sin(ph) * 0.4, el: 0.3 }, { sh: Math.sin(ph) * 0.4, el: 0.3 }];
      P.bob = -Math.abs(Math.cos(ph)) * 3;
      break;
    }
    case 'run': case 'chase': {
      const ph = t * TAU * 2.3;
      P.legs = [Math.sin(ph) * 0.85, -Math.sin(ph) * 0.85];
      P.knees = [Math.max(0, Math.cos(ph)) * 1.3 + 0.1, Math.max(0, -Math.cos(ph)) * 1.3 + 0.1];
      P.arms = anim === 'chase' ? [{ sh: 1.5 + Math.sin(ph) * 0.15, el: 0.1 }, { sh: 1.35 - Math.sin(ph) * 0.15, el: 0.2 }] : [{ sh: -Math.sin(ph) * 0.9, el: 1.3 }, { sh: Math.sin(ph) * 0.9, el: 1.3 }];
      P.bob = -Math.abs(Math.cos(ph)) * 7;
      P.lean = 0.22;
      P.face = anim === 'chase' ? 'angry' : 'scared';
      P.mouth = 0.6;
      break;
    }
    case 'flee': {
      const ph = t * TAU * 2.6;
      P.legs = [Math.sin(ph) * 0.9, -Math.sin(ph) * 0.9];
      P.knees = [Math.max(0, Math.cos(ph)) * 1.3 + 0.1, Math.max(0, -Math.cos(ph)) * 1.3 + 0.1];
      P.arms = [{ sh: 2.9 + Math.sin(ph * 2) * 0.3, el: 0.2 }, { sh: 2.7 - Math.sin(ph * 2) * 0.3, el: 0.3 }];
      P.bob = -Math.abs(Math.cos(ph)) * 8;
      P.lean = 0.15;
      P.face = 'scream'; P.mouth = 1; P.hairUp = 1;
      break;
    }
    case 'shocked': {
      P.arms = [{ sh: 2.6, el: 0.3 }, { sh: 2.4, el: 0.4 }];
      P.bob = -Math.abs(Math.sin(t * 10)) * 10;
      P.face = 'scream'; P.mouth = 1; P.hairUp = 1;
      P.lean = -0.12; P.jx = Math.sin(t * 50) * 1.2;
      break;
    }
    case 'angry': {
      P.arms = [{ sh: 2.4 + Math.sin(t * 14) * 0.25, el: 1.2 }, { sh: 0.3, el: -1.6 }];
      P.face = 'angry'; P.mouth = 0.6 + Math.sin(t * 14) * 0.3;
      P.lean = 0.08;
      break;
    }
    case 'swing': {
      const u = clamp((o.actT ?? t) / 0.5, 0, 1);
      const k = u < 0.4 ? -u / 0.4 : Math.min(1, (u - 0.4) / 0.25);
      P.arms = [{ sh: lerp(1.2, 2.9, -Math.min(0, k)) + Math.max(0, k) * 0.2, el: 0.3 }, { sh: lerp(1.0, 2.8, -Math.min(0, k)) + Math.max(0, k) * 0.3, el: 0.4 }];
      if (k > 0) { P.arms[0].sh = lerp(2.9, 0.9, k); P.arms[1].sh = lerp(2.8, 0.8, k); }
      P.lean = k > 0 ? 0.25 * k : -0.1;
      P.face = 'angry'; P.mouth = 0.7;
      P.legs = [0.3, -0.3];
      break;
    }
    case 'stunned': {
      P.lean = Math.sin(t * 3) * 0.12;
      P.arms = [{ sh: 0.6, el: 0.2 }, { sh: -0.5, el: 0.2 }];
      P.face = 'dizzy'; P.mouth = 0.4;
      break;
    }
    case 'ko': {
      P.rot = -1.52; P.face = 'ko';
      P.arms = [{ sh: 2.8, el: 0.1 }, { sh: 2.2, el: 0.2 }];
      break;
    }
    case 'look': {
      P.arms = [{ sh: 2.2, el: 2.0 }, { sh: 0.1, el: 0.2 }];
      P.face = 'suspicious';
      P.lean = 0.05 + Math.sin(t * 1.5) * 0.05;
      break;
    }
    case 'sit': {
      P.legs = [1.5, 1.45]; P.knees = [1.45, 1.5]; P.bob = 42;
      P.arms = [{ sh: 0.9, el: 0.8 }, { sh: 0.8, el: 0.9 }];
      break;
    }
    case 'wave': {
      P.arms = [{ sh: 2.7, el: 0.5 + Math.sin(t * 10) * 0.4 }, { sh: 0.1, el: 0.2 }];
      P.face = 'happy'; P.mouth = 0.5;
      break;
    }
    default: {
      P.bob = Math.sin(t * 1.8) * 1.2;
      P.arms = [{ sh: 0.12 + Math.sin(t * 1.8) * 0.03, el: 0.25 }, { sh: -0.08, el: 0.25 }];
      P.face = o.face || 'neutral';
    }
  }
  if (o.face) P.face = o.face;
  return P;
}

function heldItem(ctx, item, ang, C) {
  ctx.save();
  ctx.rotate(-ang);
  ctx.lineWidth = 2; ctx.strokeStyle = OUT;
  switch (item) {
    case 'broom':
      ctx.fillStyle = '#a0703c'; ctx.fillRect(-2.5, -70, 5, 120); ctx.strokeRect(-2.5, -70, 5, 120);
      ctx.fillStyle = '#e1b54a';
      ctx.beginPath(); ctx.moveTo(-6, 48); ctx.lineTo(6, 48); ctx.lineTo(18, 86); ctx.lineTo(-18, 86); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#b08420'; ctx.lineWidth = 1;
      for (let i = -14; i <= 14; i += 4) { ctx.beginPath(); ctx.moveTo(i * 0.35, 52); ctx.lineTo(i, 85); ctx.stroke(); }
      ctx.fillStyle = '#c0392b'; ctx.fillRect(-7, 46, 14, 6);
      break;
    case 'mop':
      ctx.fillStyle = '#8a8f99'; ctx.fillRect(-2.5, -60, 5, 115); ctx.strokeRect(-2.5, -60, 5, 115);
      ctx.fillStyle = '#e8e2cf';
      for (let i = -5; i <= 5; i++) { ctx.beginPath(); ctx.moveTo(i * 2, 52); ctx.quadraticCurveTo(i * 3.5, 70, i * 4 + Math.sin(i) * 3, 82); ctx.lineWidth = 4; ctx.strokeStyle = '#e8e2cf'; ctx.stroke(); }
      break;
    case 'net':
      ctx.fillStyle = '#c9ccd2'; ctx.fillRect(-2, -40, 4, 130); ctx.strokeRect(-2, -40, 4, 130);
      ctx.strokeStyle = '#555'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(0, 108, 22, 20, 0, 0, TAU); ctx.stroke();
      ctx.strokeStyle = 'rgba(240,240,240,0.8)'; ctx.lineWidth = 1;
      for (let i = -20; i <= 20; i += 6) { ctx.beginPath(); ctx.moveTo(i, 92); ctx.lineTo(i * 0.4, 140); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-20, 100 + (i + 20) * 0.8); ctx.lineTo(20, 100 + (i + 20) * 0.8); ctx.stroke(); }
      break;
    case 'spatula':
      ctx.fillStyle = '#333'; ctx.fillRect(-2, -10, 4, 40);
      ctx.fillStyle = '#bfc5cc'; rrect(ctx, -8, 28, 16, 20, 3); ctx.fill(); ctx.stroke();
      break;
    case 'cleaver':
      ctx.fillStyle = '#5a3d2b'; ctx.fillRect(-3, -4, 6, 24); ctx.strokeRect(-3, -4, 6, 24);
      ctx.fillStyle = '#d5dbe1'; rrect(ctx, -4, 18, 26, 20, 3); ctx.fill(); ctx.stroke();
      break;
    case 'flashlight': {
      ctx.fillStyle = '#222'; rrect(ctx, -4, -6, 8, 30, 3); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffeb99'; ctx.fillRect(-5, 22, 10, 5);
      break;
    }
    case 'pizza':
      ctx.rotate(ang);
      ctx.fillStyle = '#f7f0e0'; ctx.fillRect(-28, -4, 56, 9); ctx.strokeRect(-28, -4, 56, 9);
      ctx.fillStyle = '#e74c3c'; ctx.font = 'bold 7px sans-serif'; ctx.fillText('PIZZA', -12, 3);
      break;
    case 'books':
      ctx.rotate(ang);
      for (let i = 0; i < 3; i++) { ctx.fillStyle = ['#2980b9', '#27ae60', '#c0392b'][i]; ctx.fillRect(-14, -6 - i * 6, 28, 6); ctx.strokeRect(-14, -6 - i * 6, 28, 6); }
      break;
    case 'bag':
      ctx.rotate(ang);
      ctx.fillStyle = '#7a5230'; rrect(ctx, -14, -4, 28, 22, 4); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#f5f0e6'; ctx.fillRect(-8, -9, 14, 8);
      break;
    default: break;
  }
  ctx.restore();
  void C;
}

export function drawHuman(ctx, p) {
  const L = typeof p.kind === 'string' ? HUMANS[p.kind] || HUMANS.homeowner : p.kind;
  const s = (p.s || 1) * (L.small || 1);
  const t = p.t || 0;
  const P = humanPose(p.anim || 'idle', t, p);
  const belly = L.belly || 1;
  ctx.save();
  ctx.translate(p.x, p.y);
  if (p.shadow !== false) { ctx.save(); ctx.scale(s, s); shadow(ctx, 40); ctx.restore(); }
  ctx.scale(s * (p.facing || 1), s);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.translate(P.jx, 0);
  if (P.rot) { ctx.translate(0, -10); ctx.rotate(P.rot); ctx.translate(0, 18); }
  const hipY = -96 + P.bob;
  const lean = P.lean;
  const B = (x, y) => [x * Math.cos(lean) - y * Math.sin(lean), hipY + x * Math.sin(lean) + y * Math.cos(lean)];
  const lw = 2.2;
  ctx.strokeStyle = OUT; ctx.lineWidth = lw;
  const drawLeg = (i, dark) => {
    const a1 = P.legs[i], a2 = a1 - P.knees[i];
    const hx = (i ? -5 : 5), hy = hipY;
    const kx = hx + Math.sin(a1) * 48, ky = hy + Math.cos(a1) * 48;
    const ax = kx + Math.sin(a2) * 46, ay = ky + Math.cos(a2) * 46;
    ctx.fillStyle = dark ? shade(L.bottom, -0.2) : L.bottom;
    capsule(ctx, kx, ky, 8.5, ax, ay, 7); ctx.fill(); ctx.stroke();
    capsule(ctx, hx, hy, 11, kx, ky, 9); ctx.fill(); ctx.stroke();
    if (L.robe) { ctx.fillStyle = dark ? shade(L.skin, -0.15) : L.skin; capsule(ctx, kx, ky + 12, 6, ax, ay - 3, 5.5); ctx.fill(); ctx.stroke(); }
    ctx.fillStyle = dark ? shade(L.shoe, -0.2) : L.shoe;
    ctx.beginPath(); ctx.ellipse(ax + 7, ay + 3, 15, 7, 0, 0, TAU); ctx.fill(); ctx.stroke();
    if (L.robe) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ax + 4, ay - 1, 5, 0, TAU); ctx.fill(); }
  };
  const drawArm = (i, dark) => {
    const A = P.arms[i];
    const [sx, sy] = B(i ? -6 : 6, -64);
    const a1 = A.sh + lean, a2 = a1 + A.el;
    const ex = sx + Math.sin(a1) * 34, ey = sy + Math.cos(a1) * 34;
    const hx = ex + Math.sin(a2) * 32, hy = ey + Math.cos(a2) * 32;
    ctx.fillStyle = L.skin; ctx.strokeStyle = OUT; ctx.lineWidth = lw;
    capsule(ctx, ex, ey, 6.5, hx, hy, 5.5); ctx.fill(); ctx.stroke();
    ctx.fillStyle = dark ? shade(L.top, -0.2) : L.top;
    capsule(ctx, sx, sy, 10, ex, ey, 8); ctx.fill(); ctx.stroke();
    ctx.fillStyle = dark ? shade(L.skin, -0.15) : L.skin;
    ctx.beginPath(); ctx.arc(hx, hy, 8, 0, TAU); ctx.fill(); ctx.stroke();
    if (i === 0 && L.item && L.item !== 'none') { ctx.save(); ctx.translate(hx, hy); heldItem(ctx, L.item, a2, L); ctx.restore(); }
    if (i === 0 && L.item === 'flashlight' && p.beam) {
      // the flashlight beam is drawn by the game (vision cone)
    }
  };
  drawLeg(1, true);
  drawArm(1, true);
  // torso
  ctx.save();
  ctx.translate(0, hipY); ctx.rotate(lean);
  const tg = ctx.createLinearGradient(-30, -80, 30, 0);
  tg.addColorStop(0, shade(L.top, 0.15)); tg.addColorStop(1, shade(L.top, -0.18));
  ctx.fillStyle = tg; ctx.strokeStyle = OUT; ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.moveTo(-20, -74); ctx.quadraticCurveTo(-30 * belly, -36, -22 * belly, 2);
  ctx.quadraticCurveTo(0, 12, 22 * belly, 2); ctx.quadraticCurveTo(32 * belly, -38, 22, -74);
  ctx.quadraticCurveTo(0, -82, -20, -74); ctx.closePath(); ctx.fill(); ctx.stroke();
  if (L.stripes) { ctx.save(); ctx.clip(); ctx.fillStyle = L.stripes; for (let y = -72; y < 10; y += 14) ctx.fillRect(-40, y, 80, 6); ctx.restore(); ctx.stroke(); }
  if (L.robe) {
    ctx.fillStyle = shade(L.top, -0.12);
    ctx.beginPath(); ctx.moveTo(-22, 0); ctx.lineTo(-26, 52); ctx.lineTo(26, 52); ctx.lineTo(22, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = shade(L.top, -0.3); ctx.beginPath(); ctx.moveTo(0, -70); ctx.lineTo(6, 50); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.fillRect(-24, -18, 48, 6);
  }
  if (L.apron) { ctx.fillStyle = L.apron; ctx.beginPath(); ctx.moveTo(-14, -56); ctx.lineTo(14, -56); ctx.lineTo(20, 20); ctx.lineTo(-20, 20); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#fff'; ctx.font = 'bold 9px sans-serif'; ctx.fillText('BBQ', -9, -20); }
  if (L.chef) { ctx.fillStyle = '#ddd'; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(-6, -58 + i * 14, 2.4, 0, TAU); ctx.arc(8, -58 + i * 14, 2.4, 0, TAU); ctx.fill(); } }
  if (L.badge) { ctx.fillStyle = '#f1c40f'; star(ctx, 12, -55, 6, '#f1c40f'); }
  if (L.vest) { ctx.fillStyle = L.vest; ctx.globalAlpha = 0.9; ctx.fillRect(-22, -70, 14, 66); ctx.fillRect(8, -70, 14, 66); ctx.globalAlpha = 1; ctx.fillStyle = '#ddd'; ctx.fillRect(-22, -30, 44, 5); }
  if (L.sash) { ctx.fillStyle = L.sash; ctx.beginPath(); ctx.moveTo(-20, -74); ctx.lineTo(-10, -74); ctx.lineTo(24, -4); ctx.lineTo(14, 0); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#f1c40f'; ctx.beginPath(); ctx.arc(4, -36, 5, 0, TAU); ctx.fill(); }
  if (!L.robe) { ctx.fillStyle = shade(L.bottom, -0.25); ctx.fillRect(-23 * belly, -4, 46 * belly, 7); ctx.fillStyle = '#d4af37'; ctx.fillRect(-4, -4, 8, 7); }
  ctx.restore();
  drawLeg(0, false);
  // head
  const [nx, ny] = B(0, -80);
  ctx.save();
  ctx.translate(nx + 4, ny - 26);
  ctx.rotate(lean * 0.4);
  const r = 27;
  // neck
  ctx.fillStyle = shade(L.skin, -0.1); ctx.fillRect(-7, 14, 14, 16);
  // back hair
  if (L.style === 'pony') { ctx.fillStyle = L.hair; ctx.beginPath(); ctx.ellipse(-30, -4 + Math.sin(t * 9) * 3, 9, 18, 0.6, 0, TAU); ctx.fill(); ctx.stroke(); }
  if (L.style === 'bob') { ctx.fillStyle = L.hair; ctx.beginPath(); ctx.ellipse(-4, 2, 31, 30, 0, 0, TAU); ctx.fill(); ctx.stroke(); }
  const hg = ctx.createRadialGradient(-6, -10, 4, 0, 0, r * 1.2);
  hg.addColorStop(0, shade(L.skin, 0.12)); hg.addColorStop(1, shade(L.skin, -0.16));
  ctx.fillStyle = hg;
  ctx.beginPath(); ctx.ellipse(0, 0, r, r * 1.05, 0, 0, TAU); ctx.fill(); ctx.stroke();
  // ear
  ctx.beginPath(); ctx.ellipse(-6, 4, 6, 8, 0, 0, TAU); ctx.fill(); ctx.stroke();
  // nose
  ctx.fillStyle = shade(L.skin, -0.12);
  ctx.beginPath(); ctx.moveTo(20, -4); ctx.quadraticCurveTo(36, 6, 24, 10); ctx.closePath(); ctx.fill(); ctx.stroke();
  // eyes
  const f = P.face;
  ctx.fillStyle = '#fff';
  const eyeR = f === 'scream' ? 7.5 : 5.5;
  ctx.beginPath(); ctx.ellipse(13, -6, eyeR * 0.85, eyeR, 0, 0, TAU); ctx.fill(); ctx.stroke();
  if (f === 'ko' || f === 'dizzy') {
    ctx.strokeStyle = OUT; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(9, -10); ctx.lineTo(17, -2); ctx.moveTo(17, -10); ctx.lineTo(9, -2); ctx.stroke();
  } else {
    ctx.fillStyle = '#2a1d18';
    const pr = f === 'scream' ? 2 : 2.8;
    ctx.beginPath(); ctx.arc(15 + (p.lookX || 0) * 1.5, -6, pr, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(14, -7.5, 0.9, 0, TAU); ctx.fill();
  }
  // brows
  ctx.strokeStyle = shade(L.hair === '#ddd' ? '#888' : L.hair, -0.2); ctx.lineWidth = 3;
  ctx.beginPath();
  if (f === 'angry' || f === 'suspicious') { ctx.moveTo(6, -16); ctx.lineTo(20, -11); }
  else if (f === 'scream') { ctx.moveTo(6, -20); ctx.quadraticCurveTo(13, -24, 20, -19); }
  else { ctx.moveTo(7, -15); ctx.quadraticCurveTo(13, -17, 19, -15); }
  ctx.stroke();
  // mouth
  ctx.strokeStyle = OUT; ctx.lineWidth = 2;
  if (P.mouth > 0.2) {
    ctx.fillStyle = '#6b1d24';
    ctx.beginPath(); ctx.ellipse(16, 14, 6, 3 + P.mouth * 6, 0, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.fillRect(12, 8 + (1 - P.mouth) * 2, 8, 3);
  } else {
    ctx.beginPath();
    if (f === 'happy') ctx.arc(16, 9, 7, 0.2, Math.PI - 0.6);
    else if (f === 'suspicious') { ctx.moveTo(10, 15); ctx.lineTo(22, 13); }
    else { ctx.moveTo(10, 14); ctx.quadraticCurveTo(16, 16, 22, 13); }
    ctx.stroke();
  }
  if (L.style === 'mustache') {
    ctx.fillStyle = L.hair;
    ctx.beginPath(); ctx.moveTo(10, 8); ctx.quadraticCurveTo(18, 3, 28, 8); ctx.quadraticCurveTo(30, 14, 24, 12); ctx.quadraticCurveTo(18, 9, 12, 12); ctx.quadraticCurveTo(6, 13, 10, 8); ctx.fill();
  }
  // hair / hats
  ctx.fillStyle = L.hair; ctx.strokeStyle = OUT; ctx.lineWidth = lw;
  const up = P.hairUp;
  if (L.style === 'curlers') {
    ctx.beginPath(); ctx.ellipse(-4, -18, 27, 16, -0.1, Math.PI, TAU); ctx.fill(); ctx.stroke();
    const cols = ['#5dade2', '#f7dc6f', '#58d68d', '#f1948a'];
    for (let i = 0; i < 5; i++) { ctx.fillStyle = cols[i % 4]; rrect(ctx, -22 + i * 9, -32 - Math.sin(i * 1.3) * 3 - up * 6, 8, 12, 3); ctx.fill(); ctx.stroke(); }
  } else if (L.style === 'short' || L.style === 'mustache') {
    ctx.beginPath(); ctx.moveTo(-26, 2); ctx.quadraticCurveTo(-30, -30, 0, -28 - up * 6); ctx.quadraticCurveTo(24, -28, 24, -12); ctx.quadraticCurveTo(10, -20, -10, -14); ctx.quadraticCurveTo(-18, -8, -20, 4); ctx.closePath(); ctx.fill(); ctx.stroke();
  } else if (L.style === 'messy' || L.style === 'pony') {
    ctx.beginPath(); ctx.moveTo(-26, 4);
    for (let i = 0; i < 7; i++) { const a = Math.PI + i * 0.42; ctx.lineTo(Math.cos(a) * 32, Math.sin(a) * 32 - 4 - up * 5); ctx.lineTo(Math.cos(a + 0.21) * 24, Math.sin(a + 0.21) * 24 - 4); }
    ctx.quadraticCurveTo(10, -18, -16, -10); ctx.closePath(); ctx.fill(); ctx.stroke();
  } else if (L.style === 'bob') {
    ctx.beginPath(); ctx.moveTo(-28, 10); ctx.quadraticCurveTo(-30, -32, 4, -30); ctx.quadraticCurveTo(28, -28, 26, -10); ctx.quadraticCurveTo(4, -22, -14, -8); ctx.lineTo(-20, 12); ctx.closePath(); ctx.fill(); ctx.stroke();
  } else if (L.style === 'bald') {
    ctx.beginPath(); ctx.ellipse(-16, -2, 10, 14, 0.2, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.beginPath(); ctx.ellipse(4, -20, 8, 4, -0.3, 0, TAU); ctx.fill();
  } else if (L.style === 'combover') {
    ctx.beginPath(); ctx.moveTo(-26, 2); ctx.quadraticCurveTo(-28, -26, 0, -27 - up * 10); ctx.quadraticCurveTo(22, -26, 26, -16 - up * 12); ctx.quadraticCurveTo(0, -20, -18, -6); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  if (L.headband) { ctx.fillStyle = L.headband; ctx.beginPath(); ctx.moveTo(-27, -6); ctx.quadraticCurveTo(0, -24, 27, -12); ctx.lineTo(27, -5); ctx.quadraticCurveTo(0, -17, -27, 1); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  if (L.cap) {
    ctx.fillStyle = L.cap;
    ctx.beginPath(); ctx.moveTo(-26, -8); ctx.quadraticCurveTo(-26, -36, 2, -35); ctx.quadraticCurveTo(26, -34, 26, -10); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = shade(L.cap, -0.25);
    ctx.beginPath(); ctx.moveTo(18, -12); ctx.quadraticCurveTo(38, -14, 44, -8); ctx.quadraticCurveTo(30, -4, 18, -6); ctx.closePath(); ctx.fill(); ctx.stroke();
    if (L.badge) star(ctx, 6, -24, 5, '#f1c40f');
  }
  if (L.chef) {
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.moveTo(-20, -18); ctx.lineTo(-22, -40); ctx.arc(-12, -48, 12, Math.PI, TAU * 0.95); ctx.arc(6, -52, 13, Math.PI * 1.1, TAU * 0.98); ctx.arc(18, -42, 10, Math.PI * 1.3, Math.PI * 0.3); ctx.lineTo(20, -18); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  if (L.tophat) {
    ctx.fillStyle = '#111'; ctx.beginPath(); ctx.ellipse(0, -22 - up * 14, 32, 6, -0.08, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillRect(-18, -66 - up * 14, 36, 44); ctx.strokeRect(-18, -66 - up * 14, 36, 44);
    ctx.fillStyle = '#c0392b'; ctx.fillRect(-18, -32 - up * 14, 36, 7);
  }
  if (L.glasses) {
    ctx.strokeStyle = '#333'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(13, -6, 8, 0, TAU); ctx.stroke(); ctx.beginPath(); ctx.moveTo(5, -6); ctx.lineTo(-6, -4); ctx.stroke();
  }
  ctx.restore();
  drawArm(0, false);
  if (P.face === 'dizzy' || P.face === 'ko') {
    for (let i = 0; i < 4; i++) { const a = t * 4 + (i / 4) * TAU; star(ctx, nx + 4 + Math.cos(a) * 30, ny - 66 + Math.sin(a) * 8, 5, '#ffe14d'); }
  }
  if (p.alert) {
    ctx.save(); ctx.scale(p.facing || 1, 1);
    ctx.fillStyle = p.alert > 0.99 ? '#ff3b3b' : '#ffd23b';
    ctx.font = 'bold 44px sans-serif'; ctx.textAlign = 'center';
    ctx.strokeStyle = '#000'; ctx.lineWidth = 4;
    const sym = p.alert > 0.99 ? '!' : '?';
    ctx.strokeText(sym, 0, -265); ctx.fillText(sym, 0, -265);
    ctx.restore();
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// four-legged animals (dog, cat, skunk, possum, squirrel, rat, bulldog boss)

export const ANIMALS = {
  dog: { kind: 'dog', body: '#c98b4a', belly: '#f1d3a7', ear: 'flop', snout: 1, size: 1, tail: 'wag', spots: null, collar: '#d0021b' },
  retriever: { kind: 'dog', body: '#e0a85a', belly: '#f6d7a1', ear: 'flop', snout: 1.05, size: 1.15, tail: 'wag', collar: '#2e86de' },
  poodle: { kind: 'dog', body: '#f5f0ee', belly: '#fff', ear: 'puff', snout: 0.95, size: 0.85, tail: 'pom', collar: '#ff69b4', fluffy: true },
  dachshund: { kind: 'dog', body: '#7b3f1c', belly: '#b06a3a', ear: 'flop', snout: 1.1, size: 0.8, long: 1.6, legs: 0.55, tail: 'wag', collar: '#27ae60' },
  chihuahua: { kind: 'dog', body: '#e8c08e', belly: '#fff0dc', ear: 'big', snout: 0.7, size: 0.55, tail: 'wag', collar: '#9b59b6', shiver: true },
  brutus: { kind: 'dog', body: '#9b7653', belly: '#e9d7c0', ear: 'rose', snout: 0.75, size: 2.3, tail: 'stub', collar: '#222', spikes: true, jowls: true, wide: 1.4 },
  cat: { kind: 'cat', body: '#3b3b44', belly: '#6c6c78', ear: 'pointy', snout: 0.5, size: 0.8, tail: 'long', collar: '#e74c3c', eye: '#9be15d' },
  ginger: { kind: 'cat', body: '#e8913a', belly: '#f8d6a8', ear: 'pointy', snout: 0.5, size: 0.8, tail: 'long', stripes: '#b85d16', eye: '#6fd16f' },
  whiskers: { kind: 'cat', body: '#f2f2f2', belly: '#ffffff', ear: 'pointy', snout: 0.5, size: 1.1, tail: 'long', collar: '#3498db', eye: '#4aa3ff', fluffy: true },
  skunk: { kind: 'skunk', body: '#1d1d22', belly: '#2b2b32', ear: 'round', snout: 0.7, size: 0.85, tail: 'plume', stripe: '#ffffff' },
  possum: { kind: 'possum', body: '#b8b4ae', belly: '#e9e4dc', ear: 'round', snout: 1.2, size: 0.85, tail: 'bare', face: '#f6f2ec' },
  squirrel: { kind: 'squirrel', body: '#a65c2a', belly: '#f0d1a8', ear: 'pointy', snout: 0.55, size: 0.5, tail: 'bushy' },
  rat: { kind: 'rat', body: '#7d7b82', belly: '#b9b6bd', ear: 'round', snout: 1.0, size: 0.4, tail: 'bare' },
};

export function drawAnimal(ctx, p) {
  const A = typeof p.kind === 'string' ? ANIMALS[p.kind] || ANIMALS.dog : p.kind;
  const s = (p.s || 1) * A.size;
  const t = p.t || 0;
  const anim = p.anim || 'idle';
  const long = A.long || 1, legL = 26 * (A.legs || 1), wide = A.wide || 1;
  const cat = A.kind === 'cat';
  let ph = 0, amp = 0, bob = 0, headDy = 0, mouth = 0, arch = 0, tailUp = 0, eyes = 'open', lunge = 0, jx = 0;
  if (anim === 'walk' || anim === 'patrol') { ph = t * TAU * 1.8; amp = 0.45; bob = Math.abs(Math.sin(ph)) * -1.5; }
  else if (anim === 'run' || anim === 'chase') { ph = t * TAU * 3.2; amp = 0.9; bob = Math.sin(ph) * 3; headDy = 3; }
  else if (anim === 'bark') { mouth = Math.max(0, Math.sin(t * 16)); headDy = -mouth * 4; bob = -mouth * 2; }
  else if (anim === 'attack') { const u = clamp((p.actT ?? t) / 0.4, 0, 1); lunge = Math.sin(u * Math.PI) * 18; mouth = 1; }
  else if (anim === 'hiss') { arch = 1; mouth = 0.8; tailUp = 1; jx = Math.sin(t * 40) * 0.6; }
  else if (anim === 'sleep') { eyes = 'closed'; bob = 8 + Math.sin(t * 2) * 1; }
  else if (anim === 'hurt') { eyes = 'x'; mouth = 0.6; }
  else if (anim === 'flee') { ph = t * TAU * 3.6; amp = 1; bob = Math.sin(ph) * 3; tailUp = 1; eyes = 'wide'; }
  else { bob = Math.sin(t * 2) * 0.7; }
  if (A.shiver) jx += Math.sin(t * 60) * 0.5;
  ctx.save();
  ctx.translate(p.x, p.y);
  if (p.shadow !== false) { ctx.save(); ctx.scale(s, s); shadow(ctx, 36 * long); ctx.restore(); }
  ctx.scale(s * (p.facing || 1), s);
  ctx.translate(jx + lunge, 0);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const lw = 1.8;
  const C = { body: A.body, dark: shade(A.body, -0.3), belly: A.belly, out: OUT };
  const bodyY = -legL - 14 + bob - arch * 10;
  const bx0 = -20 * long, bx1 = 20 * long;
  // legs (far pair first)
  const legAt = (x, phase, dark) => {
    const a = Math.sin(ph + phase) * amp;
    const k = Math.max(0, Math.cos(ph + phase)) * amp * 0.9;
    const hx = x, hy = bodyY + 6;
    const kx = hx + Math.sin(a) * legL * 0.55, ky = hy + Math.cos(a) * legL * 0.55;
    const fx = kx + Math.sin(a - k) * legL * 0.55, fy = ky + Math.cos(a - k) * legL * 0.55;
    ctx.fillStyle = dark ? C.dark : C.body; ctx.strokeStyle = OUT; ctx.lineWidth = lw;
    capsule(ctx, hx, hy, 7.5 * wide, kx, ky, 5.5 * wide); ctx.fill(); ctx.stroke();
    capsule(ctx, kx, ky, 5.5 * wide, fx, fy, 4.6 * wide); ctx.fill(); ctx.stroke();
    ctx.fillStyle = dark ? shade(C.belly, -0.3) : C.belly;
    ctx.beginPath(); ctx.ellipse(fx + 3, fy + 1, 6.5 * wide, 3.8, 0, 0, TAU); ctx.fill(); ctx.stroke();
  };
  legAt(bx1 - 6, Math.PI, true);
  legAt(bx0 + 6, 0, true);
  // tail
  ctx.save();
  ctx.translate(bx0 - 2, bodyY - 4);
  const wag = Math.sin(t * (anim === 'idle' ? 6 : 14)) * 0.5;
  ctx.fillStyle = C.body; ctx.strokeStyle = OUT; ctx.lineWidth = lw;
  if (A.tail === 'wag' || A.tail === 'stub') {
    ctx.rotate(-0.9 - wag * 0.6 - tailUp * 0.4);
    const L2 = A.tail === 'stub' ? 8 : 26;
    capsule(ctx, 0, 0, 5, -L2, 0, 3); ctx.fill(); ctx.stroke();
  } else if (A.tail === 'pom') {
    ctx.rotate(-1.1 - wag * 0.4);
    capsule(ctx, 0, 0, 3, -18, 0, 2.5); ctx.fill(); ctx.stroke();
    furEllipse(ctx, -22, 0, 9, 9, 0, 9, 0.25, 3); ctx.fill(); ctx.stroke();
  } else if (A.tail === 'long') {
    ctx.beginPath(); ctx.moveTo(0, 0);
    const sw = Math.sin(t * 3) * 8;
    ctx.bezierCurveTo(-20, -6, -30, -30 - tailUp * 20 + sw, -14 + sw, -50 - tailUp * 10);
    ctx.lineWidth = 9; ctx.strokeStyle = OUT; ctx.stroke(); ctx.lineWidth = 6; ctx.strokeStyle = A.fluffy ? '#fff' : C.body; ctx.stroke();
    if (A.stripes) { ctx.setLineDash([4, 5]); ctx.strokeStyle = A.stripes; ctx.stroke(); ctx.setLineDash([]); }
  } else if (A.tail === 'plume') {
    ctx.rotate(1.4 + tailUp * 0.3 + Math.sin(t * 2) * 0.1);
    furEllipse(ctx, -26, -8, 28, 14, -0.6, 14, 0.18, 5); ctx.fill(); ctx.stroke();
    ctx.fillStyle = A.stripe; furEllipse(ctx, -26, -12, 22, 5, -0.6, 10, 0.2, 6); ctx.fill();
  } else if (A.tail === 'bushy') {
    const sw = Math.sin(t * 5) * 0.15;
    ctx.rotate(1.9 + sw);
    furEllipse(ctx, -30, 6, 30, 15, 0.5, 16, 0.2, 8); ctx.fill(); ctx.stroke();
    ctx.fillStyle = shade(C.body, 0.25); furEllipse(ctx, -30, 3, 20, 7, 0.5, 10, 0.2, 9); ctx.fill();
  } else if (A.tail === 'bare') {
    ctx.strokeStyle = '#e6b8b8'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-24, 10 + Math.sin(t * 4) * 6, -44, -4 + Math.sin(t * 4 + 1) * 8); ctx.stroke();
  }
  ctx.restore();
  // body
  const g = ctx.createLinearGradient(0, bodyY - 20, 0, bodyY + 18);
  g.addColorStop(0, shade(C.body, 0.15)); g.addColorStop(1, shade(C.body, -0.2));
  ctx.fillStyle = g; ctx.strokeStyle = OUT; ctx.lineWidth = lw;
  if (A.fluffy) furEllipse(ctx, 0, bodyY, 26 * long, 17 * wide, 0, 16, 0.12, 11);
  else if (arch) { ctx.beginPath(); ctx.moveTo(bx0, bodyY + 8); ctx.quadraticCurveTo(0, bodyY - 40, bx1, bodyY + 8); ctx.quadraticCurveTo(0, bodyY + 18, bx0, bodyY + 8); }
  else furEllipse(ctx, 0, bodyY, 26 * long, 15 * wide, 0, 14, 0.04, 11);
  ctx.fill(); ctx.stroke();
  if (A.stripe) { ctx.fillStyle = A.stripe; ctx.beginPath(); ctx.ellipse(0, bodyY - 10 * wide, 22 * long, 4.5, 0, 0, TAU); ctx.fill(); }
  if (A.stripes) { ctx.save(); furEllipse(ctx, 0, bodyY, 26 * long, 15 * wide, 0, 14, 0.04, 11); ctx.clip(); ctx.strokeStyle = A.stripes; ctx.lineWidth = 3.5; for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(i * 7, bodyY - 16); ctx.quadraticCurveTo(i * 7 + 3, bodyY - 6, i * 7 - 1, bodyY + 2); ctx.stroke(); } ctx.restore(); }
  ctx.fillStyle = C.belly; ctx.globalAlpha = 0.85;
  ctx.beginPath(); ctx.ellipse(4, bodyY + 7 * wide, 18 * long, 6 * wide, 0, 0, TAU); ctx.fill();
  ctx.globalAlpha = 1;
  legAt(bx1 - 2, 0, false);
  legAt(bx0 + 10, Math.PI, false);
  // head
  ctx.save();
  ctx.translate(bx1 + 4, bodyY - 14 + headDy - arch * 4);
  const hs = A.kind === 'dog' ? 1 : 0.9;
  ctx.scale(hs * wide * (A.kind === 'squirrel' || A.kind === 'rat' ? 1 : 1), hs);
  ctx.strokeStyle = OUT; ctx.lineWidth = lw;
  // far ear
  const earDraw = (x, y, dark) => {
    ctx.fillStyle = dark ? C.dark : C.body;
    ctx.beginPath();
    if (A.ear === 'flop') { ctx.ellipse(x - 4, y + 8, 6, 13, 0.3 + Math.sin(t * 6) * 0.1, 0, TAU); }
    else if (A.ear === 'pointy') { ctx.moveTo(x - 7, y + 4); ctx.lineTo(x - 1, y - 16); ctx.lineTo(x + 7, y + 2); ctx.closePath(); }
    else if (A.ear === 'big') { ctx.moveTo(x - 9, y + 4); ctx.lineTo(x - 4, y - 24); ctx.lineTo(x + 9, y + 1); ctx.closePath(); }
    else if (A.ear === 'rose') { ctx.ellipse(x - 2, y - 2, 7, 5, -0.5, 0, TAU); }
    else if (A.ear === 'puff') { furEllipse(ctx, x - 6, y + 10, 8, 13, 0.2, 10, 0.25, 4); }
    else { ctx.arc(x, y - 3, 6, 0, TAU); }
    ctx.fill(); ctx.stroke();
    if (A.ear === 'pointy' || A.ear === 'big') { ctx.fillStyle = '#e8a0a8'; ctx.beginPath(); ctx.moveTo(x - 4, y + 2); ctx.lineTo(x - 1, y - 10); ctx.lineTo(x + 4, y + 1); ctx.closePath(); ctx.fill(); }
  };
  earDraw(-4, -12, true);
  const hg = ctx.createRadialGradient(-2, -8, 2, 0, 0, 22);
  hg.addColorStop(0, shade(C.body, 0.2)); hg.addColorStop(1, shade(C.body, -0.15));
  ctx.fillStyle = hg;
  if (A.fluffy) furEllipse(ctx, 0, 0, 17, 15, 0, 12, 0.14, 12); else { ctx.beginPath(); ctx.ellipse(0, 0, 16, 14, 0, 0, TAU); }
  ctx.fill(); ctx.stroke();
  // snout
  const sn = A.snout;
  ctx.fillStyle = A.face || mix(C.body, C.belly, 0.6);
  ctx.beginPath(); ctx.ellipse(12 * sn + 4, 4, 11 * sn, 8, 0.1, 0, TAU); ctx.fill(); ctx.stroke();
  if (A.jowls) { ctx.fillStyle = C.belly; ctx.beginPath(); ctx.ellipse(10, 11, 13, 8, 0.1, 0, TAU); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(6, 8); ctx.lineTo(8, 2); ctx.lineTo(10, 8); ctx.moveTo(14, 8); ctx.lineTo(16, 2); ctx.lineTo(18, 8); ctx.fill(); }
  // mouth
  if (mouth > 0.1) {
    ctx.fillStyle = '#5b1a22';
    ctx.beginPath(); ctx.moveTo(6, 8); ctx.lineTo(12 * sn + 14, 6); ctx.lineTo(12 * sn + 10, 10 + mouth * 9); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(12 * sn + 10, 7); ctx.lineTo(12 * sn + 11, 11); ctx.lineTo(12 * sn + 12, 7); ctx.fill();
    if (A.kind === 'dog') { ctx.fillStyle = '#ff8fa3'; ctx.beginPath(); ctx.ellipse(12 * sn + 8, 12 + mouth * 7, 4, 6, 0.3, 0, TAU); ctx.fill(); }
  }
  // nose
  ctx.fillStyle = A.kind === 'possum' || A.kind === 'rat' ? '#ff9fb0' : (cat ? '#ff8fa3' : '#1a1416');
  ctx.beginPath(); ctx.ellipse(23 * sn + 4, 1, cat ? 2.5 : 4, cat ? 2 : 3.2, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.arc(23 * sn + 3, 0, 1, 0, TAU); ctx.fill();
  // eye
  const ex = 6, ey = -4;
  if (eyes === 'closed') { ctx.strokeStyle = OUT; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(ex, ey, 3.5, 0.2, Math.PI - 0.2); ctx.stroke(); }
  else if (eyes === 'x') { ctx.strokeStyle = OUT; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(ex - 3, ey - 3); ctx.lineTo(ex + 3, ey + 3); ctx.moveTo(ex + 3, ey - 3); ctx.lineTo(ex - 3, ey + 3); ctx.stroke(); }
  else {
    const R = eyes === 'wide' ? 5 : 4.2;
    ctx.fillStyle = cat ? (A.eye || '#9be15d') : '#fff';
    ctx.beginPath(); ctx.ellipse(ex, ey, R, R * 1.05, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = '#120c0c';
    if (cat) { ctx.beginPath(); ctx.ellipse(ex + 0.6, ey, 1.1 + (anim === 'hiss' ? 0 : 0.8), R * 0.9, 0, 0, TAU); ctx.fill(); }
    else { ctx.beginPath(); ctx.arc(ex + 1, ey, R * 0.6, 0, TAU); ctx.fill(); }
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ex - 0.5, ey - 1.5, 1.2, 0, TAU); ctx.fill();
    if (A.kind === 'dog' && (anim === 'chase' || anim === 'attack' || anim === 'bark')) {
      ctx.strokeStyle = OUT; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(ex - 5, ey - 8); ctx.lineTo(ex + 5, ey - 5); ctx.stroke();
    }
  }
  if (A.kind === 'skunk' || A.kind === 'possum') { ctx.fillStyle = A.stripe || '#fff'; ctx.beginPath(); ctx.ellipse(2, -12, 3, 6, 0.4, 0, TAU); ctx.fill(); }
  if (cat || A.kind === 'squirrel' || A.kind === 'rat' || A.kind === 'possum') {
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 0.7;
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(18 * sn, 3 + i * 1.5); ctx.lineTo(30 * sn + 6, i * 3); ctx.stroke(); }
  }
  earDraw(6, -12, false);
  if (A.kind === 'poodle' || A.fluffy && A.kind === 'dog') { ctx.fillStyle = '#fff'; furEllipse(ctx, -2, -14, 10, 7, 0, 9, 0.25, 21); ctx.fill(); ctx.stroke(); }
  ctx.restore();
  // collar
  if (A.collar || A.spikes) {
    ctx.save(); ctx.translate(bx1 - 2, bodyY - 6);
    ctx.fillStyle = A.collar || '#222'; ctx.strokeStyle = OUT; ctx.lineWidth = 1.5;
    rrect(ctx, -4, -12, 8, 22, 3); ctx.fill(); ctx.stroke();
    if (A.spikes) { ctx.fillStyle = '#d5dbe1'; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(2, -10 + i * 8); ctx.lineTo(10, -7 + i * 8); ctx.lineTo(2, -4 + i * 8); ctx.closePath(); ctx.fill(); ctx.stroke(); } }
    else { ctx.fillStyle = '#f1c40f'; ctx.beginPath(); ctx.arc(3, 8, 3.2, 0, TAU); ctx.fill(); ctx.stroke(); }
    ctx.restore();
  }
  if (anim === 'bark' && mouth > 0.6) {
    ctx.save(); ctx.scale(p.facing || 1, 1); ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 2;
    for (let i = 1; i <= 3; i++) { ctx.beginPath(); ctx.arc(bx1 + 30, bodyY - 12, 6 + i * 6, -0.6, 0.6); ctx.stroke(); }
  }
  if (anim === 'hurt' || p.stars) for (let i = 0; i < 3; i++) { const a = t * 4 + (i / 3) * TAU; star(ctx, bx1 + 4 + Math.cos(a) * 16, bodyY - 36 + Math.sin(a) * 5, 4, '#ffe14d'); }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// birds: goose, crow, seagull

export function drawBird(ctx, p) {
  const kind = p.kind || 'goose';
  const t = p.t || 0;
  const s = (p.s || 1) * (kind === 'goose' ? 1 : 0.6);
  const anim = p.anim || 'idle';
  const C = kind === 'goose' ? { body: '#f4f1ea', wing: '#dcd6cb', neck: '#f4f1ea', beak: '#ff9a1f', leg: '#ff9a1f' }
    : kind === 'crow' ? { body: '#1f2230', wing: '#2f3550', neck: '#1f2230', beak: '#333', leg: '#333' }
      : { body: '#f5f5f5', wing: '#9aa5b1', neck: '#f5f5f5', beak: '#f1c40f', leg: '#e6a157' };
  let ph = 0, amp = 0, neck = 0, honk = 0, flap = 0;
  if (anim === 'walk' || anim === 'chase' || anim === 'run') { ph = t * TAU * (anim === 'walk' ? 2 : 4); amp = 0.5; neck = anim === 'chase' ? 1 : 0; }
  if (anim === 'chase' || anim === 'honk') honk = Math.max(0, Math.sin(t * 14));
  if (anim === 'fly') flap = Math.sin(t * 18);
  ctx.save();
  ctx.translate(p.x, p.y);
  if (p.shadow !== false && anim !== 'fly') { ctx.save(); ctx.scale(s, s); shadow(ctx, 28); ctx.restore(); }
  ctx.scale(s * (p.facing || 1), s);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.strokeStyle = OUT; ctx.lineWidth = 1.8;
  const by = anim === 'fly' ? -70 : -38;
  if (anim !== 'fly') for (const k of [0, 1]) {
    const a = Math.sin(ph + k * Math.PI) * amp;
    ctx.strokeStyle = C.leg; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(-2 + k * 4, by + 12); ctx.lineTo(-2 + k * 4 + Math.sin(a) * 22, by + 12 + Math.cos(a) * 26); ctx.stroke();
    ctx.fillStyle = C.leg; ctx.beginPath(); ctx.ellipse(-2 + k * 4 + Math.sin(a) * 22 + 5, by + 38 + Math.cos(a) * 0, 7, 2.5, 0, 0, TAU); ctx.fill();
  }
  ctx.strokeStyle = OUT; ctx.lineWidth = 1.8;
  ctx.fillStyle = C.body;
  ctx.beginPath(); ctx.moveTo(-34, by - 6); ctx.quadraticCurveTo(-20, by + 22, 12, by + 14); ctx.quadraticCurveTo(28, by + 4, 16, by - 10); ctx.quadraticCurveTo(-10, by - 18, -34, by - 6); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = C.wing;
  ctx.save(); ctx.translate(-4, by - 4); ctx.rotate(flap * 0.9 - (honk > 0.5 ? 0.5 : 0));
  ctx.beginPath(); ctx.moveTo(10, 0); ctx.quadraticCurveTo(-10, -8 - (anim === 'fly' ? 20 : 0), -30, 2); ctx.quadraticCurveTo(-8, 12, 10, 0); ctx.fill(); ctx.stroke();
  ctx.restore();
  // neck and head
  const nx = 14 + neck * 14, ny = by - 34 + neck * 18;
  ctx.strokeStyle = OUT; ctx.lineWidth = 12; ctx.beginPath(); ctx.moveTo(12, by - 4); ctx.quadraticCurveTo(20, by - 18, nx, ny); ctx.stroke();
  ctx.strokeStyle = kind === 'goose' ? '#2c2c2c' : C.neck; ctx.lineWidth = 9; ctx.stroke();
  ctx.fillStyle = kind === 'goose' ? '#2c2c2c' : C.neck; ctx.strokeStyle = OUT; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.ellipse(nx + 2, ny - 2, 10, 8, 0, 0, TAU); ctx.fill(); ctx.stroke();
  if (kind === 'goose') { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(nx, ny + 2, 5, 3, 0.4, 0, TAU); ctx.fill(); }
  ctx.fillStyle = C.beak;
  ctx.beginPath(); ctx.moveTo(nx + 9, ny - 4); ctx.lineTo(nx + 24, ny - 1 - honk * 3); ctx.lineTo(nx + 9, ny + 1); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(nx + 9, ny + 1); ctx.lineTo(nx + 22, ny + 2 + honk * 6); ctx.lineTo(nx + 9, ny + 3); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(nx + 4, ny - 4, 2.6, 0, TAU); ctx.fill();
  ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(nx + 5, ny - 4, 1.5, 0, TAU); ctx.fill();
  if (neck) { ctx.strokeStyle = '#111'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(nx, ny - 10); ctx.lineTo(nx + 8, ny - 7); ctx.stroke(); }
  if (honk > 0.6) { ctx.fillStyle = '#fff'; ctx.font = 'bold 14px sans-serif'; ctx.save(); ctx.scale(p.facing || 1, 1); ctx.fillText('HONK!', (nx + 18) * (p.facing || 1) - 10, ny - 16); ctx.restore(); }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// The Mayor's RoboSweeper 9000: a street-sweeping mech (level 40 megaboss)

export function drawMech(ctx, p) {
  const t = p.t || 0;
  const s = p.s || 1;
  const hp = p.hp ?? 1;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.save(); ctx.scale(s, s); shadow(ctx, 170); ctx.restore();
  ctx.scale(s * (p.facing || 1), s);
  ctx.lineJoin = 'round'; ctx.strokeStyle = OUT; ctx.lineWidth = 3;
  const bob = Math.sin(t * 3) * 3;
  // treads
  for (const x of [-90, 60]) {
    ctx.fillStyle = '#2b2d33'; rrect(ctx, x - 50, -60, 120, 60, 26); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#4a4e57';
    for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(x - 28 + i * 19, -30, 11, 0, TAU); ctx.fill(); ctx.stroke(); ctx.save(); ctx.translate(x - 28 + i * 19, -30); ctx.rotate(t * 6); ctx.fillStyle = '#777'; ctx.fillRect(-2, -9, 4, 18); ctx.restore(); ctx.fillStyle = '#4a4e57'; }
  }
  // main hull
  const g = ctx.createLinearGradient(0, -250, 0, -60);
  g.addColorStop(0, '#ffd84a'); g.addColorStop(0.6, '#f0a818'); g.addColorStop(1, '#a86c00');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.moveTo(-150, -60 + bob); ctx.lineTo(-160, -170 + bob); ctx.quadraticCurveTo(-150, -230 + bob, -80, -235 + bob); ctx.lineTo(110, -235 + bob); ctx.quadraticCurveTo(160, -220 + bob, 165, -150 + bob); ctx.lineTo(150, -60 + bob); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#222'; for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.moveTo(-150 + i * 34, -78 + bob); ctx.lineTo(-134 + i * 34, -78 + bob); ctx.lineTo(-150 + i * 34 + 22, -62 + bob); ctx.lineTo(-150 + i * 34 + 6, -62 + bob); ctx.closePath(); ctx.fill(); }
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 22px sans-serif'; ctx.save(); ctx.scale(p.facing || 1, 1); ctx.textAlign = 'center'; ctx.fillText('ROBOSWEEPER 9000', 0, -100 + bob); ctx.restore();
  // rivets
  ctx.fillStyle = '#7a5200'; for (let i = 0; i < 12; i++) { ctx.beginPath(); ctx.arc(-140 + i * 25, -220 + bob, 3, 0, TAU); ctx.fill(); }
  // cockpit dome with the Mayor
  ctx.save();
  ctx.translate(10, -238 + bob);
  ctx.fillStyle = 'rgba(160,220,255,0.35)';
  ctx.beginPath(); ctx.arc(0, 0, 70, Math.PI, TAU); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.save(); ctx.beginPath(); ctx.arc(0, 0, 68, Math.PI, TAU); ctx.closePath(); ctx.clip();
  drawHuman(ctx, { x: 0, y: 118, s: 0.62, kind: 'mayor', anim: p.mayorAnim || (hp < 0.3 ? 'shocked' : 'angry'), t, facing: 1, shadow: false });
  ctx.restore();
  ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.ellipse(-30, -40, 12, 22, -0.6, 0, TAU); ctx.fill();
  ctx.restore();
  // brush roller in front
  ctx.save(); ctx.translate(175, -40);
  ctx.fillStyle = '#3a3a3a'; ctx.beginPath(); ctx.arc(0, 0, 40, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.rotate(t * 10);
  ctx.strokeStyle = '#e0c060'; ctx.lineWidth = 3;
  for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 20, Math.sin(a) * 20); ctx.lineTo(Math.cos(a) * 50, Math.sin(a) * 50); ctx.stroke(); }
  ctx.restore();
  // vacuum arm
  const armA = p.armAngle ?? (Math.sin(t * 1.3) * 0.3 - 0.3);
  ctx.save(); ctx.translate(120, -190 + bob); ctx.rotate(armA);
  ctx.fillStyle = '#9aa3ad'; ctx.strokeStyle = OUT; ctx.lineWidth = 3;
  for (let i = 0; i < 6; i++) { rrect(ctx, i * 26, -16, 28, 32, 8); ctx.fill(); ctx.stroke(); }
  ctx.fillStyle = '#5c646e'; ctx.beginPath(); ctx.moveTo(156, -24); ctx.lineTo(210, -50); ctx.lineTo(210, 50); ctx.lineTo(156, 24); ctx.closePath(); ctx.fill(); ctx.stroke();
  if (p.suck) { ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 2; for (let i = 0; i < 5; i++) { const k = ((t * 3 + i / 5) % 1); ctx.beginPath(); ctx.arc(210 + (1 - k) * 160, 0, 10 + (1 - k) * 50, -0.7, 0.7); ctx.stroke(); } }
  ctx.restore();
  // exhaust / damage smoke
  const r = rng(Math.floor(t * 8));
  const smoke = 1 - hp;
  for (let i = 0; i < 3 + smoke * 8; i++) {
    const k = (t * 0.7 + i * 0.13) % 1;
    ctx.fillStyle = `rgba(${60 + smoke * 20},${60},${60},${0.5 * (1 - k)})`;
    ctx.beginPath(); ctx.arc(-120 + i * 6 + r() * 4, -250 - k * 120, 10 + k * 30, 0, TAU); ctx.fill();
  }
  // warning lights
  const blink = Math.sin(t * 10) > 0;
  ctx.fillStyle = blink ? '#ff3030' : '#661010'; ctx.beginPath(); ctx.arc(-110, -240 + bob, 10, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.fillStyle = !blink ? '#3080ff' : '#102066'; ctx.beginPath(); ctx.arc(120, -240 + bob, 10, 0, TAU); ctx.fill(); ctx.stroke();
  if (p.flash) { ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = `rgba(255,255,255,${p.flash})`; ctx.fillRect(-200, -330, 450, 340); }
  ctx.restore();
}

// Generic dispatcher used by the engines and cut-scenes.
export function drawActor(ctx, a, drawRaccoon) {
  switch (a.type) {
    case 'raccoon': return drawRaccoon(ctx, a);
    case 'human': return drawHuman(ctx, a);
    case 'animal': return drawAnimal(ctx, a);
    case 'bird': return drawBird(ctx, a);
    case 'mech': return drawMech(ctx, a);
    default: return undefined;
  }
}

export { rgba as _rgba };
void lerp;
