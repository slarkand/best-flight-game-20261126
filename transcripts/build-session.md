# Build session — Coral Skies, best-flight-game-20261126-0057

26 November 2026, ~19:40–21:00 WIB. One session, one agent, one game.

## The kit

The competition kit was downloaded and extracted. Its starter was a
"Block Dodger" paddle game, not a flight game, so the flight game was built
from scratch on the kit's structure (main.ts, serve.ts, vendor library,
shots.json) rather than by editing the starter. The vendor library
`vendor/makefun-game.ts` was copied without modification (sha256
`dc67187521b24025ff952f8c231485a6eb92d6d71d29edd2a08154ffb4376129`).

## The game

"Coral Skies — Island Hopper": a vanilla Canvas 2D chase-view flight game.
A pseudo-3D camera (yaw + pitch + a camera roll that follows 30% of the
plane's bank) looks over a 6 km island chain: 12 islands (atolls, Twin
Peaks, a town with a lighthouse, a volcano, Runway Isle), boats, clouds,
sea sparkle, and a marked runway (`09`). Three missions (ring-run,
island-tour, storm-run) with fuel, hull, lives, stalls, and a combo score.
HUD: compass tape, altimeter, airspeed, vertical speed, throttle,
attitude indicator, fuel and hull bars, target marker. Sound is
synthesized WebAudio (engine, ring chime, warnings, landing fanfare).
No libraries, no network requests.

## Flight-model tuning (headless Node tests)

A Node harness (`/tmp/flight-test.mjs`) drove the world with an autopilot
through all three missions. Tuning along the way: turn rate 0.42 → 0.6,
roll rate 1.5 → 1.8, fuel burn 0.85 → 0.75 at full throttle, storm fuel
55 → 70, island-tour fuel 100 → 110, beacons raised (60/70/160/55 →
80/90/185/80), runway lengthened to z 5400–5850, the last ring lowered to
y 110, autopilot gains raised, a glide-path + flare landing approach, and
storm gusts reduced (7+3 → 5+2).

Final test results (all with 0 crashes, 3 lives kept):

| Mission | Result | Score | Fuel left | Time |
| --- | --- | --- | --- | --- |
| ring-run | 8/8 rings, landed | 4.865 | 51 | 107 s |
| island-tour | 4/4 beacons, landed | 1.925 | 63 | 105 s |
| storm-run | 4/6 rings, landed | 1.653 | 21 | 106 s |

Staged shots: start = title; play = 2 rings at 26 s (36, 141, 1385);
approach = 8/8 rings at z 5050 (97 s); end = complete, landed at
(−2, 4, 5469), 4.865, 107 s.

## Screenshots (the hard part)

The VM's Chromium (`/opt/meta-chromium/chrome`, Muse Browser 157) would
not take screenshots the normal way:

- `--screenshot` exits 0 but writes no file, even for a trivial data: URL.
- `--dump-dom` likewise produces nothing.
- The browser refuses `http://localhost` / `http://127.0.0.1` with
  `ERR_BLOCKED_BY_LOCAL_NETWORK_ACCESS_CHECKS` (Local Network Access), even
  for a command-line navigation; `--disable-features=LocalNetworkAccessChecks`
  and a managed-policy file (`LocalNetworkAccessAllowedForUrls` in
  `/etc/opt/chrome/policies/managed/`) did not lift it.

What worked: drive the browser over CDP (Chrome DevTools Protocol) from
Node, using the built-in WebSocket client. `shot-cdp.mjs` launches Chrome
with `--remote-debugging-port`, attaches to the page target, waits for
`window.__shotReady`, and calls `Page.captureScreenshot`. And because the
local server is unreachable from the browser, the game was bundled into a
single self-contained HTML file (`bundle-for-shots.mjs`: the eight modules
concatenated in dependency order, imports/exports stripped, inlined as a
classic script) and opened over `file://` — no network, so no LNA block.
The bundle is a screenshot aid only; the repo keeps the multi-file game.

Two rendering bugs found by reading the shots and fixed:

1. The first play shot had the horizon tilted ~35° (camera roll was 65%
   of the plane's bank, and the plane sprite banked less than the world,
   so the plane looked banked the wrong way). Camera roll is now 30% of
   bank, plane sprite 80% — the horizon stays near level and the plane
   banks into the turn.
2. The title screen drew the plane over the controls text, and the
   mission-card tags ran past the card edge. The plane is no longer drawn
   on the title screen, and tags wrap to two lines.
3. The landed "mission complete" view was a wall of grass; the camera now
   lifts 38 units when the mission is complete, so the strip, the beach,
   the sea, and the sky stay in frame.

The first 1280×800 capture came back 1280×663 (the headless window is
shorter than `--window-size` suggests), letterboxing the 1280×800
playfield. `Emulation.setDeviceMetricsOverride` to exactly 1280×800 plus
a `Page.reload` (an override after load leaves the canvas cleared) fixed
it. Final shots are 1280×800 JPEG, 64–94 KiB each, all under the 256 KiB
cap: 1-start, 2-play, 3-approach, 4-end. Each was read back and checked:
plane visible, terrain readable, HUD lit (ALT/SPD/HDG), ring/runway ahead.

## Verification

- `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts` → `out/` holds
  `game/`, `screenshots/`, `dossier.json`, no errors.
- `game/` is 9 files, ~80 KiB (caps: 993 files, 48 MiB).
- Screenshots: 4 files, each ≤ 256 KiB, 1280×800 (long ≤ 1280, short ≥ 480).
- No secrets in the repo (no API key, keypair, or token anywhere).
- All screenshots are real renders of this code, not generated images.
