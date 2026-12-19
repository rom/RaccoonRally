# Raccoon Rally — Architecture

```
┌─────────────────────────── browser ────────────────────────────┐
│  index.html ─ js/main.js (boot, loop, career, demo, films)     │
│     │            │                                             │
│     │   ┌────────┼─────────────┬───────────────┬────────────┐  │
│     │   ▼        ▼             ▼               ▼            ▼  │
│     │ Scene2D  SceneFPV   EatOff/DanceOff  Cutscene      ui.js │
│     │ +Boss    (pseudo-3D)  (mini-games)   (films)   (DOM menus│
│     │   │        │             │               │      and HUD) │
│     │   └────────┴──── art/* (procedural vector drawing) ──────┤
│     │                 audio.js (WebAudio synth)                │
│     │                 input.js (keys, gamepad, touch)          │
│     │                 settings.js / i18n.js (localStorage, JSON)│
│     └── fetch /api/config, /api/scores ───────────┐            │
└───────────────────────────────────────────────────┼────────────┘
                                                    ▼
┌──────────────────── raccoonrally (Go) ─────────────────────────┐
│ cmd/raccoonrally   flags → env → config file → defaults        │
│ internal/config    typed config, validation, -write-config     │
│ internal/server    static files (embedded), API, headers,      │
│                    TLS + SIGHUP reload, HTTP→HTTPS redirect,   │
│                    rate limit, access log                      │
│ internal/scores    top lists per difficulty, atomic JSON file  │
│ internal/sandbox   setuid drop, Landlock, caps, seccomp        │
└────────────────────────────────────────────────────────────────┘
```

## Server (Go)

The only dependency is `golang.org/x/sys`. The whole client is embedded with
`//go:embed all:web` (`embed.go`), so one static binary is all a host needs.

### Start-up sequence

1. Load the configuration. Each layer overrides the one before it: defaults,
   then the JSON file (`-config`), then `RACCOONRALLY_*` environment
   variables, then flags. Validate the result.
2. Open the score store (`<data-dir>/scores.json`). Load the TLS key pair if
   one is configured.
3. Bind the listeners: the main port, plus the optional HTTP→HTTPS redirect
   port.
4. **Sandbox** (Linux, unless `-sandbox=false`):
   - drop to `-user`/`-group` when started as root;
   - disable core dumps and set non-dumpable;
   - set `no_new_privs`;
   - apply Landlock: read-only access to the config and certificates,
     read-write access to the data dir, bind only to the open ports, no TCP
     connect;
   - drop all capabilities;
   - install a seccomp deny list.

   The sandbox applies to every thread, with `AllThreadsSyscall` and
   `SECCOMP_FILTER_FLAG_TSYNC`. That is why the binary is built with
   `CGO_ENABLED=0`.
5. Serve until SIGINT or SIGTERM, then shut down gracefully. On SIGHUP the
   certificate is reloaded in place, so connected players are not dropped.

### HTTP surface

| Path | Purpose |
|---|---|
| `GET /` and the rest of the paths | Embedded static client. HTML is `no-cache`; other files get one hour of cache and an ETag |
| `GET /healthz` | `ok` — liveness check for systemd, load balancers and the arcade launcher |
| `GET /api/config` | Client defaults chosen by the operator (language, difficulty, demo, theme, volumes, launcher URL, …) |
| `GET /api/scores?difficulty=normal&limit=10` | Top list (`difficulty` may be `all`; at most 100 entries) |
| `POST /api/scores` | Submit `{name, score, level, difficulty, raccoon, xp}` → `{accepted, rank, entry}` |

Every response carries a strict CSP (`script-src 'self'; style-src 'self'`,
with no inline code), `nosniff`, `no-referrer`, CORP `same-origin`, a
restrictive `Permissions-Policy`, and HSTS when TLS is on.
`frame-ancestors` is configurable, so a launcher on another origin can embed
the game. Score submissions must be same-origin (checked against `Origin` and
`Sec-Fetch-Site`). They are rate-limited per client IP, honouring
`X-Forwarded-For` only from `-trusted-proxies`, and the body size is capped.
Names are sanitised: control and format characters are removed, and names
are at most 16 runes.

The score file is written atomically: write a temp file, fsync, rename. Each
difficulty keeps `-max-scores` entries.

## Client (browser)

The client is plain ES modules with no build step and no third-party code.
Everything is drawn on one `<canvas>` with the 2D API. Menus and the HUD are
a DOM overlay.

### Rendering

- **Procedural art.** `art/raccoon.js` draws every raccoon from vector parts
  (body, belly, mask, ringed tail, paws, hats, accessories), each frame, from
  a *pose*: lean, stride, squash, arm angles, expression and blink. The same
  goes for humans, animals, the bosses (`art/characters.js`) and props
  (`art/props.js`). Static props are pre-rendered to off-screen sprites at
  2× and blitted.
- **Scenery** (`art/scenery.js`). Painted parallax layers for the seven
  environments, with time of day (dawn, day, dusk, night) and interiors
  (house, shop, garage, shed, cafeteria).
- **Resolution independence.** The world is laid out in logical units with
  the ground at y = 640. `main.js` scales the canvas to the device pixel
  ratio and picks a logical view height of at least 720 units. That gives
  wide views on TVs and on phones held sideways. Portrait screens get a
  letterbox and a hint to rotate.

### Scenes

Each level is a *scene* object with a shared interface:

```js
update(dt, input)   // simulate one frame
render(ctx)         // draw
hud()               // values for the DOM HUD
autopilot(bot, dt)  // fill a virtual input for demo mode
done                // set to { win, reason, base, timeBonus, noDamage, kos, chaos, ... }
music, dispose()
```

- **`game/scene2d.js`**: the side-view engine. It handles player physics,
  climbing, hiding, searching, being stuck, attacks and specials. Enemies
  have vision cones and a patrol, suspicious, chase and flee state machine.
  It runs every 2D mission type. Delayed effects use game-clock timers
  (`later()`), so pausing, slow motion and fast-forward stay deterministic.
  `world2d.js` builds the world from a seeded RNG, and `bosses.js` adds the
  boss state machines.
- **`game/fpv.js`**: a segment-based pseudo-3D road renderer, with curves,
  hills, roadside sprites, obstacles, traffic and pickups. Each vehicle has
  its own cockpit or "hood". The chase and flee missions show a target or a
  pursuer, and flee has a rear-view mirror.
- **`game/minigames.js`**: the eat-off (mash, chew and choke) and the
  dance-off (a rhythm game timed to the music's clock).
- **`game/cutscene.js`**: films made of shots. Each shot has a backdrop, a
  camera move and actors, plus letterbox, fades and subtitles.

### Main loop and career

`main.js` owns `requestAnimationFrame`. It clamps `dt` (so a background tab
doesn't make things jump) and dispatches on `game.mode`: boot, menu, brief,
play, paused, results or film. When a scene sets `done`, `finishScene()`
does the following:

- computes the score;
- awards XP and growth (+3 stamina, +2 strength per win);
- updates the rank and lives;
- saves the run to `localStorage`;
- shows the results.

After level 40, or when the lives run out, the player enters a name and the
score is POSTed to the server. If that fails, it is kept in a local top list.

### Input

`input.js` maps physical inputs to actions: left, right, up, down, jump,
attack, special, interact, sprint, pause. It reads three sources: rebindable
keys, the standard gamepad mapping, and an on-screen stick and buttons shown
on touch devices. Engines ask `down(action)` and `pressed(action)`. A key
that goes down and up within one frame still counts as pressed. Menus are
navigable with arrows, d-pad or stick.

### Audio

`audio.js` is a WebAudio synthesiser:

- a master bus with music and SFX gains and a compressor;
- a step sequencer that builds a track per level from a seed (tempo, scale,
  progression, drums, bass, lead);
- one-shot SFX patches.

Tracks can be *exact*: fixed tempo, no swing. The dance-off uses that and
reads `track.t0` to place the notes.

### i18n

`web/i18n/{en,sv}.json` are flat key→string dictionaries with `{placeholder}`
substitution. A missing Swedish key falls back to English. The help pages
(`web/help/`) are a static bilingual document, generated by
`scripts/gen-help.py`.

### Persistence

The browser keeps everything in `localStorage`:

| Key | Contents |
|---|---|
| `rr.settings` | language, difficulty, theme, keys, volumes, video options |
| `rr.profile` | unlocked levels, best scores, intro seen |
| `rr.run` | the run in progress (for Continue) |
| `rr.localScores` | offline top list fallback |

### Arcade launcher bridge

When the game is framed, *Quit to Arcade* sends
`postMessage({source:'arcade-bridge', type:'exit'})` to the parent. When it
is not framed, the game navigates to `?return=` or `-launcher-url`. See
[ARCADE.md](ARCADE.md).

## Repository layout

```
cmd/raccoonrally/   main package
internal/           config, server, scores, sandbox (+ tests)
web/                the client (embedded)
configs/            example configuration
deploy/             systemd units, SELinux module, AppArmor profile
scripts/            certificates, install, screenshots, help generator
docs/               this documentation and the screenshots
```
