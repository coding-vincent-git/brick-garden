# Void Breaker Project Guide

Void Breaker is a single-player browser arcade game about opening routes through dense brick formations and turning a well-aimed shot into a multiball chain. It includes 15 freely selectable stages and two separate campaigns. Every stage uses the same paddle and ball rules, with different brick arrangements, wall geometry, launch speeds, and opportunities for chain reactions.

The game uses plain HTML, CSS, JavaScript, Canvas 2D, and Web Audio. The repository retains the historical name `brick-garden`. [Play Void Breaker](https://brick-garden.calmbraid.chatgpt.site/)

## Run locally

Open [dist/index.html](dist/index.html) in a modern browser. The game has no dependency installation or build step. To test on a local HTTP origin, run this command from the repository root and open `http://127.0.0.1:8765/` in the browser.

```sh
python -m http.server 8765 --bind 127.0.0.1 --directory dist
```

Node.js is only needed for the repository's verification commands. Python is optional and serves the static files during local testing.

## How to play

1. Choose **Original** or **Classic**, then select a stage or that category's campaign.
2. Select **Play game** to dock the ball at the paddle. Check the dotted guide and the target label for the predicted first contact.
3. Adjust the paddle position or aim, then launch when ready. The initial alignment often points at a split brick or a gold starter gate.
4. Clear every brick to win the stage. Gate breaks are optional and can open a shorter route through a wall.
5. In a campaign, select **Next stage** after a clear. The next stage waits for a new serve and carries over the score, elapsed run time, and remaining reserves.

| Action | Controls |
| --- | --- |
| Move the paddle | Left and Right arrow keys, A and D, or drag the playfield on a touchscreen |
| Make a small adjustment | Tap a movement key or hold Shift while moving |
| Adjust the serve angle | Q and E, or Aim left and Aim right |
| Align with a side lane | Select Side lane on a stage that offers it |
| Get ready or launch | Space, Play game, Serve, or tap the board once the ball is docked |
| Pause or resume | P, Escape, or the Pause and Resume buttons |
| Switch stages mid-run | Pause, pick a destination, and choose Yes to switch or No to keep the paused run |
| Restart | Select Restart run |

The paddle accelerates while a direction is held. Shift lowers keyboard movement speed for fine control. A touchscreen drag moves the paddle, while a short tap during the serve state launches the ball from its current position.

While paused, the category tabs let you browse both stage lists. Choosing a different stage or campaign asks for confirmation. **Yes** starts the selection with a fresh score, timer, and reserves, and waits for a manual serve. **No** or **Escape** restores the original selection and leaves the current run paused with its progress intact.

## Stages and difficulty

Original uses generated silhouettes on a square grid. Each stage defines its shape and wall paths, and selected stages have a side lane that carries a correctly aimed ball above the brick bank. Classic uses five fixed, player-authored reference layouts, with each cell classified as a brick, wall, gate, or empty space.

| Campaign position | Original | Classic |
| --- | --- | --- |
| 1 | Estuary | Pink Workshop |
| 2 | Drift Islands | Green Switchback |
| 3 | Ridgefall | Seven Striped Columns |
| 4 | Tidal Pools | Five Green Shelves |
| 5 | Crescent Reach | Scarlet T-Corridor |
| 6 | Three Inlets | |
| 7 | Atoll | |
| 8 | Soft Arch | |
| 9 | Braided Channel | |
| 10 | Delta Basin | |

Drift Islands, Crescent Reach, and Soft Arch have side lanes. The first serve briefly previews the route. Aligning the paddle and serving straight up feeds the ball into an overhead rail that drops it behind the formation.

| Setting | Standard | Relaxed |
| --- | --- | --- |
| Starting reserve counter | 6 | 7 |
| Active-ball limit | 13 | 19 |
| Launch speed across stage ranks | 390–480 world pixels per second | 340–430 world pixels per second |
| Classic falling pickups per stage | 2.5% of the brick count, capped at 75 | 4% of the brick count, capped at 120 |

Classic uses the same launch-speed progression as Original, sampled across five ranks. Early stages have more help starting a chain. Classic spaces interior splits farther apart than its earlier tuning and gives drill balls more reach to compensate. The **Dense** brick layout adds rows to Original stages. Classic geometry is fixed. Keyboard paddle speed is independently adjustable to 650, 850, or 1,050 world pixels per second.

## Bricks, walls, and power-ups

| Type | Behavior |
| --- | --- |
| Ordinary brick | Breaks in one hit and awards 35 points |
| Split brick | Spawns up to three balls at the impact site. One drills into the bank and fractures nearby ordinary bricks. At the ball limit, the incoming ball receives the drill. |
| Rescue brick | Arms a one-use floor barrier that reflects the next missed ball. The barrier does not stack. |
| Wide-paddle pickup | Falls from a pickup brick. Catching it widens the paddle for 12 seconds. A second catch refreshes the timer. |
| Extra-reserve pickup | Falls from a pickup brick. Catching it adds one reserve, up to eight. |
| Steel wall | Deflects balls and stays intact |
| Gate | Takes damage and opens a gap when destroyed. A highlighted gold starter gate opens a gap and releases up to three balls on the first hit. |

The wide-paddle drop shows a horizontal arrow, and the extra-reserve drop shows a plus sign. Classic distributes about three wide-paddle drops for every extra-reserve drop. The icon artwork is smaller than its catch area so drops stay readable without cluttering the board.

The reserve counter decreases only after every active ball falls. If a reserve remains, the next ball waits on the paddle. Finishing a stage clears temporary power-ups, falling pickups, and the rescue barrier. The final eight bricks receive a visual highlight. If progress stalls late in a stage, a successful paddle bounce can aim slightly toward an exposed brick or a path around a steel wall. A lone ball can earn a fresh drill on a paddle return after 14 seconds without a brick hit.

## Timing, settings, and storage

The HUD shows the score, stage number, run time, best time, remaining bricks, reserve counter, and active effects. Run time advances only while the ball is in play. Waiting for a serve, pausing, and sitting on a results screen add no time. The **Stage times** dialog lists splits and compares them with previous bests.

Best times are stored in the browser's local storage. Individual stages and campaigns use separate records, with additional separation by layout density, difficulty, and keyboard paddle speed. Sound volume, mute, and high contrast are also stored locally. Browser storage restrictions fall back to in-memory records for the current page session. Active runs are kept in memory and a reload starts a fresh session.

Switching away from the page during active play pauses the game. Opening a game tools dialog during active play also pauses it. Sound effects are synthesized in the browser. High contrast strengthens brick, wall, ball, and aim markings. On a narrow portrait screen the HUD sits below the playfield, and on wider or landscape screens it sits alongside it.

## Repository map

| Path | Responsibility |
| --- | --- |
| [dist/index.html](dist/index.html) | Page shell, canvas, menus, HUD, controls, dialogs, and the in-game field guide |
| [dist/style.css](dist/style.css) | Responsive viewport layout, spacing, typography, control states, and high-contrast styles |
| [dist/game.js](dist/game.js) | Stage definitions, simulation, rendering, input, audio, scoring, and local records |
| [tools/pace-check.mjs](tools/pace-check.mjs) | Fixed-seed simulations and regression checks |
| [.openai/hosting.json](.openai/hosting.json) | Static Sites deployment configuration |
| [README.md](README.md) | Quick start and common development tasks |
| [AGENTS.md](AGENTS.md) | Repository collaboration instructions |

## How the engine works

- **Run states.** `show()` synchronizes controls and overlays for intro, serve, play, paused, next, lost, and won. `act()` routes the primary action to the current state. `reset()` creates a new run, and `fillStage()` builds the selected stage and docks its first ball.
- **Physics.** The simulation uses a fixed 1/240-second step in a 1440 × 900 world. The animation callback accumulates real time and limits catch-up after interruptions. `advanceBall()` resolves boundaries, the paddle, the rescue barrier, walls, and bricks. Paddle contact is swept between updates to account for movement by both the ball and the paddle. Spatial buckets narrow collision checks to nearby tiles.
- **Serve guide.** `traceServe()` uses the same collision buckets and launch step as the live ball to predict the first contact with a brick, gate, steel wall, side rail, or board edge. The guide is cached until the player adjusts the aim or position.
- **Rendering.** Canvas follows the displayed size and device pixel ratio while preserving the simulation's aspect ratio. Brick and wall layers snap to device pixels and cache their unchanged cells. The main canvas composites those layers with balls, particles, pickups, and the paddle. The HUD has room for two fixed lines of effects so multiball updates do not move the board.
- **Multiball performance.** New balls are queued until the current physics step ends. At higher ball counts the renderer reduces trails and particles, and the audio engine limits overlapping impacts. Physics keeps the same step rate.

## Development and verification

Original layouts use a `contains(x, y)` predicate with horizontal coordinates from -1 to 1 and vertical coordinates from 0 to 1. Their wall paths are expressed in wall-grid coordinates. Classic stage definitions use a `cell(column, row)` function and an explicit grid size. Keep opening routes playable after editing a silhouette, gate, or wall.

Run these checks from the repository root after changing gameplay.

```sh
node --check dist/game.js
node tools/pace-check.mjs --verify
node tools/pace-check.mjs --verify --relaxed
node tools/pace-check.mjs --verify --dense
node tools/pace-check.mjs --verify --dense --relaxed
git diff --check
```

The harness runs three fixed seeds per stage and reports opening contact, time to multiball, halfway time, peak ball count, remaining progress, and clears within 150 seconds. Verification covers campaign boundaries and separate records, Classic pickup counts, the stalled-ball recovery shot, and serve and cleanup paths. Use a browser to test the parts the harness cannot judge, including keyboard feel, touch controls, visual contrast, and audio.

For a browser smoke test, start an Original stage, serve, and pause after breaking a few bricks. Select a Classic stage and choose **No** to verify that the original HUD remains frozen. Repeat and choose **Yes** to verify the new stage and its manual serve. Check these flows on a narrow portrait viewport and in landscape.

## Deployment

The tracked files in `dist/` are the deployable website. The Sites manifest points to that directory. Publish the static files from the intended Git revision through the project's existing Sites deployment workflow. A push to GitHub records the source revision. A Sites deployment makes that revision available at the game URL. For documentation-only updates, commit and push the Markdown files.
