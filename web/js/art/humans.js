// Humans: the cats' audience, playmates and victims. They stand in a 3/4
// front view (so their faces read well), about 260 units tall, feet on
// y = 0. They hold laser pointers, wands with toys, spray bottles and
// treats, and they react: laughing, clapping, gasping, shaking a fist.

import { shade, ink, ellipse, alpha, roundRect } from './paint.js';

const TAU = Math.PI * 2;

function of(ctx, fill, line, lw) {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.lineWidth = lw;
  ctx.strokeStyle = line;
  ctx.stroke();
  ctx.fillStyle = fill;
  ctx.fill();
}

const SKIN = ['#ffd9b8', '#f1c09a', '#d99a6c', '#b57449', '#8a5432', '#5e3a22'];
const HAIR = ['#2b1d14', '#5a3a1e', '#a8642a', '#e2b45a', '#d9d4cc', '#c0392b', '#1d1d24', '#7a4bd0'];

/** Ready-made humans for the scenes. */
export const PEOPLE = {
  kid: { skin: SKIN[1], hair: HAIR[2], style: 'spiky', top: '#ff6b3d', bottom: '#3a6fd8', shoes: '#ffffff', kid: true, tee: 'star' },
  girl: { skin: SKIN[3], hair: HAIR[0], style: 'pigtails', top: '#ffd23f', bottom: '#8a4fd0', shoes: '#e8577a', kid: true, skirt: true },
  grandma: { skin: SKIN[0], hair: HAIR[4], style: 'bun', top: '#b97fd8', bottom: '#5a4a6a', shoes: '#4a3a2a', glasses: true, cardigan: true, elder: true },
  grandpa: { skin: SKIN[2], hair: HAIR[4], style: 'bald', top: '#7a8a5a', bottom: '#4a4a52', shoes: '#3a2a1a', glasses: true, beard: '#e8e4dc', elder: true, cardigan: true },
  barista: { skin: SKIN[2], hair: HAIR[6], style: 'bun', top: '#ffffff', bottom: '#2f2f38', shoes: '#1d1d24', apron: '#2e7d5a', },
  teacher: { skin: SKIN[4], hair: HAIR[0], style: 'curly', top: '#3a7bd5', bottom: '#2f2f38', shoes: '#5a2a1a', glasses: true, tie: '#c0392b' },
  shopkeeper: { skin: SKIN[1], hair: HAIR[1], style: 'short', top: '#f2a93b', bottom: '#4a3a2a', shoes: '#2a1a10', apron: '#c0392b', beard: HAIR[1], mustache: true },
  jogger: { skin: SKIN[5], hair: HAIR[0], style: 'ponytail', top: '#2ad0a0', bottom: '#1d1d24', shoes: '#ff4f6e', headband: '#ff4f6e' },
  chef: { skin: SKIN[0], hair: HAIR[3], style: 'short', top: '#ffffff', bottom: '#2f2f38', shoes: '#1d1d24', hat: 'chef', mustache: true, beard: HAIR[3] },
  librarian: { skin: SKIN[3], hair: HAIR[5], style: 'bob', top: '#5a7a4a', bottom: '#6a4a3a', shoes: '#2a1a10', glasses: true, cardigan: true },
  punk: { skin: SKIN[0], hair: HAIR[7], style: 'mohawk', top: '#1d1d24', bottom: '#2a3a6a', shoes: '#1d1d24', jacket: '#2a2a30' },
  scientist: { skin: SKIN[2], hair: HAIR[4], style: 'wild', top: '#ffffff', bottom: '#3a3a44', shoes: '#1d1d24', glasses: true, labcoat: true },
  gardener: { skin: SKIN[3], hair: HAIR[1], style: 'short', top: '#7ab84a', bottom: '#3a5a8a', shoes: '#6a4a2a', hat: 'straw', overalls: true },
  janitor: { skin: SKIN[1], hair: HAIR[0], style: 'short', top: '#6a8ab0', bottom: '#6a8ab0', shoes: '#1d1d24', hat: 'cap', mustache: true, beard: HAIR[0] },
  student: { skin: SKIN[4], hair: HAIR[0], style: 'afro', top: '#e8577a', bottom: '#3a4a7a', shoes: '#ffffff', kid: true, backpack: '#3a7bd5' },
  tourist: { skin: SKIN[0], hair: HAIR[3], style: 'short', top: '#4fd1c5', bottom: '#d9c49a', shoes: '#8a5a2a', hat: 'cap', camera: true, hawaii: true },
};
export const PEOPLE_IDS = Object.keys(PEOPLE);

/**
 * Draw a human. pose: { action, t, aim (arm angle for point/spray, 0 = down,
 * PI/2 = forward), holding: 'pointer'|'wand'|'spray'|'treat'|null, mood, look }.
 * Actions: idle, walk, point, dangle, clap, spray, angry, surprised, wave, laugh, think.
 */
export function drawHuman(ctx, h, pose = {}) {
  const t = pose.t || 0;
  const act = pose.action || 'idle';
  const kid = h.kid;
  const S = kid ? 0.72 : h.elder ? 0.95 : 1;
  const lw = 1.6 / S;
  const line = '#2a1a24';
  ctx.save();
  ctx.scale(S, S);
  const walk = act === 'walk' ? pose.walk || t * 6 : 0;
  const breathe = Math.sin(t * 2) * 1.2;
  const hop = act === 'laugh' || act === 'clap' ? Math.abs(Math.sin(t * 9)) * 4 : act === 'surprised' ? 6 : 0;
  const hipY = -112 - hop;
  const shY = -178 - hop + breathe * 0.5;
  // --- legs
  for (const side of [-1, 1]) {
    const sw = act === 'walk' ? Math.sin(walk + (side > 0 ? 0 : Math.PI)) * 12 : 0;
    const fx = side * 13 + sw, fy = act === 'walk' ? -Math.max(0, Math.sin(walk + (side > 0 ? 0 : Math.PI))) * 6 : 0;
    ctx.beginPath();
    ctx.moveTo(side * 4, hipY);
    ctx.lineTo(side * 22, hipY);
    ctx.lineTo(fx + side * 7, fy - 12);
    ctx.lineTo(fx - side * 7, fy - 12);
    ctx.closePath();
    of(ctx, h.skirt ? h.skin : side < 0 ? shade(h.bottom, -0.12) : h.bottom, line, lw * 1.6);
    // shoe
    ctx.beginPath();
    ctx.ellipse(fx + side * 2, fy - 7, 13, 8, 0, Math.PI, 0);
    ctx.lineTo(fx + side * 2 + 13, fy - 3);
    ctx.lineTo(fx + side * 2 - 13, fy - 3);
    ctx.closePath();
    of(ctx, h.shoes, line, lw * 1.4);
    ctx.fillStyle = alpha('#ffffff', 0.35);
    ellipse(ctx, fx + side * 2 - 4, fy - 11, 4, 2);
    ctx.fill();
  }
  if (h.skirt) {
    ctx.beginPath();
    ctx.moveTo(-24, hipY - 10);
    ctx.lineTo(24, hipY - 10);
    ctx.lineTo(34, hipY + 34);
    ctx.quadraticCurveTo(0, hipY + 40, -34, hipY + 34);
    ctx.closePath();
    of(ctx, h.bottom, line, lw * 1.6);
  }
  // --- far arm (behind the torso)
  const arm = armPose(act, t, pose.aim);
  drawArm(ctx, h, -1, shY + 6, arm.far, lw, line, null, t);
  // backpack
  if (h.backpack) {
    roundRect(ctx, -40, shY + 4, 22, 52, 8);
    of(ctx, h.backpack, line, lw * 1.4);
  }
  // --- torso
  ctx.beginPath();
  ctx.moveTo(-26, hipY + 4);
  ctx.quadraticCurveTo(-32, (hipY + shY) / 2, -34, shY + 8);
  ctx.quadraticCurveTo(-32, shY - 4, -18, shY - 4);
  ctx.lineTo(18, shY - 4);
  ctx.quadraticCurveTo(32, shY - 4, 34, shY + 8);
  ctx.quadraticCurveTo(32, (hipY + shY) / 2, 26, hipY + 4);
  ctx.closePath();
  const top = h.labcoat ? '#f4f6fa' : h.top;
  const tg = ctx.createLinearGradient(-34, 0, 34, 0);
  tg.addColorStop(0, shade(top, -0.18));
  tg.addColorStop(0.45, shade(top, 0.08));
  tg.addColorStop(1, shade(top, -0.25));
  of(ctx, tg, line, lw * 1.8);
  ctx.save();
  ctx.clip();
  if (h.hawaii) {
    ctx.fillStyle = '#ff6fa8';
    for (let i = 0; i < 8; i++) { ctx.beginPath(); ctx.arc(-24 + (i % 4) * 16, shY + 14 + Math.floor(i / 4) * 26 + (i % 2) * 6, 5, 0, TAU); ctx.fill(); }
    ctx.fillStyle = '#ffe14d';
    for (let i = 0; i < 8; i++) { ctx.beginPath(); ctx.arc(-24 + (i % 4) * 16, shY + 14 + Math.floor(i / 4) * 26 + (i % 2) * 6, 1.8, 0, TAU); ctx.fill(); }
  }
  if (h.tee === 'star') {
    ctx.fillStyle = '#ffe14d';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rr = i % 2 ? 6 : 14;
      ctx.lineTo(Math.cos(a) * rr, shY + 32 + Math.sin(a) * rr);
    }
    ctx.fill();
  }
  if (h.apron || h.overalls) {
    const ac = h.apron || h.bottom;
    ctx.fillStyle = ac;
    ctx.beginPath();
    ctx.moveTo(-18, shY + 18);
    ctx.lineTo(18, shY + 18);
    ctx.lineTo(24, hipY + 30);
    ctx.lineTo(-24, hipY + 30);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = ink(ac);
    ctx.lineWidth = lw;
    ctx.stroke();
    ctx.fillStyle = shade(ac, -0.2);
    roundRect(ctx, -10, hipY - 20, 20, 14, 3);
    ctx.fill();
  }
  if (h.cardigan || h.jacket || h.labcoat) {
    const jc = h.labcoat ? '#f4f6fa' : h.jacket || shade(h.top, -0.25);
    ctx.fillStyle = jc;
    ctx.fillRect(-40, shY - 10, 24, 140);
    ctx.fillRect(16, shY - 10, 24, 140);
    ctx.fillStyle = h.labcoat ? h.top === '#ffffff' ? '#8ab0d8' : h.top : shade(h.top, 0.1);
    if (h.labcoat) ctx.fillRect(-16, shY - 4, 32, 120);
    ctx.strokeStyle = ink(jc);
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(-16, shY - 4); ctx.lineTo(-16, hipY + 6);
    ctx.moveTo(16, shY - 4); ctx.lineTo(16, hipY + 6);
    ctx.stroke();
    ctx.fillStyle = '#ddd';
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(-20, shY + 20 + i * 22, 2.2, 0, TAU); ctx.fill(); }
  }
  // belt line and a soft shadow
  ctx.fillStyle = alpha('#000', 0.12);
  ctx.fillRect(-40, hipY - 6, 80, 10);
  ctx.restore();
  if (h.tie) {
    ctx.beginPath();
    ctx.moveTo(-4, shY - 2); ctx.lineTo(4, shY - 2); ctx.lineTo(6, shY + 46); ctx.lineTo(0, shY + 54); ctx.lineTo(-6, shY + 46); ctx.closePath();
    of(ctx, h.tie, line, lw);
  }
  if (h.camera) {
    ctx.strokeStyle = '#222';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-18, shY - 2); ctx.lineTo(0, shY + 36); ctx.lineTo(18, shY - 2); ctx.stroke();
    roundRect(ctx, -12, shY + 30, 24, 16, 3);
    of(ctx, '#2a2a30', '#000', lw);
    ctx.beginPath(); ctx.arc(0, shY + 38, 5, 0, TAU);
    of(ctx, '#5a8ab0', '#000', 1);
  }
  // --- head
  const look = pose.look ?? 0.3;
  const nod = act === 'laugh' ? Math.sin(t * 14) * 0.06 : act === 'angry' ? Math.sin(t * 20) * 0.03 : Math.sin(t * 0.9) * 0.03;
  ctx.save();
  ctx.translate(0, shY - 8);
  // neck
  roundRect(ctx, -9, -14, 18, 18, 5);
  of(ctx, shade(h.skin, -0.1), line, lw * 1.2);
  ctx.translate(0, -40);
  ctx.rotate(nod);
  drawHumanHead(ctx, h, act, t, look, lw, line, pose.mood);
  ctx.restore();
  // --- near arm (in front)
  drawArm(ctx, h, 1, shY + 6, arm.near, lw, line, pose.holding, t, pose);
  ctx.restore();
}

function armPose(act, t, aim) {
  // angles: [upper, lower]; 0 = hanging down, positive = forward (+x)
  switch (act) {
    case 'point':
      return { near: [aim ?? 1.3, 0.1], far: [0.15, 0.2] };
    case 'spray':
      return { near: [aim ?? 1.45, 0.05], far: [0.4, 0.9] };
    case 'dangle':
      return { near: [2.4 + Math.sin(t * 2.5) * 0.25, 0.25 + Math.sin(t * 3.1) * 0.15], far: [0.2, 0.3] };
    case 'clap': {
      const c = Math.abs(Math.sin(t * 10));
      return { near: [1.1, 0.9 + c * 0.4], far: [1.1, 0.9 + c * 0.4] };
    }
    case 'wave':
      return { near: [2.7, 0.4 + Math.sin(t * 10) * 0.5], far: [0.15, 0.2] };
    case 'angry':
      return { near: [2.6, 0.9 + Math.sin(t * 18) * 0.2], far: [0.5, 1.6] };
    case 'surprised':
      return { near: [2.3, 0.6], far: [2.3, 0.6] };
    case 'laugh':
      return { near: [0.7, 1.9], far: [0.7, 1.9] };
    case 'think':
      return { near: [0.8, 2.4], far: [0.5, 1.5] };
    case 'walk':
      return { near: [Math.sin((t * 6) + Math.PI) * 0.35, 0.3], far: [Math.sin(t * 6) * 0.35, 0.3] };
    case 'offer':
      return { near: [1.2, 0.4], far: [0.15, 0.2] };
    default:
      return { near: [0.12 + Math.sin(t * 1.3) * 0.04, 0.15], far: [0.12, 0.15] };
  }
}

function drawArm(ctx, h, side, y, ang, lw, line, holding, t, pose = {}) {
  const sx = side * 32;
  const l1 = 46, l2 = 42;
  const a1 = ang[0], a2 = ang[1];
  // far arm is mirrored to the left, near arm to the right; "forward" is +x
  const ex = sx + Math.sin(a1) * l1 * (side < 0 ? 0.6 : 1), ey = y + Math.cos(a1) * l1;
  const hx = ex + Math.sin(a1 + a2) * l2 * (side < 0 ? 0.6 : 1), hy = ey + Math.cos(a1 + a2) * l2;
  const sleeve = h.labcoat ? '#f4f6fa' : h.cardigan || h.jacket ? h.jacket || shade(h.top, -0.25) : h.top;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // outline pass
  ctx.strokeStyle = line;
  ctx.lineWidth = 19 + lw * 3;
  ctx.beginPath(); ctx.moveTo(sx, y); ctx.lineTo(ex, ey); ctx.stroke();
  ctx.lineWidth = 15 + lw * 3;
  ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(hx, hy); ctx.stroke();
  // fill pass
  ctx.strokeStyle = side < 0 ? shade(sleeve, -0.15) : sleeve;
  ctx.lineWidth = 19;
  ctx.beginPath(); ctx.moveTo(sx, y); ctx.lineTo(ex, ey); ctx.stroke();
  ctx.strokeStyle = h.tee || h.apron && !h.labcoat ? side < 0 ? shade(h.skin, -0.12) : h.skin : side < 0 ? shade(sleeve, -0.15) : sleeve;
  ctx.lineWidth = 15;
  ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(hx, hy); ctx.stroke();
  // what the hand holds
  const ha = Math.atan2(hy - ey, hx - ex);
  if (holding && side > 0) drawHeld(ctx, holding, hx, hy, ha, t, pose);
  // hand
  ctx.beginPath();
  ctx.arc(hx, hy, 9, 0, TAU);
  of(ctx, side < 0 ? shade(h.skin, -0.12) : h.skin, line, lw * 1.4);
}

function drawHeld(ctx, what, x, y, a, t, pose) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  if (what === 'pointer') {
    roundRect(ctx, -2, -4, 26, 8, 3);
    of(ctx, '#3a3f4b', '#111', 1.4);
    ctx.fillStyle = '#ff2a3a';
    ctx.shadowColor = '#ff2a3a';
    ctx.shadowBlur = 10;
    ctx.beginPath(); ctx.arc(25, 0, 2.5, 0, TAU); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#c0c4cc';
    ctx.fillRect(8, -4, 3, 8);
  } else if (what === 'spray') {
    roundRect(ctx, -4, -10, 18, 26, 4);
    of(ctx, alpha('#bfe6ff', 0.85), '#2a5a8a', 1.4);
    ctx.fillStyle = alpha('#5aa0d8', 0.6);
    ctx.fillRect(-2, 2, 14, 12);
    roundRect(ctx, -2, -18, 16, 9, 2);
    of(ctx, '#ff6b3d', '#6a240a', 1.2);
    ctx.fillStyle = '#ff6b3d';
    ctx.fillRect(14, -16, 8, 4);
  } else if (what === 'treat') {
    ctx.fillStyle = '#ffcf7a';
    ctx.strokeStyle = '#6b3a0a';
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.ellipse(12, 0, 9, 5, 0, 0, TAU); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

function drawHumanHead(ctx, h, act, t, look, lw, line, mood) {
  const R = h.kid ? 36 : 32;
  const hair = h.hair;
  // hair behind the head
  ctx.save();
  if (h.style === 'pigtails') {
    for (const sx of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(sx * R * 1.15, R * 0.1 + Math.sin(t * 3 + sx) * 2, R * 0.35, R * 0.55, sx * 0.3, 0, TAU);
      of(ctx, hair, ink(hair), lw * 1.4);
    }
  } else if (h.style === 'ponytail') {
    ctx.beginPath();
    ctx.moveTo(-R * 0.6, -R * 0.4);
    ctx.quadraticCurveTo(-R * 1.6, -R * 0.2 + Math.sin(t * 4) * 4, -R * 1.3, R * 0.8);
    ctx.quadraticCurveTo(-R * 1.0, R * 0.2, -R * 0.4, -R * 0.1);
    of(ctx, hair, ink(hair), lw * 1.4);
  } else if (h.style === 'bob' || h.style === 'long') {
    ctx.beginPath();
    ctx.moveTo(-R * 1.05, -R * 0.3);
    ctx.quadraticCurveTo(-R * 1.25, R * 0.6, -R * 0.9, R * 0.75);
    ctx.lineTo(R * 0.9, R * 0.75);
    ctx.quadraticCurveTo(R * 1.25, R * 0.6, R * 1.05, -R * 0.3);
    of(ctx, hair, ink(hair), lw * 1.4);
  } else if (h.style === 'afro' || h.style === 'curly' || h.style === 'wild') {
    const big = h.style === 'afro' ? 1.45 : h.style === 'wild' ? 1.3 : 1.18;
    ctx.beginPath();
    for (let i = 0; i <= 20; i++) {
      const a = Math.PI * 0.9 + (i / 20) * Math.PI * 1.2;
      const rr = R * big * (1 + (i % 2 ? 0.08 : -0.02) + (h.style === 'wild' ? Math.sin(i * 3) * 0.1 : 0));
      ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr * 0.95 - R * 0.05);
    }
    ctx.closePath();
    of(ctx, hair, ink(hair), lw * 1.4);
  }
  ctx.restore();
  // ears
  for (const sx of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(sx * R * 0.98, R * 0.05, R * 0.18, R * 0.25, 0, 0, TAU);
    of(ctx, shade(h.skin, -0.08), line, lw * 1.3);
  }
  // face
  ctx.beginPath();
  ctx.ellipse(0, 0, R, R * 1.05, 0, 0, TAU);
  const fg = ctx.createRadialGradient(-R * 0.3, -R * 0.35, R * 0.1, 0, 0, R * 1.1);
  fg.addColorStop(0, shade(h.skin, 0.12));
  fg.addColorStop(1, shade(h.skin, -0.1));
  of(ctx, fg, line, lw * 1.8);
  // cheeks
  ctx.fillStyle = alpha('#ff7f7f', act === 'laugh' || mood === 'happy' ? 0.35 : 0.18);
  ellipse(ctx, -R * 0.5, R * 0.3, R * 0.18, R * 0.11);
  ctx.fill();
  ellipse(ctx, R * 0.55, R * 0.3, R * 0.18, R * 0.11);
  ctx.fill();
  if (h.beard && !h.mustache) {
    ctx.beginPath();
    ctx.moveTo(-R * 0.9, R * 0.1);
    ctx.quadraticCurveTo(-R * 0.8, R * 1.3, 0, R * 1.35);
    ctx.quadraticCurveTo(R * 0.8, R * 1.3, R * 0.9, R * 0.1);
    ctx.quadraticCurveTo(R * 0.5, R * 0.5, 0, R * 0.55);
    ctx.quadraticCurveTo(-R * 0.5, R * 0.5, -R * 0.9, R * 0.1);
    of(ctx, h.beard, ink(h.beard), lw * 1.2);
  }
  // eyes
  const lx = (look - 0.5) * R * 0.18;
  const surprised = act === 'surprised';
  const closedHappy = act === 'laugh';
  for (const sx of [-1, 1]) {
    const ex = sx * R * 0.36 + R * 0.06, ey = -R * 0.08;
    const blink = ((t + sx * 0.03) % 3.3) < 0.12;
    if (closedHappy || blink) {
      ctx.strokeStyle = line;
      ctx.lineWidth = lw * 1.6;
      ctx.beginPath();
      if (closedHappy) ctx.arc(ex, ey + 3, R * 0.14, Math.PI * 1.15, Math.PI * 1.85);
      else { ctx.moveTo(ex - R * 0.13, ey); ctx.lineTo(ex + R * 0.13, ey); }
      ctx.stroke();
      continue;
    }
    const er = surprised ? R * 0.17 : R * 0.13;
    ctx.beginPath();
    ctx.ellipse(ex, ey, er, er * 1.2, 0, 0, TAU);
    of(ctx, '#ffffff', line, lw);
    ctx.fillStyle = '#3a2a1a';
    ctx.beginPath();
    ctx.arc(ex + lx, ey + 1, er * 0.6, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex + lx - er * 0.25, ey - er * 0.25, er * 0.22, 0, TAU);
    ctx.fill();
  }
  // brows
  ctx.strokeStyle = h.style === 'bald' ? shade(h.skin, -0.45) : ink(hair) === '#000000' ? '#222' : shade(hair, -0.2);
  ctx.lineWidth = lw * 2.2;
  ctx.lineCap = 'round';
  const ang = act === 'angry' || act === 'spray' ? 0.35 : surprised ? -0.3 : act === 'think' ? 0.15 : 0;
  for (const sx of [-1, 1]) {
    const bx = sx * R * 0.36 + R * 0.06, by = -R * 0.38 - (surprised ? 5 : 0);
    ctx.beginPath();
    ctx.moveTo(bx - R * 0.16, by - sx * ang * 8 * -1 * (sx < 0 ? -1 : 1) - ang * 4 * sx);
    ctx.lineTo(bx + R * 0.16, by + ang * 4 * sx);
    ctx.stroke();
  }
  // nose
  ctx.strokeStyle = shade(h.skin, -0.35);
  ctx.lineWidth = lw * 1.3;
  ctx.beginPath();
  ctx.moveTo(R * 0.12, -R * 0.02);
  ctx.quadraticCurveTo(R * 0.26, R * 0.22, R * 0.08, R * 0.26);
  ctx.stroke();
  // glasses
  if (h.glasses) {
    ctx.strokeStyle = '#2a2a30';
    ctx.lineWidth = lw * 1.4;
    for (const sx of [-1, 1]) {
      ctx.beginPath();
      roundRect(ctx, sx * R * 0.36 + R * 0.06 - R * 0.22, -R * 0.25, R * 0.44, R * 0.34, 5);
      ctx.stroke();
      ctx.fillStyle = alpha('#bfe6ff', 0.25);
      ctx.fill();
    }
    ctx.beginPath(); ctx.moveTo(-R * 0.08, -R * 0.1); ctx.lineTo(R * 0.2, -R * 0.1); ctx.stroke();
  }
  // mouth
  ctx.strokeStyle = line;
  ctx.lineWidth = lw * 1.5;
  const my = R * 0.5;
  if (act === 'laugh' || act === 'clap' || mood === 'happy') {
    ctx.beginPath();
    ctx.moveTo(-R * 0.25, my - 2);
    ctx.quadraticCurveTo(R * 0.05, my + R * 0.45, R * 0.35, my - 2);
    ctx.closePath();
    ctx.fillStyle = '#7a1e2e';
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.fillRect(-R * 0.18, my - 2, R * 0.45, 4);
  } else if (surprised) {
    ctx.beginPath();
    ctx.ellipse(R * 0.05, my + 4, R * 0.12, R * 0.17, 0, 0, TAU);
    ctx.fillStyle = '#7a1e2e';
    ctx.fill();
    ctx.stroke();
  } else if (act === 'angry' || act === 'spray') {
    ctx.beginPath();
    ctx.moveTo(-R * 0.22, my + 6);
    ctx.quadraticCurveTo(R * 0.05, my - 6, R * 0.32, my + 6);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(-R * 0.18, my);
    ctx.quadraticCurveTo(R * 0.05, my + 7, R * 0.28, my);
    ctx.stroke();
  }
  if (h.mustache) {
    ctx.beginPath();
    ctx.moveTo(R * 0.05, R * 0.33);
    ctx.quadraticCurveTo(-R * 0.25, R * 0.25, -R * 0.38, R * 0.48);
    ctx.quadraticCurveTo(-R * 0.15, R * 0.42, R * 0.05, R * 0.4);
    ctx.quadraticCurveTo(R * 0.25, R * 0.42, R * 0.48, R * 0.48);
    ctx.quadraticCurveTo(R * 0.35, R * 0.25, R * 0.05, R * 0.33);
    of(ctx, h.beard || h.hair, ink(h.beard || h.hair), lw);
  }
  // hair on top
  ctx.save();
  if (h.style !== 'bald') {
    ctx.beginPath();
    if (h.style === 'spiky' || h.style === 'mohawk') {
      const w = h.style === 'mohawk' ? 0.35 : 1;
      ctx.moveTo(-R * w, -R * 0.35);
      for (let i = 0; i <= 8; i++) {
        const u = i / 8;
        const x = -R * w + u * R * 2 * w;
        ctx.lineTo(x + R * 0.08, -R * (i % 2 ? 1.0 : 1.45) - (h.style === 'mohawk' ? R * 0.4 : 0));
      }
      ctx.lineTo(R * w, -R * 0.35);
      ctx.quadraticCurveTo(0, -R * 0.65, -R * w, -R * 0.35);
    } else if (h.style === 'afro' || h.style === 'curly' || h.style === 'wild') {
      for (let i = 0; i <= 12; i++) {
        const a = Math.PI + (i / 12) * Math.PI;
        const rr = R * (h.style === 'afro' ? 1.35 : 1.12) * (1 + (i % 2 ? 0.05 : -0.03));
        ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr * 0.9 - R * 0.15);
      }
      ctx.quadraticCurveTo(0, -R * 0.45, -R * 1.2, -R * 0.15);
    } else {
      ctx.moveTo(-R * 1.02, -R * 0.05);
      ctx.quadraticCurveTo(-R * 1.1, -R * 1.2, 0, -R * 1.12);
      ctx.quadraticCurveTo(R * 1.1, -R * 1.2, R * 1.02, -R * 0.05);
      ctx.quadraticCurveTo(R * 0.8, -R * 0.55, R * 0.2, -R * 0.5);
      ctx.quadraticCurveTo(-R * 0.1, -R * 0.75, -R * 0.4, -R * 0.45);
      ctx.quadraticCurveTo(-R * 0.85, -R * 0.4, -R * 1.02, -R * 0.05);
    }
    const hg = ctx.createLinearGradient(0, -R * 1.4, 0, 0);
    hg.addColorStop(0, shade(hair, 0.25));
    hg.addColorStop(1, hair);
    of(ctx, hg, ink(hair), lw * 1.5);
    if (h.style === 'bun') {
      ctx.beginPath();
      ctx.arc(0, -R * 1.2, R * 0.38, 0, TAU);
      of(ctx, hair, ink(hair), lw * 1.4);
    }
    // shine
    ctx.strokeStyle = alpha('#ffffff', 0.35);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(-R * 0.1, -R * 0.2, R * 0.75, -2.4, -1.9);
    ctx.stroke();
  } else {
    ctx.strokeStyle = alpha('#ffffff', 0.5);
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(-R * 0.1, -R * 0.1, R * 0.75, -2.4, -1.9);
    ctx.stroke();
    // side tufts
    ctx.fillStyle = hair;
    for (const sx of [-1, 1]) { ellipse(ctx, sx * R * 0.95, -R * 0.2, R * 0.16, R * 0.3); ctx.fill(); }
  }
  if (h.headband) {
    ctx.fillStyle = h.headband;
    ctx.beginPath();
    ctx.ellipse(0, -R * 0.55, R * 1.02, R * 0.16, 0, Math.PI, 0);
    ctx.lineTo(R * 1.02, -R * 0.45);
    ctx.ellipse(0, -R * 0.45, R * 1.02, R * 0.16, 0, 0, Math.PI, true);
    ctx.fill();
  }
  if (h.hat === 'chef') {
    ctx.beginPath();
    ctx.moveTo(-R * 0.75, -R * 0.6);
    ctx.lineTo(-R * 0.75, -R * 1.2);
    ctx.arc(-R * 0.45, -R * 1.45, R * 0.4, Math.PI * 0.8, Math.PI * 1.9);
    ctx.arc(R * 0.05, -R * 1.65, R * 0.45, Math.PI * 1.1, Math.PI * 1.95);
    ctx.arc(R * 0.5, -R * 1.42, R * 0.38, Math.PI * 1.3, Math.PI * 0.2);
    ctx.lineTo(R * 0.75, -R * 0.6);
    ctx.closePath();
    of(ctx, '#ffffff', '#8a8a9a', lw * 1.4);
  } else if (h.hat === 'cap') {
    ctx.beginPath();
    ctx.ellipse(0, -R * 0.55, R * 1.0, R * 0.65, 0, Math.PI, 0);
    ctx.closePath();
    of(ctx, h.top === '#6a8ab0' ? '#3a5a80' : '#e8344e', line, lw * 1.4);
    ctx.beginPath();
    ctx.ellipse(R * 0.6, -R * 0.55, R * 0.7, R * 0.14, 0.05, 0, TAU);
    of(ctx, h.top === '#6a8ab0' ? '#2a4a70' : '#b82a3e', line, lw * 1.2);
  } else if (h.hat === 'straw') {
    ctx.beginPath();
    ctx.ellipse(0, -R * 0.6, R * 1.6, R * 0.3, 0, 0, TAU);
    of(ctx, '#e8c76a', '#7a5a18', lw * 1.3);
    ctx.beginPath();
    ctx.ellipse(0, -R * 0.75, R * 0.75, R * 0.55, 0, Math.PI, 0);
    ctx.closePath();
    of(ctx, '#f2d47a', '#7a5a18', lw * 1.3);
    ctx.fillStyle = '#c0392b';
    ctx.fillRect(-R * 0.75, -R * 0.85, R * 1.5, R * 0.15);
  }
  ctx.restore();
}

/** A thought or speech bubble with an icon drawer inside, tail pointing down. */
export function drawBubble(ctx, w, h, drawIcon, pulse = 0) {
  ctx.save();
  const s = 1 + pulse * 0.06;
  ctx.scale(s, s);
  ctx.beginPath();
  const r = 14;
  ctx.moveTo(-w / 2 + r, -h);
  ctx.arcTo(w / 2, -h, w / 2, 0, r);
  ctx.arcTo(w / 2, 0, -w / 2, 0, r);
  ctx.lineTo(8, 0);
  ctx.lineTo(-2, 14);
  ctx.lineTo(-6, 0);
  ctx.arcTo(-w / 2, 0, -w / 2, -h, r);
  ctx.arcTo(-w / 2, -h, w / 2, -h, r);
  ctx.closePath();
  ctx.shadowColor = 'rgba(0,0,0,0.25)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#2a1630';
  ctx.stroke();
  ctx.translate(0, -h / 2);
  drawIcon(ctx);
  ctx.restore();
}

export { SKIN, HAIR };
