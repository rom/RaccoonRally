// The playable gang, the rival gangs and the boss raccoon. Text (names, bios,
// quips) lives in the i18n files under persona.<id>.*; this file holds looks
// and stats. Stats are 1..10.

export const PERSONAS = [
  {
    id: 'rocco', look: { hat: 'fedora', hatColor: '#4a3b2e', neck: 'chain', chainLetter: 'R', toothpick: true, fur: '#8f9298', seed: 101 },
    stats: { speed: 6, jump: 6, strength: 7, stealth: 6, stamina: 6, handling: 7 }, special: 'tailwhip', voice: 0.9,
  },
  {
    id: 'trixie', look: { hat: 'bandana', hatColor: '#ff4fa3', fur: '#9d928a', seed: 202 },
    stats: { speed: 9, jump: 7, strength: 4, stealth: 7, stamina: 6, handling: 6 }, special: 'dash', voice: 1.35,
  },
  {
    id: 'bruno', look: { hat: 'cap', hatColor: '#2e86de', capLetter: 'B', girth: 1.35, size: 1.1, fur: '#7d7a74', seed: 303 },
    stats: { speed: 4, jump: 4, strength: 10, stealth: 3, stamina: 8, handling: 5 }, special: 'bellyflop', voice: 0.7,
  },
  {
    id: 'whiskerton', look: { monocle: true, neck: 'bowtie', neckColor: '#7b1fa2', fur: '#a4a6ab', seed: 404 },
    stats: { speed: 5, jump: 5, strength: 4, stealth: 6, stamina: 5, handling: 10 }, special: 'gadget', voice: 1.0,
  },
  {
    id: 'ziggy', look: { hat: 'goggles', hairColor: '#33d17a', fur: '#8a8c92', seed: 505 },
    stats: { speed: 8, jump: 10, strength: 5, stealth: 4, stamina: 6, handling: 8 }, special: 'kickflip', voice: 1.15,
  },
  {
    id: 'mags', look: { glasses: true, neck: 'shawl', neckColor: '#8e44ad', bun: true, hairColor: '#e9e4dc', fur: '#b3b0ab', seed: 606 },
    stats: { speed: 5, jump: 5, strength: 5, stealth: 10, stamina: 7, handling: 6 }, special: 'knit', voice: 1.1,
  },
  {
    id: 'pip', look: { hat: 'beanie', propeller: true, hatColor: '#c0392b', hoodie: '#f39c12', size: 0.78, headSize: 1.15, fur: '#9a9da3', seed: 707 },
    stats: { speed: 7, jump: 8, strength: 3, stealth: 9, stamina: 5, handling: 4 }, special: 'squeeze', voice: 1.6,
  },
  {
    id: 'nori', look: { hat: 'headband', hatColor: '#111111', neck: 'belt', neckColor: '#111111', fur: '#6f6a66', seed: 808 },
    stats: { speed: 7, jump: 7, strength: 8, stealth: 8, stamina: 6, handling: 5 }, special: 'tornado', voice: 1.05,
  },
];

export const PERSONA = Object.fromEntries(PERSONAS.map((p) => [p.id, p]));

// Rival gangs: each member gets the gang's bandana colour.
export const GANGS = {
  swamp: { color: '#3f8f3a', fur: '#7f846f', name: 'gang.swamp' },
  dukes: { color: '#7a5a2a', fur: '#7d736a', name: 'gang.dukes' },
  uptown: { color: '#8e44ad', fur: '#a7a3b0', name: 'gang.uptown', shades: true },
  alley: { color: '#c0392b', fur: '#6f7076', name: 'gang.alley' },
};

export function gangLook(gang, i) {
  const G = GANGS[gang] || GANGS.swamp;
  const hats = ['bandana', 'cap', 'beanie', 'bandana', 'headband'];
  return {
    hat: hats[i % hats.length], hatColor: G.color, capLetter: gang[0].toUpperCase(), fur: G.fur,
    shades: G.shades && i % 2 === 0, scar: i % 3 === 1, eyepatch: i % 5 === 3, seed: 900 + i * 17,
    size: 0.92 + (i % 3) * 0.06, girth: 1 + (i % 2) * 0.15,
  };
}

export const BIG_TONY = { hat: 'crown', neck: 'chain', chainLetter: 'T', fur: '#6e6a68', size: 1.9, girth: 1.45, scar: true, toothpick: true, seed: 999 };

// Stat growth per level won (all raccoons): XP, stamina and strength.
export const GROWTH = { stamina: 3, strength: 2 };
export function xpForWin(level, diffMul) { return Math.round((80 + level * 25) * diffMul); }
