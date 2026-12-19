// The 2D side-view engine. Handles the player raccoon (run, sneak, jump,
// climb, hide, search, attack, specials, getting stuck), people and animals
// with vision cones, rival and allied raccoons, devices, and the rules of the
// 2D missions: loot, stuck, chaos, brawl, race, climb, escape and boss.

import { clamp, lerp, rng, approach, TAU } from '../util.js';
import { drawRaccoon, star } from '../art/raccoon.js';
import { drawHuman, drawAnimal, drawBird } from '../art/characters.js';
import { drawFood, drawProp, FOOD_POINTS, PROPS, drawCarRaw } from '../art/props.js';
import { buildBackground, drawBackground, GROUND } from '../art/scenery.js';
import { buildWorld, propGeometry, enemyOf } from './world2d.js';
import { PERSONA, gangLook } from './personas.js';
import { makeBoss, updateBoss, drawBoss } from './bosses.js';
import { audio } from '../audio.js';
import { t } from '../i18n.js';

const G = 2300;
const CHAOS_PTS = { trash: 11, gnome: 9, pot: 9, scare: 15, sprinkler: 12, honk: 10, wet: 8 };

export class Scene2D {
  constructor(game, level) {
    this.g = game;
    this.L = level;
    this.D = game.diff;
    this.seed = level.n * 1009 + 17;
    this.r = rng(this.seed + 5);
    this.W = buildWorld(level, this.seed);
    const geo = propGeometry(this.W.props);
    this.plats = geo.plats;
    this.climbs = geo.climbs;
    if (this.W.vertical) { this.climbs = this.W.climbs; this.plats = this.W.ledges.slice(); }
    this.blocks = this.W.props.filter((p) => p.def.solid === 'top' && p.h <= 130 && !p.def.search && p.name !== 'bench' && p.name !== 'picnic');
    this.bg = buildBackground(level.env, level.tod, this.seed, this.W.interior);
    this.t = 0;
    this.time = level.time ? Math.round(level.time * this.D.time) : 0;
    this.timeMax = this.time;
    this.food = 0; this.chaos = 0; this.kos = 0; this.points = 0; this.hurtTaken = 0;
    this.parts = [];
    this.texts = [];
    this.raccoons = [];
    this.projectiles = [];
    this.done = null;
    this.endT = 0;
    this.player = this.makePlayer();
    this.camX = 0; this.camY = GROUND - 600;
    this.phase = 'play';
    this.fear = 0; this.descent = 0;
    this.hasKey = false;
    this.bannerT = 0;
    this.hints = level.tutorial ? [
      { x: 200, k: 'hint.move' }, { x: 520, k: 'hint.jump' }, { x: 900, k: 'hint.food' }, { x: 1300, k: 'hint.sneak' },
      { x: 1700, k: 'hint.hide' }, { x: 2200, k: 'hint.climb' }, { x: 2700, k: 'hint.attack' }, { x: 3200, k: 'hint.exit' },
    ] : [];
    this.setupMission();
  }

  makePlayer() {
    const per = PERSONA[this.g.run.raccoon] || PERSONA.rocco;
    const S = per.stats, R = this.g.run;
    const maxHp = Math.round((90 + S.stamina * 4 + R.stamina * 1.2) * this.D.hp);
    const maxSt = 100 + S.stamina * 6 + R.stamina * 2;
    return {
      per, look: per.look, x: this.W.vertical ? this.W.width / 2 - 200 : 160, y: GROUND, vx: 0, vy: 0, facing: 1, onGround: true,
      w: 34 * (per.look.size || 1), h: 100 * (per.look.size || 1),
      speed: 230 + S.speed * 17, jumpV: 760 + S.jump * 26, dmg: 1 + S.strength * 0.12 + R.strength * 0.02,
      stealth: 1.3 - S.stealth * 0.075, mash: 0.07 + S.strength * 0.007 + R.strength * 0.0015,
      hp: maxHp, maxHp, st: maxSt, maxSt, state: 'normal', anim: 'idle', at: 0, actT: 9, cd: 0, inv: 0, sneak: false,
      climb: null, hideIn: null, stuck: null, stuckP: 0, lastMash: '', boost: 0, blower: 0, jar: false, plat: null, stealthT: 0, special: null,
    };
  }

  setupMission() {
    const L = this.L, W = this.W, p = this.player;
    if (L.type === 'brawl') {
      this.queue = L.foes;
      for (let i = 0; i < (L.allies || 0); i++) this.addRaccoon('ally', 300 + i * 70, i);
      this.spawnFoes();
    } else if (L.type === 'race') {
      for (let i = 0; i < L.rivals; i++) this.addRaccoon('racer', 120 + i * 35, i);
      this.countdown = 3.2;
    } else if (L.type === 'boss') {
      this.boss = makeBoss(this, L.boss);
      p.x = 260;
    } else if (L.type === 'climb') {
      p.x = W.width / 2 - 220;
    }
    if (L.type === 'race') p.x = 80;
  }

  addRaccoon(team, x, i) {
    const look = team === 'ally' ? { ...PERSONA[['bruno', 'trixie', 'nori', 'ziggy', 'mags'][i % 5]].look, seed: 50 + i } : gangLook(this.L.gang || 'swamp', i + this.L.n);
    const ai = this.D.ai;
    const hp0 = team === 'foe' ? Math.round((8 + this.L.n / 4) * (0.7 + 0.3 * ai)) : 8;
    const e = {
      type: 'raccoon', team, look, x, y: GROUND, vx: 0, vy: 0, facing: team === 'foe' ? -1 : 1, onGround: true, hp: hp0, maxHp: hp0,
      state: 'normal', anim: 'idle', at: this.r() * 5, actT: 9, cd: 0.5 + this.r(), stun: 0, speed: (team === 'racer' ? 250 + this.r() * 45 + this.L.n * 1.6 : 200) * (team === 'ally' ? 1 : this.D.enemySpeed),
      w: 34, h: 96, ko: 0, prog: 0, stumble: 0, jumpCd: 0,
    };
    if (team === 'foe') e.hp = Math.round(e.hp * (0.7 + ai * 0.3));
    this.raccoons.push(e);
    return e;
  }

  spawnFoes() {
    const alive = this.raccoons.filter((e) => e.team === 'foe' && !e.ko).length;
    const want = Math.min(3 + Math.floor(this.L.n / 15), this.queue + alive);
    while (this.raccoons.filter((e) => e.team === 'foe' && !e.ko).length < want && this.queue > 0) {
      const side = this.r() < 0.5 ? -1 : 1;
      const x = clamp(this.player.x + side * (600 + this.r() * 200), 80, this.W.width - 80);
      this.addRaccoon('foe', x, this.queue);
      this.queue--;
    }
  }

  // ------------------------------------------------------------------------
  // update

  update(dt, inp) {
    if (this.done) { this.endT += dt; this.updateParts(dt); this.camera(dt); return; }
    this.t += dt;
    this.bannerT += dt;
    if (this.countdown > 0) {
      const before = Math.ceil(this.countdown);
      this.countdown -= dt;
      if (Math.ceil(this.countdown) !== before && this.countdown > 0) audio.sfx('tick');
      if (this.countdown <= 0) audio.sfx('go');
      this.updateParts(dt); this.camera(dt);
      this.updateRaccoons(dt, true);
      return;
    }
    if (this.time > 0 && this.phase === 'play') {
      const before = Math.ceil(this.time);
      this.time -= dt;
      if (this.time <= 10 && Math.ceil(this.time) !== before) audio.sfx('tick');
      if (this.time <= 0) { this.time = 0; this.finish(false, 'timeout'); }
    }
    this.updatePlayer(dt, inp);
    this.runTimers(dt);
    this.updateEnemies(dt);
    this.updateRaccoons(dt, false);
    if (this.boss) updateBoss(this, this.boss, dt);
    this.updateProjectiles(dt);
    this.updatePickups(dt);
    this.updateMission(dt, inp);
    this.updateParts(dt);
    this.camera(dt);
  }

  // game-clock timers (pause-safe, unlike setTimeout)
  later(sec, fn) { (this.timers || (this.timers = [])).push({ t: sec, fn }); }
  runTimers(dt) {
    if (!this.timers || !this.timers.length) return;
    const due = [];
    for (const x of this.timers) { x.t -= dt; if (x.t <= 0) due.push(x); }
    if (due.length) { this.timers = this.timers.filter((x) => x.t > 0); for (const x of due) x.fn(); }
  }

  finish(win, reason) {
    if (this.done) return;
    const tb = win && this.time > 0 ? Math.round(this.time * 15) : 0;
    const nd = win && this.hurtTaken === 0 ? 500 : 0;
    this.done = { win, reason, food: this.food, chaos: Math.round(this.chaos), kos: this.kos, timeBonus: tb, noDamage: nd, base: this.points, time: this.t };
    if (win) { this.player.state = 'normal'; audio.sfx('win'); } else audio.sfx('lose');
  }

  // --- player --------------------------------------------------------------

  updatePlayer(dt, inp) {
    const p = this.player;
    p.at += dt; p.actT += dt;
    p.cd -= dt; p.inv -= dt; p.boost -= dt; p.blower -= dt; p.stealthT -= dt;
    p.st = Math.min(p.maxSt, p.st + dt * (p.sneak ? 22 : 14));
    if (this.phase === 'descend') return;

    if (p.state === 'stuck') return this.updateStuck(dt, inp);
    if (p.state === 'hidden') {
      p.anim = 'idle';
      if (inp.pressed('interact') || inp.pressed('jump') || inp.pressed('left') || inp.pressed('right')) { p.state = 'normal'; p.hideIn = null; audio.sfx('pop'); }
      return;
    }
    if (p.state === 'hurt') { if (p.actT > 0.35) p.state = 'normal'; }

    // interact
    if (inp.pressed('interact')) this.interact();
    if (p.state === 'stuck' || p.state === 'hidden') return;

    // climbing
    if (p.state === 'climb') {
      const c = p.climb;
      p.x = c.x - 10 * p.facing;
      const dy = inp.axisY;
      p.y = clamp(p.y + dy * 220 * dt, c.y0, c.y1);
      p.anim = 'climb';
      p.moving = Math.abs(dy) > 0.1;
      if (p.y >= c.y1 - 1 && dy > 0) { p.state = 'normal'; p.onGround = true; }
      if (inp.pressed('jump')) { p.state = 'normal'; p.vy = -p.jumpV * 0.7; p.vx = (inp.axisX || p.facing) * p.speed * 0.6; audio.sfx('jump'); }
      if (p.y <= c.y0 + 2 && dy < 0) {
        // step onto a platform at the top
        const pl = this.plats.find((q) => Math.abs(q.y - c.y0) < 40 && p.x > q.x - 20 && p.x < q.x + q.w + 20);
        if (pl) { p.state = 'normal'; p.y = pl.y; p.vy = 0; p.onGround = true; p.x += p.facing * 20; }
      }
      if (inp.axisX && Math.abs(inp.axisX) > 0.5) p.facing = Math.sign(inp.axisX);
      this.checkAttack(inp);
      return;
    }

    // horizontal movement
    const ax = inp.axisX;
    p.sneak = inp.down('down') && p.onGround;
    let target = ax * p.speed * (p.sneak ? 0.45 : 1) * (p.boost > 0 ? 1.55 : 1) * (p.jar ? 0.7 : 1);
    if (p.state === 'hurt') target = p.vx;
    const acc = p.onGround ? 2600 : 1500;
    p.vx = approach(p.vx, target, acc * dt);
    if (Math.abs(ax) > 0.2 && p.state !== 'hurt') p.facing = Math.sign(ax);

    // jump (coyote-ish)
    if (p.onGround) p.coyote = 0.1; else p.coyote -= dt;
    if (inp.pressed('jump') && p.coyote > 0 && p.state === 'normal') {
      p.vy = -p.jumpV * (p.jar ? 0.8 : 1); p.onGround = false; p.coyote = 0;
      audio.sfx('jump', { pitch: p.per.voice });
      this.dust(p.x, p.y, 5);
    }
    if (inp.released('jump') && p.vy < -300) p.vy *= 0.55;

    // grab a climbable
    if ((inp.down('up')) && p.state === 'normal') {
      const c = this.climbs.find((q) => Math.abs(q.x - p.x) < 34 && p.y > q.y0 + 10 && p.y - 40 <= q.y1);
      if (c) { p.state = 'climb'; p.climb = c; p.vx = 0; p.vy = 0; p.facing = p.x < c.x ? 1 : -1; p.onGround = false; return; }
    }

    this.physics(p, dt, true);
    if (!this.W.vertical) p.x = clamp(p.x, 30, this.W.width - 30);
    else p.x = clamp(p.x, 120, this.W.width - 120);

    this.checkAttack(inp);
    if (inp.pressed('special')) this.doSpecial();

    // animation choice
    if (p.actT < 0.32 && p.special == null && p.attacking) p.anim = 'attack';
    else if (p.special && p.actT < p.special.dur) p.anim = p.special.anim;
    else if (p.state === 'hurt') p.anim = 'hurt';
    else if (!p.onGround) p.anim = p.vy < 0 ? 'jump' : 'fall';
    else if (Math.abs(p.vx) > 20) p.anim = p.sneak ? 'sneak' : Math.abs(p.vx) > p.speed * 0.75 ? 'run' : 'walk';
    else p.anim = p.sneak ? 'sneak' : 'idle';
    if (p.special && p.actT >= p.special.dur) p.special = null;
    if (p.actT >= 0.32) p.attacking = false;
  }

  physics(e, dt, isPlayer) {
    const prevY = e.y;
    e.vy += G * dt;
    if (e.vy > 1400) e.vy = 1400;
    e.x += e.vx * dt;
    e.y += e.vy * dt;
    e.onGround = false;
    e.plat = null;
    // blocks (walls) for the player and racers
    if (this.blocks.length && (isPlayer || e.type === 'raccoon')) {
      for (const b of this.blocks) {
        const top = b.y - b.h * (b.def.topY || 1);
        const l = b.x - b.w / 2 + 6, rr = b.x + b.w / 2 - 6;
        if (e.y > top + 6 && e.x > l - e.w / 2 && e.x < rr + e.w / 2 && prevY > top + 4) {
          if (e.x < b.x) e.x = l - e.w / 2; else e.x = rr + e.w / 2;
          e.vx = 0; e.blocked = 0.15;
        }
      }
    }
    if (e.vy >= 0) {
      for (const q of this.plats) {
        if (e.x > q.x - 4 && e.x < q.x + q.w + 4 && prevY <= q.y + 2 && e.y >= q.y) {
          if (isPlayer && e.sneak && this.player === e && e.dropT > 0) continue;
          e.y = q.y; e.vy = 0; e.onGround = true; e.plat = q;
          if (q.mover) e.x += q.mover.vx * dt;
          break;
        }
      }
      for (const m of this.W.enemies) {
        if (m.type !== 'roomba') continue;
        if (e.x > m.x - 32 && e.x < m.x + 32 && prevY <= m.y - 16 && e.y >= m.y - 18) { e.y = m.y - 18; e.vy = 0; e.onGround = true; e.x += m.vx * dt; if (isPlayer && !this.rodeRoomba) { this.rodeRoomba = true; this.addText(e.x, e.y - 120, t('msg.roomba'), '#9cf'); } }
      }
      if (e.y >= GROUND) {
        if (!e.onGround && isPlayer && e.vy > 900) { audio.sfx('land'); this.dust(e.x, GROUND, 6); }
        e.y = GROUND; e.vy = 0; e.onGround = true;
      }
    }
  }

  checkAttack(inp) {
    const p = this.player;
    if (inp.pressed('attack') && p.cd <= 0 && p.state !== 'stuck') {
      p.actT = 0; p.cd = 0.36; p.attacking = true; p.special = null;
      audio.sfx('whoosh');
      if (p.blower > 0) { this.blow(); return; }
      this.later(0.11, () => this.attackHit());
    }
  }

  attackHit() {
    const p = this.player;
    if (this.done) return;
    const hx = p.x + p.facing * 50, hy = p.y - 50;
    this.hitArea(hx, hy, 60, 55, p.dmg, p.facing, false);
  }

  hitArea(hx, hy, rx, ry, dmg, dir, big) {
    let hit = false;
    const inBox = (x, y) => Math.abs(x - hx) < rx && Math.abs(y - hy) < ry + 40;
    for (const e of this.raccoons) {
      if (e.team === 'ally' || e.ko) continue;
      if (inBox(e.x, e.y - 40)) { this.damageRaccoon(e, dmg, dir); hit = true; }
    }
    for (const e of this.W.enemies) {
      if (inBox(e.x, e.y - (e.type === 'human' ? 90 : 30))) {
        hit = true;
        if (e.type === 'roomba') { e.stun = 3; e.vx = 0; this.sparks(e.x, e.y - 10); continue; }
        if (this.L.type === 'chaos' && (e.type === 'human') && e.state !== 'flee') { e.state = 'flee'; e.fleeT = 3.5; e.dir = Math.sign(e.x - this.player.x) || 1; this.addChaos(CHAOS_PTS.scare, e.x, e.y - 220); audio.sfx('scream'); }
        else { e.stun = 2.2 + (big ? 1 : 0); e.state = 'stunned'; e.alert = Math.max(e.alert, 0.6); }
        e.vx = dir * 200;
        if (e.type === 'animal') audio.sfx(e.kind === 'cat' ? 'hiss' : 'bark', { n: 1, pitch: 1.3 });
        if (e.type === 'bird') { audio.sfx('goose'); e.stun = 2.5; }
        this.stars(e.x, e.y - 120);
        this.points += 40;
      }
    }
    if (this.boss && !this.boss.dead && inBox(this.boss.x, this.boss.y - this.boss.h / 2) || (this.boss && Math.abs(this.boss.x - hx) < this.boss.w / 2 + rx && Math.abs(this.boss.y - this.boss.h / 2 - hy) < this.boss.h / 2 + ry)) {
      if (this.boss.hurt(dmg * (big ? 1.5 : 1))) { hit = true; this.sparks(hx, hy); }
    }
    // breakables / knock trash cans
    for (const pr of this.W.props) {
      if (pr.broken) continue;
      if (Math.abs(pr.x - hx) < rx + pr.w / 2 && hy > pr.y - pr.h - 40 && hy < pr.y + 20) {
        if (pr.def.breakable) { pr.broken = true; this.crumbs(pr.x, pr.y - 20, pr.name === 'gnome' ? '#e53935' : '#d84315', 14); audio.sfx('crash'); this.addChaos(CHAOS_PTS[pr.name] || 6, pr.x, pr.y - 80); hit = true; }
        else if (pr.name === 'trashcan') { pr.name = 'trashopen'; pr.knocked = true; pr.rot = dir * 1.45; audio.sfx('clang'); this.addChaos(CHAOS_PTS.trash, pr.x, pr.y - 90); this.spill(pr); hit = true; }
      }
    }
    if (hit) { audio.sfx('punch'); this.g.shake(big ? 8 : 4); }
    return hit;
  }

  damageRaccoon(e, dmg, dir) {
    if (e.ko) return;
    if (e.team === 'racer') { e.stun = 1.0; e.vx = dir * 250; e.vy = -300; this.stars(e.x, e.y - 110); return; }
    e.hp -= dmg;
    e.vx = dir * 260; e.vy = -260; e.state = 'hurt'; e.actT = 0; e.stun = 0.35;
    this.sparks(e.x, e.y - 60);
    audio.sfx('hit');
    if (e.hp <= 0) {
      e.ko = 0.001; e.anim = 'ko';
      if (e.team === 'foe') { this.kos++; this.points += 120; this.addText(e.x, e.y - 130, 'K.O.!', '#ffd84a'); }
    }
  }

  doSpecial() {
    const p = this.player;
    const cost = 35;
    if (p.st < cost || p.state !== 'normal') { if (p.st < cost) this.addText(p.x, p.y - 140, t('msg.tired'), '#9cf'); return; }
    p.st -= cost; p.actT = 0;
    const sp = p.per.special;
    audio.sfx('chitter', { pitch: p.per.voice });
    switch (sp) {
      case 'dash': case 'kickflip':
        p.special = { anim: sp === 'kickflip' ? 'jump' : 'run', dur: 0.45 };
        p.vx = p.facing * 900; p.inv = 0.5;
        if (sp === 'kickflip') p.vy = -p.jumpV * 1.15;
        for (let i = 1; i <= 4; i++) this.later(i * 0.09, () => this.hitArea(p.x + p.facing * 30, p.y - 50, 70, 60, p.dmg * 0.8, p.facing));
        break;
      case 'bellyflop':
        p.special = { anim: 'jump', dur: 0.6 };
        p.vy = -p.jumpV * 0.9; p.inv = 0.7;
        this.later(0.3, () => { p.vy = 1400; });
        this.later(0.52, () => { this.g.shake(12); audio.sfx('crash'); this.dust(p.x, p.y, 14); this.hitArea(p.x, p.y - 40, 170, 70, p.dmg * 2, p.facing, true); });
        break;
      case 'gadget': case 'knit':
        p.special = { anim: 'attack', dur: 0.3 };
        this.projectiles.push({ kind: sp === 'gadget' ? 'stink' : 'yarn', x: p.x + p.facing * 30, y: p.y - 70, vx: p.facing * 620, vy: -260, friendly: true, life: 2 });
        break;
      case 'squeeze':
        p.special = { anim: 'sneak', dur: 0.4 };
        p.stealthT = 4; p.inv = 1;
        if (p.state === 'stuck') this.unstick();
        this.addText(p.x, p.y - 140, t('msg.invisible'), '#cdf');
        break;
      default: // tailwhip / tornado
        p.special = { anim: 'special', dur: 0.6 };
        p.inv = 0.6;
        for (let i = 1; i <= 3; i++) this.later(i * 0.16, () => this.hitArea(p.x, p.y - 50, sp === 'tornado' ? 130 : 100, 70, p.dmg * (sp === 'tornado' ? 1.2 : 1), p.facing, true));
    }
  }

  blow() {
    const p = this.player;
    for (let i = 0; i < 14; i++) this.parts.push({ x: p.x + p.facing * 40, y: p.y - 60 + (this.r() - 0.5) * 30, vx: p.facing * (500 + this.r() * 300), vy: (this.r() - 0.5) * 120, life: 0.5, max: 0.5, kind: 'leaf', c: ['#8bc34a', '#ffb300', '#e65100'][i % 3], s: 6 });
    for (const e of [...this.W.enemies, ...this.raccoons]) {
      const dx = e.x - p.x;
      if (Math.sign(dx) === p.facing && Math.abs(dx) < 320 && Math.abs(e.y - p.y) < 120 && !e.ko) {
        e.vx = p.facing * 600; if (e.type === 'raccoon') this.damageRaccoon(e, p.dmg * 0.6, p.facing); else { e.stun = 1.5; e.state = 'stunned'; if (this.L.type === 'chaos' && e.type === 'human') this.addChaos(4, e.x, e.y - 220); }
      }
    }
    if (this.boss && Math.sign(this.boss.x - p.x) === p.facing && Math.abs(this.boss.x - p.x) < 380) this.boss.hurt(p.dmg * 0.5);
    for (const pr of this.W.props) if ((pr.name === 'trashcan' || pr.def.breakable) && !pr.broken && Math.sign(pr.x - p.x) === p.facing && Math.abs(pr.x - p.x) < 300) { if (pr.name === 'trashcan') { pr.name = 'trashopen'; pr.rot = p.facing * 1.45; this.spill(pr); this.addChaos(CHAOS_PTS.trash, pr.x, pr.y - 90); audio.sfx('clang'); } else { pr.broken = true; this.crumbs(pr.x, pr.y - 20, '#d84315', 10); this.addChaos(6, pr.x, pr.y - 80); } }
  }

  interact() {
    const p = this.player;
    // exit door (escape)
    if (this.W.exit && this.W.exit.kind === 'door' && Math.abs(p.x - this.W.exit.x) < 80) {
      if (this.hasKey) { audio.sfx('unlock'); audio.sfx('door'); this.finish(true, 'escaped'); }
      else { audio.sfx('miss'); this.addText(p.x, p.y - 140, t('msg.locked'), '#f88'); }
      return;
    }
    let best = null, bd = 90;
    for (const pr of this.W.props) {
      const d = Math.abs(pr.x - p.x);
      if (d < pr.w / 2 + 40 && d < bd + pr.w / 2 && Math.abs(p.y - pr.y) < pr.h + 40) { if (pr.def.search || pr.def.hide || pr.def.device || pr.trap || pr.name === 'car' || pr.name === 'trashopen') { best = pr; bd = d; } }
    }
    if (!best) return;
    const pr = best;
    if (pr.trap === 'petdoor') { this.getStuck('petdoor', pr); return; }
    if (pr.trap === 'vending' || pr.name === 'vending') { this.getStuck('vending', pr); return; }
    if (pr.def.device || pr.name === 'sprinkler') {
      pr.on = !pr.on; audio.sfx('splash');
      if (pr.on) { this.addChaos(CHAOS_PTS.sprinkler, pr.x, pr.y - 80); pr.wet = 0; }
      return;
    }
    if (pr.name === 'car') {
      audio.sfx('honk'); audio.sfx('alarm');
      if (!pr.honked) { pr.honked = true; this.addChaos(CHAOS_PTS.honk, pr.x, pr.y - 120); }
      for (const e of this.W.enemies) if (Math.abs(e.x - pr.x) < 900 && e.type === 'human') { e.alert = Math.max(e.alert, 0.7); e.dir = Math.sign(pr.x - e.x) || 1; }
      return;
    }
    if (pr.def.hide && (p.state === 'normal') && p.onGround && Math.abs(pr.x - p.x) < pr.w / 2 + 20) {
      p.state = 'hidden'; p.hideIn = pr; p.x = pr.x; p.vx = 0; audio.sfx('pop');
      if (!this.hidTip) { this.hidTip = true; this.addText(p.x, p.y - 150, t('msg.hidden'), '#cfc'); }
      return;
    }
    if (pr.def.search && !pr.searched) {
      pr.searched = true;
      p.actT = 0; p.anim = 'push';
      audio.sfx('clang', { pitch: 1.5 });
      this.crumbs(pr.x, pr.y - pr.h, '#bbb', 8);
      if (pr.contains === 'key') { this.hasKey = true; audio.sfx('unlock'); this.addText(pr.x, pr.y - pr.h - 40, t('msg.key'), '#ffd84a'); this.parts.push({ x: pr.x, y: pr.y - pr.h - 20, vx: 0, vy: -200, life: 1.2, max: 1.2, kind: 'food', food: 'key', s: 1.4 }); }
      else if (pr.contains === 'food' || this.L.type === 'loot' || this.L.type === 'stuck') {
        const kind = this.r.pick(this.L.food || ['pizza', 'donut', 'cookie']);
        this.W.food.push({ kind, x: pr.x + (this.r() - 0.5) * 30, y: pr.y - pr.h - 30, vy: -500, pop: true });
      } else {
        this.addText(pr.x, pr.y - pr.h - 30, this.r.pick([t('msg.junk1'), t('msg.junk2'), t('msg.junk3')]), '#ddd');
        if (this.L.type === 'escape' && this.r() < 0.3) { for (const e of this.W.enemies) if (e.type === 'roomba') { e.speed *= 1.15; } this.addText(pr.x, pr.y - pr.h - 70, t('msg.roombawake'), '#f99'); }
      }
      if (this.L.type === 'chaos') this.addChaos(3, pr.x, pr.y - pr.h);
    }
  }

  getStuck(kind, prop) {
    const p = this.player;
    if (p.state === 'stuck') return;
    p.state = 'stuck'; p.stuck = { kind, prop }; p.stuckP = 0; p.vx = 0; p.vy = 0;
    p.x = prop ? prop.x - (kind === 'petdoor' ? 0 : 40) : p.x;
    if (kind === 'vending') { p.facing = 1; }
    audio.sfx('boing');
    this.addText(p.x, p.y - 150, t('msg.stuck'), '#ffb43b');
    this.g.flash(t('msg.mash'));
  }

  updateStuck(dt, inp) {
    const p = this.player;
    p.anim = p.stuck.kind === 'jar' ? 'dizzy' : 'stuck';
    const keys = ['left', 'right', 'attack', 'jump'];
    for (const k of keys) {
      if (inp.pressed(k)) {
        const alt = (k === 'left' || k === 'right') ? (p.lastMash !== k ? 1.4 : 0.5) : 1;
        p.stuckP += p.mash * alt;
        p.lastMash = k;
        audio.sfx('wiggle');
        if (this.r() < 0.5) this.parts.push({ x: p.x + (this.r() - 0.5) * 40, y: p.y - 60, vx: (this.r() - 0.5) * 200, vy: -200, life: 0.5, max: 0.5, kind: 'sweat', c: '#9cf', s: 4 });
      }
    }
    p.stuckP = Math.max(0, p.stuckP - dt * 0.08);
    if (p.stuckP >= 1) this.unstick();
  }

  unstick() {
    const p = this.player;
    const k = p.stuck?.kind;
    p.state = 'normal'; p.stuckP = 0;
    audio.sfx('pop');
    this.g.shake(6);
    if (k === 'petdoor') { p.x += 70; p.vy = -500; this.points += 150; this.addText(p.x, p.y - 140, t('msg.free'), '#9f9'); if (p.stuck.prop) p.stuck.prop.trap = null; }
    else if (k === 'vending') { p.vx = -300; p.vy = -400; for (let i = 0; i < 3; i++) this.W.food.push({ kind: this.r.pick(['cookie', 'donut', 'fries']), x: p.stuck.prop.x + 30 + i * 20, y: GROUND - 40, vy: -400, pop: true }); if (p.stuck.prop) p.stuck.prop.trap = 'done'; }
    else if (k === 'jar') { p.jar = false; p.vy = -400; this.crumbs(p.x, p.y - 100, '#cfe8ff', 14); audio.sfx('crash'); this.food++; this.points += 200; this.addText(p.x, p.y - 140, t('msg.peanut'), '#ffd84a'); }
    p.stuck = null;
  }

  hurtPlayer(amount, fromX) {
    const p = this.player;
    if (p.inv > 0 || p.state === 'hidden' || this.done || this.phase === 'descend' && amount < 100) return false;
    const dmg = Math.round(amount * this.D.damage);
    p.hp -= dmg; this.hurtTaken += dmg;
    p.inv = 1.1; p.actT = 0;
    if (p.state === 'climb') { p.state = 'normal'; p.vy = -200; }
    if (p.state !== 'stuck') { p.state = 'hurt'; p.vx = Math.sign(p.x - fromX || 1) * 380; p.vy = -380; p.onGround = false; }
    audio.sfx('hurt', { pitch: p.per.voice });
    this.g.shake(7);
    this.addText(p.x, p.y - 130, `-${dmg}`, '#ff6b6b');
    if (p.hp <= 0) { p.hp = 0; p.anim = 'ko'; this.finish(false, 'ko'); }
    return true;
  }

  // --- enemies -------------------------------------------------------------

  canSee(e) {
    const p = this.player;
    if (p.state === 'hidden' || p.stealthT > 0) return 0;
    const dx = p.x - e.x, dy = Math.abs(p.y - e.y);
    const vis = (e.vision || 300) * this.D.vision;
    if (Math.sign(dx) !== e.dir && Math.abs(dx) > 40) return 0;
    if (Math.abs(dx) > vis || dy > 170) return 0;
    if (this.bg.tod === 'night' && Math.abs(dx) > vis * 0.7 && e.kind !== 'guard') return 0;
    return 1 - Math.abs(dx) / vis * 0.6;
  }

  updateEnemies(dt) {
    const p = this.player;
    for (const e of this.W.enemies) {
      e.t += dt; e.cd -= dt; e.actT = (e.actT || 0) + dt;
      if (e.type === 'bird' && e.kind === 'crow') { this.updateCrow(e, dt); continue; }
      if (e.stun > 0) {
        e.stun -= dt; e.vx *= 0.9; e.x += e.vx * dt; e.anim = e.type === 'human' ? 'stunned' : 'hurt';
        if (e.stun <= 0) { e.state = e.alert >= 1 ? 'chase' : 'patrol'; }
        continue;
      }
      // sprinklers soak people nearby
      if (e.type === 'human') for (const pr of this.W.props) if (pr.on && Math.abs(pr.x - e.x) < 90) { if (!e.wet || e.wet < 0) { e.wet = 3; e.stun = 1.8; e.state = 'stunned'; audio.sfx('scream'); if (this.L.type === 'chaos') this.addChaos(CHAOS_PTS.wet, e.x, e.y - 220); } }
      if (e.wet) e.wet -= dt;
      const sp = this.D.enemySpeed;
      if (e.type === 'roomba') {
        e.vx = e.dir * e.speed;
        e.x += e.vx * dt;
        if (Math.abs(e.x - e.home) > e.range) e.dir = Math.sign(e.home - e.x);
        if (Math.abs(p.x - e.x) < 40 && Math.abs(p.y - e.y) < 12 && e.cd <= 0) { e.cd = 1; this.hurtPlayer(e.dmg, e.x); }
        continue;
      }
      if (e.state === 'flee') {
        e.fleeT -= dt; e.anim = 'flee'; e.vx = e.dir * e.chase * 1.1 * sp; e.x += e.vx * dt;
        e.x = clamp(e.x, 40, this.W.width - 40);
        if (e.fleeT <= 0) { e.state = 'patrol'; e.alert = 0.3; }
        continue;
      }
      const seen = this.canSee(e);
      const aggressive = e.type === 'bird' && Math.abs(p.x - e.x) < 300 && p.state !== 'hidden';
      if (seen > 0 || aggressive) {
        const moving = Math.abs(p.vx) > 30;
        const rate = (p.sneak ? 0.55 : 1.5) * (moving ? 1.25 : 0.6) * p.stealth * seen * 1.6 * this.D.vision;
        e.alert = Math.min(1.2, e.alert + rate * dt + (aggressive ? dt * 3 : 0));
        e.lost = 0;
      } else {
        e.alert = Math.max(0, e.alert - dt * (e.state === 'chase' ? 0.12 : 0.3));
        if (e.state === 'chase') e.lost = (e.lost || 0) + dt;
      }
      if (e.alert >= 1 && e.state !== 'chase' && e.state !== 'attack') {
        e.state = 'chase'; e.lost = 0;
        if (e.type === 'human') { audio.sfx('alarm'); this.addText(e.x, e.y - 250, t('msg.hey'), '#ff5d5d'); }
        else if (e.type === 'animal') audio.sfx(e.kind === 'cat' ? 'hiss' : 'bark', { n: 2, pitch: e.kind === 'chihuahua' ? 1.8 : 1 });
        else audio.sfx('goose');
      }
      if (e.state === 'chase' && (e.lost > 3 || p.state === 'hidden' && e.lost > 1)) { e.state = 'patrol'; e.alert = 0.4; }

      if (e.state === 'attack') {
        e.vx = 0;
        e.anim = e.type === 'human' ? 'swing' : e.kind === 'cat' ? 'hiss' : 'attack';
        if (e.actT > (e.type === 'human' ? 0.3 : 0.15) && !e.hitDone) {
          e.hitDone = true;
          if (Math.abs(p.x - e.x) < (e.type === 'human' ? 120 : 80) && Math.abs(p.y - e.y) < 110) this.hurtPlayer(e.dmg, e.x);
        }
        if (e.actT > 0.6) { e.state = 'chase'; e.cd = 1.0 / this.D.ai; }
      } else if (e.state === 'chase') {
        const dx = p.x - e.x;
        e.dir = Math.sign(dx) || e.dir;
        const lim = e.kind === 'cat' ? e.home + Math.sign(dx) * e.range : null;
        let v = e.dir * e.chase * sp;
        if (lim != null && Math.abs(e.x - e.home) > e.range) v = 0;
        e.vx = approach(e.vx || 0, v, 1600 * dt);
        e.x += e.vx * dt;
        e.anim = e.type === 'human' ? 'chase' : e.type === 'bird' ? 'chase' : (v === 0 ? 'hiss' : 'run');
        if (Math.abs(dx) < (e.type === 'human' ? 100 : 60) && Math.abs(p.y - e.y) < 120 && e.cd <= 0 && p.state !== 'hidden') { e.state = 'attack'; e.actT = 0; e.hitDone = false; if (e.type === 'animal' && e.kind !== 'cat') audio.sfx('bark', { n: 1 }); }
      } else {
        // patrol, with a suspicious look-around when partially alerted
        if (e.alert > 0.35) { e.anim = e.type === 'human' ? 'look' : 'idle'; e.vx = 0; if (seen === 0 && e.t % 2 < dt) e.dir = -e.dir; }
        else {
          e.vx = e.dir * e.speed * sp;
          e.x += e.vx * dt;
          if (Math.abs(e.x - e.home) > e.range) { e.dir = Math.sign(e.home - e.x); e.x += e.dir * 2; }
          if (e.t % 7 < 1.5) { e.vx = 0; e.anim = e.type === 'animal' && e.kind === 'dog' && e.t % 14 < 1.5 ? 'bark' : 'idle'; }
          else e.anim = e.type === 'human' ? 'walk' : 'walk';
          if (e.type === 'animal' && e.anim === 'bark' && e.t % 1 < dt) audio.sfx('bark', { n: 1, pitch: 1.1 });
        }
      }
      e.x = clamp(e.x, 40, this.W.width - 40);
    }
  }

  updateCrow(e, dt) {
    const p = this.player;
    e.x += e.dir * e.speed * this.D.enemySpeed * dt;
    e.y = e.baseY + Math.sin(e.t * 2) * 40;
    if (Math.abs(p.y - e.y) < 260 && Math.abs(p.x - e.x) < 300 && e.cd <= 0) { e.y = lerp(e.y, p.y - 60, 0.5); }
    if (e.x < 0) e.dir = 1; if (e.x > this.W.width) e.dir = -1;
    if (e.stun > 0) { e.stun -= dt; e.y += 120 * dt; return; }
    if (Math.abs(p.x - e.x) < 40 && Math.abs(p.y - 60 - e.y) < 50 && e.cd <= 0) { e.cd = 2; this.hurtPlayer(e.dmg, e.x); audio.sfx('goose'); }
  }

  updateRaccoons(dt, frozen) {
    const p = this.player;
    for (const e of this.raccoons) {
      e.at += dt; e.actT += dt; e.cd -= dt; e.jumpCd -= dt;
      if (e.ko) { e.ko += dt; e.anim = 'ko'; e.vx *= 0.9; this.physics(e, dt, false); continue; }
      if (frozen) { e.anim = 'idle'; continue; }
      if (e.stun > 0) { e.stun -= dt; this.physics(e, dt, false); e.anim = e.state === 'hurt' ? 'hurt' : 'dizzy'; if (e.stun <= 0) e.state = 'normal'; continue; }
      if (e.team === 'racer') {
        const fin = this.W.exit.x;
        let v = e.speed * (e.stumble > 0 ? 0.3 : 1);
        if (e.stumble > 0) e.stumble -= dt; else if (this.r() < dt * 0.06) { e.stumble = 0.6; this.addText(e.x, e.y - 120, this.r.pick(['oof!', 'whoa!', '!?']), '#fff'); }
        // catch up / rubber band a little
        if (p.x - e.x > 500) v *= 1.12;
        e.vx = approach(e.vx, v, 1500 * dt);
        const blk = this.blocks.find((b) => b.x - b.w / 2 - e.x > 0 && b.x - b.w / 2 - e.x < 70);
        if (blk && e.onGround && e.jumpCd <= 0) { e.vy = -900; e.jumpCd = 0.4; }
        this.physics(e, dt, false);
        e.facing = 1;
        e.anim = e.onGround ? (e.stumble > 0 ? 'dizzy' : 'run') : 'jump';
        if (e.x >= fin && !this.done) { this.raceFinish(e); }
        continue;
      }
      // brawl AI
      const foes = e.team === 'foe' ? [p, ...this.raccoons.filter((a) => a.team === 'ally' && !a.ko)] : this.raccoons.filter((a) => a.team === 'foe' && !a.ko);
      let tgt = null, bd = 1e9;
      for (const f of foes) { const d = Math.abs(f.x - e.x) + Math.abs(f.y - e.y) * 0.5; if (d < bd) { bd = d; tgt = f; } }
      if (!tgt) { e.vx = approach(e.vx, 0, 1500 * dt); this.physics(e, dt, false); e.anim = 'cheer'; continue; }
      const dx = tgt.x - e.x;
      e.facing = Math.sign(dx) || e.facing;
      const range = 62;
      if (e.state === 'attack') {
        e.vx = approach(e.vx, 0, 2000 * dt);
        if (e.actT > 0.12 && !e.hitDone) {
          e.hitDone = true;
          if (Math.abs(dx) < range + 20 && Math.abs(tgt.y - e.y) < 70) {
            if (tgt === p) this.hurtPlayer(8 + this.L.n * 0.15, e.x); else this.damageRaccoon(tgt, 1, e.facing);
          }
        }
        e.anim = 'attack';
        if (e.actT > 0.35) e.state = 'normal';
      } else {
        const want = Math.abs(dx) > range ? Math.sign(dx) * e.speed : 0;
        e.vx = approach(e.vx, want, 1400 * dt);
        if (Math.abs(dx) <= range + 10 && e.cd <= 0) { e.state = 'attack'; e.actT = 0; e.hitDone = false; e.cd = (0.7 + this.r() * 0.9) / (e.team === 'ally' ? 1 : this.D.ai); audio.sfx('whoosh', { pitch: 1.2 }); }
        if (e.onGround && e.jumpCd <= 0 && (tgt.y < e.y - 60 || this.r() < dt * 0.4)) { e.vy = -820; e.jumpCd = 1.2; }
        e.anim = !e.onGround ? 'jump' : Math.abs(e.vx) > 30 ? 'run' : (e.at % 4 < 1 ? 'taunt' : 'idle');
      }
      this.physics(e, dt, false);
      e.x = clamp(e.x, 30, this.W.width - 30);
    }
    this.raccoons = this.raccoons.filter((e) => !(e.ko && e.ko > 3));
  }

  raceFinish(winner) {
    const p = this.player;
    const place = 1 + this.raccoons.filter((e) => e.team === 'racer' && e.x > p.x).length;
    if (winner === p) { this.points += 600; this.finish(true, 'won'); }
    else { this.place = place; this.finish(false, 'lostrace'); }
  }

  updateProjectiles(dt) {
    const p = this.player;
    for (const q of this.projectiles) {
      q.life -= dt;
      q.vy += (q.grav ?? G * 0.6) * dt;
      q.x += q.vx * dt; q.y += q.vy * dt;
      q.rot = (q.rot || 0) + dt * 10;
      if (q.y > GROUND - 10 && q.vy > 0) {
        if (q.kind === 'stink' || q.kind === 'yarn') { this.areaStun(q.x, q.kind); q.life = 0; }
        else if (q.kind === 'shock') { /* travels along ground */ q.y = GROUND - 10; q.vy = 0; }
        else { q.life = 0; this.crumbs(q.x, GROUND - 10, q.color || '#999', 8); if (q.kind === 'trash') audio.sfx('clang'); }
      }
      if (q.friendly) {
        for (const e of [...this.W.enemies, ...this.raccoons.filter((r) => r.team === 'foe')]) if (Math.abs(e.x - q.x) < 50 && Math.abs(e.y - 60 - q.y) < 70) { this.areaStun(q.x, q.kind); q.life = 0; break; }
        if (this.boss && Math.abs(this.boss.x - q.x) < this.boss.w / 2 && q.y > this.boss.y - this.boss.h) { this.boss.hurt(this.player.dmg * 1.5); this.areaStun(q.x, q.kind); q.life = 0; }
      } else if (Math.abs(p.x - q.x) < (q.r || 30) + 14 && Math.abs(p.y - 50 - q.y) < (q.r || 30) + 40) {
        if (q.kind === 'net') { if (p.inv <= 0 && p.state !== 'hidden') { this.getStuck('net', null); p.stuck.kind = 'net'; q.life = 0; } }
        else if (this.hurtPlayer(q.dmg || 12, q.x)) q.life = q.kind === 'shock' ? q.life : 0;
      }
    }
    this.projectiles = this.projectiles.filter((q) => q.life > 0 && q.x > -100 && q.x < this.W.width + 100);
  }

  areaStun(x, kind) {
    audio.sfx(kind === 'stink' ? 'hiss' : 'pop');
    for (let i = 0; i < 18; i++) this.parts.push({ x, y: GROUND - 40, vx: (this.r() - 0.5) * 300, vy: -this.r() * 200, life: 1.2, max: 1.2, kind: 'smoke', c: kind === 'stink' ? '#9bc53d' : '#e91e63', s: 14 });
    for (const e of this.W.enemies) if (Math.abs(e.x - x) < 170) { e.stun = 3; e.state = 'stunned'; if (this.L.type === 'chaos' && e.type === 'human') this.addChaos(5, e.x, e.y - 220); }
    for (const e of this.raccoons) if (e.team === 'foe' && Math.abs(e.x - x) < 170) { e.stun = 2.5; this.damageRaccoon(e, this.player.dmg, Math.sign(e.x - x) || 1); }
  }

  updatePickups(dt) {
    const p = this.player;
    for (const f of this.W.food) {
      if (f.taken) continue;
      if (f.vy != null) { f.vy += G * 0.7 * dt; f.y += f.vy * dt; const floor = this.floorAt(f.x, f.y); if (f.y > floor - 26) { f.y = floor - 26; f.vy = null; } }
      if (Math.abs(p.x - f.x) < 42 && Math.abs(p.y - 50 - f.y) < 70 && p.state !== 'hidden' && p.state !== 'stuck') {
        f.taken = true;
        this.food++;
        const pts = FOOD_POINTS[f.kind] || 100;
        this.points += pts;
        audio.sfx('chomp'); audio.sfx('pickup', { pitch: 1 + (this.food % 5) * 0.06 });
        this.addText(f.x, f.y - 30, `+${pts}`, '#ffd84a');
        this.crumbs(f.x, f.y, '#e8c06a', 6);
        p.st = Math.min(p.maxSt, p.st + 10);
      }
    }
    for (const k of this.W.pickups) {
      if (k.taken) { if (k.respawn) { k.rt = (k.rt || 0) + dt; if (k.rt > k.respawn) { k.taken = false; k.rt = 0; } } continue; }
      if (Math.abs(p.x - k.x) < 40 && Math.abs(p.y - 40 - k.y) < 70 && p.state === 'normal') {
        k.taken = true;
        if (k.kind === 'heart') { p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * 0.35)); audio.sfx('levelup'); this.addText(k.x, k.y - 40, t('msg.heal'), '#ff8fb8'); }
        else if (k.kind === 'skateboard') { p.boost = 10; audio.sfx('coin'); this.addText(k.x, k.y - 40, t('msg.skate'), '#ffb43b'); }
        else if (k.kind === 'blower') { p.blower = 12; audio.sfx('coin'); this.addText(k.x, k.y - 40, t('msg.blower'), '#ffb43b'); }
        else if (k.kind === 'jar') { p.jar = true; this.getStuck('jar', null); p.stuck.kind = 'jar'; }
      }
    }
  }

  floorAt(x, y) {
    let f = GROUND;
    for (const q of this.plats) if (x > q.x && x < q.x + q.w && q.y >= y - 5 && q.y < f) f = q.y;
    return f;
  }

  // --- missions ------------------------------------------------------------

  addChaos(n, x, y) {
    if (this.L.type !== 'chaos') { this.points += n * 5; return; }
    this.chaos = Math.min(100, this.chaos + n);
    this.points += n * 20;
    this.addText(x, y, `+${n}% ${t('hud.chaos')}`, '#ff6f91');
  }

  updateMission(dt, inp) {
    const L = this.L, p = this.player, W = this.W;
    switch (L.type) {
      case 'loot': case 'stuck':
        if (this.food >= L.goal && !this.goalMsg) { this.goalMsg = true; this.g.flash(t('msg.goexit')); audio.sfx('levelup'); }
        if (this.food >= L.goal && p.x > W.exit.x - 40) this.finish(true, 'loot');
        break;
      case 'chaos':
        if (this.chaos >= L.goal) this.finish(true, 'chaos');
        break;
      case 'brawl': {
        this.spawnFoes();
        const left = this.raccoons.filter((e) => e.team === 'foe' && !e.ko).length + this.queue;
        if (left === 0) this.finish(true, 'brawl');
        break;
      }
      case 'race':
        if (p.x >= W.exit.x) this.raceFinish(p);
        break;
      case 'climb': this.updateClimb(dt, inp); break;
      case 'boss':
        if (this.boss.dead && this.boss.deadT > 2.5) { this.points += 1500 + L.n * 60; this.finish(true, 'boss'); }
        break;
      default: break;
    }
    // tutorial hints
    for (const h of this.hints) if (!h.shown && p.x > h.x) { h.shown = true; this.g.hint(t(h.k)); }
  }

  updateClimb(dt, inp) {
    const p = this.player, W = this.W;
    if (this.phase === 'play') {
      const pz = W.prize;
      if (!pz.taken && Math.abs(p.x - pz.x) < 60 && Math.abs(p.y - 40 - pz.y) < 80) {
        pz.taken = true; this.points += 800; audio.sfx('levelup');
        this.phase = 'descend';
        this.descent = 0; this.fear = 25;
        this.steps = Math.ceil((GROUND - p.y) / 120);
        this.stepY = p.y;
        this.marker = 0; this.markerDir = 1;
        p.state = 'normal'; p.x = W.width / 2 - 24; p.facing = 1; p.vx = 0; p.vy = 0;
        this.g.flash(t('msg.scared'));
        audio.sfx('scream');
      }
      return;
    }
    // descend: a timing mini-game against fear
    const zone = 0.22 - Math.min(0.1, this.L.n / 400) * this.D.ai;
    const spd = 1.1 + this.L.n / 40 * this.D.ai;
    this.marker += this.markerDir * dt * spd;
    if (this.marker > 1) { this.marker = 1; this.markerDir = -1; }
    if (this.marker < 0) { this.marker = 0; this.markerDir = 1; }
    this.fear = Math.max(0, this.fear - dt * 3);
    p.anim = this.fear > 60 ? 'scared' : 'climb';
    p.moving = false;
    this.zone = zone;
    if (inp.pressed('down') || inp.pressed('jump')) {
      const ok = Math.abs(this.marker - 0.5) < zone / 2;
      if (ok) {
        this.descent++; this.stepY = Math.min(GROUND, this.stepY + (GROUND - this.stepY) / Math.max(1, this.steps - this.descent + 1));
        audio.sfx('note', { f: 440 + this.descent * 30 }); this.fear = Math.max(0, this.fear - 8);
        this.addText(p.x + 60, p.y - 100, t('msg.calm'), '#9f9');
      } else {
        this.fear += 22; audio.sfx('miss'); this.g.shake(5);
        this.addText(p.x + 60, p.y - 100, t('msg.eek'), '#f99');
      }
      if (this.fear >= 100) { this.fear = 45; this.hurtPlayer(140, p.x - 1); this.stepY = Math.min(GROUND, this.stepY + 80); }
    }
    p.y = lerp(p.y, this.stepY, Math.min(1, dt * 6));
    if (this.descent >= this.steps || this.stepY >= GROUND - 2) { p.y = GROUND; this.phase = 'play'; this.points += 400; this.finish(true, 'climb'); }
  }

  // --- effects -------------------------------------------------------------

  addText(x, y, s, c) { this.texts.push({ x, y, s, c, life: 1.3 }); }
  dust(x, y, n) { for (let i = 0; i < n; i++) this.parts.push({ x: x + (this.r() - 0.5) * 30, y, vx: (this.r() - 0.5) * 160, vy: -this.r() * 120, life: 0.6, max: 0.6, kind: 'smoke', c: '#d8cbb0', s: 8 }); }
  crumbs(x, y, c, n) { for (let i = 0; i < n; i++) this.parts.push({ x, y, vx: (this.r() - 0.5) * 420, vy: -200 - this.r() * 400, life: 1, max: 1, kind: 'bit', c, s: 4 + this.r() * 4, g: 1 }); }
  sparks(x, y) { for (let i = 0; i < 10; i++) { const a = this.r() * TAU; this.parts.push({ x, y, vx: Math.cos(a) * 400, vy: Math.sin(a) * 400, life: 0.3, max: 0.3, kind: 'spark', c: '#fff6a0', s: 3 }); } }
  stars(x, y) { for (let i = 0; i < 5; i++) this.parts.push({ x, y, vx: (this.r() - 0.5) * 300, vy: -200 - this.r() * 200, life: 0.8, max: 0.8, kind: 'star', c: '#ffe14d', s: 6, g: 1 }); }
  spill(pr) {
    for (let i = 0; i < 8; i++) this.parts.push({ x: pr.x, y: pr.y - 40, vx: (pr.rot > 0 ? 1 : -1) * (100 + this.r() * 300), vy: -200 - this.r() * 300, life: 1.4, max: 1.4, kind: 'bit', c: ['#eee', '#8d6e63', '#9ccc65', '#ffeb3b'][i % 4], s: 5, g: 1 });
    if (this.r() < 0.6) this.W.food.push({ kind: this.r.pick(this.L.food || ['pizza', 'apple', 'fish', 'cookie']), x: pr.x + (pr.rot > 0 ? 60 : -60), y: pr.y - 60, vy: -300, pop: true });
  }

  updateParts(dt) {
    for (const q of this.parts) {
      q.life -= dt;
      q.x += q.vx * dt; q.y += q.vy * dt;
      if (q.g) q.vy += 1400 * dt;
      if (q.kind === 'smoke') { q.vy -= 20 * dt; q.s += dt * 20; }
      if (q.g && q.y > GROUND) { q.y = GROUND; q.vy *= -0.3; q.vx *= 0.6; }
    }
    this.parts = this.parts.filter((q) => q.life > 0);
    if (this.parts.length > 400) this.parts.splice(0, this.parts.length - 400);
    for (const x of this.texts) { x.life -= dt; x.y -= 50 * dt; }
    this.texts = this.texts.filter((x) => x.life > 0);
  }

  camera(dt) {
    const v = this.g.view, p = this.player;
    const look = p.facing * 140 + p.vx * 0.25;
    let tx = p.x + look - v.w / 2;
    if (this.boss && !this.boss.dead) tx = lerp(tx, (p.x + this.boss.x) / 2 - v.w / 2, 0.35);
    tx = clamp(tx, 0, Math.max(0, this.W.width - v.w));
    this.camX = lerp(this.camX, tx, Math.min(1, dt * 5));
    const base = GROUND - v.h + Math.min(150, v.h * 0.2);
    this.baseCamY = base;
    let ty = Math.min(base, p.y - v.h * 0.62);
    if (!this.W.vertical) ty = Math.min(base, Math.max(p.y - v.h * 0.55, base - 400));
    this.camY = lerp(this.camY, ty, Math.min(1, dt * 4));
  }

  // ------------------------------------------------------------------------
  // render

  render(ctx) {
    const v = this.g.view;
    const camX = this.camX + (this.g.shakeX || 0), camY = this.camY + (this.g.shakeY || 0);
    drawBackground(ctx, this.bg, camX, camY, v.w, v.h, this.baseCamY ?? camY);
    ctx.save();
    ctx.translate(-camX, -camY);
    const L0 = camX - 400, R0 = camX + v.w + 400;
    const t0 = this.t;
    if (this.W.vertical) this.drawTower(ctx);
    // back props
    for (const pr of this.W.props) {
      if (pr.x < L0 || pr.x > R0 || pr.def.solid === 'top' || pr.def.hide) continue;
      if (pr.broken) { this.drawBroken(ctx, pr); continue; }
      drawProp(ctx, pr.name, pr.x, pr.y, { v: pr.v, t: t0, on: pr.on });
      if (pr.exitDoor) this.drawExitSign(ctx, pr.x, pr.y - 170, this.hasKey ? t('hud.exit') : '🔒');
    }
    // vision cones
    for (const e of this.W.enemies) {
      if (e.x < L0 || e.x > R0 || !e.vision || e.stun > 0 || e.state === 'flee') continue;
      const vis = e.vision * this.D.vision * (this.bg.tod === 'night' && e.kind !== 'guard' ? 0.7 : 1);
      const eyeY = e.y - (e.type === 'human' ? 190 : 45);
      const g = ctx.createLinearGradient(e.x, 0, e.x + e.dir * vis, 0);
      const col = e.state === 'chase' ? '255,60,60' : e.alert > 0.35 ? '255,200,60' : '255,255,200';
      g.addColorStop(0, `rgba(${col},${e.kind === 'guard' ? 0.35 : 0.22})`); g.addColorStop(1, `rgba(${col},0)`);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(e.x + e.dir * 20, eyeY); ctx.lineTo(e.x + e.dir * vis, eyeY - 90); ctx.lineTo(e.x + e.dir * vis, GROUND + 4); ctx.lineTo(e.x + e.dir * 20, GROUND); ctx.closePath(); ctx.fill();
    }
    // solid props
    for (const pr of this.W.props) {
      if (pr.x < L0 || pr.x > R0 || pr.def.solid !== 'top' || pr === this.player.hideIn) continue;
      drawProp(ctx, pr.name, pr.x, pr.y, { v: pr.v, rot: pr.rot && pr.name === 'trashopen' ? 0 : 0, t: t0 });
      if (pr.def.search && !pr.searched && Math.abs(pr.x - this.player.x) < 120) this.drawPrompt(ctx, pr.x, pr.y - pr.h - 24, 'E');
    }
    // devices / cars prompts
    for (const pr of this.W.props) if ((pr.def.device || pr.name === 'car' || pr.trap === 'petdoor' || pr.trap === 'vending' || pr.def.hide) && Math.abs(pr.x - this.player.x) < 110 && this.player.state === 'normal') this.drawPrompt(ctx, pr.x, pr.y - pr.h - 24, 'E');
    // exit
    if (this.W.exit && this.W.exit.kind !== 'door') this.drawExit(ctx);
    // food + pickups
    for (const f of this.W.food) if (!f.taken && f.x > L0 && f.x < R0) drawFood(ctx, f.kind, f.x, f.y + Math.sin(t0 * 3 + f.x) * 4, 1.5, t0);
    for (const k of this.W.pickups) if (!k.taken && k.x > L0 && k.x < R0) {
      if (k.kind === 'jar') drawProp(ctx, 'jar', k.x, GROUND, {});
      else drawFood(ctx, k.kind === 'blower' ? 'blower' : k.kind, k.x, k.y + Math.sin(t0 * 3) * 4, k.kind === 'heart' ? 1.3 : 1.6, t0);
    }
    if (this.W.prize && !this.W.prize.taken) drawFood(ctx, 'trophy', this.W.prize.x, this.W.prize.y + Math.sin(t0 * 3) * 5, 2.4, t0);
    // enemies
    for (const e of this.W.enemies) if (e.x > L0 && e.x < R0) this.drawEnemy(ctx, e);
    // raccoons
    for (const e of this.raccoons) if (e.x > L0 && e.x < R0) {
      drawRaccoon(ctx, { x: e.x, y: e.y, s: 0.95, facing: e.facing, anim: e.anim, t: e.at, actT: e.actT, look: e.look, alpha: e.ko > 2 ? 3 - e.ko : 1, flash: e.state === 'hurt' && e.actT < 0.1 ? 0.7 : 0 });
      if (e.team === 'ally') this.drawTag(ctx, e.x, e.y - 128, '#7ee081');
      if (e.team === 'foe' && !e.ko) this.drawHpPip(ctx, e);
    }
    if (this.boss) drawBoss(ctx, this, this.boss);
    this.drawPlayer(ctx);
    // foreground hiding props over a hidden player
    const hp = this.player.hideIn;
    if (hp) {
      drawProp(ctx, hp.name, hp.x, hp.y, { v: hp.v });
      this.drawPeek(ctx, hp);
    }
    for (const pr of this.W.props) if (pr.def.hide && pr !== hp && pr.x > L0 && pr.x < R0) drawProp(ctx, pr.name, pr.x, pr.y, { v: pr.v });
    // stuck overlays (door frame in front)
    const p = this.player;
    if (p.state === 'stuck' && p.stuck.kind === 'petdoor') { ctx.save(); ctx.beginPath(); ctx.rect(p.x - 4, p.y - 200, 200, 210); ctx.clip(); drawProp(ctx, 'petdoor', p.stuck.prop.x, p.stuck.prop.y, {}); ctx.restore(); }
    if (p.state === 'stuck' && p.stuck.kind === 'net') this.drawNet(ctx, p.x, p.y);
    // projectiles
    for (const q of this.projectiles) this.drawProjectile(ctx, q);
    // particles
    for (const q of this.parts) this.drawPart(ctx, q);
    for (const x of this.texts) {
      ctx.globalAlpha = Math.min(1, x.life * 2);
      ctx.font = 'bold 26px ui-rounded, "Trebuchet MS", sans-serif'; ctx.textAlign = 'center';
      ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.strokeText(x.s, x.x, x.y); ctx.fillStyle = x.c; ctx.fillText(x.s, x.x, x.y);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    this.drawOverlay(ctx, v);
  }

  drawPlayer(ctx) {
    const p = this.player;
    if (p.state === 'hidden') return;
    const blink = p.inv > 0 && p.state !== 'stuck' && Math.floor(p.inv * 14) % 2 === 0 && !p.special;
    const alpha = p.stealthT > 0 ? 0.35 : blink ? 0.45 : 1;
    if (p.boost > 0 && p.onGround) drawFood(ctx, 'skateboard', p.x, p.y - 4, 1.7, 0, false);
    const yOff = p.boost > 0 && p.onGround ? -12 : 0;
    const look = p.anim === 'sneak' ? { x: 1, y: 0.2 } : { x: 0.4, y: 0 };
    drawRaccoon(ctx, { x: p.x, y: p.y + yOff, s: 1, facing: p.facing, anim: p.anim, t: p.at, actT: p.actT, look: p.look, alpha, moving: p.moving, lookAt: look, jar: p.jar, speed: Math.max(0.6, Math.abs(p.vx) / p.speed), hold: p.blower > 0 ? (c, hx, hy) => drawFood(c, 'blower', hx + 8, hy, 1.2, 0, false) : null });
    if (p.state === 'stuck') {
      const w = 110;
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(p.x - w / 2, p.y - 170, w, 14);
      ctx.fillStyle = '#ffb43b'; ctx.fillRect(p.x - w / 2 + 2, p.y - 168, (w - 4) * p.stuckP, 10);
      ctx.font = 'bold 20px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
      ctx.fillText(Math.floor(this.t * 6) % 2 ? '◀ ▶' : '◁ ▷', p.x, p.y - 180);
    }
  }

  drawEnemy(ctx, e) {
    const look = { x: e.dir, y: 0 };
    if (e.type === 'human') drawHuman(ctx, { x: e.x, y: e.y, s: 1, kind: e.kind, anim: e.anim || 'walk', t: e.t, actT: e.actT, facing: e.dir, alert: e.state === 'chase' ? 1 : e.alert > 0.35 ? 0.5 : 0, lookX: look.x });
    else if (e.type === 'animal') drawAnimal(ctx, { x: e.x, y: e.y, s: 1, kind: e.kind, anim: e.anim || 'walk', t: e.t, actT: e.actT, facing: e.dir, stars: e.stun > 0 });
    else if (e.type === 'bird') drawBird(ctx, { x: e.x, y: e.y, s: 1, kind: e.kind, anim: e.kind === 'crow' ? 'fly' : e.anim || 'walk', t: e.t, facing: e.dir });
    else if (e.type === 'roomba') drawProp(ctx, 'roomba', e.x, e.y, { t: e.t });
    if (e.type !== 'human' && e.type !== 'roomba' && e.alert > 0.35 && e.stun <= 0) {
      ctx.font = 'bold 34px sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = '#000';
      const s = e.state === 'chase' ? '!' : '?'; ctx.fillStyle = e.state === 'chase' ? '#ff3b3b' : '#ffd23b';
      ctx.strokeText(s, e.x, e.y - 110); ctx.fillText(s, e.x, e.y - 110);
    }
    if (e.wet > 0) for (let i = 0; i < 3; i++) { ctx.fillStyle = 'rgba(120,200,255,0.8)'; ctx.beginPath(); ctx.arc(e.x + Math.sin(e.t * 9 + i) * 20, e.y - 200 + ((e.t * 120 + i * 40) % 160), 3, 0, TAU); ctx.fill(); }
  }

  drawPeek(ctx, pr) {
    const top = pr.y - pr.h * (pr.name === 'bush' ? 0.75 : 1) - 4;
    const blink = Math.sin(this.t * 3) > 0.95;
    for (const dx of [-8, 8]) {
      ctx.fillStyle = '#1c1a20'; ctx.beginPath(); ctx.ellipse(pr.x + dx, top + 2, 9, 7, 0, 0, TAU); ctx.fill();
      if (!blink) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(pr.x + dx + Math.sin(this.t) * 2, top + 1, 3.4, 0, TAU); ctx.fill(); ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(pr.x + dx + Math.sin(this.t) * 2 + 0.8, top + 1.5, 1.8, 0, TAU); ctx.fill(); }
    }
    if (pr.name !== 'bush') { ctx.fillStyle = '#8a8d93'; ctx.beginPath(); ctx.ellipse(pr.x - 30, top - 2, 6, 10, -0.5, 0, TAU); ctx.fill(); }
  }

  drawPrompt(ctx, x, y, key) {
    ctx.save();
    const b = Math.sin(this.t * 5) * 3;
    ctx.fillStyle = 'rgba(20,10,40,0.75)'; ctx.strokeStyle = '#ffb43b'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y + b, 14, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(this.g.keyName('interact', key), x, y + b + 1);
    ctx.restore();
  }

  drawTag(ctx, x, y, c) { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(x - 7, y - 10); ctx.lineTo(x + 7, y - 10); ctx.lineTo(x, y); ctx.closePath(); ctx.fill(); }
  drawHpPip(ctx, e) { const w = 40; ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(e.x - w / 2, e.y - 132, w, 6); ctx.fillStyle = '#ff5d5d'; ctx.fillRect(e.x - w / 2, e.y - 132, w * Math.max(0, e.hp) / e.maxHp, 6); }

  drawExitSign(ctx, x, y, label) {
    ctx.save();
    ctx.fillStyle = '#2e7d32'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x - 50, y - 22, 100, 36, 8) : ctx.rect(x - 50, y - 22, 100, 36); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 20px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, x, y - 3);
    ctx.restore();
  }

  drawExit(ctx) {
    const ex = this.W.exit;
    const x = ex.x, t0 = this.t;
    if (ex.kind === 'finish') {
      ctx.save();
      for (let i = 0; i < 12; i++) for (let k = 0; k < 2; k++) { ctx.fillStyle = (i + k) % 2 ? '#111' : '#fff'; ctx.fillRect(x - 10 + k * 10, GROUND - 260 + i * 20, 10, 20); }
      ctx.fillStyle = '#c0392b'; ctx.fillRect(x - 160, GROUND - 300, 330, 44);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 30px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(t('hud.finish'), x, GROUND - 268);
      ctx.fillStyle = '#555'; ctx.fillRect(x - 160, GROUND - 300, 10, 300); ctx.fillRect(x + 160, GROUND - 300, 10, 300);
      ctx.restore();
      return;
    }
    const ready = this.food >= (this.L.goal || 0);
    // the den: a hollow log / drain pipe with a glowing arrow
    ctx.save();
    if (ex.kind === 'window') drawProp(ctx, 'door', x, GROUND, { v: 1 });
    else {
      ctx.fillStyle = '#5d4037'; ctx.strokeStyle = '#231d26'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(x, GROUND - 60, 70, 60, 0, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#1a120c'; ctx.beginPath(); ctx.ellipse(x, GROUND - 56, 50, 44, 0, 0, TAU); ctx.fill();
      for (let i = 0; i < 2; i++) { ctx.fillStyle = '#ffeb3b'; ctx.beginPath(); ctx.ellipse(x - 12 + i * 24, GROUND - 70, 5, 4 + (Math.sin(t0 * 2) > 0.9 ? -3 : 0), 0, 0, TAU); ctx.fill(); }
    }
    const b = Math.sin(t0 * 4) * 8;
    ctx.fillStyle = ready ? '#7ee081' : 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.moveTo(x - 20, GROUND - 190 + b); ctx.lineTo(x + 20, GROUND - 190 + b); ctx.lineTo(x + 20, GROUND - 160 + b); ctx.lineTo(x + 36, GROUND - 160 + b); ctx.lineTo(x, GROUND - 130 + b); ctx.lineTo(x - 36, GROUND - 160 + b); ctx.lineTo(x - 20, GROUND - 160 + b); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  drawTower(ctx) {
    const W = this.W, cx = W.width / 2, H = W.height;
    ctx.save();
    if (W.tower === 'drainpipe') {
      // a tall house wall with windows
      ctx.fillStyle = '#d9b48f'; ctx.fillRect(cx - 420, GROUND - H - 140, 840, H + 140);
      ctx.strokeStyle = 'rgba(0,0,0,0.12)'; ctx.lineWidth = 1;
      for (let y = GROUND - H - 140; y < GROUND; y += 16) { ctx.beginPath(); ctx.moveTo(cx - 420, y); ctx.lineTo(cx + 420, y); ctx.stroke(); }
      for (let y = GROUND - 260; y > GROUND - H; y -= 240) for (const dx of [-280, 200]) { ctx.fillStyle = '#9fd3ff'; ctx.fillRect(cx + dx, y, 80, 100); ctx.strokeStyle = '#fff'; ctx.lineWidth = 6; ctx.strokeRect(cx + dx, y, 80, 100); }
      ctx.fillStyle = '#8d3b2f'; ctx.beginPath(); ctx.moveTo(cx - 470, GROUND - H - 130); ctx.lineTo(cx, GROUND - H - 330); ctx.lineTo(cx + 470, GROUND - H - 130); ctx.closePath(); ctx.fill();
      drawProp(ctx, 'drainpipe', cx, GROUND, { h: H + 60, live: true });
    } else if (W.tower === 'scaffold') {
      ctx.fillStyle = '#78909c'; ctx.fillRect(cx - 500, GROUND - H - 200, 1000, H + 200);
      for (let y = GROUND - 120; y > GROUND - H - 150; y -= 90) for (let x = cx - 470; x < cx + 460; x += 70) { ctx.fillStyle = this.bg.tod === 'night' ? (((x + y) / 7) % 3 < 1 ? '#ffe08a' : '#37474f') : '#90caf9'; ctx.fillRect(x, y, 44, 56); }
      drawProp(ctx, 'scaffold', cx, GROUND, { h: H + 60, w: 220, live: true });
      drawProp(ctx, 'ladder', cx, GROUND, { h: H + 40, w: 46, live: true });
    } else {
      drawProp(ctx, 'ladder', cx, GROUND, { h: H + 40, w: 46, live: true });
    }
    // ledges
    for (const q of W.ledges) {
      if (W.tower === 'cars') { ctx.save(); ctx.translate(q.x + q.w / 2, q.y + 86); drawCarRaw(ctx, q.w + 20, 92, Math.floor(q.y) % 8); ctx.restore(); }
      else {
        ctx.fillStyle = W.tower === 'scaffold' ? '#a1887f' : '#8d6e63'; ctx.strokeStyle = '#231d26'; ctx.lineWidth = 2;
        ctx.fillRect(q.x, q.y, q.w, 12); ctx.strokeRect(q.x, q.y, q.w, 12);
        if (W.tower === 'drainpipe') { ctx.fillStyle = '#e91e63'; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(q.x + 20 + i * 45, q.y - 6, 7, 0, TAU); ctx.fill(); } }
      }
    }
    ctx.restore();
  }

  drawBroken(ctx, pr) {
    ctx.fillStyle = pr.name === 'gnome' ? '#e53935' : '#d84315';
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(pr.x - 16 + i * 10, GROUND); ctx.lineTo(pr.x - 10 + i * 10, GROUND - 8 - (i % 2) * 5); ctx.lineTo(pr.x - 4 + i * 10, GROUND); ctx.fill(); }
  }

  drawNet(ctx, x, y) {
    ctx.strokeStyle = 'rgba(240,240,240,0.9)'; ctx.lineWidth = 1.5;
    for (let i = -50; i <= 50; i += 10) { ctx.beginPath(); ctx.moveTo(x + i, y - 130); ctx.lineTo(x + i * 0.8, y); ctx.stroke(); }
    for (let k = 0; k < 13; k++) { ctx.beginPath(); ctx.moveTo(x - 50, y - 130 + k * 10); ctx.lineTo(x + 50, y - 130 + k * 10); ctx.stroke(); }
  }

  drawProjectile(ctx, q) {
    ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.rot || 0);
    ctx.strokeStyle = '#231d26'; ctx.lineWidth = 2;
    switch (q.kind) {
      case 'stink': ctx.fillStyle = '#7cb342'; ctx.beginPath(); ctx.arc(0, 0, 10, 0, TAU); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#33691e'; ctx.fillRect(-3, -14, 6, 6); break;
      case 'yarn': ctx.fillStyle = '#e91e63'; ctx.beginPath(); ctx.arc(0, 0, 11, 0, TAU); ctx.fill(); ctx.stroke(); ctx.strokeStyle = '#f8bbd0'; ctx.beginPath(); ctx.arc(0, 0, 7, 0.5, 2.6); ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, 4, 3, 5); ctx.stroke(); break;
      case 'net': ctx.restore(); this.drawNet(ctx, q.x, q.y + 40); return;
      case 'trash': drawProp(ctx, 'trashcan', 0, 37, { v: 0 }); break;
      case 'bag': drawProp(ctx, 'bags', 0, 30, { v: 1, s: 0.7 }); break;
      case 'shock': ctx.rotate(-(q.rot || 0)); ctx.fillStyle = 'rgba(255,220,120,0.8)'; ctx.beginPath(); ctx.ellipse(0, 0, 40, 16 + Math.sin(q.life * 30) * 4, 0, 0, TAU); ctx.fill(); break;
      case 'bark': ctx.rotate(-(q.rot || 0)); ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 4; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(-Math.sign(q.vx) * 20, 0, 14 + i * 10, -0.7, 0.7); ctx.stroke(); } break;
      case 'bone': ctx.fillStyle = '#fafafa'; ctx.fillRect(-14, -4, 28, 8); for (const sx of [-14, 14]) for (const sy of [-5, 5]) { ctx.beginPath(); ctx.arc(sx, sy, 5, 0, TAU); ctx.fill(); } break;
      default: ctx.fillStyle = '#999'; ctx.beginPath(); ctx.arc(0, 0, 10, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  drawPart(ctx, q) {
    const a = Math.max(0, q.life / q.max);
    ctx.globalAlpha = a;
    ctx.fillStyle = q.c;
    switch (q.kind) {
      case 'smoke': ctx.globalAlpha = a * 0.5; ctx.beginPath(); ctx.arc(q.x, q.y, q.s, 0, TAU); ctx.fill(); break;
      case 'spark': ctx.fillRect(q.x - 2, q.y - 2, q.s, q.s); break;
      case 'star': star(ctx, q.x, q.y, q.s, q.c); break;
      case 'food': drawFood(ctx, q.food, q.x, q.y, q.s, 0, false); break;
      case 'leaf': ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.life * 12); ctx.beginPath(); ctx.ellipse(0, 0, q.s, q.s / 2, 0, 0, TAU); ctx.fill(); ctx.restore(); break;
      default: ctx.fillRect(q.x - q.s / 2, q.y - q.s / 2, q.s, q.s);
    }
    ctx.globalAlpha = 1;
  }

  drawOverlay(ctx, v) {
    const p = this.player;
    if (this.bg.tod === 'night' && !this.W.interior) {
      const sx = p.x - this.camX, sy = p.y - 60 - this.camY;
      const g = ctx.createRadialGradient(sx, sy, 80, sx, sy, Math.max(v.w, v.h) * 0.75);
      g.addColorStop(0, 'rgba(5,10,40,0)'); g.addColorStop(1, 'rgba(5,10,40,0.55)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, v.w, v.h);
    }
    if (p.jar) {
      const sx = p.x - this.camX, sy = p.y - 80 - this.camY;
      const g = ctx.createRadialGradient(sx, sy, 60, sx, sy, 380);
      g.addColorStop(0, 'rgba(180,220,255,0.1)'); g.addColorStop(1, 'rgba(180,220,255,0.75)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, v.w, v.h);
    }
    if (this.phase === 'descend') {
      // the fear timing bar
      const w = Math.min(560, v.w * 0.8), x = (v.w - w) / 2, y = v.h - 120;
      ctx.fillStyle = 'rgba(10,6,25,0.75)'; ctx.fillRect(x - 10, y - 40, w + 20, 90);
      ctx.fillStyle = '#ff5d5d'; ctx.fillRect(x, y, w, 26);
      const z = this.zone || 0.2;
      ctx.fillStyle = '#7ee081'; ctx.fillRect(x + w * (0.5 - z / 2), y, w * z, 26);
      ctx.fillStyle = '#fff'; ctx.fillRect(x + w * this.marker - 4, y - 8, 8, 42);
      ctx.font = 'bold 22px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
      ctx.fillText(`${t('hud.fear')}: ${Math.round(this.fear)}%   ${t('hud.steps')}: ${this.descent}/${this.steps}   [${this.g.keyName('down')}]`, v.w / 2, y - 14);
    }
    if (this.countdown > 0) {
      ctx.font = 'bold 140px ui-rounded, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const n = Math.ceil(this.countdown);
      ctx.lineWidth = 10; ctx.strokeStyle = '#000'; ctx.fillStyle = '#ffb43b';
      ctx.strokeText(n, v.w / 2, v.h / 2); ctx.fillText(n, v.w / 2, v.h / 2);
      ctx.textBaseline = 'alphabetic';
    }
  }

  // ------------------------------------------------------------------------
  // HUD data for the DOM layer

  hud() {
    const L = this.L, p = this.player;
    const h = { hp: p.hp / p.maxHp, st: p.st / p.maxSt, time: this.time, timeMax: this.timeMax };
    switch (L.type) {
      case 'loot': case 'stuck': h.obj = `${t('hud.food')} ${Math.min(this.food, L.goal)}/${L.goal}`; h.objP = Math.min(1, this.food / L.goal); break;
      case 'chaos': h.obj = `${t('hud.chaos')} ${Math.round(this.chaos)}%`; h.objP = this.chaos / 100; break;
      case 'brawl': { const left = this.raccoons.filter((e) => e.team === 'foe' && !e.ko).length + (this.queue || 0); h.obj = `${t('hud.foes')} ${left}`; h.objP = 1 - left / L.foes; break; }
      case 'race': { const place = 1 + this.raccoons.filter((e) => e.team === 'racer' && e.x > p.x).length; h.obj = `${t('hud.place')} ${place}/${L.rivals + 1}`; h.objP = p.x / this.W.exit.x; break; }
      case 'climb': h.obj = this.phase === 'descend' ? `${t('hud.fear')} ${Math.round(this.fear)}%` : `${t('hud.height')} ${Math.max(0, Math.round((GROUND - p.y) / 10))} m`; h.objP = this.phase === 'descend' ? this.descent / this.steps : clamp((GROUND - p.y) / this.W.height, 0, 1); break;
      case 'escape': h.obj = this.hasKey ? t('hud.havekey') : t('hud.findkey'); h.objP = this.hasKey ? 1 : 0; break;
      case 'boss': h.boss = { name: t(`boss.${L.boss}`), hp: Math.max(0, this.boss.hp / this.boss.maxHp) }; h.obj = t('hud.defeat'); break;
      default: break;
    }
    h.points = this.points;
    return h;
  }

  // ------------------------------------------------------------------------
  // demo autopilot: writes a BotInput

  autopilot(bot, dt) {
    const p = this.player, L = this.L;
    bot.step();
    for (const k of ['left', 'right', 'up', 'down', 'jump', 'attack', 'special', 'interact']) bot.set(k, false);
    this.apT = (this.apT || 0) + dt;
    if (p.state === 'stuck') { bot.set(Math.floor(this.apT * 12) % 2 ? 'left' : 'right', true); bot.sync(); return; }
    if (p.state === 'hidden') { if (this.apT % 3 < dt * 2) bot.set('interact', true); bot.sync(); return; }
    if (p.state === 'climb' && L.type !== 'climb' && !(this.apFood && this.apFood.y < p.y + 40)) { bot.set('jump', this.apT % 0.3 < 0.15); bot.sync(); return; }
    if (this.phase === 'descend') { if (Math.abs(this.marker - 0.5) < (this.zone || 0.2) * 0.35) bot.set('down', true); bot.sync(); return; }
    let tx = null, ty = p.y, act = null;
    if (L.type === 'climb') {
      if (p.state !== 'climb') { tx = this.W.width / 2; if (Math.abs(p.x - tx) < 30) bot.set('up', true); }
      else bot.set('up', true);
      if (p.state === 'climb' && Math.abs(p.y - this.W.prize.y) < 80) { bot.set('up', true); }
    } else if (L.type === 'brawl' || L.type === 'boss') {
      const foes = this.raccoons.filter((e) => e.team === 'foe' && !e.ko);
      const tgt = this.boss && !this.boss.dead ? this.boss : foes.sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0];
      if (tgt) {
        tx = tgt.x; const d = Math.abs(tgt.x - p.x);
        if (d < (tgt.w ? tgt.w / 2 + 70 : 80)) { act = 'attack'; tx = null; p.facing = Math.sign(tgt.x - p.x) || 1; }
        if (this.boss && this.boss.danger && d < 400) { tx = p.x - Math.sign(tgt.x - p.x) * 200; if (this.r() < 0.05) bot.set('jump', true); }
        if (p.st > 80 && d < 120 && this.r() < 0.02) bot.set('special', true);
      }
    } else if (L.type === 'escape') {
      if (this.apBox && (this.apBox.searched || this.apBox.apSkip)) this.apBox = null;
      if (!this.apBox) { this.apBox = this.W.props.filter((q) => q.def.search && !q.searched && !q.apSkip).sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0] || null; this.apBoxT = 0; }
      this.apBoxT = (this.apBoxT || 0) + dt;
      if (this.apBox && this.apBoxT > 6) this.apBox.apSkip = true;
      const box = this.apBox;
      if (box && box.y < p.y - 60) ty = box.y - box.h;
      if (this.hasKey || !box) { tx = this.W.exit.x; if (Math.abs(p.x - tx) < 60) act = 'interact'; }
      else { tx = box.x; if (Math.abs(p.x - box.x) < box.w / 2 + 20) act = 'interact'; }
    } else if (L.type === 'chaos') {
      const tgt = this.W.props.filter((q) => (q.name === 'trashcan' || q.def.breakable || q.name === 'sprinkler' && !q.on) && !q.broken).sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0];
      if (tgt) { tx = tgt.x - 40 * Math.sign(tgt.x - p.x); if (Math.abs(p.x - tgt.x) < 70) act = tgt.name === 'sprinkler' ? 'interact' : 'attack'; }
      else tx = p.x + 300;
      // fight back (or flee) when someone is chasing us
      const threat = this.W.enemies.find((e) => e.state === 'chase' && Math.abs(e.x - p.x) < 160 && !(e.stun > 0));
      if (threat) {
        p.facing = Math.sign(threat.x - p.x) || 1;
        if (p.hp < p.maxHp * 0.35) { tx = p.x - Math.sign(threat.x - p.x) * 300; act = null; }
        else { tx = null; act = p.st > 40 && this.r() < 0.03 ? 'special' : 'attack'; }
      }
    } else {
      // pick the nearest snack that has not been given up on
      if (this.apFood && (this.apFood.taken || this.apFood.apSkip)) this.apFood = null;
      if (!this.apFood) {
        this.apFood = this.W.food.filter((q) => !q.taken && !q.apSkip && q.x > p.x - 500).sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0] || null;
        this.apFoodT = 0;
      }
      const f = this.apFood;
      this.apFoodT = (this.apFoodT || 0) + dt;
      if (f && this.apFoodT > 7) f.apSkip = true; // unreachable: give up
      if (L.type === 'race' || !f || this.food >= (L.goal || 99)) {
        tx = this.W.exit ? this.W.exit.x + 50 : p.x + 300;
        if (this.W.exit && Math.abs(p.x - this.W.exit.x) < 60) bot.set('up', this.apT % 0.5 < 0.25);
      } else if (f.y < p.y - 150 || p.state === 'climb') {
        // high snack: use the nearest climbable under it
        const c = this.climbs.filter((q) => q.y0 < f.y + 60).sort((a, b) => Math.abs(a.x - f.x) - Math.abs(b.x - f.x))[0];
        if (p.state === 'climb') {
          const tap = this.apT % 0.3 < 0.15;
          if (p.y > f.y + 10 && p.y > p.climb.y0 + 3) bot.set('up', true);
          else { bot.set('jump', tap); bot.set(f.x > p.x ? 'right' : 'left', true); }
          if (this.apFoodT > 5) bot.set('jump', tap);
          bot.sync(); return;
        }
        if (c && Math.abs(c.x - f.x) < 260) { tx = c.x; if (Math.abs(p.x - c.x) < 24) bot.set('up', true); }
        else { tx = f.x; ty = f.y; }
      } else { tx = f.x; ty = f.y; }
      const threat = this.W.enemies.find((e) => e.state === 'chase' && Math.abs(e.x - p.x) < 120);
      if (threat) act = 'attack';
    }
    if (tx != null) {
      if (tx > p.x + 14) bot.set('right', true); else if (tx < p.x - 14) bot.set('left', true);
      if (p.onGround && (ty < p.y - 60 || p.blocked > 0 || this.blockAhead(p))) { bot.set('jump', true); this.apHold = 0.4; }
    }
    // hold jump for a full-height jump (a one-frame tap is only a hop)
    if (this.apHold > 0) { this.apHold -= dt; if (!p.onGround || this.apHold > 0.35) bot.set('jump', true); }
    if (p.blocked > 0) p.blocked -= dt;
    if (act) bot.set(act, this.apT % 0.4 < 0.2);
    bot.sync();
  }

  blockAhead(p) {
    return this.blocks.some((b) => { const d = (b.x - p.x) * p.facing; return d > 0 && d < b.w / 2 + 60; });
  }
}

export { enemyOf, PROPS };
