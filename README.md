# Neon Pitch Soccer

[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/ZhaoJun233/neon-pitch-soccer/rank.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/ZhaoJun233/neon-pitch-soccer/reward.svg)](https://make.fun/c/best-soccer-game-20261207-1600)

An original 2D soccer game built for the [make.fun best soccer game bounty](https://make.fun/c/best-soccer-game-20261207-1600): a night match under floodlights between two fictional teams, the Solar Vixens and the Cobalt Owls. Pure Canvas 2D and WebAudio, no libraries, no network requests — open `game/index.html` in a desktop browser and play.

## The game

- 5-a-side, 3-minute matches: a pitch with marked areas, two goals, two teams, a ball, a scoreboard and a clock; full time brings a result screen with match stats.
- You control your captain: move with WASD or arrow keys, hold Space to charge a shot (low drive or chip), X or click to pass, Shift to sprint on a stamina budget, click a teammate to switch control. P pauses, M mutes, R restarts.
- Teammate and opponent AI run positioning, pressing, passing lanes and goalkeeping; shots rise, passes travel, and the crowd reacts when the ball crosses the line.

## Play it

```sh
node serve.ts   # serves game/ at http://localhost:8080
```

or open `game/index.html` directly. `?shot=start`, `?shot=play` and `?shot=end` stage the three screenshot scenes.

## Hand in

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/` to the output directory and writes `dossier.json` with `buildDossier` from `vendor/makefun-game.ts`. It is deterministic: two runs produce byte-identical output.

```sh
MAKEFUN_OUTPUT_DIR=out node main.ts
```
