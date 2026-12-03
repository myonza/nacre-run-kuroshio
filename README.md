# NACRE RUN — Kuroshio Night GP

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/myonza/nacre-run-kuroshio/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/myonza/nacre-run-kuroshio/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

An original offline desktop-browser racing game built for the Make.fun racing-game bounty. **NACRE RUN** races through the midnight tidal waterways of **Kuroshio Causeway**. All artwork is drawn with Canvas 2D and all audio is synthesized locally with Web Audio. There are no external assets, dependencies, or network requests.

## Play

Open `game/index.html` in desktop Chrome, or serve the `game/` directory with any static file server.

- **W / ↑** — accelerate
- **S / ↓** — brake
- **A D / ← →** — steer
- **Space** — handbrake
- **Esc / P** — pause
- **R** — restart
- **M** — toggle audio
- **Mouse** — select a car and click Start; during a race, hold the primary button to accelerate and steer toward the pointer

Complete three laps of Kuroshio Causeway against six AI drivers. The game includes countdown starts, a centered full-circuit view, live position, lap and sector progress, a minimap, speedometer, off-track penalties, slipstream indication, lap timing, and final classification.

## Deterministic screenshot states

These URL query values render stable, authentic game states for capture:

- `game/index.html?preview=race`
- `game/index.html?preview=garage`
- `game/index.html?preview=finish`

Normal play has no query parameters. `?test=1` additionally exposes a small deterministic simulation harness used by the local browser regression check.

## Build the submission directory

Using Node.js 22 or newer:

```sh
node main.ts
```

The script copies `game/` and `screenshots/` to `MAKEFUN_OUTPUT_DIR` (default `/output`) and writes a deterministic `dossier.json` using the official unchanged helper in `vendor/makefun-game.ts`.

## Local verification

The authored browser check in `.checks/capture.mjs` uses Chrome's DevTools Protocol to:

1. Render the three screenshot states at 1280×800.
2. Assert the Canvas transform is restored to identity.
3. Check panorama/player safe margins, HUD panel separation, and dense-copy text fit.
4. Start a race with real keyboard input, wait through the countdown, accelerate, steer, drive with the mouse, and pause/resume.
5. Simulate a complete three-lap race and assert the finished state and seven fully named drivers and machines.
6. Monitor Chrome's network activity and fail on browser runtime exceptions or any external HTTP(S) request.

The three submission screenshots are direct JPEG captures from Chrome, not edited or composited images.
