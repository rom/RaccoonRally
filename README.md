# Raccoon Rally

**Sneaky raccoons. Stolen snacks. Total chaos.**

While the humans are at work, the raccoons of Lower Pinewood hold the **Raccoon Rally**: forty jobs, one champion. Raid backyards, bakeries and dumpsters. Fight rival gangs, race through the woods and climb things you really shouldn't. Steal a lawnmower, a shopping cart or an ice cream truck. Get stuck in cat doors. Out-eat the Dumpster Dukes and out-dance the Alley Cats. Somewhere along the way, defeat a bulldog, the HOA, the King of the Dump and the Mayor's RoboSweeper 9000.

![Title screen](docs/images/title.jpg)

Raccoon Rally is a browser game served by a single, hardened Go binary. Everything the game draws and plays (characters, animations, backgrounds, films, music and sound effects) is generated in the browser by code. There are no image or audio files.

| | |
|---|---|
| ![Snack heist in the backyard](docs/images/loot-backyard.jpg) | ![First-person pizza chase](docs/images/fpv-chase-pizza.jpg) |
| *Snack heist (2D): sneak past Dad at the barbecue* | *First person: chase the pizza scooter on foot* |
| ![Gang fight at the dump](docs/images/brawl-dump.jpg) | ![Ice cream truck joyride](docs/images/fpv-icecream.jpg) |
| *Gang fight with the Dumpster Dukes* | *Joyride in a stolen ice cream truck* |
| ![The Great Eat-Off](docs/images/eat-off.jpg) | ![Dance-off](docs/images/dance-off.jpg) |
| *Mini-game: the Great Eat-Off* | *Mini-game: a dance-off synced to the level's music* |
| ![Boss: Big Tony](docs/images/boss-tony.jpg) | ![Mega boss: RoboSweeper 9000](docs/images/megaboss-robosweeper.jpg) |
| *Boss: Big Tony, King of the Dump* | *Mega boss: the RoboSweeper 9000 (and the Mayor)* |

## Features

- **Eight raccoons with very different personas.** Rocco, the fedora-wearing boss of the bins. Trixie, the speed bandit. Bruno, who gets stuck in cat doors on purpose. Sir Whiskerton, the monocled engineer. Ziggy, the skate punk. Granny Mags, the silent knitter. Pip, the tiny menace. Nori, the trash ninja. Each has its own stats and a special move.
- **40 levels in seven settings:** woods, backyard, city dump, suburbs, downtown, parking lot and behind the school. Day, dusk, night and dawn, plus house, garage, shop, cafeteria and shed interiors.
- **Thirteen mission types:**
  - Snack heists, sticky situations (pet doors, cookie jars, vending machines), total chaos and gang fights.
  - Races, climbs (and the scary way down) and getting locked in.
  - First-person joyrides, chases and getaways.
  - Mini-games: an eating contest and a rhythm dance-off.
- **Bosses every ten levels:** Brutus the Bulldog, Gary from the HOA and Big Tony. **The mega boss at level 40** is the RoboSweeper 9000.
- **Progression:** every level you win gives XP, **+3 stamina and +2 strength**. Ranks go up with XP, and stronger raccoons hit harder and last longer.
- **Six difficulties:** Super easy, Easy, Normal, Hard, Super hard and Insane. Score multipliers run from ×0.5 to ×2.6, with 5 to 1 lives.
- **Animated characters and films:** hand-built vector characters with 24 animations, an intro film, a film before each boss and an ending.
- **Procedural music** for every level (each level has its own tune and style, with boss themes) and synthesised sound effects.
- **Top 10 list** per difficulty, stored by the server.
- **Demo mode:** the raccoons play by themselves when the title screen is left alone.
- **Built-in and online help.**
- **English and Swedish:** follows the browser, or pick a flag in the top right corner.
- **Settings:** key rebinding, colour themes and an accent colour, graphics quality, screen shake, reduced flashing, touch controls, volumes and fullscreen.
- **Keyboard, gamepad and touch controls.** Responsive from phones and tablets up to 4K TVs.
- **Arcade Launcher integration:** starts from [Arcade Launcher](https://github.com/rom/arcadelauncher) and exits cleanly back to it.
- **Hardened Linux server:**
  - Landlock, seccomp and no_new_privs.
  - Capabilities dropped after binding.
  - A tight systemd unit, plus SELinux and AppArmor policies.
  - Strict CSP and rate-limited score submission.
  - Scripts for self-signed and Let's Encrypt certificates.

## Quick start

```bash
make build
```

```bash
bin/raccoonrally -port 8080
```

Then open <http://localhost:8080/>. Requirements: Go 1.24+ to build, and any current browser to play.

Some useful options (see [docs/USAGE.md](docs/USAGE.md) for all of them):

```bash
bin/raccoonrally -port 9000 -lang sv -difficulty hard -theme neon
```

```bash
bin/raccoonrally -write-config raccoonrally.json && bin/raccoonrally -config raccoonrally.json
```

To install it as a hardened systemd service with TLS, see [docs/INSTALL.md](docs/INSTALL.md).

## Controls

| Action | Keyboard | Gamepad | Touch |
|---|---|---|---|
| Move / steer | ← → or A D | Stick / d-pad | Left stick |
| Climb, throttle / sneak, brake | ↑ ↓ or W S | Stick / d-pad | Left stick |
| Jump | Space | A | ↑ button |
| Attack | J or Z | X | J button |
| Special move | K or X | B | K button |
| Hide, search, use, drink | E or C | Y | E button |
| Pause / back | Esc or P (Enter while playing) | Start | II button |

All keys can be rebound in **Settings → Controls**. The full guide is in the game (**Help**) and at `/help/` on the server.

## More screenshots

| | |
|---|---|
| ![Character select](docs/images/characters.jpg) | ![Level map](docs/images/level-map.jpg) |
| ![Lawnmower joyride](docs/images/fpv-mower.jpg) | ![Getaway from the tow truck](docs/images/fpv-flee-tow.jpg) |
| ![Climb](docs/images/climb-city.jpg) | ![Chaos at the school](docs/images/chaos-school.jpg) |
| ![Boss: Brutus](docs/images/boss-brutus.jpg) | ![Intro film](docs/images/film-intro.jpg) |
| ![Settings](docs/images/settings.jpg) | ![Top 10](docs/images/top10.jpg) |
| ![Swedish](docs/images/swedish.jpg) | ![Online help](docs/images/help.jpg) |
| ![Phone](docs/images/phone.jpg) | ![Interior](docs/images/stuck-house.jpg) |

Regenerate the screenshots with `make screenshots`. This needs Playwright with Chromium.

## Documentation

- [docs/DESIGN.md](docs/DESIGN.md): game design (raccoons, missions, levels, bosses, progression, difficulty, scoring).
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): how the server and the client are built.
- [docs/USAGE.md](docs/USAGE.md): running and configuring the server (flags, config file, environment), the HTTP API and the URL parameters.
- [docs/INSTALL.md](docs/INSTALL.md): installation, systemd, TLS (self-signed and Let's Encrypt) and reverse proxies.
- [docs/SECURITY.md](docs/SECURITY.md): hardening (Landlock, seccomp, capabilities, systemd, SELinux, AppArmor, CSP).
- [docs/ARCADE.md](docs/ARCADE.md): using it from Arcade Launcher.

## Project layout

```
cmd/raccoonrally/     server entry point
internal/config/      flags, config file, environment
internal/server/      HTTP(S) server, API, static files, TLS reload, rate limiting
internal/scores/      Top 10 storage
internal/sandbox/     Landlock, seccomp, capabilities, privilege drop
web/                  the game (embedded into the binary)
  js/art/             procedural vector art: raccoons, people, animals, props, scenery
  js/game/            2D engine, first-person engine, mini-games, bosses, films, levels
  i18n/               en.json, sv.json
  help/               online help
deploy/               systemd units, SELinux module, AppArmor profile
scripts/              install, certificates, screenshots
configs/              example configuration
docs/                 documentation and screenshots
```

## License

See [LICENSE](LICENSE).
