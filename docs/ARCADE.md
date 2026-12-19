# Raccoon Rally in Arcade Launcher

Raccoon Rally runs on its own, but it is also built to be a good citizen of
[Arcade Launcher](https://github.com/rom/arcadelauncher). The launcher
starts it, health-checks it and frames it. It shows its high scores in the
hall of fame, and players leave the game cleanly to get back to the menu.

## Adding the game

1. Build and install the binary where the launcher finds its games:

   ```bash
   make build
   install -D bin/raccoonrally <gamesDir>/raccoonrally/raccoonrally
   ```

   The catalog's `source` block (`make build`,
   `bin/raccoonrally:raccoonrally`) lets the launcher's own `make games`
   do this for you.

2. Add the entry from [`arcade-launcher.json`](arcade-launcher.json) to the
   `games` array of the launcher's catalog.

3. Copy the cover [`raccoonrally.jpg`](raccoonrally.jpg) (960×600) into
   the launcher's `web/img/covers/`.

![Cover](raccoonrally.jpg)

The entry starts the server on loopback, with a private data directory, and
trusts the launcher's gateway as a proxy:

```json
"command": "raccoonrally",
"args": ["-listen", "{address}", "-port", "{port}", "-data-dir", "{data}",
         "-trusted-proxies", "127.0.0.1/32,::1/128"],
"healthPath": "/healthz"
```

You can add more flags to `args`. For example, `"-lang", "sv"` makes Swedish
the default, `"-difficulty", "easy"` suits a family arcade, and
`"-demo-idle", "30"` starts the attract mode sooner. See [USAGE.md](USAGE.md).

## What works together

| Feature | How |
|---|---|
| **Starting** | The launcher runs the command, waits for `/healthz`, then opens the game in its player frame. The game boots straight to the animated title screen: no clicks, no audio-unlock prompt. Audio starts on the first key or button. |
| **Framing** | The launcher's gateway rewrites the game's CSP `frame-ancestors` for the launcher's origin, so no extra flag is needed. Without the gateway (your own page embedding the game), use `-frame-ancestors`. |
| **Leaving** | The pause menu and title screen show **Quit to Arcade** when the game is framed. It saves the run and posts `{source: 'arcade-bridge', type: 'exit'}` to the launcher, which closes the player. The launcher's own exit gesture also works at any time: hold **Esc**, or **Select + Start** on a gamepad. A short Esc press just pauses the game. |
| **Gamepads** | The game reads gamepads itself, using the standard mapping (`"nativeGamepad": true`), so the launcher doesn't synthesise keys for it. |
| **Key map** | For the launcher's remapping: A = jump (Space), B = special (K), X = attack (J), Y = interact (E), Start = pause (Enter), Select = Esc. This matches the game's own gamepad layout. |
| **High scores** | The launcher reads `/api/scores?difficulty=all` over loopback. The `detail` column is the difficulty. When the game POSTs a finished run to `/api/scores`, the bridge reports "game over" to the launcher. |
| **Run saving** | Leaving mid-run keeps the run, and *Continue* resumes it next time. |
| **Language** | The catalog entry has Swedish texts under `translations.sv`. The game itself follows the browser language (Swedish browsers get Swedish) unless the player picks one in Settings. |
| **Boss key** | The launcher's boss mode freezes the page. The game also pauses itself when the page is hidden. |
| **Demo** | The attract-mode demo runs after the title screen is idle. It never submits scores and stops on any input. |

## Without the launcher's gateway

If another portal embeds the game, or links to it, the following options
matter:

- `-frame-ancestors "'self' https://portal.example.com"` allows the frame.
- `-launcher-url https://portal.example.com/` (or `?return=` in the game
  URL) makes **Quit** navigate back there when the game isn't framed.
  When it is framed, the `exit` message is posted to the parent and the
  page then navigates to that URL as a fallback.
