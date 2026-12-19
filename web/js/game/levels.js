// The 40 levels. Each level names its environment, its view (2d side view or
// fpv first person), a mission type and the knobs that mission reads. Titles
// and briefings are i18n keys: level.<n>.title / level.<n>.brief.
//
// Mission types
//   2D:  loot chaos brawl race climb escape stuck boss
//   mini: eatoff rhythm
//   FPV: drive chase flee

const L = (n, env, view, type, o = {}) => ({ n, env, view, type, tod: 'day', ...o });

export const LEVELS = [
  L(1, 'woods', '2d', 'loot', { goal: 6, time: 120, tod: 'dawn', enemies: [], food: ['berries', 'marshmallow', 'apple', 'acorn', 'sandwich'], tutorial: true }),
  L(2, 'woods', '2d', 'race', { rivals: 3, gang: 'swamp', time: 90, tod: 'day' }),
  L(3, 'backyard', '2d', 'loot', { goal: 8, time: 120, enemies: ['dad'], food: ['drumstick', 'hotdog', 'burger', 'corn'], tod: 'dusk' }),
  L(4, 'backyard', '2d', 'chaos', { goal: 100, time: 100, enemies: ['homeowner', 'dog'], devices: true }),
  L(5, 'suburbs', 'fpv', 'drive', { vehicle: 'mower', dist: 5200, time: 75 }),
  L(6, 'woods', '2d', 'brawl', { gang: 'swamp', foes: 6, allies: 1, tod: 'dusk' }),
  L(7, 'backyard', '2d', 'stuck', { goal: 6, time: 130, enemies: ['cat'], interior: 'house', traps: ['petdoor', 'jar'], tod: 'night' }),
  L(8, 'dump', 'mini', 'eatoff', { rivals: 3, gang: 'dukes', time: 40 }),
  L(9, 'suburbs', 'fpv', 'chase', { target: 'pizza', dist: 6500, time: 80, vehicle: 'foot' }),
  L(10, 'backyard', '2d', 'boss', { boss: 'brutus', tod: 'dusk' }),
  L(11, 'suburbs', '2d', 'loot', { goal: 10, time: 130, enemies: ['homeowner', 'cat'], interior: 'house', food: ['cake', 'cheese', 'pizza', 'cookie', 'banana'], tod: 'night' }),
  L(12, 'parking', 'fpv', 'drive', { vehicle: 'cart', dist: 6800, time: 80 }),
  L(13, 'suburbs', '2d', 'climb', { height: 1500, prize: 'trophy', tod: 'day' }),
  L(14, 'city', '2d', 'loot', { goal: 10, time: 120, enemies: ['chef', 'chef'], interior: 'shop', food: ['donut', 'cake', 'cookie', 'cheese'], tod: 'night' }),
  L(15, 'school', '2d', 'chaos', { goal: 100, time: 100, enemies: ['janitor', 'kid', 'goose'], devices: true }),
  L(16, 'dump', '2d', 'brawl', { gang: 'dukes', foes: 8, allies: 2, tod: 'dusk' }),
  L(17, 'parking', '2d', 'escape', { interior: 'garage', time: 110, boxes: 7, enemies: ['roomba'], tod: 'night' }),
  L(18, 'city', 'fpv', 'flee', { pursuer: 'sweeper', dist: 7000, time: 85, vehicle: 'foot', tod: 'dawn' }),
  L(19, 'school', 'mini', 'rhythm', { rivals: 1, gang: 'alley', bpm: 108, notes: 48, tod: 'dusk' }),
  L(20, 'suburbs', '2d', 'boss', { boss: 'gary', tod: 'day' }),
  L(21, 'woods', 'fpv', 'chase', { target: 'squirrel', dist: 7600, time: 85, vehicle: 'foot' }),
  L(22, 'city', '2d', 'loot', { goal: 12, time: 120, enemies: ['guard', 'chef', 'pizza'], food: ['taco', 'hotdog', 'fries', 'icecream', 'pizza'], tod: 'dusk' }),
  L(23, 'parking', '2d', 'climb', { height: 1900, prize: 'trophy', tod: 'dusk' }),
  L(24, 'dump', '2d', 'race', { rivals: 4, gang: 'dukes', time: 85 }),
  L(25, 'suburbs', 'fpv', 'drive', { vehicle: 'golf', dist: 8200, time: 85 }),
  L(26, 'backyard', '2d', 'brawl', { gang: 'uptown', foes: 9, allies: 2, tod: 'day' }),
  L(27, 'city', '2d', 'stuck', { goal: 10, time: 120, enemies: ['guard', 'dog'], traps: ['vending', 'jar', 'petdoor'], tod: 'night' }),
  L(28, 'school', '2d', 'loot', { goal: 12, time: 120, enemies: ['janitor', 'teacher'], interior: 'cafeteria', food: ['fries', 'drumstick', 'cookie', 'banana', 'sandwich'] }),
  L(29, 'city', '2d', 'chaos', { goal: 100, time: 95, enemies: ['guard', 'mailman', 'jogger', 'dog'], devices: true, tod: 'day' }),
  L(30, 'dump', '2d', 'boss', { boss: 'tony', tod: 'night' }),
  L(31, 'parking', 'fpv', 'flee', { pursuer: 'tow', dist: 8800, time: 90, vehicle: 'cart', tod: 'night' }),
  L(32, 'woods', 'mini', 'rhythm', { rivals: 1, gang: 'swamp', bpm: 124, notes: 60, tod: 'night' }),
  L(33, 'backyard', '2d', 'escape', { interior: 'shed', time: 100, boxes: 9, enemies: ['roomba', 'roomba'], tod: 'dusk' }),
  L(34, 'city', 'fpv', 'drive', { vehicle: 'icecream', dist: 9800, time: 110, tod: 'dusk' }),
  L(35, 'school', '2d', 'brawl', { gang: 'alley', foes: 12, allies: 3, tod: 'dusk' }),
  L(36, 'dump', 'mini', 'eatoff', { rivals: 3, gang: 'dukes', time: 45, tod: 'night' }),
  L(37, 'city', '2d', 'climb', { height: 2400, prize: 'trophy', tod: 'night' }),
  L(38, 'parking', '2d', 'loot', { goal: 14, time: 120, enemies: ['guard', 'guard', 'driver', 'dog'], food: ['fries', 'burger', 'pizza', 'icecream', 'taco'], tod: 'night' }),
  L(39, 'city', 'fpv', 'chase', { target: 'limo', dist: 10500, time: 100, vehicle: 'golf', tod: 'dusk' }),
  L(40, 'city', '2d', 'boss', { boss: 'robosweeper', mega: true, tod: 'night' }),
];

export const isBoss = (n) => n % 10 === 0;

// Difficulty table. mul scales the score; the other knobs are read by the
// engines.
export const DIFFICULTIES = {
  'super-easy': { mul: 0.5, enemySpeed: 0.55, damage: 0.35, time: 1.6, vision: 0.6, hp: 1.8, ai: 0.5, lives: 5 },
  easy: { mul: 0.75, enemySpeed: 0.75, damage: 0.6, time: 1.3, vision: 0.8, hp: 1.35, ai: 0.7, lives: 4 },
  normal: { mul: 1, enemySpeed: 1, damage: 1, time: 1, vision: 1, hp: 1, ai: 1, lives: 3 },
  hard: { mul: 1.4, enemySpeed: 1.15, damage: 1.35, time: 0.88, vision: 1.2, hp: 0.85, ai: 1.15, lives: 3 },
  'super-hard': { mul: 1.9, enemySpeed: 1.3, damage: 1.7, time: 0.78, vision: 1.4, hp: 0.7, ai: 1.3, lives: 2 },
  insane: { mul: 2.6, enemySpeed: 1.5, damage: 2.2, time: 0.68, vision: 1.65, hp: 0.55, ai: 1.5, lives: 1 },
};
export const DIFF_ORDER = ['super-easy', 'easy', 'normal', 'hard', 'super-hard', 'insane'];
