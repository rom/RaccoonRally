// Food, pick-ups and world props. Static props are rendered once into an
// off-screen sprite (at 2x for crisp scaling) and then blitted; animated ones
// are drawn live. Every prop is anchored at its bottom centre.

import { TAU, rng, shade, rgba, rrect, furEllipse, capsule } from '../util.js';

const OUT = '#231d26';

// ---------------------------------------------------------------------------
// food

export const FOODS = ['pizza', 'donut', 'burger', 'apple', 'fish', 'catfood', 'hotdog', 'cake', 'taco', 'cheese', 'cookie', 'banana', 'berries', 'corn', 'fries', 'icecream', 'drumstick', 'acorn', 'sandwich', 'marshmallow'];
export const FOOD_POINTS = { pizza: 150, donut: 120, burger: 180, apple: 60, fish: 140, catfood: 110, hotdog: 130, cake: 250, taco: 160, cheese: 120, cookie: 90, banana: 70, berries: 50, corn: 80, fries: 110, icecream: 170, drumstick: 160, acorn: 40, sandwich: 140, marshmallow: 60, trophy: 1000, key: 0 };

export function drawFood(ctx, kind, x, y, s = 1, t = 0, glow = true) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.strokeStyle = OUT; ctx.lineWidth = 1.6;
  if (glow) {
    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 26);
    g.addColorStop(0, `rgba(255,240,150,${0.35 + Math.sin(t * 4) * 0.12})`); g.addColorStop(1, 'rgba(255,240,150,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 26, 0, TAU); ctx.fill();
  }
  switch (kind) {
    case 'pizza':
      ctx.fillStyle = '#e9b35f'; ctx.beginPath(); ctx.moveTo(-14, -10); ctx.quadraticCurveTo(0, -16, 14, -10); ctx.lineTo(0, 16); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffd54a'; ctx.beginPath(); ctx.moveTo(-11, -7); ctx.quadraticCurveTo(0, -11, 11, -7); ctx.lineTo(0, 12); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#c0392b'; for (const [a, b] of [[-4, -4], [4, -3], [0, 4]]) { ctx.beginPath(); ctx.arc(a, b, 2.6, 0, TAU); ctx.fill(); }
      ctx.fillStyle = '#ffd54a'; ctx.beginPath(); ctx.moveTo(3, 6); ctx.quadraticCurveTo(4, 14, 2, 18); ctx.lineWidth = 2; ctx.stroke(); ctx.fill();
      break;
    case 'donut': {
      ctx.fillStyle = '#d89a54'; ctx.beginPath(); ctx.arc(0, 0, 13, 0, TAU); ctx.arc(0, 0, 4.5, 0, TAU, true); ctx.fill('evenodd'); ctx.stroke();
      ctx.fillStyle = '#ff7eb6'; ctx.beginPath(); furEllipse(ctx, 0, -1, 11, 10, 0, 10, 0.08, 3); ctx.arc(0, -0.5, 5, 0, TAU, true); ctx.fill('evenodd');
      const r = rng(5); const cols = ['#fff', '#4fc3f7', '#ffeb3b', '#81c784'];
      for (let i = 0; i < 12; i++) { const a = r() * TAU, d = 6 + r() * 4; ctx.save(); ctx.translate(Math.cos(a) * d, Math.sin(a) * d - 1); ctx.rotate(r() * 3); ctx.fillStyle = cols[i % 4]; ctx.fillRect(-1.5, -0.6, 3, 1.2); ctx.restore(); }
      break;
    }
    case 'burger':
      ctx.fillStyle = '#e2a54b'; ctx.beginPath(); ctx.moveTo(-14, -2); ctx.quadraticCurveTo(-14, -15, 0, -15); ctx.quadraticCurveTo(14, -15, 14, -2); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#7fd14e'; ctx.beginPath(); ctx.moveTo(-15, -1); for (let i = 0; i < 7; i++) ctx.lineTo(-15 + i * 5, i % 2 ? 3 : -1); ctx.lineTo(15, 1); ctx.fill();
      ctx.fillStyle = '#ffcc33'; ctx.fillRect(-14, 1, 28, 3);
      ctx.fillStyle = '#6b3a1e'; rrect(ctx, -14, 3, 28, 6, 3); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#e2a54b'; rrect(ctx, -14, 9, 28, 6, 3); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff4d0'; for (const [a, b] of [[-6, -10], [0, -12], [6, -9], [-2, -7]]) { ctx.beginPath(); ctx.ellipse(a, b, 1.2, 0.7, 0.3, 0, TAU); ctx.fill(); }
      break;
    case 'apple':
      ctx.fillStyle = '#e53935'; ctx.beginPath(); ctx.moveTo(0, -8); ctx.bezierCurveTo(10, -16, 18, -2, 10, 10); ctx.bezierCurveTo(6, 15, 2, 12, 0, 12); ctx.bezierCurveTo(-2, 12, -6, 15, -10, 10); ctx.bezierCurveTo(-18, -2, -10, -16, 0, -8); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#5d3a1a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(1, -15); ctx.stroke();
      ctx.fillStyle = '#4caf50'; ctx.beginPath(); ctx.ellipse(5, -13, 5, 2.4, -0.5, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.beginPath(); ctx.ellipse(-6, -3, 2.5, 4, 0.4, 0, TAU); ctx.fill();
      break;
    case 'fish':
      ctx.fillStyle = '#6fa8c9'; ctx.beginPath(); ctx.ellipse(-2, 0, 13, 7, 0, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(18, -7); ctx.lineTo(18, 7); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#3d6b8a'; ctx.lineWidth = 1; for (let i = -6; i < 6; i += 3) { ctx.beginPath(); ctx.arc(i, 0, 3, -1, 1); ctx.stroke(); }
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-9, -2, 2.2, 0, TAU); ctx.fill(); ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(-9.5, -2, 1, 0, TAU); ctx.fill();
      break;
    case 'catfood':
      ctx.fillStyle = '#c9ced6'; rrect(ctx, -11, -9, 22, 18, 3); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#8e44ad'; ctx.fillRect(-11, -4, 22, 9);
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, 3.4, 0, TAU); ctx.fill();
      ctx.fillStyle = '#d98b5f'; ctx.beginPath(); ctx.ellipse(0, -9, 10, 3, 0, 0, TAU); ctx.fill(); ctx.stroke();
      break;
    case 'hotdog':
      ctx.fillStyle = '#e8b260'; ctx.beginPath(); ctx.ellipse(0, 3, 16, 6, 0, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#c0533a'; capsule(ctx, -17, -1, 4.5, 17, -1, 4.5); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#f1c40f'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-12, -2); for (let i = 0; i < 8; i++) ctx.lineTo(-12 + i * 3.4, i % 2 ? -4 : 0); ctx.stroke();
      break;
    case 'cake':
      ctx.fillStyle = '#fff3e0'; ctx.beginPath(); ctx.moveTo(-14, 10); ctx.lineTo(-14, -4); ctx.lineTo(14, -10); ctx.lineTo(14, 10); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ec407a'; ctx.fillRect(-14, 1, 28, 3); ctx.fillStyle = '#8d5524'; ctx.fillRect(-14, 5, 28, 5);
      ctx.fillStyle = '#ff6f91'; ctx.beginPath(); ctx.moveTo(-15, -4); ctx.lineTo(15, -11); ctx.lineTo(15, -7); ctx.quadraticCurveTo(8, -2, 2, -5); ctx.quadraticCurveTo(-6, 0, -15, -1); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#d50000'; ctx.beginPath(); ctx.arc(4, -13, 3.5, 0, TAU); ctx.fill(); ctx.stroke();
      break;
    case 'taco':
      ctx.fillStyle = '#7cb342'; ctx.beginPath(); ctx.ellipse(0, -4, 13, 6, 0, Math.PI, TAU); ctx.fill();
      ctx.fillStyle = '#e53935'; for (let i = -9; i < 10; i += 6) { ctx.beginPath(); ctx.arc(i, -6, 2.4, 0, TAU); ctx.fill(); }
      ctx.fillStyle = '#ffca28'; ctx.beginPath(); ctx.arc(0, -2, 14, Math.PI * 0.05, Math.PI * 0.95); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -2, 14, Math.PI * 1.0, Math.PI * 2.0, true); ctx.stroke();
      break;
    case 'cheese':
      ctx.fillStyle = '#ffd54f'; ctx.beginPath(); ctx.moveTo(-14, 8); ctx.lineTo(14, 8); ctx.lineTo(14, -2); ctx.lineTo(-14, -10); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#f0b429'; for (const [a, b, r] of [[-6, 1, 2.6], [5, 3, 2], [8, -1, 1.5], [-1, 5, 1.4]]) { ctx.beginPath(); ctx.arc(a, b, r, 0, TAU); ctx.fill(); }
      break;
    case 'cookie': {
      ctx.fillStyle = '#d7a05a'; furEllipse(ctx, 0, 0, 12, 12, 0, 12, 0.06, 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#4e2a12'; const r = rng(9); for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.arc(-7 + r() * 14, -7 + r() * 14, 1.8, 0, TAU); ctx.fill(); }
      break;
    }
    case 'banana':
      ctx.fillStyle = '#ffe135'; ctx.beginPath(); ctx.moveTo(-14, -8); ctx.quadraticCurveTo(-8, 12, 14, 6); ctx.quadraticCurveTo(-2, 6, -10, -10); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#5d4037'; ctx.fillRect(-15, -11, 4, 4);
      break;
    case 'berries':
      for (const [a, b] of [[-6, 2], [5, 3], [0, -5], [-1, 6], [7, -4]]) { ctx.fillStyle = '#5e35b1'; ctx.beginPath(); ctx.arc(a, b, 5, 0, TAU); ctx.fill(); ctx.stroke(); ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.beginPath(); ctx.arc(a - 1.5, b - 1.5, 1.3, 0, TAU); ctx.fill(); }
      ctx.fillStyle = '#43a047'; ctx.beginPath(); ctx.ellipse(0, -11, 6, 2.5, 0.3, 0, TAU); ctx.fill();
      break;
    case 'corn':
      ctx.fillStyle = '#9ccc65'; ctx.beginPath(); ctx.moveTo(-4, 14); ctx.quadraticCurveTo(-14, 0, -6, -14); ctx.lineTo(-2, 10); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffd740'; ctx.beginPath(); ctx.ellipse(1, -1, 6, 14, 0.15, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#f9a825'; for (let i = -10; i < 12; i += 4) for (let j = -3; j <= 3; j += 3) { ctx.beginPath(); ctx.arc(1 + j + i * 0.15, i, 1.1, 0, TAU); ctx.fill(); }
      ctx.fillStyle = '#9ccc65'; ctx.beginPath(); ctx.moveTo(6, 14); ctx.quadraticCurveTo(14, 2, 8, -10); ctx.lineTo(4, 10); ctx.fill(); ctx.stroke();
      break;
    case 'fries':
      for (let i = -3; i <= 3; i++) { ctx.fillStyle = '#ffd54f'; ctx.save(); ctx.translate(i * 3, -2); ctx.rotate(i * 0.08); ctx.fillRect(-1.6, -14 + Math.abs(i) * 2, 3.2, 14); ctx.strokeRect(-1.6, -14 + Math.abs(i) * 2, 3.2, 14); ctx.restore(); }
      ctx.fillStyle = '#e53935'; ctx.beginPath(); ctx.moveTo(-12, -4); ctx.lineTo(12, -4); ctx.lineTo(9, 14); ctx.lineTo(-9, 14); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffeb3b'; ctx.font = 'bold 9px sans-serif'; ctx.fillText('M', -4, 8);
      break;
    case 'icecream':
      ctx.fillStyle = '#e0a458'; ctx.beginPath(); ctx.moveTo(-8, -2); ctx.lineTo(8, -2); ctx.lineTo(0, 18); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#b0773a'; ctx.lineWidth = 0.8; for (let i = -6; i < 8; i += 4) { ctx.beginPath(); ctx.moveTo(i, -2); ctx.lineTo(i * 0.2 + 2, 14); ctx.stroke(); }
      ctx.strokeStyle = OUT; ctx.lineWidth = 1.6;
      ctx.fillStyle = '#ffc1e3'; ctx.beginPath(); ctx.arc(0, -8, 9, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff8e1'; ctx.beginPath(); ctx.arc(0, -16, 7, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#d50000'; ctx.beginPath(); ctx.arc(2, -23, 2.6, 0, TAU); ctx.fill();
      break;
    case 'drumstick':
      ctx.fillStyle = '#f5f5f5'; capsule(ctx, 4, 4, 2.4, 14, 12, 2.4); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(15, 14, 3, 0, TAU); ctx.arc(13, 15.5, 3, 0, TAU); ctx.fill();
      ctx.fillStyle = '#c47a2c'; ctx.beginPath(); ctx.ellipse(-3, -3, 11, 9, 0.7, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.ellipse(-6, -6, 3, 2, 0.7, 0, TAU); ctx.fill();
      break;
    case 'acorn':
      ctx.fillStyle = '#b5651d'; ctx.beginPath(); ctx.ellipse(0, 3, 8, 10, 0, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#6d4c41'; ctx.beginPath(); ctx.ellipse(0, -5, 10, 6, 0, Math.PI, TAU); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillRect(-1, -14, 2, 4);
      break;
    case 'sandwich':
      ctx.fillStyle = '#f3d9a4'; ctx.beginPath(); ctx.moveTo(-14, 8); ctx.lineTo(0, -12); ctx.lineTo(14, 8); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#8bc34a'; ctx.fillRect(-11, 2, 22, 2); ctx.fillStyle = '#e57373'; ctx.fillRect(-12, 4, 24, 2); ctx.fillStyle = '#ffeb3b'; ctx.fillRect(-13, 6, 26, 2);
      break;
    case 'marshmallow':
      ctx.strokeStyle = '#8d6e63'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-14, 14); ctx.lineTo(6, -6); ctx.stroke();
      ctx.strokeStyle = OUT; ctx.lineWidth = 1.6;
      ctx.fillStyle = '#fffaf0'; rrect(ctx, 0, -16, 12, 12, 4); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#d7a05a'; rrect(ctx, 0, -16, 12, 4, 2); ctx.fill();
      break;
    case 'trophy': {
      const g = ctx.createLinearGradient(-12, -16, 12, 12);
      g.addColorStop(0, '#fff7b0'); g.addColorStop(0.5, '#f4c430'); g.addColorStop(1, '#b8860b');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(-12, -16); ctx.lineTo(12, -16); ctx.quadraticCurveTo(12, 2, 0, 4); ctx.quadraticCurveTo(-12, 2, -12, -16); ctx.fill(); ctx.stroke();
      ctx.fillRect(-2, 4, 4, 6); ctx.fillRect(-8, 10, 16, 5); ctx.strokeRect(-8, 10, 16, 5);
      ctx.lineWidth = 2.5; ctx.strokeStyle = '#d4a017'; ctx.beginPath(); ctx.arc(-13, -9, 5, Math.PI * 0.5, Math.PI * 1.5); ctx.arc(13, -9, 5, Math.PI * 1.5, Math.PI * 0.5); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fillRect(-7, -13, 3, 9);
      break;
    }
    case 'key':
      ctx.fillStyle = '#f4c430'; ctx.beginPath(); ctx.arc(-8, 0, 7, 0, TAU); ctx.arc(-8, 0, 3, 0, TAU, true); ctx.fill('evenodd'); ctx.stroke();
      ctx.fillRect(-2, -2, 18, 4); ctx.strokeRect(-2, -2, 18, 4); ctx.fillRect(10, 2, 3, 5); ctx.fillRect(14, 2, 2, 4);
      break;
    case 'skateboard':
      ctx.fillStyle = '#ff7043'; rrect(ctx, -20, -6, 40, 6, 3); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.font = 'bold 5px sans-serif'; ctx.fillText('RAD', -6, -1);
      ctx.fillStyle = '#333'; for (const x of [-12, 12]) { ctx.beginPath(); ctx.arc(x, 3, 3.6, 0, TAU); ctx.fill(); }
      break;
    case 'blower':
      ctx.fillStyle = '#ff9800'; rrect(ctx, -14, -10, 18, 16, 4); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#555'; ctx.fillRect(4, -6, 16, 6); ctx.strokeRect(4, -6, 16, 6);
      ctx.fillStyle = '#222'; ctx.fillRect(-10, -16, 3, 7);
      break;
    case 'heart':
      ctx.fillStyle = '#ff4d6d'; ctx.beginPath(); ctx.moveTo(0, 12); ctx.bezierCurveTo(-18, 0, -10, -16, 0, -6); ctx.bezierCurveTo(10, -16, 18, 0, 0, 12); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.ellipse(-5, -4, 3, 2, -0.6, 0, TAU); ctx.fill();
      break;
    default:
      ctx.fillStyle = '#ccc'; ctx.beginPath(); ctx.arc(0, 0, 10, 0, TAU); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// world props

function wood(ctx, x, y, w, h, col) {
  ctx.fillStyle = col; ctx.fillRect(x, y, w, h); ctx.strokeRect(x, y, w, h);
  ctx.strokeStyle = rgba('#000000', 0.18); ctx.lineWidth = 1;
  const r = rng(Math.floor(x * 7 + y * 3 + w));
  for (let i = 0; i < 3; i++) { const yy = y + 4 + r() * (h - 8); ctx.beginPath(); ctx.moveTo(x + 2, yy); ctx.quadraticCurveTo(x + w / 2, yy + (r() - 0.5) * 4, x + w - 2, yy); ctx.stroke(); }
  ctx.strokeStyle = OUT; ctx.lineWidth = 2;
}

function tree(ctx, w, h, v) {
  const r = rng(v * 31 + 7);
  const trunkW = w * 0.16;
  const tg = ctx.createLinearGradient(-trunkW, 0, trunkW, 0);
  tg.addColorStop(0, '#4a2f1b'); tg.addColorStop(0.5, '#7b5233'); tg.addColorStop(1, '#3b2414');
  ctx.fillStyle = tg;
  ctx.beginPath(); ctx.moveTo(-trunkW * 1.4, 0); ctx.quadraticCurveTo(-trunkW * 0.7, -h * 0.3, -trunkW * 0.6, -h * 0.62); ctx.lineTo(trunkW * 0.6, -h * 0.62); ctx.quadraticCurveTo(trunkW * 0.7, -h * 0.3, trunkW * 1.4, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1.5;
  for (let i = 0; i < 6; i++) { const x = (r() - 0.5) * trunkW; ctx.beginPath(); ctx.moveTo(x, -4); ctx.lineTo(x * 0.6 + (r() - 0.5) * 4, -h * 0.55); ctx.stroke(); }
  ctx.strokeStyle = OUT; ctx.lineWidth = 2;
  // branches
  ctx.strokeStyle = '#4a2f1b'; ctx.lineWidth = trunkW * 0.35;
  for (let i = 0; i < 3; i++) { const y = -h * (0.45 + i * 0.08), d = i % 2 ? 1 : -1; ctx.beginPath(); ctx.moveTo(0, y); ctx.quadraticCurveTo(d * w * 0.2, y - 10, d * w * 0.34, y - 30); ctx.stroke(); }
  ctx.strokeStyle = OUT; ctx.lineWidth = 2;
  const greens = v % 3 === 0 ? ['#2e7d32', '#388e3c', '#43a047', '#66bb6a'] : v % 3 === 1 ? ['#33691e', '#558b2f', '#689f38', '#8bc34a'] : ['#1b5e20', '#2e7d32', '#388e3c', '#4caf50'];
  const blobs = [];
  for (let i = 0; i < 14; i++) blobs.push([(r() - 0.5) * w * 0.8, -h * (0.62 + r() * 0.32), w * (0.18 + r() * 0.14)]);
  blobs.sort((a, b) => a[1] - b[1]);
  for (let pass = 0; pass < 2; pass++) for (const [bx, by, br] of blobs) {
    if (pass === 0) { ctx.fillStyle = OUT; furEllipse(ctx, bx, by, br + 2, br * 0.9 + 2, 0, 9, 0.12, Math.floor(bx)); ctx.fill(); }
    else {
      const g = ctx.createRadialGradient(bx - br * 0.3, by - br * 0.4, br * 0.1, bx, by, br);
      g.addColorStop(0, greens[3]); g.addColorStop(0.6, greens[1]); g.addColorStop(1, greens[0]);
      ctx.fillStyle = g; furEllipse(ctx, bx, by, br, br * 0.9, 0, 9, 0.12, Math.floor(bx)); ctx.fill();
    }
  }
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  for (let i = 0; i < 20; i++) { ctx.beginPath(); ctx.ellipse((r() - 0.6) * w * 0.7, -h * (0.7 + r() * 0.25), 4, 2, r() * 3, 0, TAU); ctx.fill(); }
}

function pine(ctx, w, h, v) {
  ctx.fillStyle = '#5d3a1f'; ctx.fillRect(-w * 0.06, -h * 0.25, w * 0.12, h * 0.25); ctx.strokeRect(-w * 0.06, -h * 0.25, w * 0.12, h * 0.25);
  const cols = ['#1b4d2b', '#24613a', '#2f7a48'];
  for (let i = 0; i < 4; i++) {
    const y0 = -h * (0.18 + i * 0.2), ww = w * (0.55 - i * 0.1);
    ctx.fillStyle = cols[(i + v) % 3];
    ctx.beginPath(); ctx.moveTo(-ww, y0); ctx.lineTo(0, y0 - h * 0.34); ctx.lineTo(ww, y0);
    ctx.quadraticCurveTo(ww * 0.5, y0 - 6, 0, y0 + 2); ctx.quadraticCurveTo(-ww * 0.5, y0 - 6, -ww, y0); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
}

function car(ctx, w, h, v, colOverride) {
  const cols = ['#e53935', '#1e88e5', '#fdd835', '#43a047', '#8e24aa', '#f5f5f5', '#ff7043', '#455a64'];
  const col = colOverride || cols[(((v | 0) % cols.length) + cols.length) % cols.length];
  const g = ctx.createLinearGradient(0, -h, 0, 0);
  g.addColorStop(0, shade(col, 0.25)); g.addColorStop(1, shade(col, -0.25));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-w / 2 + 6, -14); ctx.lineTo(-w / 2, -h * 0.42); ctx.quadraticCurveTo(-w / 2 + 4, -h * 0.55, -w * 0.32, -h * 0.56);
  ctx.lineTo(-w * 0.2, -h * 0.95); ctx.quadraticCurveTo(0, -h, w * 0.18, -h * 0.95); ctx.lineTo(w * 0.32, -h * 0.58);
  ctx.quadraticCurveTo(w / 2, -h * 0.55, w / 2, -h * 0.35); ctx.lineTo(w / 2 - 4, -14); ctx.closePath(); ctx.fill(); ctx.stroke();
  // windows
  ctx.fillStyle = '#9fd3ff';
  ctx.beginPath(); ctx.moveTo(-w * 0.26, -h * 0.58); ctx.lineTo(-w * 0.17, -h * 0.88); ctx.lineTo(-w * 0.02, -h * 0.9); ctx.lineTo(-w * 0.02, -h * 0.58); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(w * 0.02, -h * 0.58); ctx.lineTo(w * 0.02, -h * 0.9); ctx.lineTo(w * 0.15, -h * 0.88); ctx.lineTo(w * 0.26, -h * 0.6); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.beginPath(); ctx.moveTo(-w * 0.15, -h * 0.85); ctx.lineTo(-w * 0.1, -h * 0.85); ctx.lineTo(-w * 0.18, -h * 0.62); ctx.lineTo(-w * 0.22, -h * 0.62); ctx.fill();
  // details
  ctx.strokeStyle = rgba('#000000', 0.35); ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(0, -h * 0.56); ctx.lineTo(0, -20); ctx.stroke();
  ctx.fillStyle = '#ddd'; ctx.fillRect(-w * 0.12, -h * 0.47, 10, 3); ctx.fillRect(w * 0.06, -h * 0.47, 10, 3);
  ctx.strokeStyle = OUT; ctx.lineWidth = 2;
  ctx.fillStyle = '#fff59d'; ctx.beginPath(); ctx.ellipse(w / 2 - 6, -h * 0.4, 5, 7, 0, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#e53935'; ctx.fillRect(-w / 2 + 1, -h * 0.46, 6, 12); ctx.strokeRect(-w / 2 + 1, -h * 0.46, 6, 12);
  ctx.fillStyle = '#ccc'; rrect(ctx, -w / 2 - 2, -22, w + 4, 8, 4); ctx.fill(); ctx.stroke();
  for (const x of [-w * 0.3, w * 0.3]) {
    ctx.fillStyle = '#1d1d1d'; ctx.beginPath(); ctx.arc(x, -10, h * 0.2, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#b0bec5'; ctx.beginPath(); ctx.arc(x, -10, h * 0.1, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#78909c'; for (let i = 0; i < 5; i++) { const a = i * TAU / 5; ctx.beginPath(); ctx.moveTo(x, -10); ctx.lineTo(x + Math.cos(a) * h * 0.1, -10 + Math.sin(a) * h * 0.1); ctx.stroke(); }
    ctx.strokeStyle = OUT;
  }
}

function house(ctx, w, h, v) {
  const walls = ['#f6e3c5', '#cfe3f2', '#f2d0d0', '#d8ecd0', '#efe2a8'];
  const roofs = ['#8d3b2f', '#41505e', '#6d4c41', '#2f5d50', '#7b1fa2'];
  const wc = walls[v % walls.length], rc = roofs[v % roofs.length];
  ctx.fillStyle = wc; ctx.fillRect(-w / 2, -h * 0.62, w, h * 0.62); ctx.strokeRect(-w / 2, -h * 0.62, w, h * 0.62);
  ctx.strokeStyle = rgba('#000000', 0.08); ctx.lineWidth = 1;
  for (let y = -h * 0.62 + 8; y < 0; y += 9) { ctx.beginPath(); ctx.moveTo(-w / 2, y); ctx.lineTo(w / 2, y); ctx.stroke(); }
  ctx.strokeStyle = OUT; ctx.lineWidth = 2;
  ctx.fillStyle = rc;
  ctx.beginPath(); ctx.moveTo(-w / 2 - 16, -h * 0.6); ctx.lineTo(0, -h); ctx.lineTo(w / 2 + 16, -h * 0.6); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = rgba('#000000', 0.2);
  for (let i = 1; i < 6; i++) { const y = -h * 0.6 - i * h * 0.065; const k = (y + h) / (h * 0.4); ctx.beginPath(); ctx.moveTo(-(w / 2 + 16) * k, y); ctx.lineTo((w / 2 + 16) * k, y); ctx.stroke(); }
  ctx.strokeStyle = OUT;
  ctx.fillStyle = '#7a4a2a'; ctx.fillRect(w * 0.18, -h * 0.98, 18, 40); ctx.strokeRect(w * 0.18, -h * 0.98, 18, 40);
  // door
  ctx.fillStyle = shade(rc, -0.1); rrect(ctx, -18, -h * 0.4, 36, h * 0.4, 4); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#f1c40f'; ctx.beginPath(); ctx.arc(10, -h * 0.2, 3, 0, TAU); ctx.fill();
  // pet door
  ctx.fillStyle = '#5d4037'; rrect(ctx, -9, -20, 18, 18, 3); ctx.fill(); ctx.stroke();
  // windows
  for (const x of [-w * 0.33, w * 0.33]) {
    ctx.fillStyle = v % 2 ? '#ffe9a6' : '#9fd3ff';
    ctx.fillRect(x - 22, -h * 0.5, 44, 38); ctx.strokeRect(x - 22, -h * 0.5, 44, 38);
    ctx.beginPath(); ctx.moveTo(x, -h * 0.5); ctx.lineTo(x, -h * 0.5 + 38); ctx.moveTo(x - 22, -h * 0.5 + 19); ctx.lineTo(x + 22, -h * 0.5 + 19); ctx.stroke();
    ctx.fillStyle = shade(rc, 0.1); ctx.fillRect(x - 30, -h * 0.5, 8, 38); ctx.fillRect(x + 22, -h * 0.5, 8, 38);
    ctx.fillStyle = '#8bc34a'; ctx.fillRect(x - 24, -h * 0.5 + 38, 48, 7); ctx.fillStyle = '#e91e63'; for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(x - 18 + i * 9, -h * 0.5 + 38, 3, 0, TAU); ctx.fill(); }
  }
}

function building(ctx, w, h, v) {
  const cols = ['#8d6e63', '#78909c', '#a1887f', '#90a4ae', '#bcaaa4', '#607d8b'];
  const c = cols[v % cols.length];
  const g = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
  g.addColorStop(0, shade(c, 0.1)); g.addColorStop(1, shade(c, -0.2));
  ctx.fillStyle = g; ctx.fillRect(-w / 2, -h, w, h); ctx.strokeRect(-w / 2, -h, w, h);
  if (v % 2 === 0) { ctx.strokeStyle = rgba('#000000', 0.12); ctx.lineWidth = 1; for (let y = -h + 6; y < 0; y += 7) for (let x = -w / 2 + ((y / 7) % 2 ? 0 : 7); x < w / 2; x += 14) { ctx.strokeRect(x, y, 14, 7); } ctx.strokeStyle = OUT; ctx.lineWidth = 2; }
  const r = rng(v * 13 + 1);
  for (let y = -h + 20; y < -60; y += 46) for (let x = -w / 2 + 16; x < w / 2 - 30; x += 40) {
    const lit = r() < 0.45;
    ctx.fillStyle = lit ? '#ffe082' : '#37474f'; ctx.fillRect(x, y, 24, 30); ctx.strokeRect(x, y, 24, 30);
    if (lit && r() < 0.3) { ctx.fillStyle = '#5d4037'; ctx.fillRect(x + 4, y + 12, 8, 18); }
    ctx.fillStyle = shade(c, -0.35); ctx.fillRect(x - 2, y + 30, 28, 4);
  }
  ctx.fillStyle = shade(c, -0.3); ctx.fillRect(-w / 2 - 4, -h - 8, w + 8, 10); ctx.strokeRect(-w / 2 - 4, -h - 8, w + 8, 10);
  // shop front
  const aw = ['#e53935', '#43a047', '#1e88e5', '#fb8c00'][v % 4];
  ctx.fillStyle = '#263238'; ctx.fillRect(-w / 2 + 10, -56, w - 20, 56);
  ctx.fillStyle = '#b3e5fc'; ctx.fillRect(-w / 2 + 16, -48, w * 0.5, 40); ctx.strokeRect(-w / 2 + 16, -48, w * 0.5, 40);
  for (let i = 0; i < Math.floor((w - 20) / 20); i++) { ctx.fillStyle = i % 2 ? '#fff' : aw; ctx.beginPath(); ctx.moveTo(-w / 2 + 10 + i * 20, -78); ctx.lineTo(-w / 2 + 30 + i * 20, -78); ctx.lineTo(-w / 2 + 30 + i * 20, -60); ctx.quadraticCurveTo(-w / 2 + 20 + i * 20, -54, -w / 2 + 10 + i * 20, -60); ctx.closePath(); ctx.fill(); ctx.stroke(); }
}

function fence(ctx, w, h, v) {
  const col = v % 2 ? '#f5f0e6' : '#b07a4a';
  ctx.fillStyle = col;
  for (let x = -w / 2; x < w / 2 - 2; x += 16) {
    ctx.beginPath(); ctx.moveTo(x + 1, 0); ctx.lineTo(x + 1, -h + 8); ctx.lineTo(x + 7.5, -h); ctx.lineTo(x + 14, -h + 8); ctx.lineTo(x + 14, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.fillStyle = shade(col, -0.15);
  ctx.fillRect(-w / 2, -h * 0.75, w, 7); ctx.strokeRect(-w / 2, -h * 0.75, w, 7);
  ctx.fillRect(-w / 2, -h * 0.3, w, 7); ctx.strokeRect(-w / 2, -h * 0.3, w, 7);
}

function trashcan(ctx, w, h, v, t, open) {
  const col = ['#7b8a8b', '#2e7d32', '#1565c0'][v % 3];
  const g = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
  g.addColorStop(0, shade(col, -0.25)); g.addColorStop(0.35, shade(col, 0.3)); g.addColorStop(1, shade(col, -0.35));
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.moveTo(-w / 2 + 4, 0); ctx.lineTo(-w / 2, -h + 10); ctx.lineTo(w / 2, -h + 10); ctx.lineTo(w / 2 - 4, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = rgba('#000000', 0.25); for (let x = -w / 2 + 8; x < w / 2 - 4; x += 8) { ctx.beginPath(); ctx.moveTo(x, -4); ctx.lineTo(x, -h + 14); ctx.stroke(); }
  ctx.strokeStyle = OUT;
  ctx.fillStyle = shade(col, 0.1);
  if (open) { ctx.save(); ctx.translate(w / 2, -h + 8); ctx.rotate(0.9); rrect(ctx, -w - 4, -6, w + 8, 8, 3); ctx.fill(); ctx.stroke(); ctx.restore(); ctx.fillStyle = '#3e2723'; ctx.beginPath(); ctx.ellipse(0, -h + 10, w / 2, 5, 0, 0, TAU); ctx.fill(); }
  else { rrect(ctx, -w / 2 - 4, -h + 2, w + 8, 9, 3); ctx.fill(); ctx.stroke(); ctx.fillRect(-6, -h - 3, 12, 5); ctx.strokeRect(-6, -h - 3, 12, 5); }
  // overflow peeking out
  if (v % 2 === 0 && !open) { ctx.fillStyle = '#f5f5f5'; ctx.beginPath(); ctx.moveTo(w / 2 - 6, -h + 4); ctx.quadraticCurveTo(w / 2 + 8, -h + 14, w / 2 + 4, -h + 24); ctx.lineTo(w / 2 - 2, -h + 14); ctx.fill(); ctx.stroke(); }
  void t;
}

function dumpster(ctx, w, h, v) {
  const col = ['#2e7d32', '#1565c0', '#455a64'][v % 3];
  const g = ctx.createLinearGradient(0, -h, 0, 0);
  g.addColorStop(0, shade(col, 0.15)); g.addColorStop(1, shade(col, -0.3));
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.moveTo(-w / 2, -h + 12); ctx.lineTo(w / 2, -h + 4); ctx.lineTo(w / 2 - 6, -10); ctx.lineTo(-w / 2 + 6, -10); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = shade(col, -0.2); ctx.beginPath(); ctx.moveTo(-w / 2 - 4, -h + 12); ctx.lineTo(w / 2 + 4, -h + 4); ctx.lineTo(w / 2 + 4, -h - 4); ctx.lineTo(-w / 2 - 4, -h + 4); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = rgba('#000000', 0.3); for (let x = -w / 2 + 20; x < w / 2; x += 30) { ctx.beginPath(); ctx.moveTo(x, -h + 14); ctx.lineTo(x, -14); ctx.stroke(); }
  ctx.strokeStyle = OUT;
  ctx.fillStyle = '#fff'; ctx.font = 'bold 13px sans-serif'; ctx.fillText('NO RACCOONS', -w / 2 + 14, -h / 2 + 4);
  ctx.fillStyle = '#222'; for (const x of [-w / 2 + 14, w / 2 - 14]) { ctx.beginPath(); ctx.arc(x, -6, 6, 0, TAU); ctx.fill(); }
  ctx.fillStyle = '#ffeb3b'; ctx.beginPath(); ctx.moveTo(-w / 2 + 10, -h + 10); ctx.quadraticCurveTo(-w / 2 + 30, -h - 14, -w / 2 + 50, -h + 8); ctx.fill(); ctx.stroke();
  void v;
}

function bush(ctx, w, h, v) {
  const r = rng(v + 99);
  const cols = ['#2e7d32', '#388e3c', '#43a047', '#66bb6a'];
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < 7; i++) {
    const bx = (i / 6 - 0.5) * w * 0.75, by = -h * 0.45 - Math.sin((i / 6) * Math.PI) * h * 0.25, br = h * 0.42;
    if (pass === 0) { ctx.fillStyle = OUT; furEllipse(ctx, bx, by, br + 2, br + 2, 0, 9, 0.12, i + v); ctx.fill(); }
    else { const g = ctx.createRadialGradient(bx - br * 0.3, by - br * 0.4, 1, bx, by, br); g.addColorStop(0, cols[3]); g.addColorStop(1, cols[i % 2]); ctx.fillStyle = g; furEllipse(ctx, bx, by, br, br, 0, 9, 0.12, i + v); ctx.fill(); }
  }
  if (v % 3 === 0) for (let i = 0; i < 8; i++) { ctx.fillStyle = ['#e91e63', '#ffeb3b', '#fff'][i % 3]; ctx.beginPath(); ctx.arc((r() - 0.5) * w * 0.8, -h * (0.3 + r() * 0.6), 3, 0, TAU); ctx.fill(); }
}

const DRAW = {
  tree: (c, w, h, v) => tree(c, w, h, v),
  pine: (c, w, h, v) => pine(c, w, h, v),
  car: (c, w, h, v) => car(c, w, h, v),
  house: (c, w, h, v) => house(c, w, h, v),
  building: (c, w, h, v) => building(c, w, h, v),
  fence: (c, w, h, v) => fence(c, w, h, v),
  trashcan: (c, w, h, v, t) => trashcan(c, w, h, v, t, false),
  trashopen: (c, w, h, v, t) => trashcan(c, w, h, v, t, true),
  dumpster: (c, w, h, v) => dumpster(c, w, h, v),
  bush: (c, w, h, v) => bush(c, w, h, v),
  crate(c, w, h, v) {
    wood(c, -w / 2, -h, w, h, v % 2 ? '#c69c6d' : '#b5835a');
    c.strokeStyle = OUT; c.lineWidth = 2; c.strokeRect(-w / 2 + 4, -h + 4, w - 8, h - 8);
    c.beginPath(); c.moveTo(-w / 2 + 4, -h + 4); c.lineTo(w / 2 - 4, -4); c.moveTo(w / 2 - 4, -h + 4); c.lineTo(-w / 2 + 4, -4); c.stroke();
  },
  box(c, w, h, v) {
    c.fillStyle = v % 2 ? '#d7b98e' : '#c9a774'; c.fillRect(-w / 2, -h, w, h); c.strokeRect(-w / 2, -h, w, h);
    c.fillStyle = '#e9d6ae'; c.fillRect(-6, -h, 12, h * 0.4);
    c.fillStyle = '#7a5a3a'; c.font = 'bold 10px sans-serif'; c.fillText(['FRAGILE', 'XMAS', 'JUNK', 'TOYS'][v % 4], -w / 2 + 5, -12);
  },
  picnic(c, w, h) {
    wood(c, -w / 2, -h, w, 10, '#a0522d');
    c.fillStyle = '#c0392b'; c.globalAlpha = 0.85;
    for (let x = -w / 2; x < w / 2; x += 16) for (let k = 0; k < 2; k++) if ((x / 16 + k) % 2 === 0) c.fillRect(x, -h + k * 5, 8, 5);
    c.globalAlpha = 1;
    c.fillStyle = '#8b4513'; c.save(); c.translate(-w * 0.3, -h + 10); c.rotate(0.25); c.fillRect(-4, 0, 8, h - 10); c.strokeRect(-4, 0, 8, h - 10); c.restore();
    c.save(); c.translate(w * 0.3, -h + 10); c.rotate(-0.25); c.fillRect(-4, 0, 8, h - 10); c.strokeRect(-4, 0, 8, h - 10); c.restore();
    wood(c, -w / 2 - 10, -h * 0.45, w + 20, 7, '#a0522d');
  },
  bench(c, w, h) {
    c.fillStyle = '#37474f'; c.fillRect(-w / 2 + 6, -h * 0.5, 6, h * 0.5); c.fillRect(w / 2 - 12, -h * 0.5, 6, h * 0.5);
    for (let i = 0; i < 2; i++) wood(c, -w / 2, -h * 0.5 - i * 8, w, 6, '#8d6e63');
    for (let i = 0; i < 2; i++) wood(c, -w / 2, -h + i * 9, w, 7, '#8d6e63');
  },
  mailbox(c, w, h) {
    c.fillStyle = '#6d4c41'; c.fillRect(-4, -h * 0.6, 8, h * 0.6); c.strokeRect(-4, -h * 0.6, 8, h * 0.6);
    c.fillStyle = '#1565c0'; c.beginPath(); c.moveTo(-w / 2, -h * 0.6); c.lineTo(-w / 2, -h * 0.85); c.quadraticCurveTo(0, -h * 1.1, w / 2, -h * 0.85); c.lineTo(w / 2, -h * 0.6); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#e53935'; c.fillRect(w / 2 - 4, -h * 1.02, 4, 18);
  },
  hydrant(c, w, h) {
    c.fillStyle = '#e53935'; rrect(c, -w * 0.3, -h * 0.8, w * 0.6, h * 0.8, 4); c.fill(); c.stroke();
    c.beginPath(); c.arc(0, -h * 0.8, w * 0.3, Math.PI, TAU); c.fill(); c.stroke();
    c.fillRect(-w / 2, -h * 0.6, w, 10); c.strokeRect(-w / 2, -h * 0.6, w, 10);
    c.fillStyle = '#ffeb3b'; c.fillRect(-w * 0.35, -h * 0.15, w * 0.7, 6);
  },
  lamp(c, w, h) {
    c.fillStyle = '#37474f'; c.fillRect(-4, -h, 8, h); c.strokeRect(-4, -h, 8, h);
    c.beginPath(); c.moveTo(0, -h); c.quadraticCurveTo(20, -h - 20, 36, -h + 2); c.lineWidth = 6; c.strokeStyle = '#37474f'; c.stroke(); c.lineWidth = 2; c.strokeStyle = OUT;
    c.fillStyle = '#fff59d'; c.beginPath(); c.ellipse(36, -h + 6, 12, 6, 0, 0, TAU); c.fill(); c.stroke();
  },
  cone(c, w, h) {
    c.fillStyle = '#ff6d00'; c.beginPath(); c.moveTo(-w * 0.35, -6); c.lineTo(-4, -h); c.lineTo(4, -h); c.lineTo(w * 0.35, -6); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#fff'; c.fillRect(-w * 0.2, -h * 0.6, w * 0.4, 6);
    c.fillStyle = '#ff6d00'; c.fillRect(-w / 2, -6, w, 6); c.strokeRect(-w / 2, -6, w, 6);
  },
  tires(c, w, h) {
    for (let i = 0; i < 3; i++) { c.fillStyle = '#212121'; c.beginPath(); c.ellipse(0, -10 - i * 18, w / 2, 11, 0, 0, TAU); c.fill(); c.stroke(); c.fillStyle = '#424242'; c.beginPath(); c.ellipse(0, -12 - i * 18, w / 4, 5, 0, 0, TAU); c.fill(); }
    void h;
  },
  cart(c, w, h) {
    c.strokeStyle = '#90a4ae'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(-w / 2, -h); c.lineTo(w / 2 - 6, -h + 2); c.lineTo(w / 2 - 14, -18); c.lineTo(-w / 2 + 10, -18); c.closePath(); c.stroke();
    for (let x = -w / 2 + 6; x < w / 2 - 8; x += 7) { c.beginPath(); c.moveTo(x, -h + 1); c.lineTo(x + 4, -18); c.stroke(); }
    for (let y = -h + 8; y < -18; y += 7) { c.beginPath(); c.moveTo(-w / 2 + 2, y); c.lineTo(w / 2 - 10, y); c.stroke(); }
    c.strokeStyle = '#e53935'; c.lineWidth = 5; c.beginPath(); c.moveTo(-w / 2 - 14, -h - 8); c.lineTo(-w / 2, -h); c.stroke();
    c.strokeStyle = OUT; c.lineWidth = 2; c.fillStyle = '#333';
    for (const x of [-w / 2 + 14, w / 2 - 18]) { c.beginPath(); c.arc(x, -6, 6, 0, TAU); c.fill(); }
  },
  gnome(c, w, h, v) {
    c.fillStyle = '#3f51b5'; c.beginPath(); c.ellipse(0, -h * 0.25, w * 0.4, h * 0.25, 0, 0, TAU); c.fill(); c.stroke();
    c.fillStyle = '#ffccbc'; c.beginPath(); c.arc(0, -h * 0.55, w * 0.25, 0, TAU); c.fill(); c.stroke();
    c.fillStyle = '#fff'; c.beginPath(); c.moveTo(-w * 0.3, -h * 0.55); c.quadraticCurveTo(0, -h * 0.05, w * 0.3, -h * 0.55); c.quadraticCurveTo(0, -h * 0.4, -w * 0.3, -h * 0.55); c.fill(); c.stroke();
    c.fillStyle = ['#e53935', '#43a047', '#fdd835'][v % 3]; c.beginPath(); c.moveTo(-w * 0.32, -h * 0.62); c.lineTo(w * 0.1, -h); c.lineTo(w * 0.32, -h * 0.62); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#e57373'; c.beginPath(); c.arc(w * 0.12, -h * 0.55, 3, 0, TAU); c.fill();
  },
  pot(c, w, h, v) {
    c.fillStyle = '#d84315'; c.beginPath(); c.moveTo(-w * 0.4, -h * 0.5); c.lineTo(-w * 0.3, 0); c.lineTo(w * 0.3, 0); c.lineTo(w * 0.4, -h * 0.5); c.closePath(); c.fill(); c.stroke();
    c.fillRect(-w / 2, -h * 0.55, w, 7); c.strokeRect(-w / 2, -h * 0.55, w, 7);
    c.strokeStyle = '#2e7d32'; c.lineWidth = 3;
    for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(i * 3, -h * 0.55); c.quadraticCurveTo(i * 8, -h * 0.8, i * 9, -h); c.stroke(); }
    c.lineWidth = 2; c.strokeStyle = OUT;
    for (let i = -2; i <= 2; i += 2) { c.fillStyle = ['#e91e63', '#ffeb3b', '#9c27b0'][(i + v + 4) % 3]; c.beginPath(); c.arc(i * 9, -h, 6, 0, TAU); c.fill(); c.stroke(); }
  },
  grill(c, w, h) {
    c.fillStyle = '#333'; c.beginPath(); c.moveTo(-w * 0.3, -h * 0.45); c.lineTo(-w * 0.4, 0); c.moveTo(w * 0.3, -h * 0.45); c.lineTo(w * 0.4, 0); c.lineWidth = 4; c.strokeStyle = '#333'; c.stroke(); c.lineWidth = 2; c.strokeStyle = OUT;
    c.fillStyle = '#212121'; c.beginPath(); c.arc(0, -h * 0.55, w / 2, 0, Math.PI); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#5d4037'; c.fillRect(-w / 2, -h * 0.6, w, 5);
    c.fillStyle = '#e57373'; for (let i = -2; i <= 2; i++) { c.beginPath(); c.ellipse(i * 10, -h * 0.64, 6, 3, 0, 0, TAU); c.fill(); c.stroke(); }
  },
  shelf(c, w, h, v) {
    c.fillStyle = '#8d6e63'; c.fillRect(-w / 2, -h, 8, h); c.fillRect(w / 2 - 8, -h, 8, h); c.strokeRect(-w / 2, -h, 8, h); c.strokeRect(w / 2 - 8, -h, 8, h);
    const r = rng(v * 7 + 3);
    for (let k = 0; k < 3; k++) {
      const y = -h + 6 + k * (h / 3);
      wood(c, -w / 2, y, w, 6, '#a1887f');
      for (let x = -w / 2 + 12; x < w / 2 - 20; x += 16) {
        const ph = 18 + r() * 14;
        c.fillStyle = ['#e53935', '#fdd835', '#1e88e5', '#43a047', '#fb8c00', '#8e24aa', '#ffffff'][Math.floor(r() * 7)];
        rrect(c, x, y - ph, 13, ph, 2); c.fill(); c.stroke();
        c.fillStyle = 'rgba(255,255,255,0.6)'; c.fillRect(x + 2, y - ph + 4, 9, 4);
      }
    }
  },
  fridge(c, w, h) {
    const g = c.createLinearGradient(-w / 2, 0, w / 2, 0);
    g.addColorStop(0, '#e0e0e0'); g.addColorStop(0.4, '#ffffff'); g.addColorStop(1, '#bdbdbd');
    c.fillStyle = g; rrect(c, -w / 2, -h, w, h, 8); c.fill(); c.stroke();
    c.beginPath(); c.moveTo(-w / 2, -h * 0.62); c.lineTo(w / 2, -h * 0.62); c.stroke();
    c.fillStyle = '#9e9e9e'; c.fillRect(w / 2 - 12, -h * 0.9, 5, 30); c.fillRect(w / 2 - 12, -h * 0.55, 5, 40);
    const mags = ['#e53935', '#fdd835', '#43a047', '#1e88e5'];
    for (let i = 0; i < 4; i++) { c.fillStyle = mags[i]; c.beginPath(); c.arc(-w * 0.25 + i * 10, -h * 0.8 + (i % 2) * 12, 4, 0, TAU); c.fill(); }
    c.fillStyle = '#fff'; c.fillRect(-w * 0.3, -h * 0.5, 22, 28); c.strokeRect(-w * 0.3, -h * 0.5, 22, 28);
    c.strokeStyle = '#1e88e5'; c.lineWidth = 1; c.beginPath(); c.moveTo(-w * 0.28, -h * 0.47); c.lineTo(-w * 0.3 + 18, -h * 0.47 + 4); c.stroke();
  },
  vending(c, w, h) {
    c.fillStyle = '#c62828'; rrect(c, -w / 2, -h, w, h, 6); c.fill(); c.stroke();
    c.fillStyle = '#1a237e'; c.fillRect(-w / 2 + 8, -h + 10, w * 0.6, h * 0.65); c.strokeRect(-w / 2 + 8, -h + 10, w * 0.6, h * 0.65);
    const r = rng(4);
    for (let y = 0; y < 5; y++) for (let x = 0; x < 4; x++) { c.fillStyle = ['#ffeb3b', '#ff7043', '#66bb6a', '#ab47bc', '#29b6f6'][Math.floor(r() * 5)]; c.fillRect(-w / 2 + 12 + x * (w * 0.14), -h + 16 + y * (h * 0.12), w * 0.1, h * 0.08); }
    c.fillStyle = '#212121'; c.fillRect(-w / 2 + 8, -h * 0.2, w * 0.6, 16);
    c.fillStyle = '#eee'; c.fillRect(w * 0.18, -h + 20, w * 0.22, 30);
    for (let i = 0; i < 6; i++) { c.fillStyle = '#9e9e9e'; c.fillRect(w * 0.2 + (i % 2) * 12, -h + 60 + Math.floor(i / 2) * 12, 9, 8); }
    c.fillStyle = '#fff'; c.font = 'bold 12px sans-serif'; c.fillText('SNAX', w * 0.15, -16);
  },
  door(c, w, h, v) {
    c.fillStyle = '#5d4037'; c.fillRect(-w / 2 - 6, -h - 6, w + 12, h + 6); c.strokeRect(-w / 2 - 6, -h - 6, w + 12, h + 6);
    c.fillStyle = v ? '#8d6e63' : '#a1887f'; c.fillRect(-w / 2, -h, w, h); c.strokeRect(-w / 2, -h, w, h);
    c.strokeRect(-w / 2 + 8, -h + 10, w - 16, h * 0.4); c.strokeRect(-w / 2 + 8, -h * 0.5, w - 16, h * 0.4);
    c.fillStyle = '#f1c40f'; c.beginPath(); c.arc(w / 2 - 12, -h * 0.5, 4, 0, TAU); c.fill(); c.stroke();
    c.fillStyle = '#333'; c.fillRect(w / 2 - 14, -h * 0.45, 5, 8);
  },
  garagedoor(c, w, h) {
    c.fillStyle = '#eceff1'; c.fillRect(-w / 2, -h, w, h); c.strokeRect(-w / 2, -h, w, h);
    for (let y = -h + h / 5; y < 0; y += h / 5) { c.beginPath(); c.moveTo(-w / 2, y); c.lineTo(w / 2, y); c.stroke(); }
    c.fillStyle = '#b0bec5'; for (let x = -w / 2 + 10; x < w / 2 - 20; x += 30) c.fillRect(x, -h + 10, 24, h / 5 - 20);
  },
  toolboard(c, w, h) {
    c.fillStyle = '#c8a97e'; c.fillRect(-w / 2, -h, w, h * 0.7); c.strokeRect(-w / 2, -h, w, h * 0.7);
    c.fillStyle = 'rgba(0,0,0,0.25)'; for (let y = -h + 8; y < -h * 0.3; y += 10) for (let x = -w / 2 + 6; x < w / 2; x += 10) { c.beginPath(); c.arc(x, y, 1.2, 0, TAU); c.fill(); }
    c.fillStyle = '#607d8b'; c.fillRect(-w * 0.35, -h * 0.9, 6, 40); c.fillStyle = '#d32f2f'; c.fillRect(-w * 0.36, -h * 0.9, 8, 14);
    c.fillStyle = '#9e9e9e'; c.beginPath(); c.arc(0, -h * 0.75, 16, 0, TAU); c.lineWidth = 4; c.strokeStyle = '#9e9e9e'; c.stroke(); c.lineWidth = 2; c.strokeStyle = OUT;
    c.fillStyle = '#ffb300'; c.fillRect(w * 0.2, -h * 0.92, 30, 12); c.fillStyle = '#555'; c.fillRect(w * 0.2 + 30, -h * 0.9, 18, 6);
  },
  log(c, w, h) {
    c.fillStyle = '#6d4c41'; rrect(c, -w / 2, -h, w, h, h / 2); c.fill(); c.stroke();
    c.fillStyle = '#d7b48a'; c.beginPath(); c.ellipse(w / 2 - h / 2, -h / 2, h / 2 - 2, h / 2 - 2, 0, 0, TAU); c.fill(); c.stroke();
    c.strokeStyle = '#a1887f'; c.lineWidth = 1; for (let k = 1; k < 4; k++) { c.beginPath(); c.arc(w / 2 - h / 2, -h / 2, k * h / 9, 0, TAU); c.stroke(); }
    c.fillStyle = '#4caf50'; c.beginPath(); c.ellipse(-w * 0.2, -h + 2, 14, 5, 0, 0, TAU); c.fill();
  },
  rock(c, w, h, v) {
    const g = c.createLinearGradient(0, -h, 0, 0); g.addColorStop(0, '#b0bec5'); g.addColorStop(1, '#607d8b');
    c.fillStyle = g; furEllipse(c, 0, -h * 0.45, w / 2, h * 0.5, 0, 7, 0.08, v + 3); c.fill(); c.stroke();
    c.fillStyle = '#7cb342'; c.beginPath(); c.ellipse(-w * 0.15, -h * 0.85, w * 0.2, 5, 0, 0, TAU); c.fill();
  },
  tent(c, w, h) {
    c.fillStyle = '#ff7043'; c.beginPath(); c.moveTo(-w / 2, 0); c.lineTo(0, -h); c.lineTo(w / 2, 0); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#bf360c'; c.beginPath(); c.moveTo(-w * 0.15, 0); c.lineTo(0, -h * 0.6); c.lineTo(w * 0.15, 0); c.closePath(); c.fill(); c.stroke();
  },
  slide(c, w, h) {
    c.strokeStyle = '#1565c0'; c.lineWidth = 6;
    c.beginPath(); c.moveTo(-w / 2, 0); c.lineTo(-w / 2, -h); c.moveTo(-w / 2 + 30, 0); c.lineTo(-w / 2 + 30, -h); c.stroke();
    c.lineWidth = 3; for (let y = -16; y > -h; y -= 18) { c.beginPath(); c.moveTo(-w / 2, y); c.lineTo(-w / 2 + 30, y); c.stroke(); }
    c.strokeStyle = OUT; c.lineWidth = 2; c.fillStyle = '#fdd835';
    c.beginPath(); c.moveTo(-w / 2 + 30, -h); c.quadraticCurveTo(w * 0.1, -h * 0.4, w / 2, -6); c.lineTo(w / 2, 6 - 8); c.lineTo(w / 2 - 6, 0); c.quadraticCurveTo(w * 0.05, -h * 0.35, -w / 2 + 30, -h + 14); c.closePath(); c.fill(); c.stroke();
  },
  bus(c, w, h) {
    c.fillStyle = '#fbc02d'; rrect(c, -w / 2, -h, w, h - 14, 12); c.fill(); c.stroke();
    c.fillStyle = '#212121'; c.fillRect(-w / 2, -h * 0.4, w, 6);
    c.fillStyle = '#90caf9'; for (let x = -w / 2 + 16; x < w / 2 - 40; x += 42) { c.fillRect(x, -h + 12, 34, 30); c.strokeRect(x, -h + 12, 34, 30); }
    c.fillStyle = '#212121'; c.font = 'bold 16px sans-serif'; c.fillText('SCHOOL BUS', -w / 2 + 30, -h * 0.48);
    for (const x of [-w * 0.32, w * 0.3]) { c.fillStyle = '#1d1d1d'; c.beginPath(); c.arc(x, -12, 16, 0, TAU); c.fill(); c.stroke(); c.fillStyle = '#9e9e9e'; c.beginPath(); c.arc(x, -12, 7, 0, TAU); c.fill(); }
  },
  hoop(c, w, h) {
    c.fillStyle = '#546e7a'; c.fillRect(-4, -h, 8, h); c.strokeRect(-4, -h, 8, h);
    c.fillStyle = '#fff'; c.fillRect(-4, -h - 10, w * 0.6, 50); c.strokeRect(-4, -h - 10, w * 0.6, 50);
    c.strokeStyle = '#e53935'; c.strokeRect(w * 0.1, -h + 8, w * 0.25, 20);
    c.strokeStyle = '#ff5722'; c.lineWidth = 3; c.beginPath(); c.ellipse(w * 0.25, -h + 40, 16, 4, 0, 0, TAU); c.stroke();
  },
  scaffold(c, w, h) {
    c.strokeStyle = '#78909c'; c.lineWidth = 5;
    for (let x = -w / 2; x <= w / 2; x += w / 2) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, -h); c.stroke(); }
    c.lineWidth = 3; for (let y = 0; y > -h; y -= 80) { c.beginPath(); c.moveTo(-w / 2, y); c.lineTo(w / 2, y - 80); c.moveTo(w / 2, y); c.lineTo(-w / 2, y - 80); c.stroke(); }
    c.lineWidth = 2; c.strokeStyle = OUT;
  },
  drainpipe(c, w, h) {
    const g = c.createLinearGradient(-w / 2, 0, w / 2, 0); g.addColorStop(0, '#78909c'); g.addColorStop(0.4, '#cfd8dc'); g.addColorStop(1, '#546e7a');
    c.fillStyle = g; c.fillRect(-w / 2, -h, w, h); c.strokeRect(-w / 2, -h, w, h);
    for (let y = -60; y > -h; y -= 90) { c.fillStyle = '#455a64'; c.fillRect(-w / 2 - 3, y, w + 6, 8); c.strokeRect(-w / 2 - 3, y, w + 6, 8); }
  },
  campfire(c, w, h, v, t) {
    c.fillStyle = '#5d4037'; for (let i = 0; i < 3; i++) { c.save(); c.rotate(-0.5 + i * 0.5); rrect(c, -w * 0.4, -8, w * 0.8, 10, 5); c.fill(); c.stroke(); c.restore(); }
    for (let i = 0; i < 3; i++) {
      const k = Math.sin(t * 9 + i * 2) * 4;
      c.fillStyle = ['#ff6f00', '#ffa000', '#ffeb3b'][i];
      const s = 1 - i * 0.28;
      c.beginPath(); c.moveTo(-w * 0.3 * s, -6); c.quadraticCurveTo(-w * 0.4 * s, -h * 0.5 * s, k, -h * s); c.quadraticCurveTo(w * 0.4 * s, -h * 0.5 * s, w * 0.3 * s, -6); c.closePath(); c.fill();
    }
  },
  sprinkler(c, w, h, v, t, on) {
    c.fillStyle = '#43a047'; rrect(c, -w / 2, -10, w, 10, 3); c.fill(); c.stroke();
    c.fillStyle = '#9e9e9e'; c.fillRect(-3, -18, 6, 10);
    if (on) { c.strokeStyle = 'rgba(120,200,255,0.8)'; c.lineWidth = 2; const a = Math.sin(t * 2) * 0.8; for (let i = 0; i < 9; i++) { const d = ((t * 2 + i / 9) % 1); c.beginPath(); c.arc(Math.sin(a) * 80 * d, -18 - Math.sin(d * Math.PI) * 70, 2.5, 0, TAU); c.stroke(); } c.strokeStyle = OUT; }
  },
  petdoor(c, w, h) {
    c.fillStyle = '#efe6d8'; c.fillRect(-w / 2, -h, w, h); c.strokeRect(-w / 2, -h, w, h);
    c.fillStyle = '#5d4037'; rrect(c, -w * 0.2, -h * 0.35, w * 0.4, h * 0.35, 4); c.fill(); c.stroke();
    c.fillStyle = '#795548'; c.fillRect(-w * 0.17, -h * 0.32, w * 0.34, h * 0.3);
  },
  jar(c, w, h) {
    c.fillStyle = 'rgba(200,235,255,0.4)'; c.strokeStyle = '#cfe8ff'; rrect(c, -w / 2, -h, w, h, 6); c.fill(); c.stroke();
    c.fillStyle = '#8d4f2a'; rrect(c, -w / 2 + 3, -h * 0.6, w - 6, h * 0.6 - 3, 4); c.fill();
    c.fillStyle = '#c62828'; c.fillRect(-w / 2 - 2, -h - 6, w + 4, 8); c.strokeStyle = OUT; c.strokeRect(-w / 2 - 2, -h - 6, w + 4, 8);
    c.fillStyle = '#fff'; c.font = 'bold 9px sans-serif'; c.fillText('PEANUT', -w / 2 + 2, -h * 0.35);
  },
  counter(c, w, h, v) {
    c.fillStyle = v % 2 ? '#a1887f' : '#90a4ae'; c.fillRect(-w / 2, -h, w, h); c.strokeRect(-w / 2, -h, w, h);
    c.fillStyle = '#eceff1'; c.fillRect(-w / 2 - 6, -h - 8, w + 12, 10); c.strokeRect(-w / 2 - 6, -h - 8, w + 12, 10);
    for (let x = -w / 2 + 6; x < w / 2 - 30; x += 44) { c.strokeRect(x, -h + 14, 38, h - 22); c.fillStyle = '#cfd8dc'; c.fillRect(x + 16, -h + 20, 8, 3); }
  },
  table(c, w, h) {
    c.fillStyle = '#795548'; c.fillRect(-w / 2 + 8, -h, 8, h); c.fillRect(w / 2 - 16, -h, 8, h); c.strokeRect(-w / 2 + 8, -h, 8, h); c.strokeRect(w / 2 - 16, -h, 8, h);
    c.fillStyle = '#fafafa'; c.fillRect(-w / 2, -h - 4, w, 12); c.strokeRect(-w / 2, -h - 4, w, 12);
    c.fillStyle = '#e53935'; for (let x = -w / 2; x < w / 2; x += 12) c.fillRect(x, -h + 4, 6, 6);
  },
  roomba(c, w, h, v, t) {
    c.fillStyle = '#37474f'; c.beginPath(); c.ellipse(0, -h / 2, w / 2, h / 2, 0, 0, TAU); c.fill(); c.stroke();
    c.fillStyle = '#90a4ae'; c.beginPath(); c.ellipse(0, -h * 0.6, w * 0.35, h * 0.3, 0, 0, TAU); c.fill();
    c.fillStyle = Math.sin(t * 6) > 0 ? '#76ff03' : '#33691e'; c.beginPath(); c.arc(w * 0.25, -h * 0.6, 3, 0, TAU); c.fill();
  },
  ladder(c, w, h) {
    c.strokeStyle = '#a1887f'; c.lineWidth = 5;
    c.beginPath(); c.moveTo(-w / 2, 0); c.lineTo(-w / 2, -h); c.moveTo(w / 2, 0); c.lineTo(w / 2, -h); c.stroke();
    c.lineWidth = 4; for (let y = -20; y > -h; y -= 26) { c.beginPath(); c.moveTo(-w / 2, y); c.lineTo(w / 2, y); c.stroke(); }
    c.lineWidth = 2; c.strokeStyle = OUT;
  },
  bags(c, w, h, v) {
    for (let i = 0; i < 3; i++) {
      const x = (i - 1) * w * 0.3, hh = h * (0.7 + (i === 1 ? 0.3 : 0));
      c.fillStyle = v % 2 ? '#263238' : '#37474f'; furEllipse(c, x, -hh * 0.45, w * 0.24, hh * 0.45, 0, 8, 0.07, i + v); c.fill(); c.stroke();
      c.fillStyle = 'rgba(255,255,255,0.15)'; c.beginPath(); c.ellipse(x - 6, -hh * 0.6, 4, 10, 0.3, 0, TAU); c.fill();
      c.fillStyle = '#ffeb3b'; c.fillRect(x - 3, -hh * 0.92, 6, 6);
    }
  },
  junk(c, w, h, v) {
    // a mound of garbage: tires, bags, a fridge door, a sofa arm
    const g = c.createLinearGradient(0, -h, 0, 0); g.addColorStop(0, '#8d7b68'); g.addColorStop(1, '#5d4e3f');
    c.fillStyle = g; c.beginPath(); c.moveTo(-w / 2, 0); c.quadraticCurveTo(-w * 0.3, -h, 0, -h); c.quadraticCurveTo(w * 0.3, -h, w / 2, 0); c.closePath(); c.fill(); c.stroke();
    const r = rng(v + 5);
    for (let i = 0; i < 14; i++) {
      const x = (r() - 0.5) * w * 0.8, y = -r() * h * 0.8 - 6;
      const k = Math.floor(r() * 5);
      c.fillStyle = ['#e53935', '#1e88e5', '#fdd835', '#eeeeee', '#263238'][k];
      c.save(); c.translate(x, y); c.rotate(r() * 3);
      if (k === 4) { c.beginPath(); c.arc(0, 0, 10, 0, TAU); c.arc(0, 0, 4, 0, TAU, true); c.fill('evenodd'); c.stroke(); }
      else rrect(c, -8, -5, 16 + r() * 10, 10, 2), c.fill(), c.stroke();
      c.restore();
    }
  },
  bleachers(c, w, h) {
    for (let k = 0; k < 4; k++) { const y = -h + k * (h / 4); wood(c, -w / 2 + k * 18, y, w - k * 36, 8, '#90a4ae'); c.fillStyle = '#607d8b'; c.fillRect(-w / 2 + k * 18 + 6, y + 8, 5, h / 4 - 8); c.fillRect(w / 2 - k * 18 - 11, y + 8, 5, h / 4 - 8); }
  },
  lockers(c, w, h) {
    for (let x = -w / 2; x < w / 2 - 2; x += 30) {
      c.fillStyle = '#1e88e5'; c.fillRect(x, -h, 28, h); c.strokeRect(x, -h, 28, h);
      c.strokeStyle = 'rgba(0,0,0,0.4)'; for (let y = -h + 12; y < -h + 36; y += 6) { c.beginPath(); c.moveTo(x + 6, y); c.lineTo(x + 22, y); c.stroke(); } c.strokeStyle = OUT;
      c.fillStyle = '#cfd8dc'; c.fillRect(x + 20, -h * 0.55, 4, 12);
    }
  },
  swing(c, w, h, v, t) {
    c.strokeStyle = '#c62828'; c.lineWidth = 6;
    c.beginPath(); c.moveTo(-w / 2, 0); c.lineTo(-w / 2 + 20, -h); c.lineTo(w / 2 - 20, -h); c.lineTo(w / 2, 0); c.stroke();
    c.lineWidth = 1.5; c.strokeStyle = '#555';
    const a = Math.sin(t * 2) * 0.3;
    for (const x of [-w * 0.2, w * 0.15]) { const ex = x + Math.sin(a) * h * 0.7, ey = -h + Math.cos(a) * h * 0.7; c.beginPath(); c.moveTo(x - 8, -h); c.lineTo(ex - 8, ey); c.moveTo(x + 8, -h); c.lineTo(ex + 8, ey); c.stroke(); c.fillStyle = '#212121'; c.fillRect(ex - 12, ey, 24, 5); }
    c.lineWidth = 2; c.strokeStyle = OUT;
  },
};

// Prop catalogue: size, collision and default drawing.
export const PROPS = {
  tree: { w: 200, h: 340, solid: 'none', climb: true, top: 0.55 },
  pine: { w: 150, h: 320, solid: 'none', climb: true, top: 0.45 },
  car: { w: 190, h: 92, solid: 'top', topY: 0.92 },
  house: { w: 330, h: 300, solid: 'none' },
  building: { w: 300, h: 420, solid: 'none' },
  fence: { w: 240, h: 110, solid: 'top', topY: 1 },
  trashcan: { w: 54, h: 74, solid: 'top', topY: 1, hide: true, search: true },
  trashopen: { w: 54, h: 74, solid: 'top', topY: 0.9, search: true },
  dumpster: { w: 180, h: 110, solid: 'top', topY: 1, search: true },
  bush: { w: 150, h: 80, solid: 'none', hide: true },
  crate: { w: 70, h: 70, solid: 'top', topY: 1 },
  box: { w: 60, h: 50, solid: 'top', topY: 1, search: true },
  picnic: { w: 160, h: 64, solid: 'top', topY: 1 },
  bench: { w: 130, h: 60, solid: 'top', topY: 0.5 },
  mailbox: { w: 40, h: 90, solid: 'none' },
  hydrant: { w: 34, h: 50, solid: 'top', topY: 1 },
  lamp: { w: 60, h: 300, solid: 'none', climb: true },
  cone: { w: 36, h: 44, solid: 'none' },
  tires: { w: 70, h: 64, solid: 'top', topY: 1 },
  cart: { w: 90, h: 70, solid: 'top', topY: 1 },
  gnome: { w: 34, h: 52, solid: 'none', breakable: true },
  pot: { w: 40, h: 56, solid: 'none', breakable: true },
  grill: { w: 70, h: 90, solid: 'top', topY: 0.6, search: true },
  shelf: { w: 160, h: 190, solid: 'top', topY: 1, search: true },
  fridge: { w: 80, h: 170, solid: 'top', topY: 1, search: true },
  vending: { w: 90, h: 170, solid: 'top', topY: 1, stuck: true },
  door: { w: 70, h: 140, solid: 'none' },
  garagedoor: { w: 240, h: 180, solid: 'none' },
  toolboard: { w: 200, h: 180, solid: 'none' },
  log: { w: 150, h: 40, solid: 'top', topY: 1 },
  rock: { w: 90, h: 60, solid: 'top', topY: 0.9 },
  tent: { w: 140, h: 100, solid: 'none' },
  slide: { w: 150, h: 120, solid: 'none', climb: false },
  bus: { w: 360, h: 140, solid: 'top', topY: 1 },
  hoop: { w: 100, h: 230, solid: 'none' },
  scaffold: { w: 160, h: 420, solid: 'none', climb: true },
  drainpipe: { w: 20, h: 400, solid: 'none', climb: true },
  campfire: { w: 60, h: 50, solid: 'none', animated: true },
  sprinkler: { w: 30, h: 20, solid: 'none', animated: true, device: true },
  petdoor: { w: 120, h: 140, solid: 'none', stuck: true },
  jar: { w: 30, h: 40, solid: 'none' },
  counter: { w: 200, h: 90, solid: 'top', topY: 1, search: true },
  table: { w: 150, h: 80, solid: 'top', topY: 1 },
  roomba: { w: 60, h: 18, solid: 'none', animated: true },
  ladder: { w: 50, h: 300, solid: 'none', climb: true },
  bags: { w: 90, h: 60, solid: 'top', topY: 0.8, search: true },
  junk: { w: 260, h: 130, solid: 'top', topY: 1, search: true },
  bleachers: { w: 260, h: 110, solid: 'top', topY: 1 },
  lockers: { w: 180, h: 150, solid: 'none' },
  swing: { w: 170, h: 150, solid: 'none', animated: true },
};

const cache = new Map();

export function propSprite(name, v = 0, w, h) {
  const def = PROPS[name];
  w = w || def.w; h = h || def.h;
  const key = `${name}|${v}|${w}|${h}`;
  let c = cache.get(key);
  if (c) return c;
  const K = 2, pad = 40;
  c = document.createElement('canvas');
  c.width = Math.ceil((w + pad * 2) * K); c.height = Math.ceil((h + pad * 2) * K);
  const ctx = c.getContext('2d');
  ctx.scale(K, K);
  ctx.translate(w / 2 + pad, h + pad);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.strokeStyle = OUT; ctx.lineWidth = 2;
  DRAW[name](ctx, w, h, v, 0, false);
  c.meta = { ox: w / 2 + pad, oy: h + pad, K };
  cache.set(key, c);
  return c;
}

export function drawProp(ctx, name, x, y, o = {}) {
  const def = PROPS[name];
  if (!def) return;
  const w = o.w || def.w, h = o.h || def.h;
  if (def.animated || o.live) {
    ctx.save(); ctx.translate(x, y); if (o.flip) ctx.scale(-1, 1);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.strokeStyle = OUT; ctx.lineWidth = 2;
    DRAW[name](ctx, w, h, o.v || 0, o.t || 0, o.on);
    ctx.restore();
    return;
  }
  const spr = propSprite(name, o.v || 0, w, h);
  const s = o.s || 1;
  const m = spr.meta;
  ctx.save();
  ctx.translate(x, y);
  if (o.flip) ctx.scale(-1, 1);
  if (o.rot) ctx.rotate(o.rot);
  if (o.alpha != null) ctx.globalAlpha = o.alpha;
  ctx.drawImage(spr, -m.ox * s, -m.oy * s, spr.width / m.K * s, spr.height / m.K * s);
  ctx.restore();
}

export function drawCarRaw(ctx, w, h, v, col) { car(ctx, w, h, v, col); }
export { DRAW as PROP_DRAW };
