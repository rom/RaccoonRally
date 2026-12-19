# Laser Cats — design and architecture

* [Overview](#overview)
* [Server](#server)
* [Client modules](#client-modules)
* [The world and the two views](#the-world-and-the-two-views)
* [Characters and art](#characters-and-art)
* [Game simulation](#game-simulation)
* [Levels, difficulty and progression](#levels-difficulty-and-progression)
* [Bosses](#bosses)
* [Audio](#audio)
* [Films](#films)
* [Screens, input and responsiveness](#screens-input-and-responsiveness)
* [Internationalisation](#internationalisation)
* [Arcade launcher integration](#arcade-launcher-integration)
* [Testing](#testing)

## Overview

```
 browser                                         lasercats (Go, one static binary)
 ┌───────────────────────────────────────────┐   ┌───────────────────────────────────┐
 │ index.html + css/app.css (DOM: menus, HUD)│   │ embedded web/ (go:embed)          │
 │ js/main.js   screens, loop, runs, demo    │◀──│ GET /            static files     │
 │ js/game.js   simulation (no drawing)      │   │ GET /healthz     liveness         │
 │ js/render.js 2D / 3D canvas renderer      │──▶│ GET /api/config  client defaults  │
 │ js/art/*     vector art (cats, people…)   │   │ GET/POST /api/scores  Top 10      │
 │ js/audio.js  WebAudio music + effects     │   │ data/scores.json (atomic writes)  │
 │ js/cutscene.js films                      │   │ sandbox: Landlock, seccomp, caps  │
 │ localStorage: settings, profile, run      │   └───────────────────────────────────┘
 └───────────────────────────────────────────┘
```

The whole game runs in the browser. The server serves the client, hands
out a few defaults and keeps the Top 10. There are no images, audio files
or third-party libraries in the client: every character, scene and sound
is generated at run time from code (canvas 2D vector drawing and WebAudio
synthesis), which keeps the download small (well under 1 MB with the two
self-hosted OFL fonts) and the art resolution independent — it is as sharp
on a 4K TV as on a phone.

## Server

`cmd/lasercats` wires together:

| Package | Role |
| --- | --- |
| `internal/config` | defaults → JSON file (with `//` comments) → `LASERCATS_*` environment → flags; validation, `-check-config`, `-print-config` |
| `internal/server` | HTTP handlers, security headers and CSP, rate limits (token buckets per client, `X-Forwarded-For` only from trusted proxies), same-origin checks for writes, TLS with SIGHUP reload, HTTP→HTTPS redirect port with an ACME webroot |
| `internal/store` | the Top 10 per difficulty, name cleaning, atomic `scores.json` writes |
| `internal/rules` | shared game constants: difficulties with score multipliers, cats, themes, 40 levels, plausibility limit of a score (60 000 × level × multiplier) |
| `internal/sandbox` | Linux confinement after the listeners are open: user switch, no_new_privs, dropping all capabilities, Landlock (file system and TCP bind), seccomp-bpf deny list, no core dumps |
| `web` | `go:embed` of the client |

Hardening outside the binary (systemd unit, SELinux module, AppArmor
profile, install scripts) is described in [SECURITY.md](SECURITY.md).

## Client modules

| Module | Responsibility |
| --- | --- |
| `main.js` | boot, configuration, screens (title, cat select, levels, Top 10, settings, help, level card, pause, results), the frame loop, runs and lives, demo / attract mode, films, HUD, score submission |
| `game.js` | the simulation of one level: player physics, goals, actors, hazards, bosses, scoring, stars; emits events (`sfx`, `shake`, `goaldone`, `end`); `autopilot()` drives the demo |
| `render.js` | draws a `Game` in 2D or 3D: background textures, depth-sorted actors, particles, lighting, weather, floating texts, countdown |
| `art/paint.js` | drawing helpers (shapes, gradients, outlined text, colour maths) |
| `art/cats.js` | the cat rig: 8 breeds × 19 actions, moods, hats, collars, kittens |
| `art/critters.js` | dogs (7 breeds), mice, laser dot, wand toys, yarn, treats, cucumbers, puddles, vacuums, cars, breakable items, spray |
| `art/humans.js` | 16 people with actions (point, dangle, clap, spray, angry, …) and speech bubbles |
| `art/scenes.js` | 13 scenes: wall, floor and props (furniture with walkable tops and item slots) |
| `art/bosses.js` | the four bosses with their modes and damage states |
| `levels.js` | the 40 levels, difficulty table, points, ranks, level-up rule |
| `audio.js` | procedural music per level and synthesized sound effects |
| `cutscene.js` | intro film, boss intros, ending, cover poster |
| `i18n.js` | English and Swedish texts, level names, DOM translation |
| `input.js` | keyboard (rebindable), gamepad, touch joystick and buttons, menu navigation |
| `settings.js` | player settings in `localStorage` |
| `profile.js` | XP, stamina, strength, wins, unlocked levels, stars, the current run, local scores |
| `api.js`, `arcade.js` | server API and arcade launcher helpers |

Logic and drawing are separated: `Game` never touches a canvas, so the
same simulation drives the 2D and 3D views, the demo, the attract-mode
background behind the menus, and the headless test harness.

## The world and the two views

A level is a box: `x` from 0 to 1800 (left → right), `y` from 0 to 900
(back wall → front), `z` up. The back wall is 560 high. Props (beds,
tables, counters, shelves, benches, crates, trees…) have a footprint and a
height; the cat can jump on top of them (`prop.h`), and breakable items sit
in slots on their tops.

* **2D view** — a ¾ view: screen `y = wall + y·0.56 − z`. The wall and
  floor are painted once per level into offscreen textures
  (`Renderer.prepare`), at a resolution matched to the canvas, and blitted
  each frame. The camera follows the cat horizontally and, on narrow
  screens, vertically.
* **3D view** — a pinhole camera behind and above the room
  (`f = 0.95·height`, 340 units high, 640 behind the cat). The floor is
  texture-mapped with horizontal scan strips (one `drawImage` per strip,
  scaled by depth); the back wall is a screen-parallel plane; the side
  walls are vertical slices of the wall texture, so the room continues
  around the corners. Characters are billboards scaled by `f / depth` and
  sorted back to front. The camera never looks past the front edge of the
  floor.

`Renderer.project(x, y, z)` is the only place that knows which view is
active; everything else asks it for screen positions and scale.

## Characters and art

All characters are drawn with layered vector shapes, outlines, gradients
and highlights — no sprites. The cat rig in `cats.js`:

* a body (torso, belly, tail with a spring), head (ears, eyes with pupils
  that follow a target, whiskers, mouth shapes), and four legs computed in
  world space so feet stay planted while the body bends;
* breed specs: fur, belly, muzzle and eye colours and a pattern (tabby,
  mackerel, tuxedo, points, calico patches, sheen, odd eyes for the white
  cat), plus small speed / stamina / strength differences;
* actions: idle, walk, run, sprint, crouch, pounce, swat, sit, beg, meow,
  roll, backflip, high-five, celebrate, dance, hurt, startled, tired,
  sleep; moods (happy, angry, smug, hunt, sad) change eyes and mouth;
* extras: collar colour, hats (bow, party hat, bandana, shades, crown) and
  a kitten variant.

Humans, dogs and bosses use the same approach. Scenes are painted with
procedural detail (brick bonds, tiles, wood grain, foliage, rain, falling
leaves, neon signs) from a seeded random generator, so every level has its
own variation of its scene.

## Game simulation

`Game.update(dt, input)` runs at the display frame rate with `dt` capped
at 50 ms. States: `intro` (countdown, the world idles) → `play` → `won` /
`lost` (the cat celebrates or sulks while the results appear).

* **Player:** acceleration and friction, sprint (uses stamina), pounce (a
  dashing jump; costs stamina; catches things in the air, lands on props,
  swats breakables; a light aim assist shortens the leap to land on a
  mouse, dot, dog or rival lying roughly in the pounce direction), meow (calls kittens, unnerves dogs), tricks (play the
  trick a nearby human asks for; keys 1–4 choose one). Stamina regenerates
  faster while resting.
* **Actors:** laser pointers (a human aims at a target that jumps around
  surfaces; the dot dodges near the cat depending on difficulty), wand toys
  on swinging strings, wind-up mice that flee, dogs with *nerve* that
  bark, chase and finally run, kittens that follow and must be delivered,
  rival cats that carry yarn and chase back, grumpy humans with spray
  bottles, robot vacuums, cucumbers that make the cat jump out of its fur,
  puddles, and cars on the street.
* **Scoring:** points per goal type × difficulty multiplier, a combo
  multiplier for quick successive catches, time and heart bonuses, and a
  cap per level so that a score is always within what the server accepts.
* **Stars:** 3 with no heart lost and ≥ 30 % time left, 2 with ≥ 15 % time
  left or at most one heart lost, else 1.

The demo autopilot picks the nearest unfinished goal, sidesteps hazards,
jumps over shock rings, circles bosses and strikes when they are stunned
— good enough to win the boss levels on its own, so the attract mode looks
like real play.

## Levels, difficulty and progression

`levels.js` holds a table of 40 levels: scene, goals and hazards. Time,
cast (who points the laser, who dangles the wand, who wants tricks, who
sprays) and music are derived from it. Levels 10, 20 and 30 are boss
levels and level 40 is the megaboss.

| Difficulty | Time | Speed | Hearts | Lives | Hazards | Boss HP | Score × |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Super easy | 1.7× | 0.65× | 9 | 9 | 0.5× | 0.55× | ½ |
| Easy | 1.35× | 0.82× | 7 | 9 | 0.75× | 0.75× | ¾ |
| Normal | 1× | 1× | 5 | 9 | 1× | 1× | 1 |
| Hard | 0.9× | 1.12× | 4 | 7 | 1.2× | 1.2× | 1½ |
| Super hard | 0.8× | 1.25× | 3 | 5 | 1.45× | 1.45× | 2 |
| Insane | 0.7× | 1.4× | 2 | 3 | 1.8× | 1.75× | 3 |

Winning a level adds XP (from the score and the level number), **+3
stamina** and **+1 strength**, and unlocks the next level. Ranks: Kitten,
Napper, Mouser, Alley cat, Pouncer, Top cat, Ninja cat, Boss cat, Legend,
Laser master.

## Bosses

| Level | Boss | Scene | How to beat it |
| --- | --- | --- | --- |
| 10 | Robo-Vac 3000 | kitchen | it sucks you in and charges; dodge so it hits a wall, then pounce while it is dizzy; later it releases mini vacuums |
| 20 | Sir Barksalot | street | barks shock rings (jump over them) and charges; after two charges he is out of breath |
| 30 | The Red Phantom | rooftop | a laser with no human: only one of the dots is real; sweeping beams in between |
| 40 | MegaMouse Mk. IX | laser lab | stomps shock waves, releases wind-up minions, fires beams and charges; it overheats after stomping, and the wind-up key on its back is a weak spot |

Bosses have three phases by remaining health; their HP bar is in the HUD.

## Audio

`audio.js` builds everything with WebAudio, so there are no audio files.

* **Music:** each scene has a style (lullaby, funk, jazz, pop, bossa,
  march, folk, swing, tango, baroque, synth, boss, mega). From the style
  and the level's seed it picks tempo, key, chord progression and two
  melodic phrases arranged in a form (AABA, ABAB…), and plays pad chords,
  bass (walking bass for jazz and swing), arpeggios and drums from pattern
  strings, scheduled ahead with a look-ahead timer. Every level has its
  own tune; the menus, films, bosses and the megaboss have their own.
* **Effects:** about 50 synthesized effects (meows from a sawtooth through
  a moving band-pass "formant", barks, squeaks, sproings, crashes, the
  laser zap, applause, boss sounds …) triggered by the simulation's
  events.
* A compressor and a small convolution reverb sit on the master bus;
  master, music and effect volumes and mute are in the settings. Audio
  starts after the first user gesture, as browsers require.

## Films

`cutscene.js` plays short films drawn live with the game's own art: the
intro (five shots, from the street to the logo), an intro card for each
boss with a tip, and the ending after level 40. Shots use the scenes as
stages with a camera (zoom and focus), letterbox bars, captions from the
translation tables and fades between shots. Any key or tap skips a shot;
Esc or *Skip* skips the film.

## Screens, input and responsiveness

Menus, HUD and dialogs are HTML/CSS over the canvas (sharp text,
accessibility, focus handling). The canvas is sized to the device pixel
ratio × quality, within a pixel budget per quality level (Low 720p, Medium 1080p, High 1440p, Ultra 4K); background textures are
rebuilt when the canvas grows a lot. Root font size follows `vmin`, so the
interface scales from a phone to a 4K TV; small or landscape-phone screens
get compact layouts and safe-area insets. Touch devices get an on-screen
joystick and four buttons; gamepads work everywhere (menus included).
Themes are CSS variable sets on `<body data-theme>`; the accent and HUD
colours can be overridden. Reduced motion is honoured both from the OS
setting and from the game setting.

The page uses no inline scripts or styles, so it runs under the strict
Content-Security-Policy the server sends.

## Internationalisation

`i18n.js` contains English and Swedish dictionaries (same keys; `tests/game.test.mjs`
checks it), 40 level names per language and helpers to fill
placeholders. DOM elements carry `data-i18n` / `data-i18n-attr`. The
language is detected from the browser on the first visit and can be
switched on the title screen or in Settings. Adding a language means
adding one dictionary and one list of level names.

## Arcade launcher integration

* `deploy/arcade/catalog-entry.json` describes the game for
  [arcadelauncher](https://github.com/rom/arcadelauncher): command and
  arguments (`-listen {address} -port {port} -data-dir {data}
  -trusted-proxies …`), `/healthz`, the high score endpoints, controls,
  the key map for the launcher's virtual pad, and the cover
  `laser-cats.jpg`.
* `arcade.js` detects being framed, shows *Exit to arcade* on the title
  screen and leaves with the same `postMessage` the launcher's bridge uses
  (`{source: 'arcade-bridge', type: 'exit'}`); holding Esc in the launcher
  also works.
* Score submissions are JSON with a top-level `score`, which the bridge
  reads to show its round-over panel.

## Testing

* `go test ./...` — configuration, rules, store, server (headers, limits,
  validation) and sandbox tests.
* `make check-js` — `node --check` on every client module.
* `make test-js` (`node tests/game.test.mjs`) — the simulation runs
  headless in Node: it checks that English and Swedish have the same keys
  and 40 level names, and that the demo autopilot wins **every one of the
  40 levels**, bosses included, on Normal with the stats a player has when
  reaching that level. This catches unwinnable levels, actors stuck in
  furniture and balance regressions.
* The art is reviewed with Playwright screenshots in both views and at
  phone, desktop and 4K sizes (the images in `docs/images/`).
