// Painted parallax backgrounds for the seven outdoor environments (woods,
// backyard, city dump, suburbs, city, parking place, behind the school) and
// the interiors (house, garage, shop, cafeteria, shed). Each layer is painted
// once per level into a seamless, horizontally tiling off-screen canvas.

import { TAU, rng, shade, mix, rgba, rrect, furEllipse } from '../util.js';
import { PROP_DRAW } from './props.js';

export const ENVS = ['woods', 'backyard', 'dump', 'suburbs', 'city', 'parking', 'school'];
export const INTERIORS = ['house', 'garage', 'shop', 'cafeteria', 'shed'];

const SKIES = {
  day: ['#4fa8ff', '#9fd4ff', '#e8f6ff'],
  dusk: ['#2b1e5c', '#c0567a', '#ffb36b'],
  night: ['#050a1f', '#14204a', '#2b3a6b'],
  dawn: ['#3d5ca8', '#f4a6a6', '#ffe3b3'],
};

const LW = 2048, LH = 720;

function layerCanvas(h = LH) {
  const c = document.createElement('canvas');
  c.width = LW; c.height = h;
  const ctx = c.getContext('2d');
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  return [c, ctx];
}

// draw f at x and at x±LW so the layer tiles seamlessly
function wrap(ctx, x, f) { for (const dx of [-LW, 0, LW]) { ctx.save(); ctx.translate(x + dx, 0); f(ctx); ctx.restore(); } }

function sky(tod, seed) {
  const [c, ctx] = layerCanvas();
  const cols = SKIES[tod] || SKIES.day;
  const g = ctx.createLinearGradient(0, 0, 0, LH);
  g.addColorStop(0, cols[0]); g.addColorStop(0.6, cols[1]); g.addColorStop(1, cols[2]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, LW, LH);
  const r = rng(seed);
  if (tod === 'night' || tod === 'dusk') {
    for (let i = 0; i < (tod === 'night' ? 260 : 70); i++) {
      ctx.fillStyle = `rgba(255,255,255,${0.3 + r() * 0.7})`;
      const s = r() < 0.08 ? 2.2 : 1.1;
      ctx.beginPath(); ctx.arc(r() * LW, r() * LH * 0.55, s, 0, TAU); ctx.fill();
    }
  }
  // sun or moon
  const bx = 300 + r() * 1400, by = tod === 'dusk' ? 420 : 140 + r() * 60;
  if (tod === 'night') {
    const mg = ctx.createRadialGradient(bx, by, 10, bx, by, 160);
    mg.addColorStop(0, 'rgba(255,255,230,0.35)'); mg.addColorStop(1, 'rgba(255,255,230,0)');
    ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(bx, by, 160, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fffbe0'; ctx.beginPath(); ctx.arc(bx, by, 46, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(200,190,150,0.35)';
    for (const [dx, dy, rr] of [[-14, -10, 10], [12, 8, 7], [-4, 18, 5], [18, -16, 4]]) { ctx.beginPath(); ctx.arc(bx + dx, by + dy, rr, 0, TAU); ctx.fill(); }
  } else {
    const sc = tod === 'dusk' ? '#ffcf7a' : '#fff7c2';
    const sg = ctx.createRadialGradient(bx, by, 10, bx, by, 220);
    sg.addColorStop(0, rgba(sc, 0.7)); sg.addColorStop(1, rgba(sc, 0));
    ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(bx, by, 220, 0, TAU); ctx.fill();
    ctx.fillStyle = sc; ctx.beginPath(); ctx.arc(bx, by, 54, 0, TAU); ctx.fill();
  }
  // clouds
  const ccol = tod === 'night' ? 'rgba(120,130,170,0.35)' : tod === 'dusk' ? 'rgba(255,190,200,0.55)' : 'rgba(255,255,255,0.85)';
  for (let i = 0; i < 9; i++) {
    const x = r() * LW, y = 60 + r() * 220, w = 120 + r() * 220;
    wrap(ctx, x, (c2) => {
      c2.fillStyle = ccol;
      for (let k = 0; k < 6; k++) { c2.beginPath(); c2.ellipse((k - 2.5) * w * 0.18, Math.sin(k * 1.7) * 10 - (k > 1 && k < 4 ? 16 : 0), w * 0.2, w * 0.12, 0, 0, TAU); c2.fill(); }
      c2.fillStyle = 'rgba(0,0,0,0.04)'; c2.beginPath(); c2.ellipse(0, 12, w * 0.55, w * 0.06, 0, 0, TAU); c2.fill();
    });
  }
  return c;
}

function haze(ctx, tod, amt) {
  const col = tod === 'night' ? '#0b1230' : tod === 'dusk' ? '#5a3a6a' : '#bcdcf5';
  ctx.fillStyle = rgba(col, amt);
  ctx.fillRect(0, 0, LW, LH);
}

function hills(ctx, base, amp, col, seed, n = 6) {
  const r = rng(seed);
  const pts = [];
  for (let i = 0; i <= n; i++) pts.push(base - r() * amp);
  pts[n] = pts[0];
  ctx.fillStyle = col;
  ctx.beginPath(); ctx.moveTo(0, LH);
  for (let i = 0; i <= n; i++) {
    const x = (i / n) * LW;
    if (i === 0) ctx.lineTo(x, pts[0]);
    else { const px = ((i - 0.5) / n) * LW; ctx.quadraticCurveTo(px, (pts[i - 1] + pts[i]) / 2 - amp * 0.25, x, pts[i]); }
  }
  ctx.lineTo(LW, LH); ctx.closePath(); ctx.fill();
}

function tint(ctx, tod) {
  if (tod === 'night') { ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = 'rgba(10,20,60,0.55)'; ctx.fillRect(0, 0, LW, LH); ctx.globalCompositeOperation = 'source-over'; }
  else if (tod === 'dusk') { ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = 'rgba(90,40,90,0.3)'; ctx.fillRect(0, 0, LW, LH); ctx.globalCompositeOperation = 'source-over'; }
}

function windowsGlow(ctx, x, y, w, h, tod, r) {
  for (let yy = y; yy < y + h - 20; yy += 26) for (let xx = x + 6; xx < x + w - 14; xx += 18) {
    const lit = tod === 'night' ? r() < 0.55 : r() < 0.15;
    ctx.fillStyle = lit ? (r() < 0.5 ? '#ffe08a' : '#fff3c4') : rgba('#000000', 0.25);
    ctx.fillRect(xx, yy, 9, 13);
  }
}

// ---------------------------------------------------------------------------

function farLayer(env, tod, seed) {
  const [c, ctx] = layerCanvas();
  const r = rng(seed + 1);
  const night = tod === 'night';
  switch (env) {
    case 'woods': {
      hills(ctx, 380, 140, night ? '#1d2a44' : '#7d9cc0', seed, 5);
      hills(ctx, 460, 90, night ? '#18263a' : '#5f8a7a', seed + 2, 7);
      for (let i = 0; i < 70; i++) { const x = r() * LW, h = 90 + r() * 90; wrap(ctx, x, (c2) => { c2.fillStyle = night ? '#132033' : '#3f6e58'; c2.beginPath(); c2.moveTo(-18, 520); c2.lineTo(0, 520 - h); c2.lineTo(18, 520); c2.fill(); }); }
      break;
    }
    case 'city': case 'parking': {
      for (let pass = 0; pass < 2; pass++) {
        let x = 0;
        while (x < LW) {
          const w = 70 + r() * 120, h = (pass ? 160 : 260) + r() * (pass ? 180 : 260);
          const y = 560 - h;
          ctx.fillStyle = pass ? (night ? '#1a2340' : '#7f8fa8') : (night ? '#0f1630' : '#a6b4c8');
          ctx.fillRect(x, y, w, h + 200);
          if (r() < 0.3) { ctx.fillRect(x + w * 0.4, y - 40, 6, 40); }
          if (r() < 0.2) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w / 2, y - 50); ctx.lineTo(x + w, y); ctx.fill(); }
          windowsGlow(ctx, x, y + 10, w, h, tod, r);
          x += w + (pass ? 6 : 20);
        }
      }
      break;
    }
    case 'dump': {
      hills(ctx, 430, 160, night ? '#2a2436' : '#9a8a7a', seed, 4);
      hills(ctx, 500, 120, night ? '#241e2e' : '#7c6a59', seed + 3, 6);
      for (let i = 0; i < 160; i++) { ctx.fillStyle = ['#c0392b', '#2980b9', '#f1c40f', '#ecf0f1', '#27ae60'][i % 5]; ctx.globalAlpha = night ? 0.25 : 0.5; ctx.fillRect(r() * LW, 420 + r() * 200, 6 + r() * 10, 4 + r() * 6); }
      ctx.globalAlpha = 1;
      // a crane
      ctx.strokeStyle = night ? '#3a3550' : '#5f5550'; ctx.lineWidth = 8;
      const cx = 300 + r() * 1200;
      ctx.beginPath(); ctx.moveTo(cx, 520); ctx.lineTo(cx, 170); ctx.lineTo(cx + 300, 190); ctx.stroke();
      ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx + 260, 190); ctx.lineTo(cx + 260, 300); ctx.stroke();
      break;
    }
    case 'suburbs': case 'backyard': {
      hills(ctx, 420, 80, night ? '#1d2a44' : '#8fb5d8', seed, 4);
      let x = 0;
      while (x < LW) {
        const w = 120 + r() * 60, h = 70 + r() * 30;
        ctx.fillStyle = night ? '#1c2338' : '#94a8b8';
        ctx.fillRect(x, 520 - h, w, h + 200);
        ctx.beginPath(); ctx.moveTo(x - 10, 520 - h); ctx.lineTo(x + w / 2, 520 - h - 50); ctx.lineTo(x + w + 10, 520 - h); ctx.fill();
        ctx.fillStyle = night ? '#ffe08a' : '#c5d6e4';
        ctx.fillRect(x + 20, 520 - h + 20, 18, 16); ctx.fillRect(x + w - 40, 520 - h + 20, 18, 16);
        x += w + 30 + r() * 60;
      }
      for (let i = 0; i < 24; i++) { const xx = r() * LW; wrap(ctx, xx, (c2) => { c2.fillStyle = night ? '#16233a' : '#6e9a7f'; furEllipse(c2, 0, 500, 40 + r() * 30, 50 + r() * 30, 0, 9, 0.1, i); c2.fill(); }); }
      break;
    }
    case 'school': {
      hills(ctx, 430, 70, night ? '#1d2a44' : '#8fb5d8', seed, 4);
      ctx.fillStyle = night ? '#2a2030' : '#b5654a';
      ctx.fillRect(300, 250, 1300, 300);
      ctx.fillStyle = night ? '#221a28' : '#9a5340'; ctx.fillRect(820, 170, 260, 90);
      ctx.fillStyle = '#eee'; ctx.beginPath(); ctx.arc(950, 215, 30, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#222'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(950, 215); ctx.lineTo(950, 196); ctx.moveTo(950, 215); ctx.lineTo(964, 222); ctx.stroke();
      for (let row = 0; row < 3; row++) for (let i = 0; i < 26; i++) { ctx.fillStyle = night ? (r() < 0.2 ? '#ffe08a' : '#1a2030') : '#a8d4f0'; ctx.fillRect(330 + i * 48, 280 + row * 80, 30, 46); }
      ctx.fillStyle = night ? '#1a1a2a' : '#4a4a5a'; ctx.font = 'bold 34px sans-serif'; ctx.fillText('RINGTAIL ELEMENTARY', 760, 160);
      ctx.strokeStyle = '#999'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(1700, 550); ctx.lineTo(1700, 200); ctx.stroke();
      ctx.fillStyle = '#c0392b'; ctx.fillRect(1700, 200, 70, 44); ctx.fillStyle = '#fff'; ctx.fillRect(1700, 214, 70, 8);
      break;
    }
    default: break;
  }
  haze(ctx, tod, night ? 0.25 : 0.18);
  return c;
}

function midLayer(env, tod, seed) {
  const [c, ctx] = layerCanvas();
  const r = rng(seed + 9);
  ctx.strokeStyle = '#231d26'; ctx.lineWidth = 2;
  const place = (name, x, y, w, h, v, s = 1) => wrap(ctx, x, (c2) => { c2.save(); c2.translate(0, y); c2.scale(s, s); c2.strokeStyle = '#231d26'; c2.lineWidth = 2; PROP_DRAW[name](c2, w, h, v, 0, false); c2.restore(); });
  switch (env) {
    case 'woods':
      for (let i = 0; i < 16; i++) place(r() < 0.5 ? 'pine' : 'tree', (i / 16) * LW + r() * 60, 600, 180, 320 + r() * 120, i, 0.85);
      break;
    case 'backyard':
      for (let i = 0; i < 5; i++) place('house', 200 + i * 420 + r() * 50, 610, 330, 300, i, 0.8);
      for (let i = 0; i < 10; i++) place('tree', r() * LW, 620, 200, 330, i, 0.8);
      for (let i = 0; i < 9; i++) place('fence', i * 240, 640, 240, 110, 0, 1);
      break;
    case 'suburbs':
      for (let i = 0; i < 6; i++) place('house', 160 + i * 345, 610, 330, 300, i + 3, 0.85);
      for (let i = 0; i < 7; i++) place('tree', r() * LW, 620, 200, 330, i + 2, 0.75);
      break;
    case 'city':
      for (let i = 0; i < 7; i++) place('building', 150 + i * 300, 640, 300, 420 + r() * 140, i, 1);
      for (let i = 0; i < 8; i++) place('lamp', i * 260 + 80, 650, 60, 300, 0, 0.9);
      break;
    case 'parking': {
      // multi-storey car park facade
      wrap(ctx, 0, (c2) => {
        c2.fillStyle = '#8e9aa6'; c2.fillRect(0, 230, LW, 420);
        for (let f = 0; f < 3; f++) { c2.fillStyle = '#5f6b77'; c2.fillRect(0, 300 + f * 120, LW, 18); c2.fillStyle = '#2b3138'; c2.fillRect(0, 318 + f * 120, LW, 80); }
        for (let x = 0; x < LW; x += 200) { c2.fillStyle = '#9aa6b2'; c2.fillRect(x, 230, 30, 420); }
        c2.fillStyle = '#1565c0'; c2.fillRect(860, 250, 120, 50); c2.fillStyle = '#fff'; c2.font = 'bold 40px sans-serif'; c2.fillText('P', 905, 290);
      });
      for (let i = 0; i < 12; i++) place('car', 80 + i * 170, 400 + (i % 3) * 120, 150, 70, i, 0.7);
      break;
    }
    case 'dump':
      for (let i = 0; i < 7; i++) place('junk', i * 300 + r() * 80, 640, 300, 170, i, 1);
      for (let i = 0; i < 4; i++) place('fence', i * 520, 650, 240, 130, 1, 1);
      break;
    case 'school':
      for (let i = 0; i < 3; i++) place('swing', 200 + i * 650, 640, 170, 150, 0, 1);
      for (let i = 0; i < 2; i++) place('slide', 520 + i * 800, 640, 150, 120, 0, 1);
      place('hoop', 1100, 640, 100, 230, 0, 1);
      place('bleachers', 1650, 640, 260, 110, 0, 1);
      for (let i = 0; i < 6; i++) place('tree', 100 + i * 350, 630, 200, 330, i, 0.7);
      break;
    default: break;
  }
  tint(ctx, tod);
  haze(ctx, tod, 0.07);
  return c;
}

function interiorLayer(kind, tod, seed) {
  const [c, ctx] = layerCanvas();
  const r = rng(seed);
  const walls = { house: ['#f3e2c7', '#e8cfa6'], garage: ['#b9b3a8', '#a39d92'], shop: ['#e8f1f5', '#cfdde4'], cafeteria: ['#dfeedd', '#c3dcc0'], shed: ['#8a6a4a', '#7a5a3a'] }[kind];
  ctx.fillStyle = walls[0]; ctx.fillRect(0, 0, LW, LH);
  if (kind === 'house') { ctx.fillStyle = walls[1]; for (let x = 0; x < LW; x += 40) ctx.fillRect(x, 0, 14, LH); ctx.fillStyle = '#c9a77a'; ctx.fillRect(0, 470, LW, 180); ctx.fillStyle = '#8d6e4a'; ctx.fillRect(0, 462, LW, 12); }
  else if (kind === 'garage' || kind === 'shed') { ctx.strokeStyle = rgba('#000000', 0.15); ctx.lineWidth = 2; for (let x = 0; x < LW; x += kind === 'shed' ? 48 : 64) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, LH); ctx.stroke(); } if (kind === 'garage') for (let y = 0; y < LH; y += 32) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(LW, y); ctx.stroke(); } }
  else { ctx.fillStyle = walls[1]; for (let y = 0; y < LH; y += 48) for (let x = (y / 48) % 2 ? 24 : 0; x < LW; x += 48) ctx.fillRect(x, y, 46, 46); }
  // windows with the outside world
  const winSky = tod === 'night' ? '#14204a' : tod === 'dusk' ? '#c0567a' : '#9fd4ff';
  for (let i = 0; i < 4; i++) {
    const x = 120 + i * 500 + r() * 60, y = 120, w = 180, h = 150;
    ctx.fillStyle = winSky; ctx.fillRect(x, y, w, h);
    if (tod === 'night') { ctx.fillStyle = '#fffbe0'; ctx.beginPath(); ctx.arc(x + 40, y + 40, 14, 0, TAU); ctx.fill(); }
    ctx.fillStyle = tod === 'night' ? '#0d1a2a' : '#6fae6f'; ctx.beginPath(); ctx.ellipse(x + w / 2, y + h, w * 0.7, 50, 0, Math.PI, TAU); ctx.fill();
    ctx.strokeStyle = '#f5f5f5'; ctx.lineWidth = 10; ctx.strokeRect(x, y, w, h);
    ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(x + w / 2, y); ctx.lineTo(x + w / 2, y + h); ctx.moveTo(x, y + h / 2); ctx.lineTo(x + w, y + h / 2); ctx.stroke();
    if (kind === 'house') { ctx.fillStyle = '#c0392b'; ctx.fillRect(x - 30, y - 20, 30, h + 50); ctx.fillRect(x + w, y - 20, 30, h + 50); ctx.fillStyle = '#8e2a1f'; ctx.fillRect(x - 40, y - 26, w + 80, 10); }
  }
  // decoration
  ctx.lineWidth = 2; ctx.strokeStyle = '#231d26';
  if (kind === 'house') {
    for (let i = 0; i < 6; i++) {
      const x = 380 + i * 330 + r() * 40, y = 160 + r() * 60;
      ctx.fillStyle = '#8d6e4a'; ctx.fillRect(x - 6, y - 6, 92, 72);
      ctx.fillStyle = ['#cde7ff', '#ffe0cc', '#e0ffd8'][i % 3]; ctx.fillRect(x, y, 80, 60);
      // a portrait of a very suspicious cat or of grandma
      ctx.fillStyle = i % 2 ? '#f2c7a5' : '#ff9f43'; ctx.beginPath(); ctx.arc(x + 40, y + 30, 16, 0, TAU); ctx.fill();
      if (i % 2 === 0) { ctx.beginPath(); ctx.moveTo(x + 26, y + 22); ctx.lineTo(x + 30, y + 6); ctx.lineTo(x + 36, y + 18); ctx.moveTo(x + 44, y + 18); ctx.lineTo(x + 50, y + 6); ctx.lineTo(x + 54, y + 22); ctx.fill(); }
    }
    ctx.fillStyle = '#5d4037'; ctx.fillRect(900, 60, 6, 40); ctx.fillStyle = '#ffeb99'; ctx.beginPath(); ctx.moveTo(870, 100); ctx.lineTo(936, 100); ctx.lineTo(920, 70); ctx.lineTo(886, 70); ctx.closePath(); ctx.fill();
  } else if (kind === 'garage' || kind === 'shed') {
    for (let i = 0; i < 4; i++) wrap(ctx, 260 + i * 520, (c2) => { c2.save(); c2.translate(0, 440); c2.strokeStyle = '#231d26'; c2.lineWidth = 2; PROP_DRAW.toolboard(c2, 200, 180, 0); c2.restore(); });
    if (kind === 'garage') for (let i = 0; i < 2; i++) wrap(ctx, 700 + i * 1000, (c2) => { c2.save(); c2.translate(0, 650); c2.lineWidth = 2; c2.strokeStyle = '#231d26'; PROP_DRAW.garagedoor(c2, 300, 260, 0); c2.restore(); });
  } else if (kind === 'shop') {
    for (let i = 0; i < 6; i++) wrap(ctx, 150 + i * 340, (c2) => { c2.save(); c2.translate(0, 470); c2.globalAlpha = 0.6; c2.strokeStyle = '#231d26'; c2.lineWidth = 2; PROP_DRAW.shelf(c2, 240, 260, i); c2.restore(); });
    ctx.fillStyle = '#c62828'; ctx.fillRect(0, 20, LW, 50); ctx.fillStyle = '#fff'; ctx.font = 'bold 34px sans-serif';
    for (let x = 60; x < LW; x += 520) ctx.fillText('FRESH  BAKERY  DELI', x, 58);
  } else if (kind === 'cafeteria') {
    ctx.fillStyle = '#7cb342'; ctx.fillRect(0, 20, LW, 40); ctx.fillStyle = '#fff'; ctx.font = 'bold 28px sans-serif';
    for (let x = 60; x < LW; x += 560) ctx.fillText("TODAY: MYSTERY MEAT", x, 50);
    for (let i = 0; i < 5; i++) { ctx.fillStyle = '#90a4ae'; ctx.fillRect(100 + i * 420, 330, 260, 140); ctx.fillStyle = '#cfd8dc'; for (let k = 0; k < 4; k++) ctx.fillRect(110 + i * 420 + k * 62, 340, 56, 40); }
  }
  ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(0, 600, LW, 120);
  if (tod === 'night') { ctx.fillStyle = 'rgba(10,15,50,0.45)'; ctx.fillRect(0, 0, LW, LH); }
  return c;
}

// Ground strip pattern (512 x 220), drawn below the walk line.
function groundTile(env, tod, seed, interior) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 220;
  const ctx = c.getContext('2d');
  const r = rng(seed + 77);
  const night = tod === 'night';
  const pal = interior ? {
    house: ['#a0724a', '#8a5e3a'], garage: ['#8f959b', '#7c8288'], shop: ['#e6e1d6', '#cfc8b8'], cafeteria: ['#d9d2c0', '#b8ae96'], shed: ['#6b4f36', '#5a4230'],
  }[interior] : {
    woods: ['#4f7a35', '#6b4a2c'], backyard: ['#5fae45', '#6b4a2c'], dump: ['#7a6650', '#5a4a3a'], suburbs: ['#9aa0a6', '#6e7276'],
    city: ['#7c8186', '#5d6166'], parking: ['#55595e', '#43474b'], school: ['#c0874f', '#9a6a3c'],
  }[env];
  const g = ctx.createLinearGradient(0, 0, 0, 220);
  g.addColorStop(0, pal[0]); g.addColorStop(1, shade(pal[1], -0.25));
  ctx.fillStyle = g; ctx.fillRect(0, 0, 512, 220);
  if (interior) {
    if (interior === 'house' || interior === 'shed') { ctx.strokeStyle = rgba('#000000', 0.25); ctx.lineWidth = 2; for (let y = 0; y < 220; y += 22) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke(); for (let x = (y / 22) % 2 ? 64 : 0; x < 512; x += 128) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 22); ctx.stroke(); } } }
    else if (interior === 'shop' || interior === 'cafeteria') { for (let y = 0; y < 220; y += 32) for (let x = 0; x < 512; x += 32) { ctx.fillStyle = ((x + y) / 32) % 2 ? rgba('#000000', 0.08) : rgba('#ffffff', 0.1); ctx.fillRect(x, y, 32, 32); } }
    else { for (let i = 0; i < 30; i++) { ctx.fillStyle = rgba('#000000', 0.12); ctx.beginPath(); ctx.ellipse(r() * 512, r() * 220, 20 + r() * 30, 6 + r() * 6, 0, 0, TAU); ctx.fill(); } }
  } else if (env === 'woods' || env === 'backyard') {
    ctx.fillStyle = shade(pal[0], 0.15); ctx.fillRect(0, 0, 512, 14);
    for (let i = 0; i < 260; i++) { const x = r() * 512, y = r() * 18; ctx.strokeStyle = r() < 0.5 ? shade(pal[0], 0.3) : shade(pal[0], -0.2); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y + 6); ctx.lineTo(x + (r() - 0.5) * 6, y - 8); ctx.stroke(); }
    for (let i = 0; i < 40; i++) { ctx.fillStyle = rgba('#000000', 0.12); ctx.beginPath(); ctx.ellipse(r() * 512, 40 + r() * 170, 8 + r() * 14, 4 + r() * 5, 0, 0, TAU); ctx.fill(); }
    if (env === 'backyard') for (let i = 0; i < 12; i++) { ctx.fillStyle = ['#fff', '#ffeb3b', '#e91e63'][i % 3]; ctx.beginPath(); ctx.arc(r() * 512, 4 + r() * 10, 2.5, 0, TAU); ctx.fill(); }
  } else if (env === 'school') {
    ctx.fillStyle = '#5fae45'; ctx.fillRect(0, 0, 512, 10);
    for (let i = 0; i < 200; i++) { ctx.fillStyle = rgba(r() < 0.5 ? '#ffffff' : '#000000', 0.08); ctx.fillRect(r() * 512, 12 + r() * 200, 3, 3); }
  } else if (env === 'dump') {
    for (let i = 0; i < 60; i++) { ctx.fillStyle = ['#c0392b', '#2980b9', '#f1c40f', '#ecf0f1', '#27ae60', '#3e2723'][i % 6]; ctx.globalAlpha = 0.6; ctx.save(); ctx.translate(r() * 512, r() * 200); ctx.rotate(r() * 3); ctx.fillRect(-6, -3, 6 + r() * 14, 4 + r() * 6); ctx.restore(); }
    ctx.globalAlpha = 1;
  } else {
    // asphalt / pavement
    for (let i = 0; i < 500; i++) { ctx.fillStyle = rgba(r() < 0.5 ? '#ffffff' : '#000000', 0.07); ctx.fillRect(r() * 512, r() * 220, 2, 2); }
    if (env === 'suburbs' || env === 'city') { ctx.fillStyle = shade(pal[0], 0.2); ctx.fillRect(0, 0, 512, 26); ctx.strokeStyle = rgba('#000000', 0.25); ctx.lineWidth = 2; for (let x = 0; x < 512; x += 64) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 26); ctx.stroke(); } ctx.fillStyle = '#d0d4d8'; ctx.fillRect(0, 26, 512, 6); }
    ctx.fillStyle = env === 'parking' ? '#f5f5f5' : '#f4d03f';
    if (env === 'parking') for (let x = 20; x < 512; x += 128) ctx.fillRect(x, 60, 8, 140);
    else for (let x = 0; x < 512; x += 128) ctx.fillRect(x + 20, 120, 70, 8);
  }
  if (night) { ctx.fillStyle = 'rgba(10,15,50,0.45)'; ctx.fillRect(0, 0, 512, 220); }
  else if (tod === 'dusk') { ctx.fillStyle = 'rgba(80,30,80,0.2)'; ctx.fillRect(0, 0, 512, 220); }
  return c;
}

const bgCache = new Map();

// Build (or fetch from cache) the background set for a scene.
export function buildBackground(env, tod = 'day', seed = 1, interior = null) {
  const key = `${env}|${tod}|${seed}|${interior}`;
  if (bgCache.has(key)) return bgCache.get(key);
  let bg;
  if (interior) {
    bg = { layers: [{ c: interiorLayer(interior, tod, seed), f: 0.55 }], ground: groundTile(env, tod, seed, interior), interior };
  } else {
    bg = { layers: [{ c: sky(tod, seed), f: 0.04 }, { c: farLayer(env, tod, seed), f: 0.18 }, { c: midLayer(env, tod, seed), f: 0.45 }], ground: groundTile(env, tod, seed, null) };
  }
  bg.tod = tod; bg.env = env;
  if (bgCache.size > 12) bgCache.delete(bgCache.keys().next().value);
  bgCache.set(key, bg);
  return bg;
}

// Draw the background for a camera. The world's walk line is at y = GROUND
// (640); camY is the world y at the top of the screen and base is the camY
// the level normally rests at, so climbing moves far layers less.
export const GROUND = 640;
export function drawBackground(ctx, bg, camX, camY, viewW, viewH, base = camY) {
  const gs = GROUND - camY;
  for (let i = 0; i < bg.layers.length; i++) {
    const L = bg.layers[i];
    const off = ((camX * L.f) % LW + LW) % LW;
    const y = gs - GROUND + (camY - base) * (1 - L.f) * 0.9;
    for (let x = -off; x < viewW; x += LW) ctx.drawImage(L.c, x, y, LW, LH);
    if (i === 0 && y > 0) { ctx.fillStyle = bg.interior ? '#2a2018' : (SKIES[bg.tod] || SKIES.day)[0]; ctx.fillRect(0, 0, viewW, y + 1); }
  }
  const gOff = ((camX % 512) + 512) % 512;
  for (let y = gs; y < viewH; y += 220) for (let x = -gOff; x < viewW; x += 512) ctx.drawImage(bg.ground, x, y, 512, 220);
}

export function skyTop(tod) { return (SKIES[tod] || SKIES.day)[0]; }
export { mix, rrect };
