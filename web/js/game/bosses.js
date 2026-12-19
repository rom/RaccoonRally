// Boss fights for levels 10, 20, 30 and the level 40 megaboss. Each boss has
// a small state machine with telegraphed attacks and vulnerable windows in
// which hits do double damage.

import { clamp, approach, TAU } from '../util.js';
import { drawRaccoon } from '../art/raccoon.js';
import { drawHuman, drawAnimal, drawMech } from '../art/characters.js';
import { GROUND } from '../art/scenery.js';
import { BIG_TONY } from './personas.js';
import { enemyOf } from './world2d.js';
import { audio } from '../audio.js';
import { t } from '../i18n.js';

const SPECS = {
  brutus: { hp: 80, w: 190, h: 140 },
  gary: { hp: 140, w: 80, h: 260 },
  tony: { hp: 140, w: 110, h: 220 },
  robosweeper: { hp: 230, w: 330, h: 300 },
};

export function makeBoss(scene, id) {
  const S = SPECS[id];
  const hpMul = 0.65 + scene.D.ai * 0.35;
  const b = {
    id, x: scene.W.width - 420, y: GROUND, w: S.w, h: S.h, hp: Math.round(S.hp * hpMul), maxHp: Math.round(S.hp * hpMul),
    facing: -1, state: 'intro', st: 0, t: 0, vul: false, dead: false, deadT: 0, flash: 0, hitCd: 0, vx: 0, vy: 0, cycle: 0, danger: false, minions: 0,
  };
  b.hurt = (d) => {
    if (b.dead || b.hitCd > 0 || b.state === 'intro') return false;
    b.hitCd = 0.18;
    const dmg = d * (b.vul ? 2 : 0.4); // big damage only in the vulnerable windows
    b.hp -= dmg; b.flash = 0.25;
    audio.sfx(b.vul ? 'hit' : 'punch');
    scene.addText(b.x, b.y - b.h - 20, b.vul ? `${t('msg.crit')} -${Math.max(1, Math.round(dmg))}` : `-${Math.max(1, Math.round(dmg))}`, b.vul ? '#ffd84a' : '#fff');
    if (b.hp <= 0) { b.hp = 0; b.dead = true; b.state = 'dead'; audio.sfx(id === 'robosweeper' ? 'explode' : 'roar'); scene.g.shake(16); scene.g.flash(t('msg.bossdown')); }
    return true;
  };
  audio.sfx(id === 'robosweeper' ? 'alarm' : 'roar');
  return b;
}

function setState(b, s) { b.state = s; b.st = 0; b.vul = false; b.danger = false; }

export function updateBoss(scene, b, dt) {
  const p = scene.player;
  b.t += dt; b.st += dt; b.hitCd -= dt; b.flash = Math.max(0, b.flash - dt);
  if (b.dead) { b.deadT += dt; if (b.id === 'robosweeper' && Math.random() < dt * 8) scene.sparks(b.x + (Math.random() - 0.5) * 300, b.y - Math.random() * 280); return; }
  const rage = b.hp / b.maxHp < 0.5 ? 1.3 : 1;
  const sp = scene.D.enemySpeed * rage;
  const dx = p.x - b.x;
  const touch = Math.abs(dx) < b.w / 2 + 10 && p.y > b.y - b.h;
  const L = 80, R = scene.W.width - 80;
  if (b.state === 'intro') { b.facing = -1; if (b.st > 1.6) setState(b, 'idle'); return; }
  switch (b.id) {
    case 'brutus': {
      if (b.state === 'idle') {
        b.facing = Math.sign(dx) || b.facing;
        if (b.st > 1.0 / sp) { b.cycle++; setState(b, ['telegraph', 'bark', 'telegraph', 'leap'][b.cycle % 4]); }
      } else if (b.state === 'telegraph') {
        b.facing = Math.sign(dx) || b.facing;
        if (b.st < dt * 1.5) audio.sfx('bark', { n: 2, pitch: 0.6 });
        if (b.st > 0.7 / sp) { setState(b, 'charge'); b.vx = b.facing * 760 * sp; b.danger = true; }
      } else if (b.state === 'charge') {
        b.danger = true;
        b.x += b.vx * dt;
        if (touch) scene.hurtPlayer(22, b.x);
        if (b.x < L + b.w / 2 || b.x > R - b.w / 2) { b.x = clamp(b.x, L + b.w / 2, R - b.w / 2); setState(b, 'dizzy'); b.vul = true; audio.sfx('crash'); scene.g.shake(14); scene.stars(b.x, b.y - 150); }
        for (const pr of scene.W.props) if (Math.abs(pr.x - b.x) < pr.w / 2 + 60 && pr.def.solid === 'top' && !pr.smashed) { pr.smashed = true; setState(b, 'dizzy'); b.vul = true; audio.sfx('crash'); scene.crumbs(pr.x, pr.y - 40, '#b5835a', 14); scene.g.shake(12); }
      } else if (b.state === 'dizzy') {
        b.vul = true;
        if (b.st > 2.6) setState(b, 'idle');
      } else if (b.state === 'bark') {
        if (b.st > 0.3 && !b.fired) { b.fired = true; audio.sfx('bark', { n: 3, pitch: 0.55 }); for (let i = 0; i < 2; i++) scene.later(i * 0.38, () => scene.projectiles.push({ kind: 'bark', x: b.x + b.facing * 100, y: GROUND - 60, vx: b.facing * 520 * sp, vy: 0, grav: 0, dmg: 14, r: 40, life: 3 })); }
        if (b.st > 1.4) { b.fired = false; setState(b, 'idle'); }
      } else if (b.state === 'leap') {
        if (b.st < dt * 1.5) { b.vy = -1250; b.vx = clamp(dx, -700, 700) * 1.1; b.danger = true; }
        b.vy += 2300 * dt; b.x += b.vx * dt; b.y += b.vy * dt;
        if (b.y >= GROUND && b.st > 0.2) {
          b.y = GROUND; scene.g.shake(14); audio.sfx('crash');
          for (const d of [-1, 1]) scene.projectiles.push({ kind: 'shock', x: b.x + d * 90, y: GROUND - 10, vx: d * 480, vy: 0, grav: 0, dmg: 16, r: 34, life: 1.6 });
          setState(b, 'dizzy'); b.vul = true; b.st = 1.2;
        }
        if (touch && b.vy > 0) scene.hurtPlayer(20, b.x);
      }
      break;
    }
    case 'gary': {
      b.facing = Math.sign(dx) || b.facing;
      if (b.state === 'idle' || b.state === 'walk') {
        b.state = 'walk';
        const want = Math.abs(dx) > 120 ? Math.sign(dx) * 170 * sp : 0;
        b.vx = approach(b.vx, want, 900 * dt); b.x += b.vx * dt;
        if (Math.abs(dx) < 140 && b.st > 0.6) setState(b, 'swing');
        else if (b.st > 2.4 / sp) { b.cycle++; setState(b, b.cycle % 3 === 2 && b.minions < 2 ? 'whistle' : 'throw'); }
      } else if (b.state === 'swing') {
        if (b.st > 0.35 && !b.fired) { b.fired = true; audio.sfx('whoosh'); if (Math.abs(dx) < 190 && Math.abs(p.y - b.y) < 140 && p.inv <= 0) { scene.getStuck('net', null); p.stuck.kind = 'net'; } }
        if (b.st > 0.7) { b.fired = false; setState(b, 'tired'); b.vul = true; }
      } else if (b.state === 'tired') {
        b.vul = true;
        if (b.st > 1.6) setState(b, 'walk');
      } else if (b.state === 'throw') {
        if (b.st > 0.4 && !b.fired) {
          b.fired = true; audio.sfx('whoosh');
          const tt = 0.9, vx = dx / tt, vy = -0.5 * 1380 * tt;
          scene.projectiles.push({ kind: 'net', x: b.x + b.facing * 40, y: b.y - 200, vx, vy, grav: 1380, r: 50, life: 3 });
        }
        if (b.st > 1.1) { b.fired = false; setState(b, 'tired'); b.vul = true; b.st = 0.6; }
      } else if (b.state === 'whistle') {
        if (b.st < dt * 1.5) { audio.sfx('alarm'); scene.addText(b.x, b.y - 290, t('msg.getem'), '#ff5d5d'); }
        if (b.st > 0.8 && !b.fired) { b.fired = true; b.minions++; const e = enemyOf('chihuahua', b.x + 100 * b.facing, scene.r); e.alert = 1.2; e.state = 'chase'; e.vision = 2000; scene.W.enemies.push(e); }
        if (b.st > 1.2) { b.fired = false; setState(b, 'walk'); }
      }
      if (touch && b.state === 'walk' && Math.abs(dx) < 50) scene.hurtPlayer(10, b.x);
      break;
    }
    case 'tony': {
      b.facing = Math.sign(dx) || b.facing;
      if (b.hp < b.maxHp * 0.5 && !b.summoned) { b.summoned = true; for (let i = 0; i < 2; i++) scene.addRaccoon('foe', clamp(b.x - b.facing * 200 + i * 60, 100, scene.W.width - 100), i + 3); scene.addText(b.x, b.y - 250, t('msg.boys'), '#ffd84a'); audio.sfx('chitter', { pitch: 0.6 }); }
      if (b.state === 'idle' || b.state === 'walk') {
        b.state = 'walk';
        const want = Math.abs(dx) > 160 ? Math.sign(dx) * 150 * sp : 0;
        b.vx = approach(b.vx, want, 800 * dt); b.x += b.vx * dt;
        if (b.st > 1.8 / sp) { b.cycle++; setState(b, ['pound', 'throw', 'spin', 'pound', 'throw'][b.cycle % 5]); }
        if (touch) scene.hurtPlayer(12, b.x);
      } else if (b.state === 'pound') {
        if (b.st < dt * 1.5) { b.vy = -1100; b.danger = true; }
        b.vy += 2600 * dt; b.y += b.vy * dt;
        if (b.y >= GROUND && b.st > 0.2) {
          b.y = GROUND; scene.g.shake(16); audio.sfx('crash');
          for (const d of [-1, 1]) scene.projectiles.push({ kind: 'shock', x: b.x + d * 80, y: GROUND - 10, vx: d * 560 * sp, vy: 0, grav: 0, dmg: 18, r: 34, life: 1.7 });
          setState(b, 'taunt'); b.vul = true;
        }
      } else if (b.state === 'taunt') {
        b.vul = true;
        if (b.st > 1.7) setState(b, 'walk');
      } else if (b.state === 'throw') {
        if (b.st > 0.3 && b.st - dt <= 0.3 || b.st > 0.75 && b.st - dt <= 0.75 || b.st > 1.2 && b.st - dt <= 1.2) {
          audio.sfx('whoosh');
          const tt = 0.85 + Math.random() * 0.3, vx = (dx + (Math.random() - 0.5) * 200) / tt;
          scene.projectiles.push({ kind: 'trash', x: b.x, y: b.y - 220, vx, vy: -0.5 * 1500 * tt, grav: 1500, dmg: 16, r: 30, life: 3 });
        }
        b.danger = true;
        if (b.st > 1.6) { setState(b, 'taunt'); b.st = 0.6; b.vul = true; }
      } else if (b.state === 'spin') {
        b.danger = true;
        b.vx = approach(b.vx, b.facing * 420 * sp, 1200 * dt); b.x += b.vx * dt;
        if (touch) scene.hurtPlayer(18, b.x);
        if (b.st > 1.8) { setState(b, 'dizzy'); b.vul = true; }
      } else if (b.state === 'dizzy') {
        b.vul = true; if (b.st > 1.8) setState(b, 'walk');
      }
      break;
    }
    case 'robosweeper': {
      const phase = b.hp / b.maxHp < 0.33 ? 3 : b.hp / b.maxHp < 0.66 ? 2 : 1;
      if (phase !== b.phase) { if (b.phase) { scene.g.flash(t('msg.phase', { n: phase })); audio.sfx('alarm'); } b.phase = phase; }
      const ps = 1 + (phase - 1) * 0.25;
      b.facing = -1;
      if (b.state === 'idle') {
        b.x = approach(b.x, scene.W.width - 380, 120 * dt);
        if (b.st > 1.3 / ps) { b.cycle++; setState(b, ['vacuum', 'missiles', 'brush', 'missiles', 'vacuum', 'brush'][b.cycle % 6]); }
      } else if (b.state === 'vacuum') {
        b.danger = true;
        if (b.st < dt * 1.5) audio.sfx('vacuum');
        if (b.st % 1 < dt) audio.sfx('vacuum');
        if (p.state !== 'hidden' && b.st > 0.4) {
          const pull = 260 * ps * scene.D.enemySpeed;
          p.x += Math.sign(b.x - p.x) * pull * dt;
          if (Math.random() < 0.5) scene.parts.push({ x: p.x + (Math.random() - 0.5) * 300, y: GROUND - Math.random() * 200, vx: (b.x - p.x) * 1.5, vy: 0, life: 0.4, max: 0.4, kind: 'leaf', c: '#ccc', s: 4 });
        }
        if (Math.abs(p.x - (b.x - 280)) < 70 && p.y > GROUND - 200) scene.hurtPlayer(16, b.x);
        if (b.st > 3.2) { setState(b, 'overheat'); b.vul = true; audio.sfx('explode'); }
      } else if (b.state === 'missiles') {
        b.danger = true;
        const n = 3 + phase * 2;
        if (!b.fired) {
          b.fired = true;
          for (let i = 0; i < n; i++) scene.later(i * 0.33 / ps, () => { if (b.dead) return; const tx = clamp(p.x + (Math.random() - 0.5) * 500, 100, scene.W.width - 100); scene.projectiles.push({ kind: 'bag', x: tx, y: scene.camY - 80, vx: 0, vy: 200, grav: 900, dmg: 15, r: 34, life: 3, shadow: true }); audio.sfx('whoosh'); });
        }
        if (b.st > 1.2 + n * 0.33 / ps) { b.fired = false; setState(b, 'idle'); }
      } else if (b.state === 'brush') {
        b.danger = true;
        if (b.st < 0.8) { b.x += Math.sin(b.st * 40) * 2; if (b.st < dt * 1.5) audio.sfx('alarm'); }
        else { b.x -= 650 * ps * dt; if (touch) scene.hurtPlayer(26, b.x); }
        if (b.x < 300) { b.x = 300; setState(b, 'overheat'); b.vul = true; audio.sfx('crash'); scene.g.shake(16); }
      } else if (b.state === 'overheat') {
        b.vul = true;
        if (Math.random() < dt * 10) scene.parts.push({ x: b.x - 100 + Math.random() * 200, y: b.y - 260, vx: 0, vy: -80, life: 1, max: 1, kind: 'smoke', c: '#555', s: 16 });
        if (b.st > 3.2 / Math.sqrt(ps)) setState(b, 'idle');
      }
      break;
    }
    default: break;
  }
  b.x = clamp(b.x, L + b.w / 2, R - b.w / 2);
}

export function drawBoss(ctx, scene, b) {
  const f = b.flash > 0 ? b.flash * 3 : 0;
  // vulnerable glow
  if (b.vul && !b.dead) {
    const g = ctx.createRadialGradient(b.x, b.y - b.h / 2, 10, b.x, b.y - b.h / 2, b.w);
    g.addColorStop(0, `rgba(255,230,80,${0.25 + Math.sin(b.t * 12) * 0.1})`); g.addColorStop(1, 'rgba(255,230,80,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(b.x, b.y - b.h / 2, b.w, 0, TAU); ctx.fill();
  }
  // shadows for falling bags
  for (const q of scene.projectiles) if (q.shadow) { ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(q.x, GROUND, 40 * clamp(1 - (GROUND - q.y) / 900, 0.2, 1), 10, 0, 0, TAU); ctx.fill(); }
  const dead = b.dead;
  switch (b.id) {
    case 'brutus': {
      const anim = dead ? 'hurt' : { charge: 'run', telegraph: 'bark', bark: 'bark', dizzy: 'hurt', leap: 'run', intro: 'bark' }[b.state] || 'idle';
      ctx.save();
      if (dead) { ctx.translate(b.x, b.y); ctx.rotate(-Math.min(1.5, b.deadT * 3) * b.facing); ctx.translate(-b.x, -b.y); }
      drawAnimal(ctx, { x: b.x, y: b.y, s: 1, kind: 'brutus', anim, t: b.t, facing: b.facing, stars: b.state === 'dizzy' || dead });
      if (f) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = f * 0.3; drawAnimal(ctx, { x: b.x, y: b.y, s: 1, kind: 'brutus', anim, t: b.t, facing: b.facing, shadow: false }); }
      ctx.restore();
      break;
    }
    case 'gary': {
      const anim = dead ? 'ko' : { walk: 'walk', swing: 'swing', throw: 'swing', tired: 'stunned', whistle: 'angry', intro: 'angry' }[b.state] || 'idle';
      drawHuman(ctx, { x: b.x, y: b.y, s: 1.25, kind: 'gary', anim, t: b.t, actT: b.st, facing: b.facing });
      break;
    }
    case 'tony': {
      const anim = dead ? 'ko' : { walk: Math.abs(b.vx) > 20 ? 'walk' : 'idle', pound: 'jump', taunt: 'taunt', throw: 'attack', spin: 'special', dizzy: 'dizzy', intro: 'taunt' }[b.state] || 'idle';
      drawRaccoon(ctx, { x: b.x, y: b.y, s: 1, facing: b.facing, anim, t: b.t, actT: b.state === 'spin' ? (b.st % 0.6) : b.st % 0.32, look: BIG_TONY, flash: f });
      break;
    }
    case 'robosweeper': {
      ctx.save();
      if (dead) { ctx.translate(Math.sin(b.deadT * 40) * 4, Math.min(80, b.deadT * 30)); }
      drawMech(ctx, { x: b.x, y: b.y, s: 1, t: b.t, hp: b.hp / b.maxHp, facing: -1, suck: b.state === 'vacuum', flash: f, mayorAnim: dead ? 'shocked' : b.vul ? 'shocked' : 'angry', armAngle: b.state === 'vacuum' ? 0.15 : undefined });
      ctx.restore();
      if (b.vul && !dead) { ctx.fillStyle = `rgba(255,80,0,${0.5 + Math.sin(b.t * 14) * 0.3})`; ctx.beginPath(); ctx.arc(b.x - 40, b.y - 140, 26, 0, TAU); ctx.fill(); }
      break;
    }
    default: break;
  }
}
