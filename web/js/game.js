// The game simulation: one level of Laser Cats. Pure logic, no drawing:
// render.js draws the state, audio.js plays the events.
//
// The cat runs on a floor (x, y) with height z, can pounce (a jump with a
// dash), land on furniture, catch laser dots, toys, wind-up mice, scare
// dogs, round up kittens, tag rival cats, knock things off tables and do
// tricks for humans. Hazards: spray bottles, cucumbers, robot vacuums,
// puddles and cars. Bosses every 10 levels.

import { LEVELS, DIFFICULTIES, POINTS, LEVEL_CAP } from './levels.js';
import { SCENES, W, D, rng, surfaceSlots } from './art/scenes.js';
import { PEOPLE } from './art/humans.js';
import { BREEDS } from './art/cats.js';
import { DOG_IDS } from './art/critters.js';
import { BOSSES, bossRadius } from './art/bosses.js';

const G = 1700; // gravity, units/s^2
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const TRICKS = ['roll', 'backflip', 'highfive', 'beg'];
const TRICK_TIME = { roll: 0.9, backflip: 0.9, highfive: 0.9, beg: 1.1 };
const MARGIN = 30;

export class Game {
  /**
   * opts: { level (1-based), difficulty, breed, stats {stamina, strength},
   *         demo, collar, seed }
   */
  constructor(opts) {
    this.opts = opts;
    this.level = LEVELS[opts.level - 1];
    this.diff = DIFFICULTIES[opts.difficulty] || DIFFICULTIES.normal;
    this.scene = SCENES[this.level.scene];
    this.r = rng(this.level.seed + (opts.seed || 0));
    this.t = 0;
    this.state = 'intro'; // intro (countdown), play, won, lost
    this.introT = opts.demo ? 0.8 : 2.2;
    this.timeLeft = this.level.time * this.diff.time;
    this.timeTotal = this.timeLeft;
    this.score = 0;
    this.combo = 0;
    this.comboT = 0;
    this.events = [];
    this.fx = [];
    this.floaters = [];
    this.progress = {};
    for (const k of Object.keys(this.level.goals)) this.progress[k] = 0;
    this.goals = this.level.goals;
    this.counts = { caught: 0, broken: 0, tricks: 0, hits: 0 };
    this.lostReason = '';

    // props from the scene; solid footprints and walkable tops
    this.props = this.scene.props(rng(this.level.seed)).map((p, i) => ({ ...p, id: i }));

    const breed = BREEDS[opts.breed] || BREEDS.tabby;
    const st = opts.stats || { stamina: 100, strength: 10 };
    this.player = {
      kind: 'player', x: W / 2, y: D * 0.72, z: 0, vx: 0, vy: 0, vz: 0, face: 1,
      speed: 270 * breed.stat.speed, sprint: 430 * breed.stat.speed,
      staminaMax: Math.round(st.stamina * breed.stat.stamina), stamina: 0,
      strength: Math.round(st.strength * breed.stat.strength),
      hearts: this.diff.hearts, heartsMax: this.diff.hearts,
      action: 'idle', actionT: 0, actionDur: 0, walk: 0, inv: 0, stun: 0, tired: 0,
      onProp: null, air: false, pounceHit: new Set(), trick: null, mood: null, meowCd: 0, splash: 0,
    };
    this.player.stamina = this.player.staminaMax;

    this.humans = [];
    this.lasers = [];
    this.toys = [];
    this.mice = [];
    this.dogs = [];
    this.kittens = [];
    this.rivals = [];
    this.items = [];
    this.treats = [];
    this.cucumbers = [];
    this.puddles = [];
    this.vacuums = [];
    this.cars = [];
    this.sprays = [];
    this.rings = [];
    this.beams = [];
    this.minions = [];
    this.basket = null;
    this.boss = null;
    this.spawn();
  }

  // --- set up -----------------------------------------------------------------------

  rand(a = 0, b = 1) { return a + this.r() * (b - a); }

  /** A free floor spot not inside a prop. */
  freeSpot(yMin = 120, yMax = D - 60, pad = 40) {
    for (let k = 0; k < 60; k++) {
      const x = this.rand(MARGIN + 60, W - MARGIN - 60), y = this.rand(yMin, yMax);
      if (!this.props.some((p) => p.solid && x > p.x - p.w / 2 - pad && x < p.x + p.w / 2 + pad && y > p.y - p.d / 2 - pad && y < p.y + p.d / 2 + pad)) {
        if (this.scene.road && y > this.scene.road.y0 - 10 && y < this.scene.road.y1) continue;
        return { x, y };
      }
    }
    return { x: W / 2, y: D / 2 };
  }

  spawn() {
    const L = this.level, g = this.goals, hz = L.hazards;
    // humans
    const spots = [[260, 110], [W - 300, 130], [W / 2 + 120, 80], [W / 2 - 380, 90], [W - 600, 120]];
    L.roles.forEach((r, i) => {
      const [x, y] = spots[i % spots.length];
      this.humans.push({
        kind: 'human', role: r.role, spec: PEOPLE[r.who], who: r.who, x, y, z: 0, face: x < W / 2 ? 1 : -1,
        action: r.role === 'pointer' ? 'point' : r.role === 'wand' ? 'dangle' : 'idle', t0: this.rand(0, 5),
        request: null, requestT: this.rand(1, 3), mood: null, moodT: 0, anger: 0, sprayT: 0, homeX: x, homeY: y, walkT: 0,
      });
    });
    const pointer = this.humans.find((h) => h.role === 'pointer');
    if (g.laser) for (let i = 0; i < (this.diff.speed > 1.2 ? 2 : 1); i++) this.lasers.push(this.newLaser(pointer));
    const wand = this.humans.find((h) => h.role === 'wand');
    if (g.toy && wand) this.toys.push({ kind: 'toy', owner: wand, type: ['bird', 'fish', 'mouse', 'butterfly'][L.n % 4], x: wand.x, y: wand.y + 60, z: 60, swing: 0, phase: this.rand(0, TAU), cd: 0, held: 0 });
    if (g.mouse) for (let i = 0; i < Math.min(4, 1 + Math.ceil(g.mouse / 2)); i++) this.mice.push(this.newMouse());
    if (g.dog) for (let i = 0; i < Math.min(3, g.dog); i++) this.dogs.push(this.newDog(i));
    if (g.kitten) {
      const b = this.freeSpot(D * 0.55, D - 80, 70);
      this.basket = { x: b.x, y: b.y, r: 90 };
      for (let i = 0; i < g.kitten; i++) this.kittens.push(this.newKitten(i));
    }
    if (g.rival) for (let i = 0; i < Math.min(3, Math.ceil(g.rival / 2)); i++) this.rivals.push(this.newRival(i));
    // breakables on every surface that has slots
    let seed = 1;
    for (const p of this.props) {
      for (const s of surfaceSlots(p)) {
        this.items.push({ kind: 'item', type: ['cup', 'vase', 'plant', 'books', 'glass', 'lamp', 'teapot', 'jar', 'paper'][(seed + L.n) % 9], x: s.x, y: s.y, z: s.z, vx: 0, vy: 0, vz: 0, state: 'rest', broken: 0, seed: seed++, prop: p });
      }
    }
    // treats
    const nTreats = (g.treat || 0) + 3;
    for (let i = 0; i < nTreats; i++) { const s = this.freeSpot(); this.treats.push({ kind: 'treat', x: s.x, y: s.y, z: 0, t0: this.rand(0, 5) }); }
    // hazards
    const hzN = (k) => Math.max(1, Math.round(k * this.diff.hazard));
    if (hz.includes('cucumber')) for (let i = 0; i < hzN(3); i++) { const s = this.freeSpot(150, D - 80, 30); this.cucumbers.push({ x: s.x, y: s.y, rot: this.rand(-0.3, 0.3) }); }
    if (hz.includes('puddle')) for (let i = 0; i < hzN(3); i++) { const s = this.freeSpot(150, D - 80, 10); this.puddles.push({ x: s.x, y: s.y, rx: this.rand(60, 100), ry: this.rand(30, 45) }); }
    if (hz.includes('vacuum')) for (let i = 0; i < hzN(1); i++) { const s = this.freeSpot(); this.vacuums.push({ x: s.x, y: s.y, z: 0, a: this.rand(0, TAU), speed: 90 * this.diff.speed }); }
    if (hz.includes('car')) this.carT = 3;
    // boss
    if (L.boss) {
      const b = BOSSES[L.boss];
      const hp = Math.round(b.hp * this.diff.boss);
      this.boss = { id: L.boss, name: b.name, x: W / 2, y: D * 0.35, z: 0, vx: 0, vy: 0, face: -1, hp, hpMax: hp, mode: 'idle', modeT: 2, t: 0, phase: 1, inv: 0, charges: 0, target: null, dead: 0 };
      if (L.boss === 'phantom') this.boss.z = 0;
    }
    this.player.x = W / 2;
    this.player.y = D - 140;
  }

  newLaser(pointer) {
    const s = this.freeSpot();
    return { kind: 'laser', owner: pointer, x: s.x, y: s.y, z: 0, tx: s.x, ty: s.y, tz: 0, pause: 0.4, off: 0, trail: [], wall: false, t0: this.rand(0, 9), col: this.level.n >= 31 ? '#3aff6a' : '#ff2a3a' };
  }
  newMouse(x, y) {
    let s = { x, y };
    if (x === undefined) {
      // out of a mouse hole in the wall (not behind furniture)
      s = null;
      for (let k = 0; k < 30 && !s; k++) {
        const hx = this.rand(150, W - 150);
        if (!this.props.some((p) => p.solid && hx > p.x - p.w / 2 - 30 && hx < p.x + p.w / 2 + 30 && 70 > p.y - p.d / 2 - 30 && 70 < p.y + p.d / 2 + 30)) s = { x: hx, y: 70 };
      }
      if (!s) s = this.freeSpot();
    }
    return { kind: 'mouse', x: s.x, y: s.y, z: 0, a: this.rand(0, TAU), speed: 150 * this.diff.speed, kindName: this.r() < 0.12 ? 'gold' : this.r() < 0.4 ? 'white' : 'grey', t0: this.rand(0, 3), turn: 0, broken: 0 };
  }
  newDog(i) {
    const s = this.freeSpot(D * 0.3, D - 100, 60);
    const nerve = Math.round((28 + this.level.n * 1.1) * this.diff.boss);
    return { kind: 'dog', breed: DOG_IDS[(i + this.level.n) % DOG_IDS.length], x: s.x, y: s.y, z: 0, vx: 0, vy: 0, face: 1, mode: 'wander', modeT: 2, nerve, nerveMax: nerve, walk: 0, tx: s.x, ty: s.y, gone: 0, inv: 0 };
  }
  newKitten(i) {
    const s = this.freeSpot(140, D - 80, 30);
    const breeds = ['calico', 'ginger', 'white', 'tuxedo', 'grey', 'siamese', 'black', 'tabby'];
    return { kind: 'kitten', breed: breeds[(i + this.level.n) % breeds.length], x: s.x, y: s.y, z: 0, vx: 0, vy: 0, face: 1, mode: 'play', modeT: 1, walk: 0, hop: 0, done: false, seed: i };
  }
  newRival(i) {
    const s = this.freeSpot(140, D - 80, 30);
    const breeds = ['black', 'grey', 'ginger', 'siamese'];
    return { kind: 'rival', breed: breeds[(i + this.level.n) % breeds.length], x: s.x, y: s.y, z: 0, vx: 0, vy: 0, face: 1, mode: 'run', modeT: 1, walk: 0, yarn: true, sulk: 0, chase: 0, hat: ['bandana', 'shades', 'bandana', 'crown'][i % 4] };
  }

  // --- helpers ----------------------------------------------------------------------

  emit(type, data = {}) { this.events.push({ type, ...data }); }

  addScore(base, x, y, z = 40, label) {
    this.combo = this.comboT > 0 ? Math.min(this.combo + 1, 9) : 1;
    this.comboT = 3.2;
    const mult = 1 + (this.combo - 1) * 0.25;
    const pts = Math.round(base * mult * this.diff.mult);
    const cap = LEVEL_CAP * this.diff.mult;
    const add = Math.max(0, Math.min(pts, cap - this.score));
    this.score += add;
    this.floaters.push({ x, y, z: z + 30, text: (label ? label + ' ' : '') + '+' + add, t: 0, col: this.combo > 1 ? '#ffd54a' : '#ffffff', combo: this.combo });
    return add;
  }

  goal(type, x, y, z) {
    if (this.progress[type] === undefined) return;
    if (this.progress[type] < this.goals[type]) {
      this.progress[type]++;
      this.addScore(POINTS[type], x, y, z);
      this.burst(x, y, z + 20, ['#ffd54a', '#ff6fa8', '#53e0ff', '#ffffff'], 16);
      this.emit('sfx', { id: 'goal' });
      if (this.progress[type] === this.goals[type]) this.emit('goaldone', { goal: type });
    } else {
      this.addScore(Math.round(POINTS[type] * 0.4), x, y, z);
    }
    this.counts.caught++;
  }

  burst(x, y, z, cols, n = 12, speed = 200) {
    for (let i = 0; i < n; i++) {
      const a = this.r() * TAU, s = speed * (0.3 + this.r() * 0.7);
      this.fx.push({ x, y, z, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.6, vz: 150 + this.r() * 250, life: 0.7 + this.r() * 0.5, t: 0, col: cols[i % cols.length], kind: this.r() < 0.5 ? 'star' : 'dot', size: 3 + this.r() * 4 });
    }
  }

  puff(x, y, z, col = '#ffffff', n = 6) {
    for (let i = 0; i < n; i++) {
      const a = this.r() * TAU;
      this.fx.push({ x, y, z, vx: Math.cos(a) * 60, vy: Math.sin(a) * 30, vz: 40 + this.r() * 60, life: 0.6, t: 0, col, kind: 'puff', size: 10 + this.r() * 10, g: 0 });
    }
  }

  /** Ground height under (x, y) from the props whose tops are walkable. */
  propAt(x, y, pad = 0) {
    for (const p of this.props) {
      if (!p.h) continue;
      if (x > p.x - p.w / 2 - pad && x < p.x + p.w / 2 + pad && y > p.y - p.d / 2 - pad && y < p.y + p.d / 2 + pad) return p;
    }
    return null;
  }

  /** Push an entity out of solid props it is below the top of. */
  collide(e, rad = 22) {
    for (const p of this.props) {
      if (!p.solid) continue;
      if (p.h && e.z >= p.h - 6) continue;
      const x0 = p.x - p.w / 2 - rad, x1 = p.x + p.w / 2 + rad, y0 = p.y - p.d / 2 - rad * 0.5, y1 = p.y + p.d / 2 + rad * 0.5;
      if (e.x > x0 && e.x < x1 && e.y > y0 && e.y < y1) {
        const dl = e.x - x0, dr = x1 - e.x, dt = e.y - y0, db = y1 - e.y;
        const m = Math.min(dl, dr, dt, db);
        if (m === dl) e.x = x0; else if (m === dr) e.x = x1; else if (m === dt) e.y = y0; else e.y = y1;
        e.bumped = true;
      }
    }
    e.x = clamp(e.x, MARGIN, W - MARGIN);
    e.y = clamp(e.y, 40, D - 20);
  }

  hurt(source, x, y) {
    const p = this.player;
    if (p.inv > 0 || this.state !== 'play' || this.opts.god) return;
    p.hearts--;
    p.inv = 1.6;
    p.stun = 0.45;
    p.action = 'hurt';
    p.actionT = 0;
    p.actionDur = 0.6;
    const a = Math.atan2(p.y - y, p.x - x);
    p.vx = Math.cos(a) * 380;
    p.vy = Math.sin(a) * 380;
    p.vz = 300;
    p.air = true;
    p.onProp = null;
    this.combo = 0;
    this.counts.hits++;
    this.emit('sfx', { id: source === 'spray' ? 'hiss' : source === 'cucumber' ? 'yowl' : 'hurt' });
    this.emit('shake', { amount: 10 });
    this.puff(p.x, p.y, p.z + 20, source === 'spray' ? '#9fdcff' : '#ffffff', 8);
    if (p.hearts <= 0) this.lose('hearts');
  }

  lose(reason) {
    if (this.state !== 'play') return;
    this.state = 'lost';
    this.lostReason = reason;
    this.endT = 0;
    this.player.action = 'tired';
    this.emit('sfx', { id: 'lose' });
    this.emit('end', { won: false });
  }

  win() {
    if (this.state !== 'play') return;
    this.state = 'won';
    this.endT = 0;
    const timeBonus = Math.round(this.timeLeft) * 20;
    const heartBonus = this.player.hearts * 250;
    this.timeBonus = this.addRaw(timeBonus);
    this.heartBonus = this.addRaw(heartBonus);
    const tl = this.timeLeft / this.timeTotal;
    const full = this.player.hearts === this.player.heartsMax;
    this.stars = full && tl >= 0.3 ? 3 : (tl >= 0.15 || this.player.heartsMax - this.player.hearts <= 1) ? 2 : 1;
    this.player.action = 'celebrate';
    this.emit('sfx', { id: 'win' });
    this.emit('end', { won: true });
  }

  addRaw(base) {
    const cap = LEVEL_CAP * this.diff.mult;
    const add = Math.max(0, Math.min(Math.round(base * this.diff.mult), cap - this.score));
    this.score += add;
    return add;
  }

  goalsDone() {
    return Object.keys(this.goals).every((k) => this.progress[k] >= this.goals[k]);
  }

  // --- the main update --------------------------------------------------------------

  /** input: { mx, my (-1..1), pounce, sprint, trick, trickN (1-4 or 0), meow } */
  update(dt, input) {
    dt = Math.min(dt, 0.05);
    this.t += dt;
    if (this.state === 'intro') {
      this.introT -= dt;
      if (this.introT <= 0) { this.state = 'play'; this.emit('sfx', { id: 'go' }); }
      this.updateWorld(dt, true);
      return;
    }
    if (this.state === 'play') {
      this.timeLeft -= dt;
      if (this.timeLeft <= 10 && Math.ceil(this.timeLeft) !== Math.ceil(this.timeLeft + dt)) this.emit('sfx', { id: 'tick' });
      if (this.timeLeft <= 0) { this.timeLeft = 0; this.lose('time'); }
      this.updatePlayer(dt, input);
    } else {
      this.endT += dt;
      const p = this.player;
      p.actionT += dt;
      p.vx *= 0.9; p.vy *= 0.9;
      this.physics(p, dt);
    }
    if (this.comboT > 0) { this.comboT -= dt; if (this.comboT <= 0) this.combo = 0; }
    this.updateWorld(dt, false);
    if (this.state === 'play' && this.goalsDone()) this.win();
  }

  updateWorld(dt, frozen) {
    this.updateHumans(dt, frozen);
    this.updateLasers(dt, frozen);
    this.updateToys(dt, frozen);
    if (!frozen) {
      this.updateMice(dt);
      this.updateDogs(dt);
      this.updateKittens(dt);
      this.updateRivals(dt);
      this.updateHazards(dt);
      if (this.boss) this.updateBoss(dt);
    }
    this.updateItems(dt);
    this.updateFx(dt);
  }

  physics(e, dt) {
    e.x += e.vx * dt;
    e.y += e.vy * dt;
    const before = e.z;
    if (e.air || e.z > (e.onProp ? e.onProp.h : 0)) {
      e.vz -= G * dt;
      e.z += e.vz * dt;
      const under = this.propAt(e.x, e.y, -4);
      const floorZ = under && before >= under.h - 8 ? under.h : 0;
      if (e.z <= floorZ && e.vz <= 0) {
        e.z = floorZ;
        e.vz = 0;
        e.air = false;
        e.onProp = floorZ > 0 ? under : null;
        if (e === this.player) this.land();
      }
    } else if (e.onProp) {
      // walking off the edge of a surface
      const p = e.onProp;
      if (!(e.x > p.x - p.w / 2 - 4 && e.x < p.x + p.w / 2 + 4 && e.y > p.y - p.d / 2 - 4 && e.y < p.y + p.d / 2 + 4)) {
        e.onProp = null;
        e.air = true;
        e.vz = 0;
      }
    }
    this.collide(e, e === this.player ? 26 : 22);
  }

  land() {
    const p = this.player;
    if (p.action === 'pounce') {
      p.action = 'crouch';
      p.actionT = 0;
      p.actionDur = 0.12;
      p.vx *= 0.35;
      p.vy *= 0.35;
      this.puff(p.x, p.y, p.z, '#ffffff', 4);
      this.emit('sfx', { id: 'land' });
    }
    p.pounceHit.clear();
  }

  updatePlayer(dt, inp) {
    const p = this.player;
    p.inv = Math.max(0, p.inv - dt);
    p.meowCd = Math.max(0, p.meowCd - dt);
    p.actionT += dt;
    if (p.stun > 0) {
      p.stun -= dt;
      p.vx *= 0.92; p.vy *= 0.92;
      this.physics(p, dt);
      return;
    }
    // tricks lock the controls while they play
    if (p.trick) {
      p.vx *= 0.8; p.vy *= 0.8;
      if (p.actionT >= p.actionDur) this.finishTrick();
      this.physics(p, dt);
      return;
    }
    if (p.action === 'hurt' && p.actionT > p.actionDur) p.action = 'idle';
    if (p.action === 'meow' && p.actionT > 0.7) p.action = 'idle';
    if (p.action === 'swat' && p.actionT > 0.3) p.action = 'idle';
    const inPuddle = !p.air && p.z === 0 && this.puddles.some((q) => ((p.x - q.x) / q.rx) ** 2 + ((p.y - q.y) / q.ry) ** 2 < 1);
    if (inPuddle && !p.splash) { this.emit('sfx', { id: 'splash' }); this.puff(p.x, p.y, 2, '#9fdcff', 5); p.splash = 1; p.mood = 'sad'; }
    if (!inPuddle) p.splash = 0;

    let mx = inp.mx || 0, my = inp.my || 0;
    const ml = Math.hypot(mx, my);
    if (ml > 1) { mx /= ml; my /= ml; }
    const tired = p.tired > 0;
    if (tired) p.tired -= dt;
    let sprinting = inp.sprint && ml > 0.2 && p.stamina > 1 && !tired;
    let sp = sprinting ? p.sprint : p.speed;
    if (tired) sp *= 0.55;
    if (inPuddle) sp *= 0.55;
    if (!p.air) {
      const ax = mx * sp, ay = my * sp * 0.85;
      const k = 1 - Math.exp(-dt * 14);
      p.vx += (ax - p.vx) * k;
      p.vy += (ay - p.vy) * k;
      if (Math.abs(mx) > 0.15) p.face = mx > 0 ? 1 : -1;
      if (sprinting) p.stamina -= 26 * dt;
    } else {
      // a little air control
      p.vx += mx * 300 * dt;
      p.vy += my * 260 * dt;
    }
    // stamina
    if (!sprinting && !p.air) p.stamina = Math.min(p.staminaMax, p.stamina + (ml < 0.2 ? 30 : 18) * dt);
    if (inPuddle) p.stamina = Math.max(0, p.stamina - 10 * dt);
    if (p.stamina <= 0 && !tired) { p.stamina = 0; p.tired = 1.6; this.emit('sfx', { id: 'pant' }); }

    // actions
    if (inp.meow && p.meowCd <= 0 && !p.air) this.meow();
    if ((inp.trick || inp.trickN) && !p.air) this.tryTrick(inp.trickN || 0);
    if (inp.pounce && !p.air && !p.trick) this.pounce(mx, my);

    // animation state
    const v = Math.hypot(p.vx, p.vy);
    if (!p.air && p.action !== 'hurt' && p.action !== 'meow' && p.action !== 'swat' && !(p.action === 'crouch' && p.actionT < p.actionDur)) {
      p.action = tired ? 'tired' : v > 340 ? 'sprint' : v > 150 ? 'run' : v > 25 ? 'walk' : 'idle';
    }
    p.walk += v * dt * 0.045;
    this.physics(p, dt);

    // the pounce catches things in the air
    if (p.air && p.action === 'pounce') this.pounceHits();
    // contact without pouncing: treats, kittens, hazards
    this.contacts(dt);
    if (p.mood && this.t % 2 < dt) p.mood = null;
  }

  pounce(mx, my) {
    const p = this.player;
    if (p.stamina < 12) { this.emit('sfx', { id: 'nope' }); return; }
    // a swat if something breakable is right next to us on the same level
    // on the same surface, or standing on the floor right in front of a low
    // one (a paw reaches about 60 units up)
    const near = this.items.find((it) => it.state === 'rest' && Math.abs(it.x - p.x) < 60 && (
      (p.onProp && Math.abs(it.y - p.y) < 40 && Math.abs(it.z - p.z) < 30) ||
      (!p.onProp && !p.air && it.z - p.z <= 62 && p.y > it.prop.y && p.y - (it.prop.y + it.prop.d / 2) < 45)));
    if (near) {
      p.action = 'swat';
      p.actionT = 0;
      p.stamina -= 4;
      this.knock(near, p.face);
      return;
    }
    p.stamina -= 15;
    const dir = Math.hypot(mx, my) > 0.2 ? [mx, my] : [p.face, 0];
    const dl = Math.hypot(dir[0], dir[1]) || 1;
    const power = 1 + p.strength / 220;
    p.vx = (dir[0] / dl) * 560 * power;
    p.vy = (dir[1] / dl) * 420 * power;
    p.vz = 600 * Math.min(1.35, power);
    // aim assist: if something to catch lies roughly where we are pouncing,
    // shorten (never lengthen) the leap so that we land on it
    const T = (2 * p.vz) / G;
    const ux = dir[0] / dl, uy = dir[1] / dl;
    let tgt = null, td = Infinity;
    const cand = (e, vx = 0, vy = 0) => {
      const ex = e.x + vx * T * 0.8 - p.x, ey = e.y + vy * T * 0.8 - p.y, ed = Math.hypot(ex, ey);
      if (ed < 20 || ed > 470) return;
      if ((ex * ux + ey * uy) / ed < 0.55) return;
      if (ed < td) { td = ed; tgt = { x: ex, y: ey }; }
    };
    for (const m of this.mice) if (!m.broken) cand(m, Math.cos(m.a) * m.speed, Math.sin(m.a) * m.speed * 0.8);
    for (const l of this.lasers) if (l.off <= 0 && (l.z || 0) < 60) cand(l);
    for (const r of this.rivals) if (r.yarn) cand(r, r.vx || 0, r.vy || 0);
    for (const d of this.dogs) if (!d.gone) cand(d, d.vx || 0, d.vy || 0);
    for (const m of this.minions) cand(m);
    if (tgt) {
      const k = Math.min(1, Math.hypot(tgt.x / (560 * power * T), tgt.y / (420 * power * T)));
      if (k < 1) { p.vx = tgt.x / T; p.vy = tgt.y / T; }
    }
    p.air = true;
    p.onProp = null;
    p.action = 'pounce';
    p.actionT = 0;
    p.pounceHit.clear();
    if (Math.abs(dir[0]) > 0.1) p.face = dir[0] > 0 ? 1 : -1;
    this.emit('sfx', { id: 'pounce' });
  }

  inReach(e, ez = 0, r = 52, zr = 46) {
    const p = this.player;
    return Math.abs(e.x - p.x) < r && Math.abs(e.y - p.y) < r * 0.75 && Math.abs((e.z || 0) + ez - (p.z + 25)) < zr + 25;
  }

  pounceHits() {
    const p = this.player;
    for (const l of this.lasers) {
      if (l.off > 0 || p.pounceHit.has(l)) continue;
      if (this.inReach(l, 0, 58, 50)) {
        p.pounceHit.add(l);
        if (this.boss && this.boss.id === 'phantom') continue;
        l.off = 1.3;
        this.emit('sfx', { id: 'zap' });
        if (l.owner) { l.owner.mood = 'laugh'; l.owner.moodT = 1.5; }
        this.goal('laser', l.x, l.y, l.z);
      }
    }
    for (const toy of this.toys) {
      if (toy.cd > 0 || p.pounceHit.has(toy)) continue;
      if (this.inReach(toy, 0, 60, 55)) {
        p.pounceHit.add(toy);
        toy.cd = 1.6;
        toy.held = 0.6;
        this.emit('sfx', { id: 'squeak' });
        if (toy.owner) { toy.owner.mood = 'laugh'; toy.owner.moodT = 1.5; }
        this.goal('toy', toy.x, toy.y, toy.z);
      }
    }
    for (const m of this.mice) {
      if (m.broken || p.pounceHit.has(m)) continue;
      if (this.inReach(m, 0, 50, 30)) {
        p.pounceHit.add(m);
        m.broken = 0.01;
        this.emit('sfx', { id: 'sproing' });
        this.goal('mouse', m.x, m.y, 10);
        if (m.kindName === 'gold') this.addScore(600, m.x, m.y, 50, '★');
      }
    }
    for (const d of this.dogs) {
      if (d.gone || d.inv > 0 || p.pounceHit.has(d)) continue;
      if (this.inReach(d, 30, 70, 50)) {
        p.pounceHit.add(d);
        d.nerve -= 10 + p.strength * 0.6;
        d.inv = 0.4;
        this.emit('sfx', { id: 'yelp' });
        this.burst(d.x, d.y, 50, ['#ffffff', '#ffd54a'], 6, 120);
        if (d.nerve <= 0) {
          d.mode = 'leave';
          d.face = d.x < W / 2 ? -1 : 1;
          this.goal('dog', d.x, d.y, 60);
        } else {
          d.mode = 'flee';
          d.modeT = 1.4;
          this.addScore(80, d.x, d.y, 60);
        }
        p.vx *= -0.3;
      }
    }
    for (const rv of this.rivals) {
      if (!rv.yarn || p.pounceHit.has(rv)) continue;
      if (this.inReach(rv, 10, 56, 40)) {
        p.pounceHit.add(rv);
        rv.yarn = false;
        rv.sulk = 1.4;
        rv.chase = 3;
        rv.mode = 'sulk';
        this.emit('sfx', { id: 'mrrp' });
        this.goal('rival', rv.x, rv.y, 30);
      }
    }
    for (const it of this.items) {
      if (it.state !== 'rest' || p.pounceHit.has(it)) continue;
      if (Math.abs(it.x - p.x) < 56 && Math.abs(it.y - p.y) < 46 && p.z + 40 > it.z && p.z < it.z + 50) {
        p.pounceHit.add(it);
        this.knock(it, Math.sign(p.vx) || p.face);
      }
    }
    if (this.boss) this.bossPounce();
  }

  knock(it, dir) {
    it.state = 'fall';
    it.vx = dir * (180 + this.player.strength * 3);
    it.vy = 60 + this.r() * 80;
    it.vz = 260;
    this.emit('sfx', { id: 'swish' });
    // the humans do not like this
    for (const h of this.humans) {
      if (Math.abs(h.x - it.x) < 420) {
        if (h.role === 'grump') { h.anger = Math.min(3, h.anger + 1.2); }
        else if (h.mood !== 'laugh') { h.mood = 'surprised'; h.moodT = 1.2; }
      }
    }
  }

  meow() {
    const p = this.player;
    p.meowCd = 1.2;
    p.action = 'meow';
    p.actionT = 0;
    this.emit('sfx', { id: 'meow' });
    this.floaters.push({ x: p.x + p.face * 30, y: p.y, z: p.z + 90, text: this.r() < 0.5 ? 'MEOW!' : 'MRRAOW!', t: 0, col: '#ffffff', big: true });
    // scares dogs, freezes mice, calls kittens, charms humans
    for (const d of this.dogs) if (!d.gone && dist(d, p) < 230) { d.mode = 'confused'; d.modeT = 1.3; }
    for (const m of this.mice) if (dist(m, p) < 200) m.turn = Math.atan2(m.y - p.y, m.x - p.x);
    for (const k of this.kittens) if (!k.done && dist(k, p) < 260 && k.mode !== 'follow') { k.mode = 'come'; k.modeT = 2; }
    for (const h of this.humans) if (Math.abs(h.x - p.x) < 380 && h.role !== 'grump') { h.mood = 'happy'; h.moodT = 1.2; }
  }

  tryTrick(n) {
    const p = this.player;
    const h = this.humans.filter((x) => x.request && Math.abs(x.x - p.x) < 220 && Math.abs(x.y - p.y) < 260).sort((a, b) => dist(a, p) - dist(b, p))[0];
    let trick = n ? TRICKS[n - 1] : h ? h.request : TRICKS[Math.floor(this.r() * 4)];
    p.trick = { name: trick, human: h || null, exact: !!(n && h && TRICKS[n - 1] === h.request) };
    p.action = trick;
    p.actionT = 0;
    p.actionDur = TRICK_TIME[trick];
    p.stamina = Math.max(0, p.stamina - 6);
    if (h) p.face = h.x > p.x ? 1 : -1;
    this.emit('sfx', { id: trick === 'beg' ? 'purr' : 'trick' });
  }

  finishTrick() {
    const p = this.player;
    const tr = p.trick;
    p.trick = null;
    p.action = 'idle';
    const h = tr.human;
    if (h && h.request === tr.name) {
      h.request = null;
      h.requestT = 4 + this.r() * 3;
      h.mood = 'clap';
      h.moodT = 1.8;
      this.counts.tricks++;
      p.stamina = Math.min(p.staminaMax, p.stamina + 25);
      this.emit('sfx', { id: 'applause' });
      this.goal('trick', h.x, h.y + 20, 120);
      if (tr.exact) this.addScore(250, h.x, h.y + 20, 160, '✓');
      // a treat flies to the cat
      this.treats.push({ kind: 'treat', x: p.x + p.face * 40, y: p.y + 10, z: 0, t0: 0, bonus: true });
    } else if (h && h.request) {
      h.mood = 'think';
      h.moodT = 1.2;
      this.emit('sfx', { id: 'nope' });
    } else {
      // showing off to nobody still earns a little
      this.addScore(40, p.x, p.y, 80);
    }
  }

  contacts(dt) {
    const p = this.player;
    for (const tr of this.treats) {
      if (tr.got) continue;
      if (Math.abs(tr.x - p.x) < 44 && Math.abs(tr.y - p.y) < 34 && p.z < 40) {
        tr.got = true;
        p.stamina = Math.min(p.staminaMax, p.stamina + 12);
        this.emit('sfx', { id: 'munch' });
        if (this.goals.treat) this.goal('treat', tr.x, tr.y, 20);
        else this.addScore(POINTS.treat, tr.x, tr.y, 20);
      }
    }
    for (const k of this.kittens) {
      if (k.done || k.mode === 'follow') continue;
      if (dist(k, p) < 52 && p.z < 30) {
        k.mode = 'follow';
        this.emit('sfx', { id: 'mew' });
        this.floaters.push({ x: k.x, y: k.y, z: 70, text: 'mew!', t: 0, col: '#ffd0e0' });
      }
    }
    for (const c of this.cucumbers) {
      if (Math.abs(c.x - p.x) < 40 && Math.abs(c.y - p.y) < 24 && p.z < 16) {
        this.hurt('cucumber', c.x, c.y);
        this.player.action = 'startled';
        this.player.vz = 520;
      }
    }
  }

  // --- humans, lasers, toys -------------------------------------------------------------

  updateHumans(dt, frozen) {
    const p = this.player;
    for (const h of this.humans) {
      if (h.moodT > 0) { h.moodT -= dt; if (h.moodT <= 0) h.mood = null; }
      // turn to the cat
      if (Math.abs(p.x - h.x) > 40) h.face = p.x > h.x ? 1 : -1;
      if (frozen) continue;
      if (h.role === 'trick') {
        if (!h.request) {
          h.requestT -= dt;
          if (h.requestT <= 0 && (this.progress.trick || 0) < (this.goals.trick || 0)) {
            h.request = TRICKS[Math.floor(this.r() * TRICKS.length)];
            this.emit('sfx', { id: 'ding' });
          }
        }
      }
      if (h.role === 'grump') {
        h.anger = Math.max(0, h.anger - dt * 0.12);
        h.sprayT -= dt;
        const close = Math.abs(p.x - h.x) < 360 && p.y < h.y + 420;
        if (h.anger >= 1 && close && h.sprayT <= 0) {
          // aim, then spray
          h.sprayT = 2.4 / this.diff.hazard;
          h.anger -= 1;
          this.sprays.push({ h, t: 0, warn: 0.75, dur: 0.6, x: h.x + h.face * 40, y: h.y + 20, ax: p.x, ay: p.y });
          h.mood = 'spray';
          h.moodT = 1.5;
          this.emit('sfx', { id: 'shake' });
        }
        // grumps also patrol slowly
        h.walkT += dt;
        h.x = h.homeX + Math.sin(h.walkT * 0.35) * 160;
        h.walking = Math.abs(Math.cos(h.walkT * 0.35)) > 0.2;
      }
    }
    for (let i = this.sprays.length - 1; i >= 0; i--) {
      const s = this.sprays[i];
      s.t += dt;
      s.x = s.h.x + s.h.face * 40;
      if (s.t < s.warn) { s.ax += (p.x - s.ax) * dt * 3; s.ay += (p.y - s.ay) * dt * 3; continue; }
      if (s.t < s.warn + s.dur) {
        if (!s.sfx) { s.sfx = true; this.emit('sfx', { id: 'spray' }); }
        // the cone hits the cat?
        const dx = p.x - s.x, dy = p.y - s.y;
        const ax = s.ax - s.x, ay = s.ay - s.y;
        const al = Math.hypot(ax, ay) || 1;
        const along = (dx * ax + dy * ay) / al;
        const across = Math.abs(dx * ay - dy * ax) / al;
        if (along > 0 && along < 420 && across < 30 + along * 0.15 && p.z < 90) this.hurt('spray', s.x, s.y);
      } else this.sprays.splice(i, 1);
    }
  }

  updateLasers(dt, frozen) {
    const p = this.player;
    const sp = 520 * this.diff.speed;
    for (const l of this.lasers) {
      l.trail.push([l.x, l.y, l.z]);
      if (l.trail.length > 10) l.trail.shift();
      if (l.off > 0) {
        l.off -= dt;
        if (l.off <= 0) {
          if ((this.progress.laser || 0) >= (this.goals.laser || 0) && !this.boss) { l.dead = true; continue; }
          const s = this.freeSpot();
          l.x = l.tx = s.x; l.y = l.ty = s.y; l.z = l.tz = 0; l.trail = [];
        }
        continue;
      }
      if (frozen) continue;
      l.pause -= dt;
      const d = Math.hypot(l.tx - l.x, l.ty - l.y) + Math.abs(l.tz - l.z);
      // evade a crouching or pouncing cat
      const near = Math.hypot(p.x - l.x, p.y - l.y);
      if (near < 170 && (p.action === 'pounce' || p.action === 'crouch') && this.r() < this.diff.evade * dt * 4) {
        const a = Math.atan2(l.y - p.y, l.x - p.x) + this.rand(-0.8, 0.8);
        this.target(l, l.x + Math.cos(a) * 260, l.y + Math.sin(a) * 200);
        l.pause = 0;
      }
      if (d < 6) {
        if (l.pause <= 0) {
          // next target: mostly floor, sometimes up the wall or onto furniture
          const roll = this.r();
          if (roll < 0.2) {
            this.target(l, this.rand(120, W - 120), 2, this.rand(40, 200));
          } else if (roll < 0.35) {
            const ps = this.props.filter((q) => q.h > 0);
            if (ps.length) { const q = ps[Math.floor(this.r() * ps.length)]; this.target(l, q.x + this.rand(-q.w / 3, q.w / 3), q.y, q.h); }
          } else {
            // tease: dance near the cat
            const a = this.rand(0, TAU), r = this.rand(90, 340);
            this.target(l, p.x + Math.cos(a) * r, p.y + Math.sin(a) * r * 0.7);
          }
          l.pause = this.rand(0.25, 1.1) / this.diff.speed;
        }
      } else {
        const k = Math.min(1, (sp * dt) / d);
        l.x += (l.tx - l.x) * k + this.rand(-2, 2);
        l.y += (l.ty - l.y) * k + this.rand(-1.5, 1.5);
        l.z += (l.tz - l.z) * k;
      }
    }
    this.lasers = this.lasers.filter((l) => !l.dead);
  }

  target(l, x, y, z = 0) {
    l.tx = clamp(x, 60, W - 60);
    l.ty = clamp(y, 2, D - 40);
    l.tz = z;
    // the floor under props is hidden: lift onto the top
    const pr = this.propAt(l.tx, l.ty);
    if (pr && z === 0) l.tz = pr.h || 0;
  }

  updateToys(dt, frozen) {
    for (const toy of this.toys) {
      const h = toy.owner;
      toy.phase += dt * (1.2 + this.diff.speed * 0.6);
      toy.cd = Math.max(0, toy.cd - dt);
      toy.held = Math.max(0, toy.held - dt);
      const ph = toy.phase;
      // the human sways the wand around, dipping the toy low sometimes
      const reach = 230;
      toy.hx = h.x + h.face * 50;
      toy.x = h.x + Math.sin(ph * 0.7) * reach + Math.sin(ph * 1.9) * 40;
      toy.y = h.y + 140 + (Math.sin(ph * 0.5) * 0.5 + 0.5) * 300;
      const low = Math.sin(ph * 1.3) * 0.5 + 0.5;
      toy.z = toy.cd > 0 ? 200 : 15 + low * low * 150;
      toy.swing = Math.sin(ph * 3) * 0.6;
      h.wandX = toy.x;
    }
  }

  // --- critters --------------------------------------------------------------------------

  updateMice(dt) {
    const p = this.player;
    const need = (this.goals.mouse || 0) - (this.progress.mouse || 0);
    for (const m of this.mice) {
      if (m.broken) { m.broken += dt; continue; }
      const d = dist(m, p);
      if (d < 200) {
        const away = Math.atan2(m.y - p.y, m.x - p.x);
        m.turn = away + Math.sin(this.t * 3 + m.t0) * 0.6;
      } else if (this.r() < dt * 0.9) m.turn = m.a + this.rand(-1.6, 1.6);
      let da = m.turn - m.a;
      while (da > Math.PI) da -= TAU;
      while (da < -Math.PI) da += TAU;
      m.a += clamp(da, -6 * dt, 6 * dt);
      const sp = m.speed * (d < 200 ? 1.5 : 1);
      m.x += Math.cos(m.a) * sp * dt;
      m.y += Math.sin(m.a) * sp * dt * 0.8;
      m.bumped = false;
      this.collide(m, 14);
      if (m.bumped || m.x <= MARGIN + 1 || m.x >= W - MARGIN - 1 || m.y <= 41 || m.y >= D - 21) { m.a += Math.PI * (0.6 + this.r() * 0.8); m.turn = m.a; }
    }
    this.mice = this.mice.filter((m) => !(m.broken > 0.8));
    // keep enough mice running
    const alive = this.mice.length;
    const want = Math.min(4, need + (this.boss ? 0 : 0));
    if (alive < want && this.r() < dt * 1.2) this.mice.push(this.newMouse());
  }

  updateDogs(dt) {
    const p = this.player;
    for (const d of this.dogs) {
      d.inv = Math.max(0, d.inv - dt);
      d.modeT -= dt;
      const dp = dist(d, p);
      let sp = 0, tx = d.x, ty = d.y;
      switch (d.mode) {
        case 'wander':
          if (d.modeT <= 0 || Math.hypot(d.tx - d.x, d.ty - d.y) < 10) { const s = this.freeSpot(D * 0.25, D - 80, 40); d.tx = s.x; d.ty = s.y; d.modeT = 3; }
          tx = d.tx; ty = d.ty; sp = 110;
          if (dp < 260 && p.z < 30) { d.mode = 'bark'; d.modeT = 0.9; this.emit('sfx', { id: 'bark' }); }
          break;
        case 'bark':
          d.face = p.x > d.x ? 1 : -1;
          if (d.modeT <= 0) { d.mode = 'charge'; d.modeT = 1.1; d.cx = p.x; d.cy = p.y; }
          break;
        case 'charge':
          tx = d.cx; ty = d.cy; sp = 330 * this.diff.speed;
          if (dp < 50 && p.z < 30) { this.hurt('dog', d.x, d.y); d.mode = 'wander'; d.modeT = 2; }
          if (d.modeT <= 0 || Math.hypot(d.cx - d.x, d.cy - d.y) < 15) { d.mode = 'wander'; d.modeT = 1.5; }
          break;
        case 'flee': {
          const a = Math.atan2(d.y - p.y, d.x - p.x);
          tx = d.x + Math.cos(a) * 100; ty = d.y + Math.sin(a) * 100; sp = 300;
          if (d.modeT <= 0) { d.mode = 'wander'; d.modeT = 2; }
          break;
        }
        case 'confused':
          if (d.modeT <= 0) { d.mode = 'wander'; d.modeT = 1; }
          break;
        case 'leave':
          tx = d.face < 0 ? -300 : W + 300; ty = d.y; sp = 420;
          if (d.x < -150 || d.x > W + 150) d.gone = 1;
          break;
      }
      const dx = tx - d.x, dy = ty - d.y, dl = Math.hypot(dx, dy);
      if (dl > 2 && sp) {
        d.vx = (dx / dl) * sp; d.vy = (dy / dl) * sp * 0.85;
        if (Math.abs(dx) > 4) d.face = dx > 0 ? 1 : -1;
      } else { d.vx *= 0.8; d.vy *= 0.8; }
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.walk += Math.hypot(d.vx, d.vy) * dt * 0.05;
      if (d.mode !== 'leave') this.collide(d, 34);
    }
    // a new dog arrives when one leaves and more are needed
    const need = (this.goals.dog || 0) - (this.progress.dog || 0);
    const active = this.dogs.filter((d) => !d.gone && d.mode !== 'leave').length;
    if (active < Math.min(need, 3) && this.r() < dt) {
      const d = this.newDog(this.dogs.length);
      d.x = this.r() < 0.5 ? -60 : W + 60;
      d.mode = 'wander';
      this.dogs.push(d);
    }
    this.dogs = this.dogs.filter((d) => !d.gone);
  }

  updateKittens(dt) {
    const p = this.player;
    let followIdx = 0;
    for (const k of this.kittens) {
      if (k.done) {
        // play in the basket
        k.hop += dt;
        k.z = Math.abs(Math.sin(k.hop * 4 + k.seed)) * 8;
        continue;
      }
      k.modeT -= dt;
      let tx = k.x, ty = k.y, sp = 0;
      if (k.mode === 'follow') {
        // trail behind the cat in a little line
        followIdx++;
        const back = 55 * followIdx;
        tx = p.x - p.face * back; ty = p.y - 6 * followIdx; sp = Math.min(520, dist(k, { x: tx, y: ty }) * 4);
        if (this.basket && Math.hypot(k.x - this.basket.x, k.y - this.basket.y) < this.basket.r) {
          k.done = true;
          k.x = this.basket.x + (this.r() - 0.5) * 80;
          k.y = this.basket.y + (this.r() - 0.5) * 30;
          this.emit('sfx', { id: 'mew' });
          this.goal('kitten', k.x, k.y, 30);
          continue;
        }
      } else if (k.mode === 'come') {
        tx = p.x; ty = p.y; sp = 180;
        if (k.modeT <= 0) k.mode = 'play';
      } else {
        // playful: zoomies, then sit
        if (k.modeT <= 0) { const s = this.freeSpot(140, D - 60, 20); k.tx = s.x; k.ty = s.y; k.modeT = 1 + this.r() * 2; k.zoom = this.r() < 0.5; }
        tx = k.tx ?? k.x; ty = k.ty ?? k.y; sp = k.zoom ? 230 : 90;
        // kittens shy away a bit if you sprint at them
        if (dist(k, p) < 120 && Math.hypot(p.vx, p.vy) > 360) { tx = k.x + (k.x - p.x); ty = k.y + (k.y - p.y); sp = 260; }
      }
      const dx = tx - k.x, dy = ty - k.y, dl = Math.hypot(dx, dy);
      if (dl > 4 && sp) { k.vx = (dx / dl) * sp; k.vy = (dy / dl) * sp; if (Math.abs(dx) > 3) k.face = dx > 0 ? 1 : -1; }
      else { k.vx *= 0.7; k.vy *= 0.7; }
      k.x += k.vx * dt; k.y += k.vy * dt;
      k.walk += Math.hypot(k.vx, k.vy) * dt * 0.07;
      this.collide(k, 16);
    }
  }

  updateRivals(dt) {
    const p = this.player;
    for (const rv of this.rivals) {
      rv.modeT -= dt;
      rv.sulk = Math.max(0, rv.sulk - dt);
      rv.chase = Math.max(0, rv.chase - dt);
      let tx = rv.x, ty = rv.y, sp = 0;
      const dp = dist(rv, p);
      if (rv.sulk > 0) { sp = 0; }
      else if (rv.chase > 0) {
        tx = p.x; ty = p.y; sp = 300 * this.diff.speed;
        if (dp < 46 && p.z < 30 && p.inv <= 0) {
          // bonk! no damage, but it steals your combo and you get dizzy
          p.stun = 0.5; p.inv = 0.8; this.combo = 0; rv.chase = 0;
          this.emit('sfx', { id: 'bonk' });
          this.floaters.push({ x: p.x, y: p.y, z: 90, text: 'BONK!', t: 0, col: '#ff8a3d', big: true });
        }
        if (rv.chase <= 0.01) { rv.yarn = true; this.emit('sfx', { id: 'mrrp' }); }
      } else {
        // run around with the yarn, away from the player when close
        if (rv.modeT <= 0) { const s = this.freeSpot(140, D - 60, 20); rv.tx = s.x; rv.ty = s.y; rv.modeT = 1.5 + this.r(); }
        tx = rv.tx ?? rv.x; ty = rv.ty ?? rv.y; sp = 200 * this.diff.speed;
        if (dp < 190) { const a = Math.atan2(rv.y - p.y, rv.x - p.x); tx = rv.x + Math.cos(a) * 200; ty = rv.y + Math.sin(a) * 200; sp = 280 * this.diff.speed; }
        if (!rv.yarn && rv.modeT <= 0) rv.yarn = true;
      }
      const dx = tx - rv.x, dy = ty - rv.y, dl = Math.hypot(dx, dy);
      if (dl > 4 && sp) { rv.vx = (dx / dl) * sp; rv.vy = (dy / dl) * sp * 0.85; if (Math.abs(dx) > 3) rv.face = dx > 0 ? 1 : -1; }
      else { rv.vx *= 0.7; rv.vy *= 0.7; }
      rv.x += rv.vx * dt; rv.y += rv.vy * dt;
      rv.walk += Math.hypot(rv.vx, rv.vy) * dt * 0.045;
      rv.bumped = false;
      this.collide(rv, 22);
      if (rv.bumped) rv.modeT = 0;
    }
  }

  updateItems(dt) {
    for (const it of this.items) {
      if (it.state === 'fall') {
        it.vz -= G * dt;
        it.x += it.vx * dt;
        it.y += it.vy * dt;
        it.z += it.vz * dt;
        it.rot = (it.rot || 0) + it.vx * dt * 0.05;
        if (it.z <= 0) {
          it.z = 0;
          it.state = 'broken';
          it.broken = 0.01;
          this.counts.broken++;
          this.emit('sfx', { id: it.type === 'paper' || it.type === 'books' || it.type === 'plant' ? 'thud' : 'crash' });
          this.emit('shake', { amount: 4 });
          this.goal('mischief', it.x, it.y, 10);
        }
      } else if (it.state === 'broken') {
        it.broken = Math.min(1, it.broken + dt * 1.2);
      }
    }
  }

  updateHazards(dt) {
    const p = this.player;
    for (const v of this.vacuums) {
      // wanders, drifts towards the cat
      const a = Math.atan2(p.y - v.y, p.x - v.x);
      let da = a - v.a;
      while (da > Math.PI) da -= TAU;
      while (da < -Math.PI) da += TAU;
      v.a += clamp(da, -0.8 * dt, 0.8 * dt) + Math.sin(this.t + v.x) * 0.4 * dt;
      v.x += Math.cos(v.a) * v.speed * dt;
      v.y += Math.sin(v.a) * v.speed * dt * 0.8;
      v.bumped = false;
      this.collide(v, 40);
      if (v.bumped) v.a += Math.PI * 0.7;
      if (Math.abs(v.x - p.x) < 60 && Math.abs(v.y - p.y) < 34 && p.z < 20) this.hurt('vacuum', v.x, v.y);
    }
    if (this.scene.road) {
      this.carT -= dt;
      if (this.carT <= 0) {
        const lane = this.r() < 0.5 ? 0 : 1;
        const dir = lane ? -1 : 1;
        const { y0, y1 } = this.scene.road;
        this.cars.push({ x: dir > 0 ? -260 : W + 260, y: lane ? y0 + (y1 - y0) * 0.75 : y0 + (y1 - y0) * 0.3, dir, speed: (500 + this.r() * 250) * Math.min(1.3, this.diff.speed), col: ['#e8344e', '#3a7bd5', '#ffd54a', '#2e9e5a', '#ffffff', '#ff8a3d'][Math.floor(this.r() * 6)], kind: this.r() < 0.3 ? 1 : 0, honk: false });
        this.carT = this.rand(2.2, 4.5) / this.diff.hazard;
      }
      for (const c of this.cars) {
        c.x += c.dir * c.speed * dt;
        if (!c.honk && Math.abs(c.x - p.x) < 600 && Math.abs(c.y - p.y) < 90) { c.honk = true; this.emit('sfx', { id: 'honk' }); }
        if (Math.abs(c.x - p.x) < 110 && Math.abs(c.y - p.y) < 50 && p.z < 70) this.hurt('car', c.x - c.dir * 80, c.y);
      }
      this.cars = this.cars.filter((c) => c.x > -400 && c.x < W + 400);
    }
    // shock rings from the bark and the stomp
    for (const r of this.rings) {
      r.r += r.speed * dt;
      r.t += dt;
      const d = Math.hypot((p.x - r.x), (p.y - r.y) / 0.7);
      if (!r.hit && Math.abs(d - r.r) < 26 && p.z < 14) { r.hit = true; this.hurt('ring', r.x, r.y); }
    }
    this.rings = this.rings.filter((r) => r.r < r.max);
    // sweeping laser beams (phantom and megamouse)
    for (const b of this.beams) {
      b.t += dt;
      if (b.t < b.warn) continue;
      const a = b.a0 + (b.a1 - b.a0) * clamp((b.t - b.warn) / b.dur, 0, 1);
      b.a = a;
      // distance from the cat to the beam line
      const dx = p.x - b.x, dy = (p.y - b.y);
      const along = dx * Math.cos(a) + dy * Math.sin(a);
      const across = Math.abs(-dx * Math.sin(a) + dy * Math.cos(a));
      if (along > 0 && across < 18 && p.z < 30) this.hurt('beam', p.x - Math.cos(a) * 30, p.y - Math.sin(a) * 30);
    }
    this.beams = this.beams.filter((b) => b.t < b.warn + b.dur);
    // boss minions: tiny wind-up mice that nibble
    for (const m of this.minions) {
      const a = Math.atan2(p.y - m.y, p.x - m.x);
      m.x += Math.cos(a) * m.speed * dt;
      m.y += Math.sin(a) * m.speed * dt * 0.8;
      m.life -= dt;
      if (Math.abs(m.x - p.x) < 34 && Math.abs(m.y - p.y) < 24 && p.z < 16) { this.hurt('minion', m.x, m.y); m.life = 0; }
      if (p.action === 'pounce' && this.inReach(m, 0, 50, 30)) { m.life = 0; this.addScore(100, m.x, m.y, 20); this.emit('sfx', { id: 'sproing' }); this.puff(m.x, m.y, 10, '#c8ccd6', 4); }
    }
    this.minions = this.minions.filter((m) => m.life > 0);
  }

  updateFx(dt) {
    for (const f of this.fx) {
      f.t += dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.vz -= (f.g ?? 900) * dt;
      f.z = Math.max(0, f.z + f.vz * dt);
    }
    this.fx = this.fx.filter((f) => f.t < f.life);
    for (const f of this.floaters) { f.t += dt; f.z += 40 * dt; }
    this.floaters = this.floaters.filter((f) => f.t < 1.3);
  }

  // --- bosses -------------------------------------------------------------------------------

  updateBoss(dt) {
    const b = this.boss, p = this.player;
    b.t += dt;
    b.inv = Math.max(0, b.inv - dt);
    if (b.mode === 'dead') {
      b.dead += dt;
      if (b.dead > 1.6 && this.progress.boss < 1) this.goal('boss', b.x, b.y, 100);
      return;
    }
    b.modeT -= dt;
    b.phase = b.hp < b.hpMax * 0.34 ? 3 : b.hp < b.hpMax * 0.67 ? 2 : 1;
    const speed = this.diff.speed;
    const toward = (sp) => {
      const dx = p.x - b.x, dy = p.y - b.y, dl = Math.hypot(dx, dy) || 1;
      b.vx = (dx / dl) * sp; b.vy = (dy / dl) * sp * 0.8;
      if (Math.abs(dx) > 10) b.face = dx > 0 ? 1 : -1;
    };
    const R = bossRadius(b.id);
    switch (b.id) {
      case 'robovac':
        if (b.mode === 'idle') {
          toward(80 * speed);
          // suck the cat in a little
          const d = dist(b, p);
          if (d < 380 && p.z < 10 && !p.air) { p.vx += ((b.x - p.x) / d) * 260 * dt * speed; p.vy += ((b.y - p.y) / d) * 200 * dt * speed; }
          if (b.modeT <= 0) { b.mode = 'rev'; b.modeT = 0.9; this.emit('sfx', { id: 'rev' }); }
          if (b.phase >= 2 && this.r() < dt * 0.15 && this.vacuums.length < b.phase) { this.vacuums.push({ x: b.x, y: b.y, z: 0, a: this.rand(0, TAU), speed: 100 * speed }); }
        } else if (b.mode === 'rev') {
          b.vx = b.vy = 0;
          b.face = p.x > b.x ? 1 : -1;
          if (b.modeT <= 0) { b.mode = 'charge'; b.modeT = 2.2; const a = Math.atan2(p.y - b.y, p.x - b.x); b.cvx = Math.cos(a) * 620 * speed; b.cvy = Math.sin(a) * 500 * speed; }
        } else if (b.mode === 'charge') {
          b.vx = b.cvx; b.vy = b.cvy;
          if (b.bumped || b.modeT <= 0) { b.mode = 'stunned'; b.modeT = 2.6 / Math.max(0.8, speed * 0.9); this.emit('sfx', { id: 'clang' }); this.emit('shake', { amount: 14 }); this.burst(b.x, b.y, 40, ['#ffd54a', '#ffffff'], 10); }
        } else if (b.mode === 'stunned' || b.mode === 'hurt') {
          b.vx *= 0.8; b.vy *= 0.8;
          if (b.modeT <= 0) { b.mode = 'idle'; b.modeT = 3 - b.phase * 0.5; }
        }
        break;
      case 'barksalot':
        if (b.mode === 'idle') {
          toward(110 * speed);
          if (b.modeT <= 0) {
            if (b.charges >= 2) { b.mode = 'stunned'; b.modeT = 3.2 / speed; b.charges = 0; this.emit('sfx', { id: 'pant' }); }
            else if (this.r() < 0.5) { b.mode = 'attack'; b.modeT = 1.3; this.emit('sfx', { id: 'bigbark' }); b.rung = 0; }
            else { b.mode = 'rev'; b.modeT = 0.8; this.emit('sfx', { id: 'growl' }); }
          }
        } else if (b.mode === 'attack') {
          b.vx = b.vy = 0;
          // bark shock rings: jump over them!
          const n = b.phase + 1;
          const due = Math.floor((1.3 - b.modeT) / (1.2 / n));
          while (b.rung < Math.min(n, due + 1)) { b.rung++; this.rings.push({ x: b.x, y: b.y, r: 40, speed: 380 * speed, max: 900, t: 0, col: '#ffffff' }); this.emit('sfx', { id: 'woof' }); }
          if (b.modeT <= 0) { b.mode = 'idle'; b.modeT = 1.8; }
        } else if (b.mode === 'rev') {
          b.vx = b.vy = 0;
          b.face = p.x > b.x ? 1 : -1;
          if (b.modeT <= 0) { b.mode = 'charge'; b.modeT = 1.4; const a = Math.atan2(p.y - b.y, p.x - b.x); b.cvx = Math.cos(a) * 640 * speed; b.cvy = Math.sin(a) * 500 * speed; b.charges++; }
        } else if (b.mode === 'charge') {
          b.vx = b.cvx; b.vy = b.cvy;
          if (b.bumped || b.modeT <= 0) { b.mode = 'idle'; b.modeT = 1.2; if (b.bumped) this.emit('shake', { amount: 10 }); }
        } else {
          b.vx *= 0.8; b.vy *= 0.8;
          if (b.modeT <= 0) { b.mode = 'idle'; b.modeT = 2.5; }
        }
        if (b.mode === 'charge' && dist(b, p) < R * 0.8 && p.z < 60) this.hurt('boss', b.x, b.y);
        break;
      case 'phantom': {
        // floats; spawns decoy dots, one is real; sweeping beams
        b.vx = Math.cos(b.t * 0.6) * 140 * speed;
        b.vy = Math.sin(b.t * 0.9) * 90 * speed;
        if (b.mode === 'idle' && b.modeT <= 0) {
          b.mode = 'decoys';
          b.modeT = 7;
          const n = 2 + b.phase * 2;
          this.lasers = [];
          for (let i = 0; i < n; i++) { const l = this.newLaser(null); l.decoy = i > 0; l.col = '#ff2a3a'; this.lasers.push(l); }
          this.emit('sfx', { id: 'phantom' });
        } else if (b.mode === 'decoys') {
          if (b.modeT <= 0 || !this.lasers.some((l) => !l.decoy)) { this.lasers = []; b.mode = 'beams'; b.modeT = 2 + b.phase; }
        } else if (b.mode === 'beams') {
          if (this.beams.length < b.phase && this.r() < dt * 2) {
            const a0 = this.rand(0, TAU);
            this.beams.push({ x: b.x, y: b.y + 40, a0, a1: a0 + (this.r() < 0.5 ? 1 : -1) * this.rand(1.2, 2.4), t: 0, warn: 0.8, dur: 1.6 / speed, col: '#ff2a3a' });
            this.emit('sfx', { id: 'beam' });
          }
          if (b.modeT <= 0) { b.mode = 'idle'; b.modeT = 0.6; }
        } else if (b.mode === 'hurt') {
          if (b.modeT <= 0) { b.mode = 'idle'; b.modeT = 0.5; const s = this.freeSpot(150, D - 200); b.x = s.x; b.y = s.y; this.puff(b.x, b.y, 120, '#ff5a6a', 10); }
        }
        // catching the real dot hurts the phantom
        if (b.mode === 'decoys' && p.action === 'pounce') {
          for (const l of this.lasers) {
            if (l.off > 0 || l.hitBy) continue;
            if (this.inReach(l, 0, 58, 50)) {
              l.hitBy = true;
              l.off = 99;
              if (!l.decoy) { this.damageBoss(16 + p.strength * 0.6, l.x, l.y); if (b.mode !== 'dead') { b.mode = 'hurt'; b.modeT = 0.8; } this.lasers = []; }
              else { this.puff(l.x, l.y, 10, '#ff5a6a', 6); this.emit('sfx', { id: 'poof' }); this.floaters.push({ x: l.x, y: l.y, z: 60, text: 'decoy!', t: 0, col: '#ff8a8a' }); }
            }
          }
        }
        break;
      }
      default: {
        // MegaMouse Mk. IX
        if (b.mode === 'idle') {
          toward((60 + b.phase * 25) * speed);
          if (b.modeT <= 0) {
            const roll = this.r();
            if (roll < 0.33) { b.mode = 'attack'; b.modeT = 1.6; b.rung = 0; this.emit('sfx', { id: 'stomp' }); }
            else if (roll < 0.66 || b.phase < 2) { b.mode = 'spawn'; b.modeT = 1.2; }
            else { b.mode = b.phase >= 3 ? 'rev' : 'beams'; b.modeT = b.phase >= 3 ? 0.9 : 2.5; if (b.phase >= 3) this.emit('sfx', { id: 'rev' }); }
          }
        } else if (b.mode === 'attack') {
          b.vx = b.vy = 0;
          if (b.rung < 2 && b.modeT < 1.2 - b.rung * 0.6) { b.rung++; this.rings.push({ x: b.x, y: b.y, r: 60, speed: 420 * speed, max: 1000, t: 0, col: '#ffd54a' }); this.emit('shake', { amount: 12 }); this.emit('sfx', { id: 'stomp' }); }
          // all that stomping overheats the motor: a short window to strike
          if (b.modeT <= 0) { b.mode = 'stunned'; b.modeT = 1.8 / Math.max(0.8, speed); this.emit('sfx', { id: 'clang' }); }
        } else if (b.mode === 'spawn') {
          b.vx = b.vy = 0;
          if (b.modeT <= 0) {
            for (let i = 0; i < 1 + b.phase; i++) this.minions.push({ x: b.x - b.face * 120, y: b.y + this.rand(-60, 60), speed: (140 + this.r() * 60) * speed, life: 9, t0: this.rand(0, 5) });
            this.emit('sfx', { id: 'sproing' });
            b.mode = 'idle'; b.modeT = 2.4;
          }
        } else if (b.mode === 'beams') {
          b.vx *= 0.9; b.vy *= 0.9;
          if (this.beams.length < 2 && this.r() < dt * 2) {
            const a0 = Math.atan2(p.y - b.y, p.x - b.x) - 0.9;
            this.beams.push({ x: b.x + b.face * 60, y: b.y, a0, a1: a0 + 1.8, t: 0, warn: 0.7, dur: 1.3 / speed, col: '#ff2a3a' });
            this.emit('sfx', { id: 'beam' });
          }
          if (b.modeT <= 0) { b.mode = 'idle'; b.modeT = 1.6; }
        } else if (b.mode === 'rev') {
          b.vx = b.vy = 0; b.face = p.x > b.x ? 1 : -1;
          if (b.modeT <= 0) { b.mode = 'charge'; b.modeT = 1.6; const a = Math.atan2(p.y - b.y, p.x - b.x); b.cvx = Math.cos(a) * 560 * speed; b.cvy = Math.sin(a) * 420 * speed; }
        } else if (b.mode === 'charge') {
          b.vx = b.cvx; b.vy = b.cvy;
          if (dist(b, p) < R * 0.7 && p.z < 80) this.hurt('boss', b.x, b.y);
          if (b.bumped || b.modeT <= 0) { b.mode = 'stunned'; b.modeT = 2.4; this.emit('sfx', { id: 'clang' }); this.emit('shake', { amount: 16 }); }
        } else {
          b.vx *= 0.8; b.vy *= 0.8;
          if (b.modeT <= 0) { b.mode = 'idle'; b.modeT = 1.5; }
        }
      }
    }
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.bumped = false;
    const bx = b.x, by = b.y;
    b.x = clamp(b.x, R * 0.6, W - R * 0.6);
    b.y = clamp(b.y, 90, D - 60);
    if (b.x !== bx || b.y !== by) b.bumped = true;
    if (b.id !== 'phantom') {
      b.z = 0;
      const tmp = { x: b.x, y: b.y, z: 0 };
      this.collide(tmp, R * 0.5);
      if (tmp.x !== b.x || tmp.y !== b.y) { b.bumped = true; b.x = tmp.x; b.y = tmp.y; }
      // touching the boss (outside stun) hurts
      if (b.mode !== 'stunned' && b.mode !== 'hurt' && dist(b, p) < R * 0.6 && p.z < 50 && b.id !== 'barksalot') this.hurt('boss', b.x, b.y);
    }
  }

  bossPounce() {
    const b = this.boss, p = this.player;
    if (b.mode === 'dead' || b.inv > 0 || b.id === 'phantom') return;
    const R = bossRadius(b.id);
    if (Math.abs(b.x - p.x) < R && Math.abs(b.y - p.y) < R * 0.6 && p.z < 260) {
      if (p.pounceHit.has(b)) return;
      p.pounceHit.add(b);
      let dmg = 6 + p.strength * 0.45;
      const vulnerable = b.mode === 'stunned';
      if (!vulnerable) dmg *= 0.25;
      if (b.id === 'megamouse') {
        // the wind-up key on its back is the weak spot
        const behind = (p.x - b.x) * b.face < 0;
        if (behind) { dmg *= 2; this.floaters.push({ x: b.x, y: b.y, z: 260, text: 'WEAK SPOT!', t: 0, col: '#ffd54a', big: true }); }
        else if (!vulnerable) dmg *= 1.6;
      }
      this.damageBoss(dmg, p.x, p.y);
      p.vx = -p.vx * 0.5; p.vy = -p.vy * 0.4; p.vz = 380;
      // a stunned boss stays stunned: several hits can land in one window
    }
  }

  damageBoss(dmg, x, y) {
    const b = this.boss;
    b.hp = Math.max(0, b.hp - dmg);
    b.inv = 0.35;
    this.emit('sfx', { id: 'bosshit' });
    this.emit('shake', { amount: 8 });
    this.burst(x, y, 80, ['#ffd54a', '#ff5a6a', '#ffffff'], 14);
    this.addScore(Math.round(dmg * 12), x, y, 120);
    if (b.hp <= 0) {
      b.mode = 'dead';
      b.dead = 0;
      this.lasers = []; this.beams = []; this.rings = []; this.minions = []; this.vacuums = [];
      this.emit('sfx', { id: 'bossdown' });
      this.emit('shake', { amount: 24 });
      for (let i = 0; i < 4; i++) this.burst(b.x + this.rand(-80, 80), b.y, 60 + i * 30, ['#ffd54a', '#ff6fa8', '#53e0ff', '#ffffff'], 18, 320);
    }
  }

  // --- the demo pilot -------------------------------------------------------------------------

  /** Input for the demo mode / autopilot: chase the nearest goal. */
  autopilot() {
    const p = this.player;
    const inp = { mx: 0, my: 0, pounce: false, sprint: false, trick: false, trickN: 0, meow: false };
    if (this.state !== 'play') return inp;
    let best = null, bd = Infinity, kind = '';
    const consider = (e, k, zOk = true) => {
      if (!zOk) return;
      const d = Math.hypot(e.x - p.x, (e.y - p.y) * 1.2);
      if (d < bd) { bd = d; best = e; kind = k; }
    };
    const need = (k) => (this.progress[k] ?? 99) < (this.goals[k] ?? 0);
    if (need('laser') || (this.boss && this.boss.id === 'phantom')) this.lasers.forEach((l) => l.off <= 0 && consider(l, 'laser', l.z < 120));
    if (need('toy')) this.toys.forEach((t) => t.cd <= 0 && consider(t, 'toy', t.z < 110));
    if (need('mouse')) this.mice.forEach((m) => !m.broken && consider(m, 'mouse'));
    if (need('dog')) this.dogs.forEach((d) => d.mode !== 'leave' && consider(d, 'dog'));
    if (need('rival')) this.rivals.forEach((r) => r.yarn && consider(r, 'rival'));
    if (need('mischief')) {
      this.items.forEach((i) => {
        if (i.state !== 'rest') return;
        // on its table already: walk up to it; else line up in front of it
        if (p.onProp === i.prop) consider({ x: i.x - p.face * 30, y: i.y, item: i, on: true }, 'item');
        else if (i.z <= 60) consider({ x: i.x, y: Math.min(D - 30, i.prop.y + i.prop.d / 2 + 22), item: i, on: true }, 'item');
        else {
          // line up on the side of the table we are on, then dash across it
          const back = p.y < i.prop.y && i.y - 150 > 50;
          consider({ x: i.x, y: back ? i.y - 150 : Math.min(D - 30, i.y + 150), item: i }, 'item');
        }
      });
    }
    if (need('trick')) this.humans.forEach((h) => h.request && consider({ x: h.x, y: h.y + 110 }, 'trick'));
    if (need('treat')) this.treats.forEach((t) => !t.got && consider(t, 'treat'));
    if (need('kitten')) {
      const following = this.kittens.filter((k) => k.mode === 'follow' && !k.done).length;
      const free = this.kittens.filter((k) => !k.done && k.mode !== 'follow');
      if (following && (following >= 2 || !free.length)) { best = this.basket; kind = 'basket'; bd = dist(this.basket, p); }
      else free.forEach((k) => consider(k, 'kitten'));
    }
    if (this.boss && this.boss.mode !== 'dead' && this.boss.id !== 'phantom') {
      const b = this.boss;
      const R = bossRadius(b.id);
      if (b.mode === 'stunned' || b.mode === 'hurt') {
        // strike from behind (the megamouse key is there)
        best = { x: b.x - b.face * R * 0.5, y: b.y }; kind = 'boss'; bd = dist(best, p);
      } else if (b.mode === 'rev' || b.mode === 'charge') {
        // step out of the charge line, sideways
        const ax = b.mode === 'charge' ? b.cvx : p.x - b.x, ay = b.mode === 'charge' ? b.cvy : p.y - b.y;
        const al = Math.hypot(ax, ay) || 1;
        const side = (p.x - b.x) * (-ay / al) + (p.y - b.y) * (ax / al) >= 0 ? 1 : -1;
        best = { x: clamp(p.x - (ay / al) * side * 300, 80, W - 80), y: clamp(p.y + (ax / al) * side * 300, 120, D - 60) };
        if (best.x === 80 || best.x === W - 80 || best.y === 120 || best.y === D - 60) best = { x: clamp(p.x + (ay / al) * side * 300, 80, W - 80), y: clamp(p.y - (ax / al) * side * 300, 120, D - 60) };
        kind = 'evade'; bd = dist(best, p);
      } else {
        // keep a safe distance and circle around it
        const a = Math.atan2(p.y - b.y, p.x - b.x) + 0.6;
        best = { x: clamp(b.x + Math.cos(a) * (R + 300), 80, W - 80), y: clamp(b.y + Math.sin(a) * (R + 200), 120, D - 60) };
        kind = 'evade';
        bd = dist(best, p);
      }
    }
    if (!best) { best = { x: W / 2, y: D / 2 }; kind = 'idle'; }
    // lead moving targets a little
    if (kind === 'mouse' && !best.broken) {
      const lead = Math.min(0.45, bd / 700);
      best = { x: best.x + Math.cos(best.a) * best.speed * lead, y: best.y + Math.sin(best.a) * best.speed * 0.8 * lead };
    } else if ((kind === 'dog' || kind === 'rival') && best.vx !== undefined) {
      const lead = Math.min(0.4, bd / 700);
      best = { x: best.x + best.vx * lead, y: best.y + (best.vy || 0) * lead };
    }
    const dx = best.x - p.x, dy = best.y - p.y, dl = Math.hypot(dx, dy) || 1;
    if (dl > 20) { inp.mx = dx / dl; inp.my = dy / dl; }
    inp.sprint = (dl > 260 || (kind === 'mouse' && dl < 320)) && p.stamina > p.staminaMax * 0.45;
    // stuck behind furniture? take a detour for a moment
    const ap = this._ap || (this._ap = { x: p.x, y: p.y, t: 0, detour: 0, dx: 0, dy: 0 });
    ap.t += 1 / 60;
    if (ap.t > 1.5) {
      if (Math.hypot(p.x - ap.x, p.y - ap.y) < 40 && dl > 60 && !p.air) { ap.detour = 0.9; const a = Math.atan2(dy, dx) + (Math.random() < 0.5 ? 1.6 : -1.6); ap.dx = Math.cos(a); ap.dy = Math.sin(a); }
      ap.x = p.x; ap.y = p.y; ap.t = 0;
    }
    if (ap.detour > 0) { ap.detour -= 1 / 60; inp.mx = ap.dx; inp.my = ap.dy; }
    // avoid hazards: sidestep the vacuum and cucumbers
    for (const h of [...this.vacuums, ...this.cucumbers, ...this.minions]) {
      const hd = Math.hypot(h.x - p.x, h.y - p.y);
      if (hd < 110) { inp.mx += (p.x - h.x) / hd * 0.9; inp.my += (p.y - h.y) / hd * 0.9; }
    }
    let ringJump = false;
    for (const r of this.rings) {
      const d = Math.hypot(p.x - r.x, (p.y - r.y) / 0.7);
      const gap = d - r.r;
      // jump through the ring, towards its centre, just before it arrives
      if (gap > 0 && gap < r.speed * 0.16 && !p.air) {
        ringJump = true;
        inp.pounce = true;
        const ddl = Math.hypot(r.x - p.x, r.y - p.y) || 1;
        inp.mx = (r.x - p.x) / ddl; inp.my = (r.y - p.y) / ddl;
      }
    }
    // hop over a sweeping beam just before it reaches us
    for (const bm of this.beams) {
      if (p.air || bm.t < bm.warn - 0.15) continue;
      const at = (tt) => bm.a0 + (bm.a1 - bm.a0) * clamp((tt - bm.warn) / bm.dur, 0, 1);
      const ca = Math.atan2(p.y - bm.y, p.x - bm.x);
      const norm = (v) => { while (v > Math.PI) v -= TAU; while (v < -Math.PI) v += TAU; return v; };
      const d0 = norm(ca - at(bm.t)), d1 = norm(ca - at(bm.t + 0.22));
      if ((d0 <= 0 && d1 >= 0) || (d0 >= 0 && d1 <= 0) || Math.abs(d1) < 0.06) { ringJump = true; inp.pounce = true; }
    }
    if (ringJump) return inp;
    // keep stamina for jumping over shock rings
    if (this.boss && kind !== 'boss') inp.sprint = inp.sprint && p.stamina > 55;
    if (kind === 'trick' && dl < 140) { inp.trick = true; inp.mx = inp.my = 0; }
    else if (kind === 'item' && best.on && Math.abs(best.item.x - p.x) < 50 && dl < 40) { inp.pounce = true; }
    else if (kind === 'item' && !best.on && dl < 34 && !p.air && p.stamina > 16) {
      // dash into it from the front
      const it = best.item, ex = it.x - p.x, ey = it.y - p.y, el = Math.hypot(ex, ey) || 1;
      inp.mx = ex / el; inp.my = ey / el; inp.pounce = true;
    }
    else if (kind === 'boss' && dl < 140) inp.pounce = p.z <= 0 && Math.random() < 0.5;
    else if (kind === 'evade') inp.sprint = p.stamina > 55;
    else if (['laser', 'toy', 'mouse', 'dog', 'rival'].includes(kind) && dl < (kind === 'mouse' || kind === 'rival' ? 380 : 150) && p.stamina > 30) inp.pounce = Math.random() < 0.25;
    if (kind === 'dog' && bd < 260 && Math.random() < 0.01) inp.meow = true;
    return inp;
  }
}
