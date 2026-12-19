// The 40 levels, the six difficulties and the player's progression.
//
// A level is a scene plus goals ("catch 5 laser dots", "knock 4 things off
// the tables"), hazards and a time limit. The cast (humans with laser
// pointers, wands and trick requests, mice, dogs, kittens, rival cats) is
// derived from the goals, so every level is playable by construction.
// Levels 10, 20 and 30 are boss fights, level 40 is the megaboss.

export const GOAL_TYPES = ['laser', 'toy', 'mouse', 'dog', 'kitten', 'rival', 'mischief', 'trick', 'treat', 'boss'];

// seconds of time granted per goal unit (normal difficulty)
const SECS = { laser: 9, toy: 9, mouse: 8, dog: 16, kitten: 13, rival: 11, mischief: 6, trick: 10, treat: 4, boss: 150 };

// [scene, goals, hazards, boss]
const TABLE = [
  ['bedroom', { laser: 4 }, []],
  ['bedroom', { toy: 3, treat: 3 }, []],
  ['alley', { mouse: 4 }, ['puddle']],
  ['cafe', { mischief: 4, trick: 1 }, []],
  ['street', { laser: 5, treat: 5 }, ['car']],
  ['shop', { mouse: 5, mischief: 3 }, []],
  ['school', { trick: 3, toy: 2 }, []],
  ['woods', { dog: 1, treat: 6 }, []],
  ['stairs', { kitten: 3 }, []],
  ['kitchen', { boss: 1 }, [], 'robovac'],
  ['park', { rival: 3, laser: 3 }, []],
  ['alley', { dog: 2, mouse: 3 }, ['puddle']],
  ['cafe', { laser: 6, mischief: 4 }, ['spray']],
  ['library', { mischief: 6 }, ['spray']],
  ['street', { dog: 2, trick: 2 }, ['car']],
  ['bedroom', { kitten: 4, toy: 3 }, []],
  ['woods', { mouse: 6, rival: 2 }, ['cucumber']],
  ['shop', { trick: 4, treat: 8 }, ['vacuum']],
  ['rooftop', { laser: 7 }, ['cucumber']],
  ['street', { boss: 1 }, ['car'], 'barksalot'],
  ['kitchen', { mischief: 8, mouse: 4 }, ['vacuum']],
  ['school', { kitten: 5, toy: 3 }, ['spray']],
  ['park', { dog: 3, laser: 5 }, ['puddle']],
  ['stairs', { rival: 4, mischief: 4 }, ['cucumber']],
  ['library', { laser: 6, trick: 3 }, ['spray']],
  ['alley', { mouse: 8, dog: 2 }, ['puddle', 'cucumber']],
  ['cafe', { trick: 5, mischief: 6 }, ['spray', 'vacuum']],
  ['woods', { kitten: 5, rival: 3 }, ['cucumber']],
  ['shop', { laser: 6, mouse: 6, mischief: 4 }, ['vacuum']],
  ['rooftop', { boss: 1 }, [], 'phantom'],
  ['bedroom', { laser: 6, toy: 4, mischief: 5 }, ['spray']],
  ['street', { dog: 4, kitten: 4 }, ['car']],
  ['kitchen', { trick: 5, mouse: 8 }, ['vacuum', 'cucumber']],
  ['school', { rival: 5, mischief: 8 }, ['spray']],
  ['park', { laser: 8, toy: 5, dog: 2 }, ['puddle', 'vacuum']],
  ['library', { kitten: 6, mischief: 6 }, ['spray', 'cucumber']],
  ['stairs', { dog: 4, mouse: 8 }, ['vacuum']],
  ['alley', { rival: 6, laser: 6 }, ['cucumber', 'puddle']],
  ['rooftop', { laser: 8, rival: 4, dog: 3, trick: 3 }, ['cucumber', 'vacuum']],
  ['lab', { boss: 1 }, [], 'megamouse'],
];

// people who belong in each scene, by role
const CAST = {
  bedroom: ['kid', 'girl', 'grandma'],
  alley: ['punk', 'janitor', 'tourist'],
  cafe: ['barista', 'tourist', 'grandpa'],
  street: ['jogger', 'shopkeeper', 'tourist'],
  shop: ['shopkeeper', 'kid', 'girl'],
  school: ['teacher', 'student', 'kid'],
  woods: ['gardener', 'girl', 'jogger'],
  stairs: ['grandpa', 'grandma', 'student'],
  park: ['jogger', 'kid', 'gardener'],
  kitchen: ['chef', 'grandma', 'kid'],
  library: ['librarian', 'student', 'teacher'],
  rooftop: ['punk', 'scientist', 'student'],
  lab: ['scientist', 'janitor', 'scientist'],
};

export const LEVELS = TABLE.map(([scene, goals, hazards, boss], i) => {
  const n = i + 1;
  let time = 25;
  for (const [k, v] of Object.entries(goals)) time += SECS[k] * v;
  time = Math.round(Math.min(240, time) / 5) * 5;
  const people = CAST[scene];
  const roles = [];
  if (goals.laser) roles.push({ role: 'pointer', who: people[0] });
  if (goals.toy) roles.push({ role: 'wand', who: people[1] });
  if (goals.trick) roles.push({ role: 'trick', who: people[2] });
  if (goals.trick >= 4) roles.push({ role: 'trick', who: people[0] === roles[0]?.who ? people[1] : people[0] });
  if (hazards.includes('spray')) roles.push({ role: 'grump', who: scene === 'library' ? 'librarian' : scene === 'cafe' ? 'barista' : people[(n % 3)] });
  if (!roles.length && !boss) roles.push({ role: 'audience', who: people[n % 3] });
  if (boss && boss !== 'megamouse') roles.push({ role: 'audience', who: people[1] });
  if (boss === 'megamouse') roles.push({ role: 'audience', who: 'scientist' });
  return { n, scene, goals, hazards, boss: boss || null, time, roles, music: boss ? (boss === 'megamouse' ? 'mega' : 'boss') : null, seed: 1000 + n * 37 };
});

export const MAX_LEVEL = LEVELS.length;

/** The difficulty knobs. mult is the score multiplier (same as the server). */
export const DIFFICULTIES = {
  'super-easy': { time: 1.7, speed: 0.65, hearts: 9, dmg: 0.5, evade: 0.3, hazard: 0.5, boss: 0.55, mult: 0.5, lives: 9 },
  easy: { time: 1.35, speed: 0.82, hearts: 7, dmg: 0.75, evade: 0.55, hazard: 0.75, boss: 0.75, mult: 0.75, lives: 9 },
  normal: { time: 1.0, speed: 1.0, hearts: 5, dmg: 1, evade: 0.8, hazard: 1, boss: 1, mult: 1, lives: 9 },
  hard: { time: 0.9, speed: 1.12, hearts: 4, dmg: 1, evade: 1, hazard: 1.2, boss: 1.2, mult: 1.5, lives: 7 },
  'super-hard': { time: 0.8, speed: 1.25, hearts: 3, dmg: 1, evade: 1.15, hazard: 1.45, boss: 1.45, mult: 2, lives: 5 },
  insane: { time: 0.7, speed: 1.4, hearts: 2, dmg: 1, evade: 1.3, hazard: 1.8, boss: 1.75, mult: 3, lives: 3 },
};
export const DIFFICULTY_IDS = Object.keys(DIFFICULTIES);

/** Points per goal unit before the difficulty multiplier. */
export const POINTS = { laser: 500, toy: 450, mouse: 380, dog: 900, kitten: 650, rival: 550, mischief: 320, trick: 450, treat: 60, boss: 8000 };

/** The most points a level can award (normal); the server bound is 60000/level. */
export const LEVEL_CAP = 40000;

// --- progression ----------------------------------------------------------------------

/** Cat ranks by XP. */
export const RANKS = [
  [0, 'rank.kitten'], [400, 'rank.napper'], [1200, 'rank.mouser'], [2500, 'rank.alley'], [4500, 'rank.pouncer'],
  [7500, 'rank.tom'], [11500, 'rank.ninja'], [17000, 'rank.boss'], [24000, 'rank.legend'], [34000, 'rank.laser'],
];

export function rankFor(xp) {
  let r = RANKS[0][1], i = 0;
  RANKS.forEach(([x, k], j) => { if (xp >= x) { r = k; i = j; } });
  const next = RANKS[i + 1] ? RANKS[i + 1][0] : null;
  return { key: r, index: i, next, base: RANKS[i][0] };
}

/** Stats a fresh profile starts with. */
export const BASE_STATS = { xp: 0, stamina: 100, strength: 10, wins: 0 };

/** What winning a level gives (XP comes from the score). */
export function levelUp(stats, score, level) {
  const xp = Math.round(120 + level * 25 + score / 25);
  return { xp: stats.xp + xp, stamina: stats.stamina + 3, strength: stats.strength + 1, wins: stats.wins + 1, gainedXp: xp };
}
