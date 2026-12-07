# Void Breaker

Void Breaker is a browser arcade game with 15 freely selectable stages. Pick Original or Classic above the stage menu. Classic contains the five player-authored layouts. Each category offers a campaign that plays its own stages in order, with separate best times for the ten-stage Original and five-stage Classic campaigns. Bricks take one hit, gate sections can be broken, and steel walls stay solid.

See the [Project Guide](PROJECT.md) for the full stage catalog, gameplay rules, engine architecture, and deployment workflow.

## Run locally

Open [dist/index.html](dist/index.html) in a browser. The game uses plain HTML, CSS, and JavaScript and has no dependencies or build step.

| Action | Input |
| --- | --- |
| Move the paddle | Tap the left and right arrow keys or A and D for small adjustments. Hold to accelerate, or hold Shift for finer control. Drag on touchscreens. |
| Get ready | Play game or Space |
| Aim a waiting ball | Q and E, or the aim buttons. The dotted guide marks the predicted first contact. The status above the aim controls identifies the target, and gates are highlighted in gold. |
| Launch a waiting ball | Serve, Space, or tap the board |
| Pause or resume | P, Escape, or the Pause button |
| Switch stages during a run | Pause, select a stage, then choose Yes to start it or No to keep the current run. |
| Restart the run | Restart run |

The playfield fits the available browser width and height while preserving its 8:5 aspect ratio. Landscape views keep the HUD alongside the board. Narrow portrait views place it below. Stage times, settings, and the field guide open in scrollable dialogs. Opening a dialog during active play pauses the run, and the Pause button or P resumes it after the dialog closes.

## Source layout

| File | Purpose |
| --- | --- |
| [dist/index.html](dist/index.html) | Canvas, overlays, controls, scoreboard, and field guide |
| [dist/style.css](dist/style.css) | Page layout, responsive sizing, and interface styles |
| [dist/game.js](dist/game.js) | Input handling, game state, physics, progression, and rendering |
| [.openai/hosting.json](.openai/hosting.json) | Sites configuration for serving the static files in `dist/` |

## Game loop

`reset()` starts the selected stage with six reserve balls in Standard mode. `fillStage()` turns the current layout into tiles and docks the ball. `act()` routes the player's primary action according to the current mode, such as launching, resuming, or advancing in Campaign.

`frame()` uses the browser's animation callback to schedule drawing. An accumulator feeds `step()` fixed intervals of 1/240 second, keeping collision distances consistent across refresh rates. Each step updates the paddle, stage clock, pickups, particles, and balls. `draw()` paints the latest state using a 1440 × 900 coordinate space. Touch input is scaled to match the displayed board. Keyboard movement ramps up over 300 milliseconds to a default top speed of 850 canvas pixels per second. Shift scales movement to 35 percent for fine adjustments.

## Bricks and walls

The timer counts only while balls are in play. Waiting to launch, pausing, and reading the stage-clear screen do not add time. Each completed stage displays its time and difference from its previous best. Stage and full-run records use local browser storage for the selected layout, difficulty, and keyboard paddle speed.

All bricks break in one hit. Split bricks, marked with pale squares, appear along the lower edge and every other row inside dense parts of a bank. They spawn up to three balls directly at the broken brick. One ball drills into the bank and fractures nearby plain bricks. Drill depth and fracture radius account for the bank’s cell size. At the active-ball cap, the incoming ball gets the same drill. The last eight bricks are outlined. Wall squares show cracks as they weaken. Surviving wall squares do not block progression.

The starting paddle lines up with a split brick or a gold starter gate. A split brick can have a second split behind it. The starter gate opens a ball-sized gap and releases three balls on impact. When the stage is down to its final few percent and six seconds pass without a brick hit, a successful paddle return can steer slightly toward a brick. It considers exposed brick faces and corners, including direct and single-bank routes around steel and can punch through a breakable gate. After 14 seconds without a brick hit, a lone ball can also earn a fresh drill by making a paddle return.

Collision checks use spatial buckets to limit the number of blocks tested per ball. The brick and wall layers snap their edges to the display’s device pixels. Damaged cells update those caches independently, and the collision world stays at 1440 × 900. At eight active balls, trails, particles, and simultaneous impact sounds are reduced while the physics step stays the same.

## Power-ups

A brick marked with a mint stripe arms a one-use barrier across the bottom of the board. It reflects one missed ball without spending a reserve. The barrier does not stack and resets when the stage changes.

Light blue-gray bricks release a pickup on their first hit. Its symbol identifies the effect. Catch it with the paddle. Classic places fewer drops in dense layouts, with roughly three wide-paddle drops for each extra reserve. Relaxed mode increases the drop allowance.

| Symbol | Effect |
| --- | --- |
| ↔ | Widens the paddle for 12 seconds |
| + | Adds a reserve ball, up to eight |

Catching another pickup of the same timed type refreshes that effect. Pause freezes the timers. Lose a reserve ball only when all balls in play have fallen. A new stage resets timed effects and keeps any remaining reserves.

Each stage has an original silhouette, with shapes inspired by islands, ridges, pools, and channels. A steel shell wraps the top and shoulders of the bank, and amber gate sections can be broken to open shortcuts. A bounce from the underside of a wall is capped at the stage's starting speed, and downward wall returns aimed at an edge can turn inward by up to 12 degrees. Falling pickups pass through walls. Serve angles, paddle returns, and newly split balls are limited to 46 degrees from vertical.

Drift Islands, Crescent Reach, and Soft Arch have a vertical corridor bounded by two breakable walls. Its overhead route is previewed briefly before the first serve. Use Align with side lane before serving, then send the ball straight up. At the top, the route carries it across horizontally and drops it vertically onto a split brick behind the bank. Dragging on touchscreens repositions the paddle while serving, and a tap launches from the current position.

Classic uses the same launch-speed difficulty scale as Original, sampled across its five stages. Opening stages have a longer drill and closer split spacing. Standard launches span 390–480 canvas pixels per second. Relaxed launches span 340–430. Each paddle return adds 5 pixels per second, up to 105 above the stage's starting speed. Split balls use the same stage speed range as their baseline.

## Game settings

Choose any stage before starting a run. Open Game settings to choose Standard or Dense. Dense adds a row to each cluster. Relaxed mode has more power-up bricks, a slower launch, and seven reserve balls. The active-ball cap is thirteen in Standard and nineteen in Relaxed. Keyboard paddle speed can be set to 650, 850, or 1050 canvas pixels per second. Single stages and Campaign have separate records.

High contrast adds stronger ball and brick outlines and a visible pattern on intact wall squares. Sound volume and mute control the synthesized brick sound. These three preferences can be changed during play and are saved locally.

## Modify the game

- Edit a stage's `contains(x, y)` predicate in `dist/game.js` to change its brick silhouette. Coordinates are normalized to −1 through 1 across and 0 through 1 down.
- Edit each stage's `walls` list to change its wall paths. The path points use wall-grid coordinates. The layout generator clears bricks from each path and its adjacent clearance.
- To tune difficulty, adjust the launch velocities in `launch()` or the paddle bounce angle and speed cap in `step()`.
- Run `node --check dist/game.js` to check JavaScript syntax. For a browser smoke test, launch a ball, clear a brick in one hit, then break a wall square and check that a gap opens.

## Compare stage pacing

Run `node tools/pace-check.mjs --verify` to simulate three fixed-seed runs per stage. Use `--relaxed`, `--dense`, or both to compare those settings as well. The same controller launches and moves the paddle in each category. The table reports first contact, first multiball, time to half the bricks, progress, and clears within 150 seconds. Optional source path arguments let you compare another revision. The fixture measures pacing and catches physics regressions. Assess feel and input usability in the browser.
