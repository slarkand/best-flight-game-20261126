# Coral Skies — Island Hopper

[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/slarkand/best-flight-game-20261126/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/slarkand/best-flight-game-20261126/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

A small flight game for the make.fun **best-flight-game-20261126-0057**
bounty. Fly a coral-and-yellow island hopper over a tropical island chain:
thread the rings, visit the beacons, and bring her home to Runway Isle.
Vanilla Canvas 2D, no libraries, no network requests — the whole game is
plain static files under `game/`.

## How to play

Pick a mission on the title screen (click a card or press `1` / `2` / `3`),
then press `Space` to fly.

| Mission | Goal | Fuel |
| --- | --- | --- |
| **1 · Ring Run** | Fly all 8 rings, then land on Runway Isle | Full tank |
| **2 · Island Tour** | Visit 4 island beacons low and slow, then land | Full tank + a little extra |
| **3 · Storm Run** | 6 rings in a squall — gusts, rain, half a tank | Half tank |

Land on the runway (marked `09`) slow and level: under 54 kt, sinking
under 9 ft/s, inside the strip. Land too fast, too hard, or off the strip
and the hull takes damage; three crashes ends the run. Rings pay 100 points
times a combo that grows while you keep hitting them; beacons pay 150.
Landing pays 500, plus fuel left and a time bonus.

Watch the fuel: it burns faster at full throttle, and running dry in the
air is a crash. Below 26 kt the wing stalls — push the nose down to recover.
Mind the mountains: Twin Peaks and Mt. Ember are solid.

## Controls

| Input | Action |
| --- | --- |
| `↑` / `↓` | Pitch down / up |
| `←` / `→` | Bank and turn |
| `Shift` / `Ctrl` | Throttle up / down |
| Mouse | Hold and steer (drag to bank, up/down to pitch) |
| `Space` | Start / fly again |
| `P` | Pause |
| `M` | Mute |
| `1` / `2` / `3` | Pick a mission |

The HUD shows altitude, airspeed, vertical speed, throttle, a compass tape
with heading, an attitude indicator, fuel and hull, score and rings, and a
marker pointing at the next ring, beacon, or runway. The engine hums, rings
chime, and the landing earns a fanfare — all synthesized in WebAudio, no
audio files.

## Run it

```sh
node serve.ts          # serves game/ on http://localhost:8080
```

Open http://localhost:8080 in desktop Chrome. Any static server works;
the game makes no network requests of its own. (Opening `game/index.html`
straight from disk does not work — the ES modules need to be served over
HTTP.)

Node 22 is enough; there are no dependencies to install.

## Layout

```
game/                 the game: index.html + src/*.js (Canvas 2D, ES modules)
  src/config.js       world, plane, missions, scoring
  src/world.js        flight model, collisions, missions, scoring
  src/render.js       pseudo-3D chase camera, islands, HUD, instruments
  src/input.js        keyboard + mouse
  src/audio.js        WebAudio synth
  src/shots.js        staged screenshot moments + autopilot
  src/random.js       seeded RNG
  src/main.js         game loop, screens, scoring
screenshots/         1-start, 2-play, 3-approach, 4-end (real renders)
main.ts               copies game/ + screenshots/ to /output, writes dossier.json
serve.ts              tiny static server for local play
vendor/makefun-game.ts  the make.fun dossier builder (unmodified)
```

## Screenshots

All four are real renders of this code, taken in headless Chromium at
1280×800 (see `transcripts/build-session.md` for how):

1. `1-start.jpg` — title screen, mission cards over the island chain.
2. `2-play.jpg` — mid-flight, banking toward the next ring past Twin Peaks.
3. `3-approach.jpg` — final approach to Runway Isle, strip `09` ahead.
4. `4-end.jpg` — mission complete, landed, score breakdown.

## License

MIT — see `LICENSE`.
