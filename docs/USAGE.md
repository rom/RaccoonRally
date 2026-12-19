# Laser Cats — installation and usage

* [Quick start](#quick-start)
* [Building](#building)
* [Running and configuration](#running-and-configuration)
* [TLS certificates](#tls-certificates)
* [Installing as a hardened service](#installing-as-a-hardened-service)
* [Arcade launcher](#arcade-launcher)
* [Playing](#playing)
* [Troubleshooting](#troubleshooting)

## Quick start

Requirements: Go 1.24 or newer, `make`, and a modern browser (Chrome,
Edge, Firefox, Safari; desktop, phone, tablet or TV).

```bash
git clone https://github.com/rom/RaccoonRally.git
cd RaccoonRally
make build
./bin/lasercats -port 8080
```

Open <http://localhost:8080/> and press **Play**. Scores are kept in
`./data/scores.json`.

## Building

| Command | What it does |
| --- | --- |
| `make build` | builds `bin/lasercats` (static, `CGO_ENABLED=0`, web client embedded) |
| `make test` | Go unit tests |
| `make vet` | `go vet` + `gofmt` check |
| `make check-js` | syntax check of every client module (`node --check`) |
| `make run` | builds and runs on 127.0.0.1:8080 (`make run PORT=9000`) |
| `make dev` | runs with `-static-dir web` (edit the client and reload the browser) |
| `make release` | cross-builds linux/amd64 and linux/arm64 binaries into `dist/` with `SHA256SUMS` |
| `make install` | runs `scripts/install.sh` (see below) |
| `make clean` | removes build output |

The binary is built with `CGO_ENABLED=0`; the sandbox needs this.

## Running and configuration

Settings come from, in increasing priority:

1. built-in defaults,
2. a JSON configuration file (`-config FILE` or `LASERCATS_CONFIG`;
   `//` line comments allowed — see `configs/lasercats.json`),
3. environment variables `LASERCATS_<NAME>`,
4. command-line flags.

```bash
lasercats -config /etc/lasercats/lasercats.json -check-config   # validate
lasercats -config /etc/lasercats/lasercats.json -print-config   # effective result
lasercats -version
```

### All options

| Flag | JSON key | Default | Meaning |
| --- | --- | --- | --- |
| `-listen` | `listen` | `0.0.0.0` | address to listen on (`127.0.0.1` = local only, `::` = all) |
| `-port` | `port` | `8080` | **game port** |
| `-trusted-proxies` | `trustedProxies` | | IPs/CIDRs whose `X-Forwarded-For` is trusted |
| `-frame-ancestors` | `frameAncestors` | `'self'` | origins allowed to frame the game (CSP) |
| `-tls-cert`, `-tls-key` | `tlsCert`, `tlsKey` | | PEM certificate chain and key: enables HTTPS |
| `-http-redirect-port` | `httpRedirectPort` | `0` | with TLS: HTTP port that redirects to HTTPS |
| `-acme-webroot` | `acmeWebroot` | | serves `/.well-known/acme-challenge/` on the redirect port |
| `-data-dir` | `dataDir` | `data` | where `scores.json` lives |
| `-static-dir` | `staticDir` | | serve the client from disk (development) |
| `-log-level` | `logLevel` | `info` | `debug`, `info`, `warn`, `error` |
| `-log-format` | `logFormat` | `text` | `text` or `json` |
| `-allow-scores` | `allowScores` | `true` | `false` makes the Top 10 read-only |
| `-max-scores` | `maxScores` | `100` | entries kept per difficulty |
| `-rate-limit` | `rateLimit` | `20` | API requests/second per client (burst 4×) |
| `-score-rate-limit` | `scoreRateLimit` | `6` | score submissions/minute per client |
| `-score-burst` | `scoreBurst` | `3` | submissions allowed in a burst |
| `-title` | `title` | `Laser Cats` | name shown on the title screen |
| `-motd` | `motd` | | message on the title screen (≤ 200 chars) |
| `-default-difficulty` | `defaultDifficulty` | `normal` | `super-easy`, `easy`, `normal`, `hard`, `super-hard`, `insane` |
| `-default-theme` | `defaultTheme` | `classic` | `classic`, `midnight`, `neon`, `candy`, `forest`, `high-contrast` |
| `-demo-idle` | `demoIdle` | `45` | seconds idle on the title screen before the demo (0 = never) |
| `-unlock-all-levels` | `unlockAllLevels` | `false` | all 40 levels playable from the start |
| `-music-volume` | `musicVolume` | `70` | default music volume 0–100 |
| `-sfx-volume` | `sfxVolume` | `80` | default effects volume 0–100 |
| `-exit-url` | `exitUrl` | | where *Quit* goes outside the arcade (empty = no Quit) |
| `-sandbox` | `sandbox` | `true` | master switch for the built-in sandbox |
| `-sandbox-strict` | `sandboxStrict` | `false` | refuse to start if a mechanism is unavailable |
| `-landlock`, `-seccomp`, `-drop-caps`, `-no-new-privs` | same, camelCase | `true` | individual sandbox mechanisms |
| `-user`, `-group` | `user`, `group` | | when started as root: drop to this user after binding |

Every flag also works as an environment variable, e.g.
`LASERCATS_PORT=9000 LASERCATS_MOTD="LAN party tonight!" lasercats`.

Players' own choices (difficulty, theme, volumes, keys…) are saved in their
browser and override the server defaults.

Signals: `SIGTERM`/`SIGINT` shut down gracefully, `SIGHUP` reloads the TLS
certificate and key.

### Changing the port

```bash
lasercats -port 9000                 # flag
LASERCATS_PORT=9000 lasercats      # environment
# or "port": 9000 in the configuration file
```

Ports below 1024 need `CAP_NET_BIND_SERVICE` (see the comments in
`deploy/systemd/lasercats.service`) or a firewall redirect. Under
systemd also adjust `SocketBindAllow=`, and with SELinux label the port:
`sudo deploy/selinux/build.sh -p 9000`.

## TLS certificates

### Self-signed (LAN, testing)

```bash
sudo scripts/gen-selfsigned.sh -n game.lan,192.168.1.20
# -> /etc/lasercats/tls/cert.pem and key.pem (as a normal user: ./tls/)
```

Options: `-d DIR`, repeatable `-n NAMES`, `--days N` (default 397), `-f`
to replace. Then configure:

```json
"tlsCert": "/etc/lasercats/tls/cert.pem",
"tlsKey":  "/etc/lasercats/tls/key.pem",
"port": 8443,
"httpRedirectPort": 8080
```

Browsers warn once until you accept or import the certificate.

### Let's Encrypt

```bash
# 1. start the server with TLS (self-signed first) and the redirect port on 80
#    ("port": 443, "httpRedirectPort": 80, "acmeWebroot": "/var/lib/lasercats/acme")
# 2. request the certificate through the running server (no downtime):
sudo scripts/letsencrypt.sh -d game.example.org -m you@example.org
```

The script uses `certbot --webroot` by default (or `--standalone`),
installs the certificate into `/etc/lasercats/tls/`, adds a renewal
deploy hook and reloads the service. `--staging` tests against the staging
CA. Port 80 must be reachable from the internet. Enable the watcher that
reloads the server whenever the files change:

```bash
sudo systemctl enable --now lasercats-certs-reload.path
```

## Installing as a hardened service

```bash
make build
sudo scripts/install.sh            # --help for options, -n for a dry run
sudo systemctl status lasercats
```

`install.sh` creates the `lasercats` system user, installs the binary to
`/usr/local/bin`, the configuration to `/etc/lasercats/lasercats.json`
(kept if it exists), the documentation to
`/usr/local/share/doc/lasercats/`, the systemd units, and the SELinux
module or AppArmor profile. It is safe to run again for upgrades.
`scripts/uninstall.sh` removes it again (`--purge` also removes
configuration and scores).

Afterwards:

```bash
sudoedit /etc/lasercats/lasercats.json
sudo systemctl restart lasercats
journalctl -u lasercats -f
systemd-analyze security lasercats.service
```

See [SECURITY.md](SECURITY.md) for what each layer does.

### Behind a reverse proxy

Put the proxy's address in `trustedProxies` so rate limits see the real
client address, and proxy everything (`/`, `/api/`, `/healthz`) to the
game. Example (nginx):

```nginx
location / {
    proxy_pass http://127.0.0.1:8080;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $remote_addr;
}
```

## Arcade launcher

Laser Cats plugs into [arcadelauncher](https://github.com/rom/arcadelauncher):

1. Build and install the binary where the launcher can run it
   (`lasercats` in its `PATH`, or as described in its documentation).
2. Add `deploy/arcade/catalog-entry.json` to the launcher's catalog and copy
   `deploy/arcade/laser-cats.jpg` to its cover images (`img/covers/`).

The launcher starts the game with
`-listen {address} -port {port} -data-dir {data} -trusted-proxies 127.0.0.1/32,::1/128`,
waits for `/healthz` and opens it in a frame. Inside the arcade:

* **Exit to arcade** appears on the title screen; the launcher's own
  "hold Esc" also works, and Back on a gamepad on the title screen.
* Scores are submitted to the game's own Top 10, and the launcher picks
  them up through `highScores` in the catalog entry.
* Gamepads are handled natively by the game (`nativeGamepad: true`).

Standalone, *Quit* is only shown when `exitUrl` is set.

## Playing

You are a cat. Each level is a room or a place in town (bedroom, alley,
café, street, corner shop, school, woods, stairwell, park, kitchen,
library, rooftop and the laser lab) with a short list of goals and a time
limit. Clear every goal before the clock runs out.

| Goal | How |
| --- | --- |
| Laser dots | a human points a laser pointer; **pounce** on the red dot |
| Wand toys | a human dangles a feather/fish on a string; pounce on it |
| Wind-up mice | catch them (the gold one is worth extra) |
| Dogs | pounce near a dog (and **meow**) until its nerve breaks and it runs |
| Kittens | **meow** so they follow you, then lead them to the basket |
| Rival cats | grab the yarn they carry — they chase you back |
| Mischief | knock cups, vases, plants, books and lamps off tables (pounce next to them while standing on the furniture) |
| Tricks | when a human shows a trick bubble, stand close and press **Trick**: roll, backflip, high-five or beg |
| Treats | walk over them; they also restore stamina |

Hazards cost a heart: spray bottles (grumpy humans), cucumbers, robot
vacuums, puddles and cars. Run out of hearts or time and you lose a life;
lose all lives and the run is over. Every 10th level is a boss (Robo-Vac
3000, Sir Barksalot, The Red Phantom) and level 40 is the megaboss,
MegaMouse Mk. IX. Bosses take full damage only while stunned or when hit
in their weak spot.

**Progress.** Every level won gives XP (ranks from *Kitten* to *Laser
master*), **+3 stamina** and **+1 strength**. Stamina lets you sprint and
pounce longer; strength makes pounces hit bosses harder. Up to three stars
per level (speed, hearts left). A run's total score can be submitted to
the **Top 10** when it ends (lost all lives, or beat level 40).

**Difficulties:** Super easy, Easy, Normal, Hard, Super hard and Insane
change time, speed, hearts, lives, hazard counts, boss health and the
score multiplier (½× … 3×).

**Demo:** the Demo button, or idling on the title screen (`demoIdle`),
lets the computer play random levels; press anything to stop it.
**Watch the intro** plays the opening film; boss levels open with a short
boss film and the ending plays after level 40.

Default keys (all rebindable in *Settings → Controls*):

| Action | Keys | Gamepad | Touch |
| --- | --- | --- | --- |
| Move | arrows / WASD | left stick / D-pad | joystick (push to the edge to sprint) |
| Pounce / swat | Space / J | A | Pounce |
| Sprint | Shift | B, RB or RT | Sprint |
| Trick | E / K (1–4 pick one) | X | Trick |
| Meow | Q / L | Y | Meow |
| Toggle 2D / 3D | V | LB | Settings |
| Pause | P / Esc | Start | ⏸ button |

Menus work with the mouse, touch, arrow keys + Space/Enter, or a gamepad
(D-pad/stick + A, B = back).

**Settings:** language (English / Svenska), 2D or 3D view, touch controls
(auto/on/off), demo idle time, colour theme (classic, midnight, neon,
candy, forest, high contrast) plus accent and HUD colours, graphics
quality (low … ultra), reduced motion, screen shake, FPS counter, master /
music / effects volume and mute, keyboard bindings, and reset of progress.
Everything is stored in the browser.

**URL parameters** (handy for kiosks and testing): `?demo=1` starts the
demo, `?level=N&difficulty=hard` jumps straight to a level,
`?lang=sv`, `?view=3d`, `?screen=levels|top|settings|help`.

**Screens:** the layout scales from phones (portrait and landscape) and
tablets to 4K TVs; the canvas resolution follows the device pixel ratio
and the quality setting, within a pixel budget (Low 720p … Ultra full 4K).

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `bind: permission denied` | port < 1024 without `CAP_NET_BIND_SERVICE`, or not in `SocketBindAllow=` / SELinux label |
| `sandbox: … not supported` | old kernel: run without `-sandbox-strict`, or disable that mechanism |
| `this binary was built with cgo` | rebuild with `make build` (`CGO_ENABLED=0`) |
| scores are not accepted | `allowScores` is false, the request is cross-origin, or rate-limited (HTTP 429) |
| no sound | browsers start audio after the first click/key; check *Settings → Sound* |
| slow on an old device or a 4K TV | *Settings → Look → Quality: Low/Medium*; 2D is cheaper than 3D |
| game in a frame shows a blank page | add the framing site to `frameAncestors` |
