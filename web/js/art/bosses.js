// The bosses: Robo-Vac 3000 (level 10), Sir Barksalot (level 20), the Red
// Phantom (level 30) and the megaboss MegaMouse Mk. IX (level 40).
// Feet on y = 0, facing +x; the caller scales and flips.

import { shade, ellipse, alpha, roundRect } from './paint.js';
import { drawDog, drawMouse, drawLaserDot } from './critters.js';

const TAU = Math.PI * 2;

function of(ctx, fill, line, lw) {
  ctx.lineJoin = 'round';
  ctx.lineWidth = lw;
  ctx.strokeStyle = line;
  ctx.stroke();
  ctx.fillStyle = fill;
  ctx.fill();
}

export const BOSSES = {
  robovac: { name: 'Robo-Vac 3000', hp: 60, size: 1, scene: 'kitchen', color: '#53e0ff' },
  barksalot: { name: 'Sir Barksalot', hp: 90, size: 1, scene: 'street', color: '#c99a6a' },
  phantom: { name: 'The Red Phantom', hp: 110, size: 1, scene: 'rooftop', color: '#ff2a3a' },
  megamouse: { name: 'MegaMouse Mk. IX', hp: 200, size: 1, scene: 'lab', color: '#9aa4b8' },
};

/**
 * state: { t, mode: 'idle'|'charge'|'stunned'|'attack'|'hurt'|'dead', hp01, phase }
 */
export function drawBoss(ctx, id, s) {
  switch (id) {
    case 'robovac': return drawRobovac(ctx, s);
    case 'barksalot': return drawBarksalot(ctx, s);
    case 'phantom': return drawPhantom(ctx, s);
    default: return drawMegamouse(ctx, s);
  }
}

function drawRobovac(ctx, s) {
  const t = s.t;
  const stunned = s.mode === 'stunned';
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ellipse(ctx, 0, 0, 120, 22);
  ctx.fill();
  // spinning side brushes
  for (const sx of [-1, 1]) {
    ctx.save();
    ctx.translate(sx * 90, -6);
    ctx.scale(1, 0.32);
    ctx.rotate(t * (stunned ? 2 : 20) * sx);
    ctx.strokeStyle = '#444';
    ctx.lineWidth = 4;
    for (let i = 0; i < 4; i++) { ctx.rotate(TAU / 4); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(34, 4); ctx.stroke(); }
    ctx.restore();
  }
  const bob = stunned ? Math.sin(t * 30) * 2 : 0;
  ctx.translate(0, bob);
  // body
  ctx.beginPath();
  ctx.ellipse(0, -26, 120, 34, 0, 0, Math.PI);
  ctx.lineTo(-120, -46);
  ctx.ellipse(0, -46, 120, 34, 0, Math.PI, 0);
  ctx.closePath();
  of(ctx, ctx.createLinearGradient(0, -80, 0, 0), '#0b0d14', 3);
  const g = ctx.createLinearGradient(0, -80, 0, 0);
  g.addColorStop(0, '#5b6478');
  g.addColorStop(1, '#141824');
  ctx.fillStyle = g;
  ctx.fill();
  // bumper
  ctx.beginPath();
  ctx.ellipse(0, -30, 121, 34, 0, 0.15, Math.PI - 0.15);
  ctx.strokeStyle = '#2a2a30';
  ctx.lineWidth = 10;
  ctx.stroke();
  // top
  ctx.beginPath();
  ctx.ellipse(0, -46, 120, 34, 0, 0, TAU);
  const g2 = ctx.createRadialGradient(-40, -62, 4, 0, -46, 130);
  g2.addColorStop(0, '#c8d2e8');
  g2.addColorStop(0.5, '#56607a');
  g2.addColorStop(1, '#262c3c');
  of(ctx, g2, '#0b0d14', 3);
  // a face on the display
  roundRect(ctx, -46, -68, 92, 40, 12);
  of(ctx, '#05080c', '#2a3448', 3);
  const col = stunned ? '#ffd54a' : s.mode === 'charge' ? '#ff2a3a' : '#53e0ff';
  ctx.save();
  ctx.shadowColor = col;
  ctx.shadowBlur = 12;
  ctx.strokeStyle = col;
  ctx.fillStyle = col;
  ctx.lineWidth = 4;
  if (stunned) {
    // spiral eyes
    for (const ex of [-20, 20]) {
      ctx.beginPath();
      for (let a = 0; a < 12; a += 0.4) ctx.lineTo(ex + Math.cos(a + t * 8) * a * 0.8, -48 + Math.sin(a + t * 8) * a * 0.8);
      ctx.stroke();
    }
  } else if (s.mode === 'charge') {
    ctx.beginPath(); ctx.moveTo(-32, -58); ctx.lineTo(-10, -50); ctx.moveTo(32, -58); ctx.lineTo(10, -50); ctx.stroke();
    ctx.beginPath(); ctx.arc(-20, -44, 5, 0, TAU); ctx.arc(20, -44, 5, 0, TAU); ctx.fill();
  } else {
    ctx.beginPath(); ctx.arc(-20, -48, 7, 0, TAU); ctx.arc(20, -48, 7, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(0, -40, 12, 0.2, Math.PI - 0.2); ctx.stroke();
  }
  ctx.restore();
  // stars when stunned
  if (stunned) {
    for (let i = 0; i < 4; i++) {
      const a = t * 4 + (i / 4) * TAU;
      ctx.fillStyle = '#ffd54a';
      ctx.beginPath();
      const x = Math.cos(a) * 70, y = -110 + Math.sin(a) * 14;
      for (let k = 0; k < 10; k++) { const r = k % 2 ? 4 : 10; const aa = -Math.PI / 2 + (k * Math.PI) / 5; ctx.lineTo(x + Math.cos(aa) * r, y + Math.sin(aa) * r); }
      ctx.fill();
    }
  }
  // antenna with a little crown: it is the boss after all
  ctx.strokeStyle = '#8a8e98';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(60, -70); ctx.lineTo(74, -118); ctx.stroke();
  ctx.fillStyle = s.mode === 'charge' ? '#ff2a3a' : '#53e0ff';
  ctx.beginPath(); ctx.arc(74, -122, 7, 0, TAU); ctx.fill();
  ctx.restore();
}

function drawBarksalot(ctx, s) {
  const t = s.t;
  const act = s.mode === 'charge' ? 'charge' : s.mode === 'stunned' ? 'pant' : s.mode === 'attack' ? 'bark' : s.mode === 'hurt' ? 'scared' : 'idle';
  ctx.save();
  ctx.scale(2.3, 2.3);
  drawDog(ctx, 'bulldog', { action: act, t, walk: t * 10, hat: 'tophat', scale: 2.3 });
  ctx.restore();
  if (s.mode === 'stunned') {
    // sweat and a little "puff puff"
    ctx.fillStyle = '#ffffff';
    ctx.font = '28px "Lilita One", sans-serif';
    ctx.textAlign = 'center';
    ctx.globalAlpha = 0.6 + 0.4 * Math.sin(t * 6);
    ctx.fillText('huff… puff…', 40, -230);
    ctx.globalAlpha = 1;
  }
}

function drawPhantom(ctx, s) {
  const t = s.t;
  const hurt = s.mode === 'hurt';
  ctx.save();
  ctx.translate(0, -120 + Math.sin(t * 2) * 12);
  // a cloak of red light
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = alpha('#ff2a3a', 0.08);
    ctx.beginPath();
    ctx.moveTo(-70 - i * 8, 0);
    for (let x = -70 - i * 8; x <= 70 + i * 8; x += 10) ctx.lineTo(x, 100 + Math.sin(x * 0.08 + t * 5 + i) * 14 + i * 6);
    ctx.lineTo(70 + i * 8, 0);
    ctx.quadraticCurveTo(0, -110 - i * 6, -70 - i * 8, 0);
    ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';
  drawLaserDot(ctx, t, hurt ? '#ffffff' : '#ff2a3a', 3.2);
  // the face of a mischievous spirit
  ctx.fillStyle = '#1a0006';
  ctx.beginPath(); ctx.ellipse(-18, -8, 8, hurt ? 2 : 12, -0.2, 0, TAU); ctx.ellipse(18, -8, 8, hurt ? 2 : 12, 0.2, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#1a0006';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(0, 10, 16, 0.2, Math.PI - 0.2); ctx.stroke();
  // orbiting mini dots
  for (let i = 0; i < 6; i++) {
    const a = t * 2.5 + (i / 6) * TAU;
    ctx.save();
    ctx.translate(Math.cos(a) * 110, Math.sin(a) * 40);
    drawLaserDot(ctx, t + i, '#ff5a6a', 0.6);
    ctx.restore();
  }
  ctx.restore();
}

function drawMegamouse(ctx, s) {
  const t = s.t;
  const phase = s.phase || 1;
  const walk = s.mode === 'charge' ? t * 16 : t * 4;
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ellipse(ctx, 0, 0, 200, 34);
  ctx.fill();
  // tank treads
  for (const sx of [-1, 1]) {
    ctx.save();
    ctx.translate(sx * 110, 0);
    roundRect(ctx, -70, -62, 140, 60, 30);
    of(ctx, '#2a2e38', '#0a0c12', 4);
    ctx.fillStyle = '#4a4e58';
    for (let i = 0; i < 9; i++) {
      const x = -60 + ((i * 16 + walk * 10) % 130);
      ctx.fillRect(x, -60, 6, 8);
      ctx.fillRect(x, -12, 6, 8);
    }
    for (const wx of [-40, 0, 40]) { ctx.beginPath(); ctx.arc(wx, -32, 16, 0, TAU); of(ctx, '#5a5e68', '#0a0c12', 3); }
    ctx.restore();
  }
  // body: a gigantic chrome mouse
  ctx.save();
  ctx.translate(0, -60 + Math.sin(t * 3) * 3);
  ctx.scale(8, 8);
  drawMouse(ctx, 'mega', t, s.mode !== 'stunned', s.mode === 'hurt');
  ctx.restore();
  // cockpit dome with three tiny mouse pilots
  ctx.save();
  ctx.translate(20, -230);
  ctx.beginPath();
  ctx.arc(0, 0, 60, Math.PI, 0);
  ctx.closePath();
  ctx.fillStyle = alpha('#9af0ff', 0.3);
  ctx.fill();
  ctx.strokeStyle = '#c8d2e8';
  ctx.lineWidth = 4;
  ctx.stroke();
  for (let i = 0; i < 3; i++) {
    ctx.save();
    ctx.translate(-30 + i * 30, -6 + Math.sin(t * 6 + i) * 2);
    ctx.fillStyle = '#c8ccd6';
    ctx.beginPath(); ctx.arc(0, -12, 11, 0, TAU); ctx.fill();
    ctx.fillStyle = '#f3a5b5';
    ctx.beginPath(); ctx.arc(-8, -22, 6, 0, TAU); ctx.arc(8, -22, 6, 0, TAU); ctx.fill();
    ctx.fillStyle = '#000';
    ctx.beginPath(); ctx.arc(-4, -13, 2, 0, TAU); ctx.arc(4, -13, 2, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ff3344';
    ctx.fillRect(-10, -6, 20, 6);
    ctx.restore();
  }
  ctx.fillStyle = alpha('#ffffff', 0.35);
  ctx.beginPath(); ctx.ellipse(-24, -36, 14, 8, -0.5, 0, TAU); ctx.fill();
  ctx.restore();
  // laser cannons on the shoulders
  for (const [cx, cy] of [[-60, -200], [110, -170]]) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.15 + Math.sin(t * 2 + cx) * 0.1);
    roundRect(ctx, -10, -12, 80, 24, 8);
    of(ctx, '#5a6478', '#0a0c12', 3);
    ctx.fillStyle = s.mode === 'attack' ? '#ff2a3a' : '#7a1020';
    ctx.shadowColor = '#ff2a3a';
    ctx.shadowBlur = s.mode === 'attack' ? 20 : 0;
    ctx.beginPath(); ctx.arc(72, 0, 9, 0, TAU); ctx.fill();
    ctx.restore();
  }
  // the big wind-up key on its back: its weak spot
  ctx.save();
  ctx.translate(-150, -190);
  ctx.rotate(Math.sin(t * 2) * 0.1);
  ctx.strokeStyle = '#6b4a06';
  ctx.lineWidth = 12;
  ctx.beginPath(); ctx.moveTo(30, 20); ctx.lineTo(0, 0); ctx.stroke();
  ctx.scale(Math.cos(t * (s.mode === 'stunned' ? 1 : 5)), 1);
  ctx.beginPath();
  ctx.ellipse(-30, 0, 30, 22, 0, 0, TAU);
  ctx.ellipse(30, 0, 30, 22, 0, 0, TAU);
  const kg = ctx.createLinearGradient(0, -22, 0, 22);
  kg.addColorStop(0, '#fff3a0');
  kg.addColorStop(1, '#c08a10');
  of(ctx, kg, '#6b4a06', 4);
  ctx.restore();
  if (phase >= 3) {
    // sparks: it is falling apart
    for (let i = 0; i < 5; i++) {
      const u = (t * 2 + i * 0.37) % 1;
      ctx.fillStyle = alpha('#ffd54a', 1 - u);
      ctx.beginPath(); ctx.arc(-80 + i * 40 + u * 20, -150 - u * 60, 4, 0, TAU); ctx.fill();
    }
  }
  ctx.restore();
}

/** Boss height for hit tests and the name tag. */
export function bossHeight(id) {
  return { robovac: 90, barksalot: 200, phantom: 260, megamouse: 300 }[id] || 150;
}
export function bossRadius(id) {
  return { robovac: 115, barksalot: 120, phantom: 80, megamouse: 190 }[id] || 100;
}

export { shade };
