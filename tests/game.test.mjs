// Headless checks of the client logic (run with: node tests/game.test.mjs).
// - English and Swedish have the same keys and 40 level names each.
// - Every level can be built, and the demo autopilot wins every level
//   (bosses included) on normal difficulty with the stats a player would
//   have when reaching it.
globalThis.document = { documentElement: {} };
const { _dicts, _levelNames } = await import('../web/js/i18n.js');
const { Game } = await import('../web/js/game.js');
const { LEVELS } = await import('../web/js/levels.js');

let failed = 0;
const check = (ok, msg) => { if (!ok) { failed++; console.error('FAIL', msg); } };

const en = Object.keys(_dicts.en), sv = Object.keys(_dicts.sv);
check(en.every((k) => k in _dicts.sv), 'Swedish lacks: ' + en.filter((k) => !(k in _dicts.sv)).join(', '));
check(sv.every((k) => k in _dicts.en), 'English lacks: ' + sv.filter((k) => !(k in _dicts.en)).join(', '));
check(_levelNames.en.length === LEVELS.length && _levelNames.sv.length === LEVELS.length, 'level names');

const only = process.argv[2] ? process.argv[2].split(',').map(Number) : null;
for (const L of LEVELS) {
  if (only && !only.includes(L.n)) continue;
  let won = false, state = '', secs = 0;
  // a couple of seeds: the autopilot is a heuristic, one unlucky run is fine
  for (const seed of [0, 1, 2]) {
    const g = new Game({ level: L.n, difficulty: 'normal', breed: 'ginger', stats: { stamina: 100 + 3 * (L.n - 1), strength: 10 + (L.n - 1) }, demo: true, seed });
    const steps = Math.ceil((g.timeLeft + 2) * 60);
    for (let i = 0; i < steps && (g.state === 'intro' || g.state === 'play'); i++) { g.update(1 / 60, g.autopilot()); g.events.length = 0; }
    state = g.state; secs = Math.round(g.t);
    if (g.state === 'won') { won = true; break; }
  }
  check(won, `level ${L.n} (${L.scene}${L.boss ? ', boss ' + L.boss : ''}) not won by the autopilot: ${state} after ${secs}s`);
  if (won) console.log(`ok   level ${String(L.n).padStart(2)} ${L.scene}${L.boss ? ' [' + L.boss + ']' : ''} in ${secs}s`);
}
if (failed) { console.error(`${failed} check(s) failed`); process.exit(1); }
console.log('all checks passed');
