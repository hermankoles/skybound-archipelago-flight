# Skybound Archipelago

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/c/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/hermankoles/skybound-archipelago-flight/rank.svg)](https://make.fun/c/best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/hermankoles/skybound-archipelago-flight/reward.svg)](https://make.fun/c/best-flight-game-20261219-1200)

An original ring-running flight game for the
[make.fun "Make the best flight game" bounty](https://make.fun/bounty/best-flight-game-20261219-1200)
([competition page](https://make.fun/c/best-flight-game-20261219-1200)).
Pilot a red prop plane in chase view over island chains at golden hour:
thread the golden rings, dodge lightning storm clouds and rock spires,
grab fuel and repair pickups, and watch altitude, airspeed and heading
on the lit instrument panel.

## How to play

Open `game/index.html` in a desktop browser — it runs offline with no
build step and no network requests. Or serve the folder:

```sh
node serve.ts   # if present, or any static server pointed at game/
```

- **Steer:** ← → or A/D (or drag with mouse / finger)
- **Climb / dive:** ↑ ↓ or W/S
- **Boost:** Shift (gulps fuel) · **Brake:** Space (sips fuel)
- **Pause:** P/Esc · **Restart:** R · **Mute:** M · **Start:** Enter/tap

## The sorties

1. **Dawn Coast** — thread 8 rings over the waking islands.
2. **Storm Pass** — thread 12 rings while lightning guards the pass.
3. **Sunset Summit** — thread 16 rings, then line up on the summit runway.

Combos multiply ring points up to ×8; a miss or a hit resets them.
Near misses and close shaves pay bonuses, rings sip fuel back into the
tank, and each stage-clear pays out on remaining fuel and hull.

## Layout

- `game/` — the game itself: `index.html` plus ES modules in `game/src/`
  (`config`, `input`, `world`, `render`, `hud`, `audio`, `main`), canvas 2D
  and synthesised WebAudio, zero dependencies.
- `screenshots/` — renders of the game taken by its maker; the first by
  name is the cover.
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to
  the output directory and writes `dossier.json` with
  `vendor/makefun-game.ts` (the kit's copy, unchanged).

## License

MIT — see [LICENSE](LICENSE).
