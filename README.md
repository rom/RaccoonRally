# Laser Cats

![Laser Cats](docs/images/cover.jpg)

**Chase the dot. Knock it off the table. Bow for applause.**

Laser Cats is a quirky browser game about cats who behave a lot like
people. Humans point laser pointers, dangle toys on strings and wind up
mechanical mice; dogs need chasing, kittens need herding, rival cats have
stolen your yarn, and there is a vase on the table that really should be
on the floor. Forty levels across bedrooms, back alleys, cafés, streets,
shops, schools, woods, stairwells, parks, kitchens, libraries, rooftops
and a laser lab, with a boss every ten levels and the MegaMouse Mk. IX
megaboss at level 40.

Every character, scene, film and sound is drawn or synthesized live in
the browser — no image or audio files — so it stays sharp from a phone to
a 4K TV. The server is a single, hardened Go binary.

| | |
| --- | --- |
| ![Café in 2D](docs/images/play-cafe-2d.jpg) | ![Park in 3D](docs/images/play-park-3d.jpg) |
| *Espresso Express: catch the dot, knock things off the tables — and watch out for the barista's spray bottle* | *Yarn Wars in the 3D view: rival cats, a laser pointer and a fountain* |
| ![Street](docs/images/play-street-2d.jpg) | ![Woods in 3D](docs/images/play-woods-3d.jpg) |
| *Showcat Street: chase the dogs off, do tricks for the passers-by, mind the cars* | *Wild Things: lead the kittens home and grab the yarn* |

## Features

* **Cat games:** laser dots on floors, walls and furniture, toys on
  strings, wind-up mice, dogs to chase away, kittens to lead to their
  basket, rival cats carrying yarn, mischief (knock cups, vases, books and
  lamps off tables), tricks for humans (roll, backflip, high-five, beg) and
  treats. Hazards: spray bottles, cucumbers, robot vacuums, puddles, cars.
* **40 levels** in 13 animated scenes, each with its own goals, cast,
  time limit and music. **Bosses** at levels 10, 20 and 30 (Robo-Vac 3000,
  Sir Barksalot, The Red Phantom) and the **megaboss** MegaMouse Mk. IX at
  level 40.
* **Detailed vector characters:** 8 cat breeds with 19 animated actions,
  moods, collars and hats; kittens; 7 dog breeds; 16 people; mice, toys
  and props — plus **film sequences**: an intro, boss intros and an ending.
* **2D and 3D views** (press **V**): a classic ¾ view or a perspective
  camera with textured floors and walls.
* **Progression:** every level you win gives XP (ranks from *Kitten* to
  *Laser master*), **+3 stamina** and **+1 strength**; up to three stars
  per level; nine lives per run (fewer on harder settings).
* **Six difficulties:** Super easy, Easy, Normal, Hard, Super hard, Insane.
* **Top 10** per difficulty, kept by the server (or on the device when
  offline).
* **Demo mode:** the computer plays (and wins) random levels; it starts by
  itself after some idle time on the title screen.
* **Online help, English and Swedish**, six colour themes plus custom
  accent and HUD colours, rebindable keys, graphics quality, reduced
  motion, volumes.
* **Music for every level** (procedurally composed per level in 13
  styles, from lullaby and bossa to swing, tango and boss themes) and about
  50 synthesized sound effects.
* **Responsive:** phones (portrait and landscape, touch joystick and
  buttons), tablets, desktops and 4K TVs (gamepad support).
* **Hardened server:** strict CSP and headers, rate limits, Landlock,
  seccomp, no capabilities, no_new_privs, a locked-down systemd unit,
  SELinux module and AppArmor profile, self-signed or Let's Encrypt TLS.
* **Arcade ready:** starts from and exits back to
  [arcadelauncher](https://github.com/rom/arcadelauncher), and works
  standalone.

## Screenshots

| | |
| --- | --- |
| ![Title](docs/images/title.jpg) | ![Choose your cat](docs/images/select.jpg) |
| *Title screen over a live demo* | *Choose a breed, collar, hat and difficulty* |
| ![Levels](docs/images/levels.jpg) | ![Level card](docs/images/level-card.jpg) |
| *40 levels with stars and bosses* | *Each level starts with its goals and hazards* |
| ![Robo-Vac 3000](docs/images/boss-robovac.jpg) | ![MegaMouse Mk. IX](docs/images/boss-megamouse-3d.jpg) |
| *Boss: Robo-Vac 3000 in the kitchen* | *Megaboss: MegaMouse Mk. IX in the laser lab (3D)* |
| ![Intro film](docs/images/film-intro.jpg) | ![Level won](docs/images/result.jpg) |
| *The intro film* | *Stars, bonuses, XP, stamina and strength* |
| ![Help](docs/images/help.jpg) | ![Settings](docs/images/settings-keys-neon.jpg) |
| *Online help* | *Rebindable keys (neon theme)* |
| ![Swedish, midnight theme](docs/images/title-sv-midnight.jpg) | ![Top 10](docs/images/top10.jpg) |
| *På svenska, midnight theme* | *Top 10 per difficulty* |
| ![Phone with touch controls](docs/images/phone-touch.jpg) | ![Phone portrait](docs/images/phone-portrait-sv.jpg) |
| *Phone with touch controls* | *Phone, portrait* |

## Quick start

Requirements: Go 1.24+, `make`, a modern browser.

```bash
git clone https://github.com/rom/RaccoonRally.git
cd RaccoonRally
make build
./bin/lasercats -port 8080
```

Open <http://localhost:8080/> and press **Play**.

Change the port with `-port 9000`, `LASERCATS_PORT=9000` or `"port": 9000`
in a configuration file (`-config configs/lasercats.json`). All options:
`./bin/lasercats -h`.

| Key | Action | Gamepad |
| --- | --- | --- |
| Arrows / WASD | move | stick / D-pad |
| Space | pounce, swat | A |
| Shift | sprint | B |
| E | trick for a human | X |
| Q | meow (kittens follow, dogs get nervous) | Y |
| V | 2D / 3D view | LB |
| P / Esc | pause | Start |

## Documentation

* [docs/USAGE.md](docs/USAGE.md) — installation, configuration (command
  line, environment, config file), TLS certificates, running as a
  service, reverse proxies, the arcade launcher, how to play.
* [docs/DESIGN.md](docs/DESIGN.md) — design and architecture: server,
  client modules, the 2D/3D renderer, character art, simulation, levels,
  bosses, audio, films, i18n.
* [docs/SECURITY.md](docs/SECURITY.md) — the hardening layers: HTTP,
  built-in sandbox (Landlock, seccomp, capabilities), systemd, SELinux,
  AppArmor, file permissions.

## Repository layout

```
cmd/lasercats/      server entry point
internal/           config, server, store (Top 10), rules, sandbox
web/                the browser client (embedded into the binary)
  js/art/           vector art: cats, critters, humans, scenes, bosses
configs/            example configuration (JSON with comments)
deploy/             systemd units, SELinux module, AppArmor profile, arcade catalog entry and cover
scripts/            install / uninstall, self-signed and Let's Encrypt certificates
tests/              headless client tests (Node)
docs/               documentation and screenshots
```

## Development

```bash
make dev        # serve web/ from disk: edit the client and reload
make test       # Go tests
make test-js    # translations + the autopilot must win all 40 levels
make check-js   # syntax check of the client
make vet        # go vet + gofmt
```

## License

GPL-3.0 — see [LICENSE](LICENSE). The fonts in `web/fonts/` (Lilita One,
Nunito) are under the SIL Open Font License.
