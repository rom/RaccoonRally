// Builds the world for a 2D level: props (with platforms, hiding places,
// search spots, devices and climbables), food, enemies and the exit, from the
// level definition and a seed.

import { rng } from '../util.js';
import { PROPS } from '../art/props.js';
import { GROUND } from '../art/scenery.js';

const SETS = {
  woods: [['tree', 3], ['pine', 3], ['log', 3], ['rock', 2], ['bush', 3], ['tent', 1], ['campfire', 1], ['picnic', 2], ['bags', 1]],
  backyard: [['fence', 3], ['grill', 2], ['picnic', 2], ['gnome', 3], ['pot', 3], ['bush', 2], ['trashcan', 3], ['sprinkler', 2], ['tree', 1], ['crate', 1], ['swing', 1]],
  suburbs: [['trashcan', 4], ['mailbox', 2], ['car', 3], ['bush', 3], ['hydrant', 2], ['tree', 2], ['fence', 2], ['gnome', 2], ['sprinkler', 1], ['lamp', 1]],
  city: [['trashcan', 3], ['dumpster', 3], ['bench', 2], ['lamp', 2], ['hydrant', 2], ['car', 2], ['cone', 2], ['bags', 3], ['crate', 2], ['vending', 1]],
  parking: [['car', 6], ['cone', 3], ['cart', 3], ['tires', 2], ['lamp', 2], ['trashcan', 2], ['bags', 2]],
  dump: [['junk', 4], ['tires', 3], ['bags', 4], ['dumpster', 2], ['crate', 2], ['box', 2], ['log', 1]],
  school: [['bench', 2], ['trashcan', 3], ['bleachers', 1], ['slide', 1], ['bus', 1], ['cone', 2], ['bags', 2], ['bush', 2], ['hoop', 1]],
  house: [['table', 3], ['counter', 3], ['fridge', 2], ['shelf', 2], ['box', 2], ['pot', 2]],
  garage: [['shelf', 3], ['box', 4], ['crate', 3], ['tires', 2], ['car', 1], ['ladder', 1]],
  shop: [['shelf', 5], ['counter', 2], ['box', 3], ['crate', 2], ['vending', 1]],
  cafeteria: [['table', 4], ['counter', 3], ['shelf', 1], ['trashcan', 2], ['box', 2]],
  shed: [['box', 4], ['crate', 3], ['shelf', 2], ['ladder', 1], ['pot', 2]],
};

function weighted(r, set) {
  const tot = set.reduce((a, [, w]) => a + w, 0);
  let k = r() * tot;
  for (const [n, w] of set) { k -= w; if (k <= 0) return n; }
  return set[0][0];
}

export function makeProp(name, x, v = 0, extra = {}) {
  const d = PROPS[name];
  return { name, x, y: GROUND, v, w: d.w, h: d.h, def: d, ...extra };
}

// derive collision data from props
export function propGeometry(props) {
  const plats = [], climbs = [];
  for (const p of props) {
    const d = p.def;
    if (d.solid === 'top') plats.push({ x: p.x - p.w / 2 + 4, w: p.w - 8, y: p.y - p.h * (d.topY || 1), prop: p });
    if (d.climb) {
      if (p.name === 'tree' || p.name === 'pine') {
        climbs.push({ x: p.x, y0: p.y - p.h * (d.top || 0.6), y1: p.y, prop: p });
        plats.push({ x: p.x - p.w * 0.35, w: p.w * 0.7, y: p.y - p.h * (d.top || 0.6) + 6, prop: p, leafy: true });
      } else climbs.push({ x: p.x + (p.name === 'lamp' ? 0 : 0), y0: p.y - p.h + 10, y1: p.y, prop: p });
    }
  }
  return { plats, climbs };
}

export function buildWorld(level, seed) {
  const r = rng(seed);
  const env = level.interior || level.env;
  const set = SETS[env] || SETS.woods;
  const W = {
    width: 3600, props: [], food: [], enemies: [], pickups: [], exit: null, decor: [], traps: [], boxes: [],
    interior: level.interior || null,
  };
  const type = level.type;
  if (type === 'brawl') W.width = 2200;
  if (type === 'boss') W.width = 1900;
  if (type === 'race') W.width = 5200;
  if (type === 'escape') W.width = 2600;
  if (type === 'chaos') W.width = 3400;
  if (type === 'loot' || type === 'stuck') W.width = 3400 + (level.goal || 8) * 80;
  if (type === 'climb') W.width = 1600;

  if (type === 'climb') return buildClimb(level, r, W);

  // props along the level
  let x = 380;
  const end = W.width - 380;
  while (x < end) {
    let name = weighted(r, set);
    if (type === 'boss' || type === 'brawl') { if (['car', 'house', 'bus', 'junk', 'tree', 'pine', 'swing', 'slide', 'bleachers', 'hoop'].includes(name)) name = 'crate'; }
    const p = makeProp(name, x + PROPS[name].w / 2, r.int(0, 7));
    if (p.def.search) p.contains = r() < 0.5 ? 'food' : 'junk';
    if (name === 'sprinkler') p.on = false;
    W.props.push(p);
    x += PROPS[name].w + 70 + r() * (type === 'boss' ? 420 : 220);
  }
  // keep boss arenas tidy: just a few crates
  if (type === 'boss') W.props = W.props.filter((p, i) => i % 2 === 0).slice(0, 4);

  const { plats } = propGeometry(W.props);
  const foodKinds = level.food || ['pizza', 'donut', 'apple', 'cookie', 'hotdog'];
  const placeFood = (n) => {
    for (let i = 0; i < n; i++) {
      const kind = r.pick(foodKinds);
      const onPlat = plats.length && r() < 0.45;
      if (onPlat) { const p = r.pick(plats); W.food.push({ kind, x: p.x + 10 + r() * Math.max(10, p.w - 20), y: p.y - 26 }); }
      else W.food.push({ kind, x: 300 + ((i + r()) / n) * (W.width - 700), y: GROUND - 26 - (r() < 0.25 ? 90 : 0) });
    }
  };
  if (type === 'loot' || type === 'stuck') placeFood(Math.ceil((level.goal || 8) * 1.6));
  else if (type === 'chaos' || type === 'race') placeFood(8);
  else if (type === 'escape') placeFood(5);

  // enemies
  const ek = level.enemies || [];
  ek.forEach((kind, i) => {
    const ex = 700 + ((i + 0.5) / ek.length) * (W.width - 1100);
    W.enemies.push(enemyOf(kind, ex, r));
  });
  // extra patrollers for long loot levels on higher levels
  if ((type === 'loot' || type === 'stuck') && level.n > 20 && ek.length) W.enemies.push(enemyOf(ek[0], W.width - 900, r));

  // traps for "stuck" levels
  if (level.traps) {
    level.traps.forEach((tk, i) => {
      const tx = 900 + ((i + 0.5) / level.traps.length) * (W.width - 1600);
      if (tk === 'petdoor') W.props.push(makeProp('petdoor', tx, 0, { trap: 'petdoor' }));
      if (tk === 'vending') W.props.push(makeProp('vending', tx, 0, { trap: 'vending' }));
      if (tk === 'jar') W.pickups.push({ kind: 'jar', x: tx, y: GROUND - 20 });
    });
  }
  // power-ups
  if (type !== 'boss') {
    W.pickups.push({ kind: r() < 0.5 ? 'skateboard' : 'blower', x: 900 + r() * 600, y: GROUND - 20 });
    W.pickups.push({ kind: 'heart', x: W.width * 0.6 + r() * 300, y: GROUND - 30 });
  } else {
    W.pickups.push({ kind: 'heart', x: 300, y: GROUND - 30, respawn: 22 });
    W.pickups.push({ kind: 'heart', x: W.width - 300, y: GROUND - 30, respawn: 26 });
  }

  if (type === 'escape') {
    // boxes to search; one has the key
    const boxes = W.props.filter((p) => p.def.search);
    while (boxes.length < (level.boxes || 6)) { const bx = 400 + r() * (W.width - 900); const b = makeProp('box', bx, r.int(0, 3)); W.props.push(b); boxes.push(b); }
    boxes.forEach((b) => { b.contains = r() < 0.4 ? 'food' : 'junk'; });
    r.pick(boxes.slice(Math.floor(boxes.length / 3))).contains = 'key';
    W.exit = { x: W.width - 160, kind: 'door', locked: true };
    W.props.push(makeProp('door', W.width - 160, 0, { exitDoor: true }));
  } else if (type === 'race') {
    W.exit = { x: W.width - 220, kind: 'finish' };
  } else if (type === 'loot' || type === 'stuck') {
    W.exit = { x: W.width - 170, kind: W.interior ? 'window' : 'den' };
  }
  if (W.interior && type !== 'escape') W.props.push(makeProp('door', 140, 1, { entry: true }));
  W.props.sort((a, b) => (a.def.solid === 'top') - (b.def.solid === 'top'));
  return W;
}

export function enemyOf(kind, x, r) {
  const humans = ['homeowner', 'dad', 'mailman', 'chef', 'guard', 'kid', 'jogger', 'janitor', 'teacher', 'pizza', 'gary', 'mayor', 'driver'];
  const base = { x, y: GROUND, vx: 0, vy: 0, dir: r() < 0.5 ? -1 : 1, home: x, range: 260 + r() * 200, alert: 0, state: 'patrol', t: r() * 10, stun: 0, cd: 0, hp: 3 };
  if (humans.includes(kind)) return { ...base, type: 'human', kind, w: 50, h: 200, speed: kind === 'kid' ? 140 : 105, chase: kind === 'jogger' ? 300 : 250, vision: kind === 'guard' ? 420 : 340, dmg: 14 };
  if (kind === 'goose') return { ...base, type: 'bird', kind: 'goose', w: 50, h: 70, speed: 80, chase: 270, vision: 360, dmg: 8 };
  if (kind === 'roomba') return { ...base, type: 'roomba', kind, w: 60, h: 18, speed: 95, chase: 95, vision: 0, dmg: 6, range: 400 };
  const animals = { dog: [90, 320, 300, 12], cat: [65, 210, 220, 8], chihuahua: [110, 300, 260, 6], poodle: [80, 280, 280, 9], retriever: [90, 330, 300, 11], dachshund: [80, 270, 260, 9] };
  const a = animals[kind] || animals.dog;
  return { ...base, type: 'animal', kind, w: 70, h: 60, speed: a[0], chase: a[1], vision: a[2], dmg: a[3], range: kind === 'cat' ? 180 : base.range };
}

function buildClimb(level, r, W) {
  const H = level.height || 1500;
  W.vertical = true;
  W.height = H;
  const env = level.env;
  W.tower = env === 'city' ? 'scaffold' : env === 'parking' ? 'cars' : 'drainpipe';
  const cx = W.width / 2;
  W.climbs = [{ x: cx, y0: GROUND - H - 40, y1: GROUND }];
  W.ledges = [];
  let y = GROUND - 150, side = 1;
  while (y > GROUND - H + 60) {
    W.ledges.push({ x: cx + side * (60 + r() * 90) - 90, w: 180, y });
    if (r() < 0.6) W.food.push({ kind: r.pick(['acorn', 'cookie', 'donut', 'apple']), x: cx + side * 150, y: y - 26 });
    y -= 140 + r() * 60;
    side = -side;
  }
  W.ledges.push({ x: cx - 120, w: 240, y: GROUND - H, top: true });
  W.prize = { kind: level.prize || 'trophy', x: cx + 60, y: GROUND - H - 30 };
  // hazards: crows that swoop and falling junk
  const nh = 2 + Math.floor(level.n / 12);
  for (let i = 0; i < nh; i++) W.enemies.push({ type: 'bird', kind: 'crow', x: cx + (i % 2 ? 500 : -500), y: GROUND - 300 - i * (H / nh), baseY: GROUND - 300 - i * (H / nh), dir: i % 2 ? -1 : 1, state: 'fly', t: i * 1.7, w: 40, h: 30, speed: 140, dmg: 8, stun: 0, alert: 0, hp: 1, cd: 0 });
  W.exit = null;
  return W;
}
