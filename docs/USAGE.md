# Raccoon Rally — Usage

## Running

```bash
make build
./bin/raccoonrally                       # http://localhost:8080
./bin/raccoonrally -port 9000 -lang sv   # another port, Swedish by default
./bin/raccoonrally -config /etc/raccoonrally/raccoonrally.json
```

Open the address in a browser. Any modern browser works: Chrome, Edge,
Firefox or Safari, on desktop, phone, tablet or TV.

## Configuration

Each layer overrides the one before it:

1. built-in defaults
2. the JSON file given by `-config` (or `RACCOONRALLY_CONFIG`)
3. `RACCOONRALLY_*` environment variables
4. command-line flags

`raccoonrally -write-config raccoonrally.json` writes a file with every
option, its default and a description (`_key` entries are comments).
`-print-config` shows the effective configuration after all four layers.
`configs/raccoonrally.json` is the template used by the installer.

### Options

| Flag | Config key | Default | Meaning |
|---|---|---|---|
| `-listen` | `listen` | `0.0.0.0` | Listen address |
| `-port` | `port` | `8080` | Listen port (`0` = any free port) |
| `-data-dir` | `dataDir` | `data` | Directory for persistent state (scores) |
| `-scores-file` | `scoresFile` | `<data-dir>/scores.json` | Score list file |
| `-max-scores` | `maxScores` | `100` | Scores kept per difficulty |
| `-tls-cert` / `-tls-key` | `tlsCert` / `tlsKey` | — | PEM files; HTTPS when both are set. SIGHUP reloads them |
| `-redirect-http-port` | `redirectHttpPort` | `0` | Extra HTTP port that redirects to HTTPS |
| `-trusted-proxies` | `trustedProxies` | — | CIDRs whose `X-Forwarded-For` is honoured |
| `-trust-proxy-headers` | `trustProxyHeaders` | `false` | Honour `X-Forwarded-For` from everyone (only behind a proxy that overwrites it) |
| `-lang` | `lang` | `en` | Default UI language: `en`, `sv` (a Swedish browser picks `sv` itself) |
| `-difficulty` | `difficulty` | `normal` | `super-easy`, `easy`, `normal`, `hard`, `super-hard`, `insane` |
| `-theme` | `theme` | `classic` | `classic`, `night`, `neon`, `forest`, `high-contrast` |
| `-music-volume` / `-sfx-volume` | `musicVolume` / `sfxVolume` | `70` / `80` | Default volumes, 0–100 |
| `-demo` | `demo` | `false` | Start straight into demo mode (kiosks) |
| `-demo-idle` | `demoIdle` | `45` | Seconds idle on the title screen before the demo starts (`0` = never) |
| `-start-level` | `startLevel` | `1` | Unlock levels up to this one (testing, events) |
| `-unlock-all` | `unlockAll` | `false` | Make every level selectable |
| `-launcher-url` | `launcherUrl` | — | Where *Quit* goes when not framed by a launcher |
| `-frame-ancestors` | `frameAncestors` | `'self'` | CSP sources allowed to embed the game in a frame |
| `-rate-limit` | `rateLimit` | `12` | Score submissions per minute per IP (`0` = unlimited) |
| `-max-body` | `maxBody` | `16384` | Request body limit in bytes |
| `-read-timeout`, `-write-timeout`, `-idle-timeout` | … | `15s`, `30s`, `2m` | HTTP timeouts |
| `-log-level` | `logLevel` | `info` | `debug`, `info`, `warn`, `error` |
| `-log-format` | `logFormat` | `text` | `text` or `json` |
| `-sandbox` | `sandbox` | `true` | Apply Landlock, seccomp, no_new_privs and drop capabilities after start (Linux) |
| `-sandbox-strict` | `sandboxStrict` | `false` | Fail instead of warn if a mechanism is unavailable |
| `-user` / `-group` | `user` / `group` | — | Drop to this account after binding, when started as root |

Each environment variable is the flag name in upper case with dashes turned
into underscores, prefixed with `RACCOONRALLY_`. For example:
`RACCOONRALLY_PORT=9000` and `RACCOONRALLY_FRAME_ANCESTORS="'self' https://arcade.example.com"`.

Other commands: `-version` prints the version, and `-h` lists every flag.

## URL parameters

These work with any server, or with a plain static file server pointed at `web/`.

| Parameter | Effect |
|---|---|
| `?lang=sv` | Interface language for this visit |
| `?difficulty=hard` | Difficulty for a new game |
| `?demo` | Start the attract-mode demo |
| `?level=12` | Open the briefing for level 12 (if unlocked) |
| `?level=12&dev&go` | Jump straight into level 12, unlocked or not, and skip the briefing |
| `?raccoon=pip` | Choose the raccoon for `?level` (`rocco`, `trixie`, `bruno`, `whiskerton`, `ziggy`, `mags`, `pip`, `nori`) |
| `?film=intro` | Play a film: `intro`, `brutus`, `gary`, `tony`, `robosweeper`, `ending` |
| `?autoplay` | The demo autopilot plays your run (testing) |
| `?return=URL` | Where *Quit* goes (overrides `-launcher-url`) |

## Playing

| Action | Keyboard | Gamepad | Touch |
|---|---|---|---|
| Move / steer | ← → ↑ ↓ or A D W S | stick / d-pad | left stick |
| Jump / accelerate | Space | A | ↑ |
| Attack / bite / honk | J or Z | X | J |
| Special move | K or X | B | K |
| Interact (search, hide, push) | E or C | Y | E |
| Pause | Esc, P or Enter | Start | II |
| Fullscreen | F11 or Alt+F | — | Settings |

All keys can be rebound under **Settings → Controls**. Each action takes two
keys. In the 2D levels, hold ↓ to sneak. Behind a bush or in a bin, press
interact to hide. When stuck, alternate left and right (or mash jump and attack) to wiggle loose.
Climb by pressing ↑ at a drainpipe, tree or ladder.

In the menus, use the arrows or d-pad to move, Enter/Space/A to select and
Esc/B to go back. **Help** in the title menu opens the full online manual
(`/help/`) in the current language.

### Settings

| Tab | Options |
|---|---|
| Game | language, difficulty, film subtitles, player name |
| Display | theme, accent colour, graphics quality, screen shake, reduce flashing, show FPS, touch controls, fullscreen |
| Sound | music and effects volume |
| Controls | rebind each action (two keys), reset keys, gamepad layout |
| Data | reset progress |

## API

The API is small, so scoreboards and launchers can use it.

```bash
curl -s localhost:8080/healthz                          # ok
curl -s localhost:8080/api/config                       # client defaults
curl -s 'localhost:8080/api/scores?difficulty=normal&limit=10'
```

`GET /api/scores` returns `{"difficulty":"normal","scores":[{"name":…,
"score":…,"level":…,"difficulty":…,"raccoon":…,"xp":…,"date":…}, …]}`.
`difficulty=all` merges every list.

`POST /api/scores` is meant for the game itself. It accepts only same-origin
requests and is rate-limited.

## Logging and signals

Logs go to stderr (journald under systemd), with one access-log line per
request. `SIGHUP` re-reads the TLS certificate and key.
`SIGINT`/`SIGTERM` shut down gracefully.

## Development

```bash
make run              # build and run on :8080 with ./data
make test             # go vet + go test ./...
make lint             # gofmt check
make screenshots      # regenerate docs/images with Playwright (Chromium)
make dist             # static binaries for linux amd64/arm64 into dist/
```

You can also serve the client with any static file server
(`python3 -m http.server -d web`). Scores then fall back to a top list stored
in the browser.
