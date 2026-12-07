# Brick Garden

Brick Garden is a browser arcade game. Bounce the ball into plant bricks to expose their roots. Hit an exposed root within 13 seconds to clear the tile permanently. A canopy grows back if the root survives. Clear every tile to advance through all three gardens.

## Run locally

Open [dist/index.html](dist/index.html) in a browser. The game uses plain HTML, CSS, and JavaScript and has no dependencies or build step.

| Action | Input |
| --- | --- |
| Move the paddle | Left and right arrow keys, A and D, or touch |
| Start or launch | Space or Play game. Tap the board to launch a replacement ball. |
| Pause or resume | P, Escape, or the Pause button |
| Restart the run | Restart garden |

## Source layout

| File | Purpose |
| --- | --- |
| [dist/index.html](dist/index.html) | Canvas, overlays, controls, scoreboard, and field guide |
| [dist/style.css](dist/style.css) | Page layout, responsive sizing, and interface styles |
| [dist/game.js](dist/game.js) | Input handling, game state, physics, progression, and rendering |
| [.openai/hosting.json](.openai/hosting.json) | Sites configuration for serving the static files in `dist/` |

## Game loop

`reset()` starts a run at the first garden with three balls. `fillGarden()` turns the current layout into tiles and docks the ball. `act()` routes the player's primary action according to the current mode, such as launching, resuming, or advancing.

`frame()` uses the browser's animation callback to schedule drawing. An accumulator feeds `step()` fixed intervals of 1/240 second, keeping collision distances consistent across refresh rates. Each step updates the paddle, garden clock, regrowth, particles, and ball. `draw()` paints the latest state using a 1040 × 690 coordinate space. Pointer input is scaled to match the displayed board. Keyboard controls move the paddle at 850 canvas pixels per second.

## Tile lifecycle

| State | On impact | Over time |
| --- | --- | --- |
| Canopy (`leaf`) | Exposes roots and awards 10 points | Stays planted |
| Exposed root (`root`) | Clears permanently and awards 35 points | Grows back after 13 seconds of garden time, once the ball leaves the tile |
| Cleared (`clear`) | The ball passes through | Stays cleared |

The gold bar on an exposed root shows the remaining regrowth time. The clock advances during play and while waiting to serve a replacement ball. Pausing freezes it. Losing a ball preserves the garden and score as long as a ball remains.

## Power-ups

Light blue-gray bricks release a pickup on their first hit. Its symbol identifies the effect. Catch it with the paddle. A brick that regrows keeps its ordinary appearance after releasing its power-up.

| Symbol | Effect |
| --- | --- |
| ↔ | Widens the paddle for 12 seconds |
| ◷ | Slows the ball by 35% for 12 seconds |
| + | Adds a reserve ball, up to five |
| ×3 | Launches two extra balls, or four in Relaxed mode |

Catching another pickup of the same timed type refreshes that effect. Pause freezes the timers. Lose a reserve ball only when all balls in play have fallen. A new garden resets timed effects and keeps any remaining reserves.

Each garden adds a different arrangement of permanent walls, from one barrier in the first garden to three in the last. Balls bounce off their top, bottom, and sides. Falling pickups pass through.

## Game settings

Before starting a run, choose Classic or Dense brick layouts. Dense fills more slots and adds a seventh row to each garden. Relaxed difficulty increases the number of power-up bricks and raises the active-ball cap from five to nine, with four extra balls per multiball pickup. Keyboard paddle speed can be set to 650, 850, or 1050 canvas pixels per second. Restart garden returns to the settings screen.

## Modify the game

- Edit `gardens` in `dist/game.js` to change the layouts. Use `1` for a tile and `0` for a gap. The current layouts fit within sixteen columns and six rows. Keep rows the same length so the layout stays centered. For larger layouts, review the row-color palette and board spacing.
- To change the regrowth duration, update both `hit()` and the bar calculation in `draw()`.
- To tune difficulty, adjust the launch velocities in `launch()` or the paddle bounce angle and speed cap in `step()`.
- Run `node --check dist/game.js` to check JavaScript syntax. For a browser smoke test, launch a ball, expose a root, and watch it regrow. Then clear an exposed root and check that the tile stays empty.
