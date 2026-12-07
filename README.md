# Void Breaker

Void Breaker is a browser arcade game. Break every brick in one hit to advance through three stages. Three hits on the same wall square open a gap.

## Run locally

Open [dist/index.html](dist/index.html) in a browser. The game uses plain HTML, CSS, and JavaScript and has no dependencies or build step.

| Action | Input |
| --- | --- |
| Move the paddle | Left and right arrow keys, A and D, or touch |
| Get ready | Play game or Space |
| Aim a waiting ball | Q and E, or the aim buttons. A dotted guide shows the launch direction. |
| Launch a waiting ball | Space or tap the board |
| Pause or resume | P, Escape, or the Pause button |
| Restart the run | Restart stage |

## Source layout

| File | Purpose |
| --- | --- |
| [dist/index.html](dist/index.html) | Canvas, overlays, controls, scoreboard, and field guide |
| [dist/style.css](dist/style.css) | Page layout, responsive sizing, and interface styles |
| [dist/game.js](dist/game.js) | Input handling, game state, physics, progression, and rendering |
| [.openai/hosting.json](.openai/hosting.json) | Sites configuration for serving the static files in `dist/` |

## Game loop

`reset()` starts a run at the first stage with three balls. `fillStage()` turns the current layout into tiles and docks the ball. `act()` routes the player's primary action according to the current mode, such as launching, resuming, or advancing.

`frame()` uses the browser's animation callback to schedule drawing. An accumulator feeds `step()` fixed intervals of 1/240 second, keeping collision distances consistent across refresh rates. Each step updates the paddle, stage clock, pickups, particles, and balls. `draw()` paints the latest state using a 1280 × 800 coordinate space. Touch input is scaled to match the displayed board. Keyboard controls move the paddle at 850 canvas pixels per second by default.

## Bricks and walls

The timer counts only while balls are in play. Waiting to launch, pausing, and reading the stage-clear screen do not add time. Each completed stage displays its time and difference from its previous best. Stage and full-run records use local browser storage for the selected layout, difficulty, and keyboard paddle speed.

All bricks break in one hit. Each cluster contains one split brick marked with a pale square. It sends two new balls away from the point of impact, up to the active-ball limit. The last eight bricks are outlined. Each wall square takes three hits and shows more cracks as it weakens. Surviving wall squares do not block progression.

## Power-ups

Light blue-gray bricks release a pickup on their first hit. Its symbol identifies the effect. Catch it with the paddle.

| Symbol | Effect |
| --- | --- |
| ↔ | Widens the paddle for 12 seconds |
| ◷ | Slows the ball by 35% for 12 seconds |
| + | Adds a reserve ball, up to five |
| ×3 | Launches two extra balls, or four in Relaxed mode |

Catching another pickup of the same timed type refreshes that effect. Pause freezes the timers. Lose a reserve ball only when all balls in play have fallen. A new stage resets timed effects and keeps any remaining reserves.

Destructible walls surround selected brick clusters on three sides. Stage one has one enclosure, stage two has two, and stage three has four. The entrance direction varies by enclosure. Balls can enter through the opening or through a gap they break. Falling pickups pass through walls.

## Game settings

Before starting a run, choose Classic or Dense brick layouts. Dense fills the gaps and adds a row to each cluster. Relaxed difficulty increases the number of power-up bricks and raises the active-ball cap from five to nine, with four extra balls per multiball pickup. Keyboard paddle speed can be set to 650, 850, or 1050 canvas pixels per second. Restart run returns to the settings screen.

High contrast adds stronger ball and brick outlines and a visible pattern on intact wall squares. Sound volume and mute control the synthesized brick sound. These three preferences can be changed during play and are saved locally.

## Modify the game

- Edit `stages` in `dist/game.js` to choose occupied zones and `clusterPatterns` to change their silhouettes. Use `1` for one brick and `0` for a gap. Check spacing between the clusters, walls, and paddle when changing their dimensions.
- Edit `wallsByLevel` to place walls and `wallDurability` to set hits per wall square.
- To tune difficulty, adjust the launch velocities in `launch()` or the paddle bounce angle and speed cap in `step()`.
- Run `node --check dist/game.js` to check JavaScript syntax. For a browser smoke test, launch a ball, clear a brick in one hit, then hit a wall square three times and check that a gap opens.
