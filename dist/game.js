/**
 * Browser entry point. The canvas uses a fixed 1440 × 900 coordinate space
 * that CSS scales to fit. Positions are in canvas pixels, velocities in
 * pixels per second, and simulation durations in seconds.
 */
const canvas = document.querySelector('#field');
const ctx = canvas.getContext('2d');
const byId = id => document.getElementById(id);
const { width, height } = canvas;
// A ball must fit through the gap left by a single broken wall square.
const radius = 6;
const physicsStep = 1 / 240;
const rescueColor = '#a1dcc5';
const paddleWidth = 164;
const paddle = { x: width / 2, y: height - 41, width: paddleWidth, height: 15 };
const powerUps = [
  { kind: 'wide', symbol: '↔', color: '#668da0' },
  { kind: 'ball', symbol: '+', color: '#9d8776' },
];
const powerBrickColor = '#7893a9';
const powerDuration = 12;
const pickupRadius = 26;
const pickupDrawRadius = 17;
const maxLives = 8;
const settings = {
  stage: byId('stage-choice'),
  layout: byId('layout-choice'),
  difficulty: byId('difficulty-choice'),
  paddleSpeed: byId('paddle-speed'),
};
let runOptions;
const brickBands = ['#466a90', '#557a99', '#567f87', '#665e8b'];
const brickSize = 52 / 3;
const wallSize = 14;
const wallDurability = 3;
const wallColor = '#78899d';
const breakableWallColor = '#c99462';
const collisionBand = 32;
const cleanupDelay = 6;
const maxAimAssist = Math.PI / 15;
const maxAngleDegrees = 46;
const maxBallAngle = maxAngleDegrees * Math.PI / 180;
const brickColumns = 56;
const brickTop = 104;
const circle = (x, y, cx, cy, rx, ry) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < 1;

// Contours are drawn on a common brick grid. Each stage pairs a distinct
// silhouette with wall paths that follow bends or leave off-center entrances.
const stages = [
  {
    name: 'Estuary',
    columns: 66,
    contains: (x, y) => y < .89 - .11 * x * x && Math.abs(x - .22 * Math.sin(y * 4)) > .075 + y * .1,
    walls: [[[-3, 5], [-4, 11], [-3, 17], [0, 21]], [[78, 5], [79, 12], [77, 18], [74, 21]]],
  },
  {
    name: 'Drift Islands',
    sideRoute: 'left',
    contains: (x, y) => circle(x, y, -.48, .43, .53, .46) || circle(x, y, .51, .52, .48, .44),
    walls: [[[73, 3], [77, 7], [79, 14], [77, 21]]],
  },
  {
    name: 'Ridgefall',
    contains: (x, y) => y > .08 + .18 * x && y < .68 + .28 * x + .08 * Math.cos(x * 7),
    walls: [[[-2, 5], [-1, 12], [1, 17]], [[77, 5], [78, 10], [76, 16], [73, 20]]],
  },
  {
    name: 'Tidal Pools',
    contains: (x, y) => y < .92 - .16 * x * x &&
      !circle(x, y, -.55, .46, .2, .23) && !circle(x, y, .09, .27, .24, .19) &&
      !circle(x, y, .53, .57, .18, .23),
    walls: [[[-1, 5], [-2, 12], [0, 18], [4, 21]], [[74, 7], [77, 13], [76, 19]]],
  },
  {
    name: 'Crescent Reach',
    sideRoute: 'right',
    contains: (x, y) => circle(x, y, 0, .38, 1.05, .58) && !circle(x, y, .28, .62, .67, .36),
    walls: [[[1, 3], [-2, 9], [-2, 15], [1, 21]]],
  },
  {
    name: 'Three Inlets',
    contains: (x, y) => y < .93 - .12 * x * x && [ -.62, -.05, .55 ].every((mouth, i) =>
      y < .27 + i * .13 || Math.abs(x - mouth - .15 * Math.sin(y * 5 + i)) > .06 + y * .035),
    walls: [[[-3, 5], [-4, 12], [-2, 19]], [[75, 4], [79, 10], [78, 17], [75, 21]]],
  },
  {
    name: 'Atoll',
    contains: (x, y) => circle(x, y, 0, .48, 1.04, .55) && !circle(x, y, -.13, .43, .44, .24) &&
      !(y > .64 && Math.abs(x + .44 + y * .13) < .08),
    walls: [[[4, 4], [0, 9], [-1, 15], [2, 20]], [[72, 5], [76, 10], [77, 16], [75, 20]]],
  },
  {
    name: 'Soft Arch',
    sideRoute: 'left',
    contains: (x, y) => y > .04 + .18 * x * x && y < .92 - .1 * x * x &&
      (y < .37 + .65 * x * x || Math.abs(x) > .64),
    walls: [[[74, 4], [78, 9], [79, 15], [76, 20]]],
  },
  {
    name: 'Braided Channel',
    contains: (x, y) => y < .94 - .13 * x * x && Math.abs(x - .27 * Math.sin(y * 8)) > .11 &&
      !(x < -.47 && y > .55 && y < .62 + Math.abs(x) * .09),
    walls: [[[-2, 4], [-4, 11], [-1, 18], [2, 21]], [[76, 7], [78, 13], [75, 20]]],
  },
  {
    name: 'Delta Basin',
    contains: (x, y) => y < .95 - .1 * x * x &&
      (y < .32 || Math.abs(x - (y - .45) * .59) > .07) &&
      (y < .46 || Math.abs(x + y * .84 - .29) > .07) &&
      !circle(x, y, .63, .34, .18, .16),
    walls: [[[0, 4], [-4, 10], [-4, 17], [0, 22]], [[75, 4], [79, 11], [79, 17], [75, 22]]],
  },
];
const campaignStageCount = stages.length;
// Player-authored reference layouts, transcribed from the supplied screenshots.
// For the seven columns, repeat the unobscured pattern behind the overlay.
const playerLayouts = [
  {
    name: 'Pink Workshop', columns: 50, rows: 50, rank: 0, serveColumn: 13.5,
    cell(column, row) {
      if (column === 0 || column === 49) return 'steel';
      if (row === 49) return column >= 12 && column <= 15 ? null : 'gate';
      if (row === 45 && column >= 10 && column <= 44) return 'gate';
      if (row > 45 && column >= 10 && column <= 44) {
        return column === 10 || column === 44 ? 'gate' : null;
      }
      if (row >= 17 && column >= 17 && column <= 27) {
        if (row === 17 || column === 17) return 'gate';
        if (column === 27) return row >= 39 ? 'blueGate' : 'gate';
        return row >= 23 && (column === 21 || column === 22) ? 'gate' : null;
      }
      return 'pink';
    },
  },
  {
    name: 'Green Switchback', columns: 91, rows: 62, rank: 2,
    cell(column, row) {
      const x = 4 + (column + .5) * 2.9;
      const y = 38 + (row + .5) * 2.9;
      if ((x >= 213 && x < 234 && (y < 66 || y >= 190)) ||
          (x >= 39 && x < 234 && ((y >= 66 && y < 87) || (y >= 171 && y < 191))) ||
          (x >= 39 && x < 59 && y >= 87 && y < 171)) return null;
      return 'green';
    },
  },
  {
    name: 'Seven Striped Columns', columns: 87, rows: 90, rank: 4,
    cell(column, row) {
      if (column % 13 >= 9) return null;
      if ((row >= 27 && row < 31) || (row >= 58 && row < 63)) return 'gate';
      return row >= 31 && row < 58 ? 'orange' : 'green';
    },
  },
  {
    name: 'Five Green Shelves', columns: 161, rows: 55, rank: 6, fractureRadius: 1,
    cell(column, row) {
      const x = 18 + (column + .5) * 3.5;
      const y = 21 + (row + .5) * 3.5;
      const inBank = (x >= 38 && x < 230) || (x >= 248 && x < 349) || (x >= 367 && x < 559);
      if ((y < 25 && x >= 24 && x < 573) ||
          (y < 210 && ((x >= 24 && x < 28) || (x >= 570 && x < 574)))) return 'steel';
      if (y >= 209 && y < 214 && ((x < 230) || (x >= 248 && x < 349) || x >= 367)) return 'gate';
      return y >= 35 && y < 200 && (y - 35) % 35 < 24.5 && inBank ? 'green' : null;
    },
  },
  {
    name: 'Scarlet T-Corridor', columns: 100, rows: 100, rank: 9, fractureRadius: 1, serveColumn: 15,
    cell(column, row) {
      const x = 10 + (column + .5) * 3.93;
      const y = 20 + (row + .5) * 3.93;
      if (row < 2 || column < 2 || column >= 98) return 'steel';
      if (row >= 98) return x >= 55 && x < 88 ? null : 'gate';
      if (x >= 72 && x < 347 && y >= 137 && y < 185) {
        if (x < 80 || x >= 340) return 'yellowGate';
        if (y < 145 || (y >= 177 && (x < 205 || x >= 230))) return 'gate';
        return null;
      }
      if (x >= 198 && x < 238 && y >= 185 && y < 342) {
        if (x < 205 || x >= 230) return 'gate';
        return null;
      }
      const stepTop = x < 230 ? 342 : 335;
      const stepRight = x < 230 ? 230 : 301;
      if (x >= 48 && x < stepRight && y >= stepTop) {
        if (x < 56 || x >= 293 || y < stepTop + 8) return 'gate';
        return null;
      }
      return 'scarlet';
    },
  },
];
for (const [index, layout] of playerLayouts.entries()) {
  stages.push({ ...layout, classic: true, reference: true, walls: [], recordId: index + 25 });
}
const classicStageCount = playerLayouts.length;
// Each campaign owns an inclusive stage range and an independent record key.
const campaigns = {
  campaign: { first: 0, last: campaignStageCount - 1, label: 'Original' },
  'classic-campaign': { first: campaignStageCount, last: stages.length - 1, label: 'Classic' },
};
const stageTimes = byId('stage-time-list');
const groupButtons = [byId('group-original'), byId('group-classic')];
const stageSwitch = byId('stage-switch');
let classicGroup = false;

function populateStageChoices(classic, choosing = false) {
  classicGroup = classic;
  settings.stage.replaceChildren();
  if (choosing) {
    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = 'Choose a stage';
    placeholder.disabled = true;
    placeholder.hidden = true;
    settings.stage.append(placeholder);
  }
  const campaignKey = classic ? 'classic-campaign' : 'campaign';
  const option = document.createElement('option');
  option.value = campaignKey;
  const count = classic ? classicStageCount : campaignStageCount;
  option.textContent = `Campaign · all ${count} stages`;
  settings.stage.append(option);
  stages.forEach(({ name }, index) => {
    if ((index >= campaignStageCount) !== classic) return;
    const option = document.createElement('option');
    option.value = String(index);
    const number = classic ? index - campaignStageCount + 1 : index + 1;
    option.textContent = number + '. ' + name;
    settings.stage.append(option);
  });
  settings.stage.value = choosing ? '' : String(classic ? campaignStageCount : 0);
  groupButtons.forEach((button, index) => button.setAttribute('aria-pressed', String(index === Number(classic))));
}

function isClassicSelection(selection) {
  return selection === 'classic-campaign' || Number(selection) >= campaignStageCount;
}

function restoreStageChoice() {
  const selection = runOptions.stage;
  const classic = isClassicSelection(selection);
  if (classic !== classicGroup) populateStageChoices(classic);
  settings.stage.value = selection;
}

for (const [index, button] of groupButtons.entries()) {
  button.onclick = () => {
    const classic = Boolean(index);
    if ((mode !== 'intro' && mode !== 'paused') || classicGroup === classic) return;
    if (mode === 'paused') {
      // Browse either category without replacing the frozen run.
      if (classic === isClassicSelection(runOptions.stage)) restoreStageChoice();
      else populateStageChoices(classic, true);
      return;
    }
    populateStageChoices(classic);
    reset();
  };
}
stages.forEach((_, index) => {
  const split = document.createElement('p');
  split.id = 'split-' + index;
  stageTimes.append(split);
});
populateStageChoices(false);
const keys = new Set();
const movementKeys = new Set(['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD']);
const keyboardMove = { direction: 0, held: 0, startedAt: 0 };
const accelerationTime = .3;
const tapSpeedRatio = .12;
const fineSpeedRatio = .35;
// Modes: intro, serve, play, paused, next, lost, won.
// The stage clock runs during play and while serving. Overlays freeze it.
let tiles, wallBlocks, level, score, lives, mode, previousMode, time, particles, balls;
let pickups, wideUntil, pickupNotice, noticeUntil;
let rescueReady;
let spawnedBalls;
let elapsed, recordKey, bestTime, audioContext;
let stageStart, aimAngle, remainingBricks;
let stageArtInvalid = true;
let stageGrid, drillHits, fractureRadius, stageBrickCount;
const dirtyBricks = new Set();
const dirtyWalls = new Set();
let frameDirty = true;
let hudDirty = false;
let chainCount, chainUntil, nextTrailAt;
let servePreview;
const serveTargetText = {
  brick: 'Brick ahead',
  gate: 'Gate ahead',
  steel: 'Steel ahead',
  rail: 'Side lane aligned',
  edge: 'Board edge ahead',
};
let lastCleanupProgress, lastRecovery, brickBuckets, wallBuckets;
let lastBrickSound = -Infinity;
const sessionRecords = new Map();
const timeDisplay = byId('run-time');
const effectsLine = byId('effects-main');
const chainLine = byId('effects-detail');
const bestDisplay = byId('best-time');
const aimControls = byId('aim-controls');
const routeAim = byId('aim-route');
let sideRoute;
let routePreviewUntil, routePreviewShown, touchStart;
const controlStatus = byId('control-status');
const stageLock = byId('stage-lock');
const preferenceKey = 'void-breaker:preferences';
const volumeControl = byId('sound-volume');
const muteControl = byId('sound-muted');
const contrastControl = byId('high-contrast');
const preferences = { volume: 70, muted: false, contrast: false };

try {
  const saved = JSON.parse(window.localStorage.getItem(preferenceKey));
  if (saved && typeof saved === 'object') {
    if (Number.isFinite(saved.volume)) preferences.volume = Math.max(0, Math.min(100, saved.volume));
    preferences.muted = saved.muted === true;
    preferences.contrast = saved.contrast === true;
  }
} catch {
  // Default preferences also work without persistent storage.
}
volumeControl.value = preferences.volume;
muteControl.checked = preferences.muted;
contrastControl.checked = preferences.contrast;

function applyPreferences() {
  frameDirty = true;
  byId('volume-value').textContent = `${preferences.volume}%`;
  document.documentElement.classList.toggle('high-contrast', preferences.contrast);
}

for (const control of [volumeControl, muteControl, contrastControl]) {
  control.addEventListener('input', () => {
    preferences.volume = Number(volumeControl.value);
    preferences.muted = muteControl.checked;
    preferences.contrast = contrastControl.checked;
    applyPreferences();
    try {
      window.localStorage.setItem(preferenceKey, JSON.stringify(preferences));
    } catch {
      // Preferences remain available until the page closes.
    }
  });
}
applyPreferences();

function formatTime(seconds) {
  const wholeSeconds = Math.floor(seconds + 1e-8);
  const minutes = String(Math.floor(wholeSeconds / 60)).padStart(2, '0');
  const remainder = String(wholeSeconds % 60).padStart(2, '0');
  return `${minutes}:${remainder}`;
}

function updateClock() {
  const label = formatTime(elapsed);
  if (timeDisplay.textContent !== label) timeDisplay.textContent = label;
}

function readRecord(key) {
  let best = sessionRecords.get(key);
  try {
    const stored = Number(window.localStorage.getItem(key));
    if (Number.isFinite(stored) && stored > 0 && (best === undefined || stored < best)) best = stored;
  } catch {
    // The session record still works when browser storage is unavailable.
  }
  return best;
}

function saveRecord(key, seconds) {
  sessionRecords.set(key, seconds);
  try {
    window.localStorage.setItem(key, String(seconds));
  } catch {
    // Keep the record for the current session.
  }
}

function stageRecordNumber(index) {
  return (stages[index].recordId ?? index) + 1;
}

function loadBestTime() {
  const recordStage = runOptions.campaign ? runOptions.stage : (stages[level].recordId ?? level);
  // Keep times on the revised course separate from the previous layout.
  recordKey = `void-breaker:best:classic-chains:${recordStage}:${Number(runOptions.dense)}:${Number(runOptions.relaxed)}:${runOptions.paddleSpeed}`;
  bestTime = readRecord(recordKey);
  bestDisplay.textContent = bestTime === undefined ? '—' : formatTime(bestTime);
}

/** Compare this split with the previous record before storing a faster time. */
function finishStage() {
  const seconds = elapsed - stageStart;
  const key = `${recordKey}:stage:${stageRecordNumber(level)}`;
  const previousBest = readRecord(key);
  const faster = previousBest === undefined || seconds < previousBest;
  if (faster) saveRecord(key, seconds);
  const difference = previousBest === undefined ? '' :
    ` (${faster ? '−' : '+'}${formatTime(Math.abs(seconds - previousBest))})`;
  const label = stages[level].name;
  const split = `${label} · ${formatTime(seconds)} · ${faster ? 'New best' : 'vs. best'}${difference}`;
  byId(`split-${level}`).textContent = `${label}\n${formatTime(seconds)} · ${faster ? 'New best' : 'vs. best'}${difference}`;
  if (!runOptions.campaign || level === runOptions.campaign.last) finishRun(split);
  else show('next', 'Stage cleared!', split, 'Next stage');
}

function finishRun(split) {
  const newBest = bestTime === undefined || elapsed < bestTime;
  if (newBest) {
    bestTime = elapsed;
    saveRecord(recordKey, elapsed);
    bestDisplay.textContent = formatTime(bestTime);
  }
  const result = newBest ? 'New best' : 'Time';
  const campaign = runOptions.campaign;
  const title = campaign ? `${campaign.label} campaign cleared!` : `${stages[level].name} cleared!`;
  const summary = campaign ? `${result} · ${formatTime(elapsed)} · Score ${score}\n${split}` : `${split}\nScore ${score}`;
  show('won', title, summary, 'Play again');
}

function unlockAudio() {
  if (!window.AudioContext) return;
  try {
    audioContext ??= new window.AudioContext();
    if (audioContext.state === 'suspended') audioContext.resume().catch(() => {});
  } catch {
    // Audio is optional, so the game can still run when the browser blocks it.
  }
}

function playBrickSound() {
  if (preferences.muted || preferences.volume === 0 || audioContext?.state !== 'running') return;
  const now = audioContext.currentTime;
  // Space out simultaneous hits so multiball does not produce a loud burst.
  if (now - lastBrickSound < (balls.length >= 8 ? .075 : .032)) return;
  lastBrickSound = now;
  const tone = audioContext.createOscillator();
  const volume = audioContext.createGain();
  tone.type = 'triangle';
  tone.frequency.setValueAtTime(1180, now);
  tone.frequency.exponentialRampToValueAtTime(620, now + .045);
  const peak = .09 * preferences.volume / 100;
  volume.gain.setValueAtTime(peak, now);
  volume.gain.exponentialRampToValueAtTime(peak / 90, now + .055);
  tone.connect(volume);
  volume.connect(audioContext.destination);
  tone.start(now);
  tone.stop(now + .06);
  tone.onended = () => {
    tone.disconnect();
    volume.disconnect();
  };
}

function hud() {
  hudDirty = false;
  byId('score').textContent = String(score).padStart(4, '0');
  byId('level').textContent = stages[level].classic
    ? `${level - campaignStageCount + 1} / ${classicStageCount}`
    : `${level + 1} / ${campaignStageCount}`;
  byId('remaining-bricks').textContent = remainingBricks;
  byId('lives').textContent = lives;
  byId('lives').setAttribute('aria-label', `${lives} balls left`);
}

/** Change modes and synchronize the overlay and pause button. */
function show(next, title = '', description = '', button = '') {
  if (next === 'serve' && document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();
  mode = next;
  frameDirty = true;
  aimControls.closest('.game').dataset.mode = next;
  if (next !== 'play' && next !== 'serve') clearKeyboardMovement();
  touchStart = null;
  aimControls.hidden = next !== 'serve';
  if (next === 'serve') servePreview = undefined;
  routeAim.hidden = !sideRoute;
  if (next === 'serve' && sideRoute && !routePreviewShown) {
    routePreviewShown = true;
    routePreviewUntil = time + 3.5;
  }
  const canChooseStage = next === 'intro' || next === 'paused';
  stageLock.hidden = canChooseStage;
  stageLock.textContent = next === 'play' || next === 'serve' ? 'Pause to change stage' : 'Restart to change stage';
  byId('settings-lock').hidden = next === 'intro';
  for (const button of groupButtons) button.disabled = !canChooseStage;
  controlStatus.textContent = next === 'serve' ? 'Ready to serve' :
    next === 'play' ? 'Ball in play' : next === 'paused' ? 'Paused' : '';
  for (const control of Object.values(settings)) control.disabled = next !== 'intro';
  settings.stage.disabled = !canChooseStage;
  const fixedLayout = Boolean(stages[level].reference);
  settings.layout.hidden = fixedLayout;
  settings.layout.disabled ||= fixedLayout;
  byId('density-label').hidden = fixedLayout;
  byId('fixed-layout').hidden = !fixedLayout;
  byId('overlay').hidden = ['play', 'serve'].includes(next);
  byId('overlay').setAttribute('data-mode', next);
  byId('headline').textContent = title;
  byId('description').textContent = description;
  byId('action').replaceChildren(document.createTextNode(button + ' '));
  const key = document.createElement('kbd');
  key.textContent = 'Space';
  byId('action').append(key);
  byId('pause').disabled = !['play', 'serve', 'paused'].includes(next);
  byId('pause').firstChild.textContent = next === 'paused' ? 'Resume ' : 'Pause ';
}

/** Attach the ball to the paddle until launch and clear its old trail. */
function dockBall() {
  balls = [{ x: paddle.x, y: paddle.y - radius - 2, vx: 0, vy: 0, trail: [] }];
}

/** Rasterize each authored wall path as connected, destructible squares. */
function buildWalls(paths) {
  const blocks = new Map();
  const hp = (stages[level].rank ?? level) < 4 || runOptions.relaxed ? 2 : wallDurability;
  const addBlock = (column, row) => {
    const x = width / 2 - 518 + column * wallSize;
    const y = 28 + row * wallSize;
    // Short gate sections are breakable. The rest of the shell stays solid.
    const gateStart = 18 + (level % 3) * 5;
    const breakable = (row === 3 && column >= gateStart && column < gateStart + 4) ||
      (row >= 12 && row <= 15 && (column < 8 || column > 68));
    blocks.set(column + ',' + row, { x, y, w: wallSize, h: wallSize, hp, maxHp: hp, breakable });
  };
  for (const path of paths) {
    let [column, row] = path[0];
    addBlock(column, row);
    for (const [endColumn, endRow] of path.slice(1)) {
      const dx = endColumn - column;
      const dy = endRow - row;
      const steps = Math.max(Math.abs(dx), Math.abs(dy));
      const startColumn = column;
      const startRow = row;
      for (let step = 1; step <= steps; step++) {
        const nextColumn = startColumn + Math.round(dx * step / steps);
        const nextRow = startRow + Math.round(dy * step / steps);
        if (nextColumn !== column && nextRow !== row) addBlock(nextColumn, row);
        addBlock(nextColumn, nextRow);
        column = nextColumn;
        row = nextRow;
      }
    }
  }
  return [...blocks.values()];
}

/** Index solids in two dimensions so dense layouts keep collision work local. */
function indexBlocks(blocks) {
  const buckets = [];
  for (const block of blocks) {
    const top = Math.floor((block.y - radius) / collisionBand);
    const bottom = Math.floor((block.y + block.h + radius) / collisionBand);
    const left = Math.floor((block.x - radius) / collisionBand);
    const right = Math.floor((block.x + block.w + radius) / collisionBand);
    for (let row = top; row <= bottom; row++) {
      const band = buckets[row] ??= [];
      for (let column = left; column <= right; column++) (band[column] ??= []).push(block);
    }
  }
  return buckets;
}

/** Pick a paddle-facing brick with a clear vertical path from the serve line. */
function findStarterBrick(grid, canChain = () => true) {
  // Only the bottom brick of each column can have a clear vertical serve.
  // Testing those candidates avoids scanning thousands of buried cells.
  const candidates = Array.from({ length: grid[0].length }, (_, column) =>
    grid.findLast(row => row[column])?.[column]).filter(Boolean);
  candidates.sort((a, b) => b.y - a.y ||
    Math.abs(a.x + a.w / 2 - width / 2) - Math.abs(b.x + b.w / 2 - width / 2));
  const launchY = paddle.y - radius - 2;
  return candidates.find(tile => {
    const x = tile.x + tile.w / 2;
    const bottom = tile.y + tile.h;
    const blocksPath = block => block.y < launchY && block.y + block.h > bottom &&
      x > block.x - radius && x < block.x + block.w + radius;
    return canChain(tile) && !wallBlocks.some(blocksPath) &&
      !tiles.some(block => block !== tile && blocksPath(block));
  });
}

/** Build the stage's brick grid and destructible walls. */
function fillStage() {
  const stage = stages[level];
  const columns = stage.columns ?? brickColumns;
  const rowCount = stage.rows ?? (runOptions.dense ? 26 : 23);
  const cellSize = stage.reference ? Math.min(1120 / columns, 580 / rowCount) : brickSize;
  const left = (width - columns * cellSize) / 2;
  const wallClearance = radius + 4;
  sideRoute = makeSideRoute(stage.sideRoute, left, columns);
  routePreviewShown = false;
  routePreviewUntil = 0;
  // The cap links the shoulders into a shell while leaving the underside open.
  const leftShoulder = level === 0 ? -2 : 2 + level % 3;
  const rightShoulder = level === 0 ? 77 : 75 - level % 3;
  const shell = [[leftShoulder, 13], [leftShoulder, 7], [leftShoulder + 6, 3],
    [rightShoulder - 6, 3], [rightShoulder, 7], [rightShoulder, 13]];
  wallBlocks = stage.reference ? [] :
    buildWalls([...stage.walls, shell]).filter(wall => !sideRoute || !blocksSideRoute(wall, sideRoute));
  if (sideRoute) addChannelWalls(sideRoute);
  const grid = Array.from({ length: rowCount }, () => Array(columns));
  stageGrid = grid;
  // Give early stages a longer drill. Scale its reach sublinearly with
  // density so a compact bank can still survive more than one good return.
  const rank = stage.rank ?? level;
  const baseDrill = Math.round(5 * Math.sqrt(brickSize / cellSize)) + Number(rank < 3);
  // A slightly longer Classic drill can reach the next, more widely spaced split.
  drillHits = Math.min(11, baseDrill) + (stage.classic ? 2 : 0);
  fractureRadius = stage.fractureRadius ?? Math.max(1, Math.min(2, Math.round(brickSize / cellSize) - 1));
  stageArtInvalid = true;
  dirtyBricks.clear();
  dirtyWalls.clear();
  tiles = [];
  for (let row = 0; row < rowCount; row++) {
    for (let column = 0; column < columns; column++) {
      const u = 2 * (column + .5) / columns - 1;
      const v = (row + .5) / rowCount;
      const x = left + column * cellSize;
      const y = brickTop + row * cellSize;
      const cell = stage.reference ? stage.cell(column, row) : null;
      if (stage.reference && !cell) continue;
      if (cell === 'steel' || cell === 'gate' || cell === 'blueGate' || cell === 'yellowGate') {
        wallBlocks.push({ x, y, w: cellSize, h: cellSize, hp: 2, maxHp: 2,
          breakable: cell !== 'steel', referenceColor: cell === 'blueGate' ? '#3595ba' : cell === 'yellowGate' ? '#e1cb35' : '#787876' });
        continue;
      }
      if (sideRoute && (sideRoute.sign > 0 ? x < sideRoute.edge - .01 : x + brickSize > sideRoute.edge + .01)) continue;
      const rearTarget = sideRoute && row < 2 &&
        Math.abs(x + brickSize / 2 - sideRoute.edge) < 3 * brickSize;
      if (!stage.reference && !rearTarget && !stage.contains(u, v)) continue;
      if (!stage.reference && wallBlocks.some(wall => x - wallClearance < wall.x + wall.w &&
          x + brickSize + wallClearance > wall.x && y - wallClearance < wall.y + wall.h &&
          y + brickSize + wallClearance > wall.y)) continue;
      const tile = {
        x, y, row, column, w: cellSize, h: cellSize, cleared: false,
        color: stage.reference ? { pink: '#e92768', scarlet: '#e13c2a', green: '#41df31', orange: '#eaa32c' }[cell] :
          brickBands[(Math.floor((row + 2 * Math.sin(u * 4)) / 3) + level + brickBands.length) % brickBands.length],
      };
      // Reward a clean rear entry with a split brick on the first row.
      if (rearTarget && row === 0 && Math.abs(x + brickSize / 2 - sideRoute.edge) < brickSize) {
        tile.split = true;
      }
      grid[row][column] = tile;
      tiles.push(tile);
    }
  }
  // Place split bricks at the lower edge along several lanes across the field.
  for (let column = 3; column < columns; column += 5) {
    const tile = grid.findLast(line => line[column])?.[column];
    if (tile) tile.split = true;
  }
  // Stagger split bricks across the interior instead of lining them up at the edge.
  const isInterior = ({ row, column }) => Boolean(grid[row - 1]?.[column] &&
    grid[row + 1]?.[column] && grid[row][column - 1] && grid[row][column + 1]);
  // Keep the opening splits; space interior splits farther apart on Classic grids.
  const splitSpacing = stage.classic ? (runOptions.relaxed ? 4 : 6) :
    runOptions.relaxed ? 3 : rank < 3 ? 4 : 5;
  for (const tile of tiles) {
    if (tile.row % 2 === 1 && (tile.column + Math.floor(tile.row / 2) + level) % splitSpacing === 0 &&
        isInterior(tile)) tile.split = true;
  }
  brickBuckets = indexBlocks(tiles);
  wallBuckets = indexBlocks(wallBlocks);
  const findRelay = starter => {
    for (let step = 1; step <= 4; step++) {
      const relay = grid[starter.row - step]?.[starter.column];
      if (!relay) break;
      if (isInterior(relay)) return relay;
    }
    return undefined;
  };
  const starter = findStarterBrick(grid, findRelay) ?? findStarterBrick(grid);
  const entranceX = stage.serveColumn === undefined ? width / 2 : left + stage.serveColumn * cellSize;
  const openingGate = stage.reference && !starter ? findOpeningGate(entranceX) : undefined;
  if (openingGate) openingGate.starter = true;
  if (starter) {
    starter.split = true;
    starter.starter = true;
    // Seed a second split behind the starter so the forward ball can reach it.
    const relay = findRelay(starter);
    if (relay) relay.split = true;
  }
  // Put a few rescue bricks near the lower edge, separate from split bricks.
  for (const fraction of [.2, .5, .8]) {
    const column = Math.floor(columns * fraction);
    const row = grid.findLast(line => line[column] && !line[column].split);
    if (row) row[column].rescue = true;
  }
  placePickups(stage.classic);
  time = 0;
  stageStart = elapsed;
  lastCleanupProgress = lastRecovery = elapsed;
  remainingBricks = stageBrickCount = tiles.length;
  aimAngle = starter || openingGate || stage.serveColumn !== undefined ? 0 : level % 2 ? -26 : 26;
  particles = [];
  pickups = [];
  spawnedBalls = [];
  rescueReady = false;
  wideUntil = noticeUntil = chainCount = chainUntil = nextTrailAt = 0;
  pickupNotice = '';
  paddle.width = paddleWidth;
  paddle.x = openingGate ? openingGate.x + openingGate.w / 2 : starter ? starter.x + starter.w / 2 : entranceX;
  dockBall();
  hud();
  updatePowerStatus();
}

function placePickups(classic) {
  if (classic) {
    const eligible = tiles.filter(tile => !tile.split && !tile.rescue);
    const rate = runOptions.relaxed ? .04 : .025;
    const limit = runOptions.relaxed ? 120 : 75;
    const count = Math.min(eligible.length, limit, Math.round(tiles.length * rate));
    for (let i = 0; i < count; i++) {
      // Spread drops across the bank and keep extra reserves less common.
      const index = Math.floor((i + .5) * eligible.length / count);
      eligible[index].power = powerUps[Number(i % 4 === 3)];
    }
    return;
  }

  const spacing = runOptions.relaxed ? 3 : 5;
  tiles.forEach((tile, index) => {
    if (!tile.split && !tile.rescue && (index + level) % spacing === 0) {
      tile.power = powerUps[Math.floor((index + level) / spacing) % powerUps.length];
    }
  });
}

/** Find a launch-aligned gate with no solid wall in front of it. */
function findOpeningGate(entranceX) {
  const candidates = wallBlocks.filter(wall => wall.breakable);
  candidates.sort((a, b) => Math.abs(a.x + a.w / 2 - entranceX) - Math.abs(b.x + b.w / 2 - entranceX) || b.y - a.y);
  return candidates.find(wall => {
    const centerX = wall.x + wall.w / 2;
    return !wallBlocks.some(other => other.y > wall.y + .01 &&
      centerX > other.x - radius && centerX < other.x + other.w + radius);
  });
}

/** Define a vertical entry, a horizontal overhead rail, and a rear exit. */
function makeSideRoute(side, left, columns) {
  if (!side) return null;
  const sign = side === 'left' ? 1 : -1;
  const edge = side === 'left' ? left + 2 * brickSize : left + (columns - 2) * brickSize;
  return { sign, edge, x: edge - 100 * sign, railY: 48, exitX: edge + 12 * sign };
}

function blocksSideRoute(wall, route) {
  const outer = route.x - route.sign * 50;
  const inner = route.exitX + route.sign * 16;
  return wall.x < Math.max(outer, inner) && wall.x + wall.w > Math.min(outer, inner);
}

/** Create two real, breakable walls around the ball's vertical approach. */
function addChannelWalls(route) {
  const hp = level < 4 || runOptions.relaxed ? 2 : wallDurability;
  const outer = route.x - (route.sign > 0 ? 42 : -28);
  const inner = route.x + (route.sign > 0 ? 28 : -42);
  for (const [x, length] of [[outer, 18], [inner, 14]]) {
    for (let i = 0; i < length; i++) {
      const y = route.railY + 28 + wallSize * i;
      wallBlocks.push({ x, y, w: wallSize, h: wallSize, hp, maxHp: hp, breakable: x === inner && i >= 9 });
    }
  }
}

function reset() {
  const selection = settings.stage.value || '0';
  const campaign = campaigns[selection];
  runOptions = {
    stage: selection,
    campaign,
    dense: settings.layout.value === 'dense',
    relaxed: settings.difficulty.value === 'relaxed',
    paddleSpeed: Number(settings.paddleSpeed.value) || 850,
  };
  level = campaign?.first ?? Number(selection);
  score = 0;
  lives = runOptions.relaxed ? 7 : 6;
  elapsed = 0;
  updateClock();
  loadBestTime();
  for (let i = 0; i < stages.length; i++) {
    const best = readRecord(`${recordKey}:stage:${stageRecordNumber(i)}`);
    const item = byId(`split-${i}`);
    item.hidden = campaign ? i < campaign.first || i > campaign.last : i !== level;
    const stageNumber = stages[i].classic ? i - campaignStageCount + 1 : i + 1;
    item.textContent = `${stageNumber}. ${stages[i].name}\n${best === undefined ? '—' : `Best · ${formatTime(best)}`}`;
  }
  fillStage();
  show('intro', campaign ? `${campaign.label} campaign` : stages[level].name,
    wallBlocks.some(wall => wall.starter) ? 'Serve toward the gold gate to open a path and release three balls.' :
      'Clear the bricks. Break gates to open shortcuts.', 'Play game');
}

function launch() {
  // Release button focus so Space can launch a replacement ball later.
  if (document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();
  unlockAudio();
  routePreviewUntil = 0;
  const [ball] = balls;
  const angle = aimAngle * Math.PI / 180;
  const speed = stageBallSpeed();
  ball.vx = Math.sin(angle) * speed;
  ball.vy = -Math.cos(angle) * speed;
  show('play');
}

/** Use a fixed world speed regardless of display refresh rate. */
function stageBallSpeed() {
  return (runOptions.relaxed ? 340 : 390) + (stages[level].rank ?? level) * 10;
}

function adjustAim(amount) {
  if (mode !== 'serve') return;
  aimAngle = Math.max(-maxAngleDegrees, Math.min(maxAngleDegrees, aimAngle + amount));
}

for (const [id, amount] of [['aim-left', -6], ['aim-right', 6]]) {
  byId(id).onclick = event => {
    adjustAim(amount);
    event.currentTarget.blur();
  };
}

routeAim.onclick = event => {
  if (mode === 'serve' && sideRoute) {
    move(sideRoute.x);
    aimAngle = 0;
  }
  event.currentTarget.blur();
};

/** Pause play or serving, then resume whichever mode was active. */
function togglePause() {
  if (stageSwitch.open) return;
  if (mode === 'paused') {
    restoreStageChoice();
    show(previousMode);
  } else if (mode === 'play' || mode === 'serve') {
    previousMode = mode;
    show('paused', 'Taking a breather?', 'Resume or choose another stage.', 'Resume');
  }
}

/** Route Space and the overlay button to the action for the current mode. */
function act() {
  if (mode === 'paused') togglePause();
  else if (mode === 'serve') launch();
  else if (mode === 'intro') show('serve');
  else if (mode === 'next') {
    level++;
    fillStage();
    show('serve');
  } else if (mode === 'lost' || mode === 'won') {
    reset();
    show('serve');
  }
}

// Updating an option while the start screen is open previews the next run.
for (const [name, control] of Object.entries(settings)) {
  if (name !== 'stage') control.addEventListener('change', reset);
}

settings.stage.addEventListener('change', () => {
  if (mode === 'intro') {
    reset();
  } else if (mode === 'paused' && settings.stage.value && settings.stage.value !== runOptions.stage) {
    byId('stage-switch-target').textContent = settings.stage.selectedOptions[0].textContent;
    stageSwitch.returnValue = '';
    stageSwitch.showModal();
  }
});

stageSwitch.addEventListener('close', () => {
  // Escape leaves the return value empty and follows the same path as No.
  if (stageSwitch.returnValue !== 'yes') {
    restoreStageChoice();
    return;
  }
  reset();
  show('serve');
});

function move(x) {
  paddle.x = Math.max(16 + paddle.width / 2, Math.min(width - 16 - paddle.width / 2, x));
  if (mode === 'serve' || mode === 'intro') dockBall();
}

byId('action').onclick = act;
byId('pause').onclick = togglePause;
byId('serve').onclick = launch;

for (const button of document.querySelectorAll('[data-dialog]')) {
  button.addEventListener('click', () => {
    // Reading a tool pauses active play. Close it and resume when ready.
    if (mode === 'play') togglePause();
    clearKeyboardMovement();
    byId(button.dataset.dialog).showModal();
  });
}
byId('restart').onclick = () => {
  if (mode === 'paused') restoreStageChoice();
  reset();
};
// Convert touch coordinates from the displayed board to canvas pixels.
function moveFromTouch(event) {
  const box = canvas.getBoundingClientRect();
  move((event.clientX - box.left) * width / box.width);
}

function clearKeyboardMovement() {
  keys.clear();
  keyboardMove.direction = 0;
  keyboardMove.held = 0;
}

/** Integrate the acceleration curve so movement follows the key hold time. */
function moveByKeyboard(dt) {
  if (!keyboardMove.direction || dt <= 0) return;
  const previous = keyboardMove.held;
  const next = previous + dt;
  const rampDistance = held => {
    const ramp = Math.min(held, accelerationTime);
    return tapSpeedRatio * ramp + (1 - tapSpeedRatio) * ramp ** 2 / (2 * accelerationTime) +
      Math.max(0, held - accelerationTime);
  };
  const precision = keys.has('ShiftLeft') || keys.has('ShiftRight') ? fineSpeedRatio : 1;
  move(paddle.x + keyboardMove.direction * runOptions.paddleSpeed * precision *
    (rampDistance(next) - rampDistance(previous)));
  keyboardMove.held = next;
}

function updateKeyboardDirection(timestamp) {
  const next = Number(keys.has('ArrowRight') || keys.has('KeyD')) - Number(keys.has('ArrowLeft') || keys.has('KeyA'));
  if (next === keyboardMove.direction) return;
  // A quick tap can finish before the next physics step.
  if (keyboardMove.held === 0 && keyboardMove.direction) {
    moveByKeyboard(Math.max(0, Math.min(.02, (timestamp - keyboardMove.startedAt) / 1000)));
  }
  keyboardMove.direction = next;
  keyboardMove.held = 0;
  keyboardMove.startedAt = timestamp;
}

canvas.addEventListener('pointermove', event => {
  if (event.pointerType !== 'touch' || !event.isPrimary) return;
  if (touchStart?.id === event.pointerId &&
      Math.hypot(event.clientX - touchStart.x, event.clientY - touchStart.y) > 6) touchStart.dragged = true;
  if (mode === 'play' || (mode === 'serve' && touchStart?.dragged)) moveFromTouch(event);
});
canvas.addEventListener('pointerdown', event => {
  if (event.pointerType !== 'touch' || !event.isPrimary) return;
  if (mode !== 'play' && mode !== 'serve') return;
  touchStart = { id: event.pointerId, x: event.clientX, y: event.clientY, dragged: false };
  canvas.setPointerCapture(event.pointerId);
  // In serve mode a simple tap launches from the existing aimed position.
  if (mode === 'play') moveFromTouch(event);
});
canvas.addEventListener('pointerup', event => {
  if (touchStart?.id !== event.pointerId) return;
  const tapped = !touchStart.dragged &&
    Math.hypot(event.clientX - touchStart.x, event.clientY - touchStart.y) <= 6;
  touchStart = null;
  if (mode === 'serve' && tapped) launch();
});
canvas.addEventListener('pointercancel', event => {
  if (touchStart?.id === event.pointerId) touchStart = null;
});
window.addEventListener('keydown', event => {
  if (event.target.closest?.('dialog[open]')) return;
  const editing = event.target.closest?.('input, select, textarea, [contenteditable]');
  if (mode === 'serve' && ['KeyQ', 'KeyE'].includes(event.code) && !editing) {
    event.preventDefault();
    adjustAim(event.code === 'KeyQ' ? -3 : 3);
  }
  if (movementKeys.has(event.code) && (mode === 'play' || mode === 'serve') && !editing) {
    event.preventDefault();
    keys.add(event.code);
    updateKeyboardDirection(event.timeStamp);
  }
  if (['ShiftLeft', 'ShiftRight'].includes(event.code) && !editing) keys.add(event.code);
  // Focused buttons already respond to Space through native activation.
  if (event.code === 'Space' && !editing && !event.target.closest?.('button, summary, a')) {
    event.preventDefault();
    if (!event.repeat) act();
  }
  if (!event.repeat && !editing && ['KeyP', 'Escape'].includes(event.code)) togglePause();
});
window.addEventListener('keyup', event => {
  if (keys.delete(event.code)) updateKeyboardDirection(event.timeStamp);
});
function pauseOnFocusLoss() {
  clearKeyboardMovement();
  if (mode === 'play') togglePause();
}
window.addEventListener('blur', pauseOnFocusLoss);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pauseOnFocusLoss();
});

/** Break a brick immediately and release its pickup, if it has one. */
function hit(tile, ball, face) {
  const before = remainingBricks;
  clearTile(tile);
  if (ball.chainHits > 0 && fractureRadius) fractureAround(tile);
  playBrickSound();
  if (tile.split) spawnSplitBalls(tile, ball, face);
  if (tile.rescue) rescueReady = true;
  if (tile.split || ball.chainHits > 0) {
    chainCount = (time < chainUntil ? chainCount : 0) + before - remainingBricks;
    chainUntil = time + .75;
  }
  hudDirty = true;
  const burst = Math.min(balls.length >= 8 ? 3 : 12, 180 - particles.length);
  for (let i = 0; i < burst; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 30 + Math.random() * 105;
    particles.push({
      x: ball.x, y: ball.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      life: .25 + Math.random() * .28, color: tile.power ? powerBrickColor : tile.color,
    });
  }
  if (remainingBricks === 0) finishStage();
}

function clearTile(tile) {
  if (tile.power) pickups.push({ ...tile.power, x: tile.x + tile.w / 2, y: tile.y + tile.h });
  tile.cleared = true;
  dirtyBricks.add(tile);
  lastCleanupProgress = elapsed;
  remainingBricks--;
  if (remainingBricks === 8) stageArtInvalid = true;
  score += 35;
}

/** Clear neighboring plain cells in a compact diamond around a drill hit. */
function fractureAround(tile) {
  for (let dy = -fractureRadius; dy <= fractureRadius; dy++) {
    const reach = fractureRadius - Math.abs(dy);
    for (let dx = -reach; dx <= reach; dx++) {
      const neighbor = stageGrid[tile.row + dy]?.[tile.column + dx];
      if (neighbor && !neighbor.cleared && !neighbor.split && !neighbor.rescue && !neighbor.power) {
        clearTile(neighbor);
      }
    }
  }
}

function ballLimit() {
  return runOptions.relaxed ? 19 : 13;
}

/** Send one ball through the bank and fan the others away from the impact. */
function spawnSplitBalls(tile, ball, face) {
  const slots = Math.max(0, ballLimit() - balls.length - spawnedBalls.length);
  const direction = face === 'side'
    ? (ball.vx > 0 ? 0 : Math.PI)
    : (ball.vy > 0 ? Math.PI / 2 : -Math.PI / 2);
  const forward = face === 'side' ? direction + Math.PI :
    (ball.vy > 0 ? -Math.PI / 2 : Math.PI / 2);
  const directions = [forward, direction - .52, direction + .52];
  for (const [index, center] of directions.slice(0, slots).entries()) {
    const angle = center + (Math.random() - .5) * (index === 0 ? .13 : .28);
    const folded = Math.atan2(Math.cos(angle), Math.abs(Math.sin(angle)));
    const heading = clampBallAngle(folded);
    const speed = stageBallSpeed() * (.88 + Math.random() * .14);
    spawnedBalls.push({
      x: tile.x + tile.w / 2, y: tile.y + tile.h / 2,
      vx: Math.sin(heading) * speed, vy: (Math.sin(angle) > 0 ? 1 : -1) * Math.cos(heading) * speed,
      trail: [], chainHits: index === 0 ? drillHits : 0,
    });
  }
}

/** Limit deviation from vertical while preserving left or right travel. */
function clampBallAngle(angle) {
  return Math.max(-maxBallAngle, Math.min(maxBallAngle, angle));
}

/** Keep live effects to two fixed lines so a chain cannot resize the board. */
function updatePowerStatus() {
  const active = [
    mode === 'play' && balls.length > 1 && `${balls.length} balls`,
    rescueReady && 'Rescue',
    wideUntil > time && `Wide ${Math.ceil(wideUntil - time)}s`,
  ].filter(Boolean).join(' · ');
  const detail = time < chainUntil && chainCount >= 5 ? `Chain ×${chainCount}` :
    mode === 'play' && recoveryReady() ? 'Drill return ready' :
    mode === 'play' && cleanupReady() ? 'Aim assist ready' :
    noticeUntil > time ? pickupNotice : '';
  if (effectsLine.textContent !== (active || 'No active effects')) effectsLine.textContent = active || 'No active effects';
  if (chainLine.textContent !== detail) chainLine.textContent = detail;
}

/** Pickups fall only with the ball in play. Timed effects refresh on pickup. */
function updatePickups(dt) {
  pickups = pickups.filter(pickup => {
    const lastBottom = pickup.y + pickupRadius;
    pickup.y += 145 * dt;
    if (lastBottom <= paddle.y && pickup.y + pickupRadius >= paddle.y &&
        Math.abs(pickup.x - paddle.x) <= paddle.width / 2 + pickupRadius) {
      if (pickup.kind === 'wide') wideUntil = time + powerDuration;
      else {
        pickupNotice = lives < maxLives ? '+1 ball' : 'Balls full';
        lives = Math.min(maxLives, lives + 1);
        noticeUntil = time + 2;
        hud();
      }
      return false;
    }
    return pickup.y - pickupRadius <= height;
  });
}

/**
 * Advance physics by dt seconds. Resolve the walls and paddle before tiles,
 * then check for a missed ball at the bottom.
 */
function step(dt) {
  const previousPaddleX = paddle.x;
  if (mode !== 'play' && mode !== 'serve') return;
  moveByKeyboard(dt);
  if (mode === 'play') elapsed += dt;
  time += dt;
  if (mode === 'play') updatePickups(dt);
  const nextWidth = time < wideUntil ? 226 : paddleWidth;
  if (paddle.width !== nextWidth) {
    paddle.width = nextWidth;
    move(paddle.x);
  }
  for (const p of particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  particles = particles.filter(p => p.life > 0);
  if (mode !== 'play') return;

  for (const ball of balls) {
    advanceBall(ball, dt, previousPaddleX);
    if (mode !== 'play') return;
  }
  balls.push(...spawnedBalls);
  spawnedBalls = [];
  balls = balls.filter(ball => ball.y <= height + radius);
  if (balls.length) {
    sampleTrails();
    return;
  }
  pickups = [];
  lives--;
  hud();
  if (lives === 0) show('lost', 'Out of balls', `Final score · ${score}`, 'Try again');
  else {
    dockBall();
    show('serve');
  }
}

// Use simulation time so a 120 Hz screen keeps the same trail length as 60 Hz.
function sampleTrails() {
  if (time < nextTrailAt) return;
  nextTrailAt = time + 1 / 60;
  for (const [index, ball] of balls.entries()) {
    const limit = balls.length < 8 ? 7 : index < 5 ? 3 : 0;
    if (limit) ball.trail.push({ x: ball.x, y: ball.y });
    if (ball.trail.length > limit) ball.trail.splice(0, ball.trail.length - limit);
  }
}

/**
 * Sweep the moving ball against the paddle's upper edge in relative space.
 * Allow contact through the paddle's upper half so a late edge catch still
 * bounces. Once the ball center passes that band, the miss is final.
 */
function paddleContact(lastX, lastY, ball, previousPaddleX) {
  const dy = ball.y - lastY;
  if (ball.vy <= 0 || dy <= 0) return null;
  const start = Math.max(0, (paddle.y - radius - lastY) / dy);
  const end = Math.min(1, (paddle.y + paddle.height / 2 - lastY) / dy);
  if (start > end) return null;

  const relativeX = lastX - previousPaddleX;
  const dx = ball.x - paddle.x - relativeX;
  const edge = paddle.width / 2 + radius;
  const atStart = relativeX + dx * start;
  if (Math.abs(atStart) <= edge) return atStart;
  if ((atStart < -edge && relativeX + dx * end >= -edge) ||
      (atStart > edge && relativeX + dx * end <= edge)) return Math.sign(atStart) * edge;
  return null;
}

function advanceBall(ball, dt, previousPaddleX) {
  if (ball.onRearRail) {
    const nextX = ball.x + ball.vx * dt;
    if (sideRoute.sign * (nextX - sideRoute.exitX) < 0) {
      ball.x = nextX;
    } else {
      // The rail preserves speed and drops the ball vertically into the bank.
      const remaining = Math.abs(nextX - sideRoute.exitX);
      ball.x = sideRoute.exitX;
      ball.y = sideRoute.railY + remaining;
      ball.vy = Math.abs(ball.vx);
      ball.vx = 0;
      ball.onRearRail = false;
    }
    return;
  }
  const lastX = ball.x;
  const lastY = ball.y;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  if (sideRoute && ball.vy < 0 && lastY >= sideRoute.railY && ball.y < sideRoute.railY) {
    const entry = lastX + (ball.x - lastX) * ((lastY - sideRoute.railY) / (lastY - ball.y));
    if (Math.abs(entry - sideRoute.x) <= 12) {
      ball.x = sideRoute.x;
      ball.y = sideRoute.railY;
      ball.vx = sideRoute.sign * Math.hypot(ball.vx, ball.vy);
      ball.vy = 0;
      ball.onRearRail = true;
      return;
    }
  }
  if (ball.x < 16 + radius || ball.x > width - 16 - radius) {
    ball.x = Math.max(16 + radius, Math.min(width - 16 - radius, ball.x));
    ball.vx *= -1;
  }
  if (ball.y < 16 + radius) {
    ball.y = 16 + radius;
    ball.vy = Math.abs(ball.vy);
  }
  const contact = paddleContact(lastX, lastY, ball, previousPaddleX);
  if (contact !== null) {
    // Edges deflect the ball more sharply. Give center hits a slight
    // horizontal component so the ball cannot loop straight up and down.
    const offset = Math.max(-1, Math.min(1, contact / (paddle.width / 2)));
    const naturalAngle = Math.abs(offset) < .08 ? (ball.vx < 0 ? -.08 : .08) : offset * maxBallAngle;
    const recover = recoveryReady();
    const angle = clampBallAngle(cleanupAngle(ball.x, naturalAngle, recover));
    ball.cleanupShot = recover || cleanupReady();
    if (recover) {
      ball.chainHits = Math.max(ball.chainHits ?? 0, drillHits);
      lastRecovery = elapsed;
    }
    const speed = Math.min(stageBallSpeed() + 105, Math.hypot(ball.vx, ball.vy) + 5);
    ball.y = paddle.y - radius;
    ball.vx = Math.sin(angle) * speed;
    ball.vy = -Math.cos(angle) * speed;
  }
  // Consume the barrier on the first descending ball that crosses it.
  const rescueY = height - 16 - radius;
  if (rescueReady && ball.vy > 0 && lastY <= rescueY && ball.y >= rescueY) {
    ball.y = rescueY;
    ball.vy = -ball.vy;
    rescueReady = false;
    pickupNotice = 'Ball rescued';
    noticeUntil = time + 2;
    return;
  }
  const band = Math.floor(ball.y / collisionBand);
  const column = Math.floor(ball.x / collisionBand);
  const wall = closestBlock(ball, wallBuckets[band]?.[column] ?? [], block => block.hp > 0);
  if (wall) {
    if (wall.starter) {
      openStarterGate(wall, ball, lastX, lastY);
      return;
    }
    if (wall.breakable) {
      damageGate(wall, ball);
      // A successful assisted return can punch through a layered gate bank.
      if (ball.cleanupShot && wall.hp === 0) return;
    }
    ball.cleanupShot = false;
    bounceOffWall(ball, wall, lastX, lastY);
    return;
  }
  const tile = closestBlock(ball, brickBuckets[band]?.[column] ?? [], brick => !brick.cleared);
  if (tile) {
    ball.cleanupShot = false;
    if (tile.split && balls.length + spawnedBalls.length >= ballLimit()) {
      // At the cap, keep the chain moving by giving the incoming ball the drill.
      ball.chainHits = drillHits;
      hit(tile, ball);
      return;
    }
    if (!tile.split && ball.chainHits > 0) {
      hit(tile, ball);
      ball.chainHits--;
      return;
    }
    const face = bounceOffBlock(ball, tile, lastX, lastY);
    hit(tile, ball, face);
  }
}

/** A ball can chip adjacent gate cells where its footprint overlaps them. */
function damageGate(wall, ball) {
  const damage = ball.cleanupShot ? 2 : 1;
  wall.hp = Math.max(0, wall.hp - damage);
  dirtyWalls.add(wall);
  if (wall.w >= radius * 2) return;
  const row = Math.floor(ball.y / collisionBand);
  const column = Math.floor(ball.x / collisionBand);
  for (const neighbor of wallBuckets[row]?.[column] ?? []) {
    if (neighbor === wall || neighbor.starter || !neighbor.breakable || neighbor.hp <= 0) continue;
    const dx = Math.max(neighbor.x - ball.x, ball.x - neighbor.x - neighbor.w, 0);
    const dy = Math.max(neighbor.y - ball.y, ball.y - neighbor.y - neighbor.h, 0);
    if (dx * dx + dy * dy > radius * radius) continue;
    neighbor.hp = Math.max(0, neighbor.hp - damage);
    dirtyWalls.add(neighbor);
  }
}

/** Open a gap a ball can fit through and split on the highlighted gate. */
function openStarterGate(wall, ball, lastX, lastY) {
  const x = wall.x + wall.w / 2;
  const y = wall.y + wall.h / 2;
  for (const neighbor of wallBlocks) {
    if (neighbor.breakable && Math.abs(neighbor.x + neighbor.w / 2 - x) < radius * 2.5 &&
        Math.abs(neighbor.y + neighbor.h / 2 - y) < radius * 2.5) {
      neighbor.hp = 0;
      dirtyWalls.add(neighbor);
    }
  }
  const face = bounceOffBlock(ball, wall, lastX, lastY);
  playBrickSound();
  spawnSplitBalls(wall, ball, face);
}

/** Soften downward wall returns and steer edge-bound paths slightly inward. */
function bounceOffWall(ball, wall, lastX, lastY) {
  const face = bounceOffBlock(ball, wall, lastX, lastY);
  if (ball.vy <= 0) return;
  const speed = Math.hypot(ball.vx, ball.vy);
  const returnSpeed = face === 'top' ? Math.min(speed, stageBallSpeed()) : speed;
  const projectedX = ball.x + ball.vx / ball.vy * (paddle.y - radius - ball.y);
  const edgeInset = paddleWidth * .8;
  const targetX = Math.max(edgeInset, Math.min(width - edgeInset, projectedX));
  const angle = Math.atan2(ball.vx, ball.vy);
  const targetAngle = Math.atan2(targetX - ball.x, paddle.y - radius - ball.y);
  const adjustment = Math.max(-maxAimAssist, Math.min(maxAimAssist, targetAngle - angle));
  const heading = clampBallAngle(angle + adjustment);
  ball.vx = Math.sin(heading) * returnSpeed;
  ball.vy = Math.cos(heading) * returnSpeed;
}

function cleanupReady() {
  const threshold = Math.max(6, Math.min(50, Math.ceil(stageBrickCount * .045)));
  return remainingBricks <= threshold && elapsed - lastCleanupProgress >= cleanupDelay;
}

// A stalled solo ball can earn a drill only by making another paddle return.
function recoveryReady() {
  return balls.length === 1 && elapsed - Math.max(lastCleanupProgress, lastRecovery) >= 14;
}

/** Nudge late returns toward direct or single-bank shots that avoid steel. */
function cleanupAngle(x, angle, recover) {
  if (!recover && !cleanupReady()) return angle;
  const launchY = paddle.y - radius;
  const leftEdge = 16 + radius;
  const rightEdge = width - leftEdge;
  const assist = !recover && elapsed - lastCleanupProgress >= cleanupDelay * 3 ? Math.PI / 8 : maxAimAssist;
  let bestAngle = angle;
  let bestCost = Infinity;
  for (const tile of tiles) {
    if (tile.cleared) continue;
    const centerX = tile.x + tile.w / 2;
    const centerY = tile.y + tile.h / 2;
    // A wall can shield the center while leaving the lower face or a corner
    // exposed. For the final bricks, consider those real contact points.
    const faceY = tile.y + tile.h + radius - 1.5;
    const nearSteel = remainingBricks <= 8 && wallBlocks.some(wall => !wall.breakable && wall.hp > 0 &&
      tile.x < wall.x + wall.w + radius * 2 && tile.x + tile.w > wall.x - radius * 2 &&
      tile.y < wall.y + wall.h + radius * 2 && tile.y + tile.h > wall.y - radius * 2);
    const points = nearSteel
      ? [[centerX, centerY, 0], [centerX, faceY, .015],
        [tile.x - radius / 2, faceY, .025], [tile.x + tile.w + radius / 2, faceY, .025]]
      : [[centerX, centerY, 0]];
    for (const [targetX, targetY, offsetCost] of points) {
      for (const edge of [null, leftEdge, rightEdge]) {
        const virtualX = edge === null ? targetX : 2 * edge - targetX;
        const slope = (virtualX - x) / (launchY - targetY);
        const target = Math.atan(slope);
        const cost = Math.abs(target - angle) + offsetCost + (edge === null ? 0 : .04);
        if (Math.abs(target) > maxBallAngle || cost >= bestCost || (recover && cost > assist * 2)) continue;
        const bankY = edge === null ? targetY : launchY - (edge - x) / slope;
        if (wallBlocks.some(wall => {
          if (wall.breakable || wall.hp <= 0) return false;
          return crossesSteel(wall, x, launchY, slope, bankY) ||
            (edge !== null && crossesSteel(wall, edge, bankY, -slope, targetY));
        })) continue;
        bestCost = cost;
        bestAngle = target;
      }
    }
  }
  return angle + Math.max(-assist, Math.min(assist, bestAngle - angle));
}

function crossesSteel(wall, x, startY, slope, targetY) {
  const bottom = Math.min(startY, wall.y + wall.h + radius);
  const top = Math.max(targetY, wall.y - radius);
  if (top >= bottom) return false;
  const atTop = x + (startY - top) * slope;
  const atBottom = x + (startY - bottom) * slope;
  return Math.max(atTop, atBottom) > wall.x - radius &&
    Math.min(atTop, atBottom) < wall.x + wall.w + radius;
}

/** At a seam, hit the square nearest to the ball rather than the first in the row. */
function closestBlock(ball, blocks, isSolid) {
  let closest = null;
  let distance = Infinity;
  for (const block of blocks) {
    if (!isSolid(block) || ball.x <= block.x - radius || ball.x >= block.x + block.w + radius ||
        ball.y <= block.y - radius || ball.y >= block.y + block.h + radius) continue;
    const toCenter = (ball.x - block.x - block.w / 2) ** 2 + (ball.y - block.y - block.h / 2) ** 2;
    if (toCenter < distance) {
      closest = block;
      distance = toCenter;
    }
  }
  return closest;
}

function bounceOffBlock(ball, block, lastX, lastY) {
  if (lastY <= block.y - radius || lastY >= block.y + block.h + radius) {
    ball.y = lastY;
    ball.vy *= -1;
    return 'top';
  } else {
    ball.x = lastX;
    ball.vx *= -1;
    return 'side';
  }
}

function shape(x, y, w, h, r, fill, outline) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (outline) {
    ctx.strokeStyle = outline;
    ctx.stroke();
  }
}

// Draw the static gradient and dot grid once, then copy them into each frame.
const backdrop = document.createElement('canvas');
backdrop.width = width;
backdrop.height = height;
const bg = backdrop.getContext('2d');
const gradient = bg.createLinearGradient(0, 0, 0, height);
gradient.addColorStop(0, '#262628');
gradient.addColorStop(1, '#141415');
bg.fillStyle = gradient;
bg.fillRect(0, 0, width, height);
bg.fillStyle = '#9db8d020';
for (let y = 24; y < height; y += 16) {
  for (let x = 24; x < width; x += 16) bg.fillRect(x, y, 1.2, 1.2);
}

// Stage art uses device-pixel coordinates. Adjacent cells round the same edge,
// so a cleared cell can be erased without repainting any of its neighbors.
function pixelBounds({ x, y, w, h }) {
  const left = Math.round(x * rasterX);
  const top = Math.round(y * rasterY);
  return [left, top, Math.round((x + w) * rasterX) - left, Math.round((y + h) * rasterY) - top];
}

function drawBlock([x, y, w, h], color, context) {
  context.fillStyle = color;
  const seam = Math.min(w, h) >= 3 ? 1 : 0;
  context.fillRect(x, y, w - seam, h - seam);
  // A hard one-pixel gap would swallow tiny Classic cells on narrow displays.
  if (!seam && (w > 1 || h > 1)) {
    context.globalAlpha = Math.min(w, h) === 1 ? .16 : .28;
    context.fillStyle = '#08101b';
    if (w > 1) context.fillRect(x + w - 1, y, 1, h);
    if (h > 1) context.fillRect(x, y + h - 1, w - Number(w > 1), 1);
    context.globalAlpha = 1;
  }
}

function paintWall(block, bounds) {
  if (block.hp <= 0) return;
  const color = !preferences.contrast && block.referenceColor ? block.referenceColor : block.breakable
    ? (preferences.contrast ? '#ffd39d' : breakableWallColor)
    : (preferences.contrast ? '#cbd9e8' : wallColor);
  drawBlock(bounds, block.starter ? '#f2d594' : color, wallContext);
  const [x, y, w, h] = bounds;
  if (!block.breakable || w < 3 || h < 3 || (block.hp === block.maxHp && !preferences.contrast)) return;
  wallContext.fillStyle = preferences.contrast ? '#152132' : '#344454';
  wallContext.fillRect(x + Math.floor(w / 3), y + Math.floor(h / 3), Math.max(1, Math.floor(w / 3)), 1);
  if (block.hp === 1 && h > 3) wallContext.fillRect(x + Math.floor(w / 2), y + Math.floor(h / 2), 1, 1);
}

/** Trace the initial serve using the same collision buckets as the live ball. */
function traceServe(ball, dx, dy) {
  const side = dx > 0 ? width - 16 - radius : 16 + radius;
  const sideDistance = dx ? (side - ball.x) / dx : Infinity;
  const topDistance = (16 + radius - ball.y) / dy;
  let length = Math.min(sideDistance, topDistance);
  let kind = 'edge';
  if (sideRoute) {
    const railDistance = (sideRoute.railY - ball.y) / dy;
    if (railDistance < length && Math.abs(ball.x + dx * railDistance - sideRoute.x) <= 12) {
      length = railDistance;
      kind = 'rail';
    }
  }
  const probe = { x: ball.x, y: ball.y };
  // Match the launch step so a narrow corner does not appear as a false hit.
  const stride = stageBallSpeed() * physicsStep;
  for (let distance = stride; distance < length; distance += stride) {
    probe.x = ball.x + dx * distance;
    probe.y = ball.y + dy * distance;
    const row = Math.floor(probe.y / collisionBand);
    const column = Math.floor(probe.x / collisionBand);
    const walls = wallBuckets[row]?.[column];
    const wall = walls && closestBlock(probe, walls, block => block.hp > 0);
    if (wall) return { length: distance, kind: wall.breakable ? 'gate' : 'steel' };
    const bricks = brickBuckets[row]?.[column];
    const brick = bricks && closestBlock(probe, bricks, block => !block.cleared);
    if (brick) return { length: distance, kind: 'brick' };
  }
  return { length, kind };
}

function drawAimGuide() {
  const [ball] = balls;
  const angle = aimAngle * Math.PI / 180;
  const dx = Math.sin(angle);
  const dy = -Math.cos(angle);
  // The board is static while serving. Reuse the trace until the aim moves.
  if (!servePreview || servePreview.x !== ball.x || servePreview.angle !== aimAngle) {
    servePreview = { x: ball.x, angle: aimAngle, ...traceServe(ball, dx, dy) };
    // Announce a new target type once rather than repeating it every frame.
    const status = serveTargetText[servePreview.kind];
    if (controlStatus.textContent !== status) controlStatus.textContent = status;
  }
  const { length, kind } = servePreview;
  const spacing = Math.max(15, 4 / displayScale);
  const color = preferences.contrast || kind === 'gate' ? '#fff2a8' : '#a4c6e4';
  ctx.save();
  ctx.fillStyle = color;
  ctx.globalAlpha = .82;
  for (let distance = spacing; distance < length - spacing / 2; distance += spacing) {
    ctx.beginPath();
    ctx.arc(ball.x + dx * distance, ball.y + dy * distance, Math.max(2.3, 1 / displayScale), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1, 1 / displayScale);
  ctx.beginPath();
  ctx.arc(ball.x + dx * length, ball.y + dy * length, Math.max(5, 2.5 / displayScale), 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/** Draw the route as two square turns, distinct from the ordinary walls. */
function drawSideRoute() {
  const route = sideRoute;
  ctx.save();
  ctx.lineJoin = 'miter';
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.moveTo(route.x, paddle.y - 18);
  ctx.lineTo(route.x, route.railY);
  ctx.lineTo(route.exitX, route.railY);
  ctx.lineTo(route.exitX, brickTop - radius);
  ctx.strokeStyle = preferences.contrast ? '#8ac7e8' : '#537c9a';
  ctx.lineWidth = 28;
  ctx.stroke();
  ctx.strokeStyle = '#15283a';
  ctx.lineWidth = 22;
  ctx.stroke();
  ctx.strokeStyle = '#c1e6f4';
  ctx.lineWidth = 2;
  ctx.setLineDash([7, 7]);
  ctx.stroke();
  ctx.restore();
}

const brickLayer = document.createElement('canvas');
const wallLayer = document.createElement('canvas');
const brickContext = brickLayer.getContext('2d');
const wallContext = wallLayer.getContext('2d');
let rasterX = 1;
let rasterY = 1;
let displayScale = 1;
let rasterDpr = 0;
let rasterNeedsResize = true;
let stageArtContrast;

// Physics keeps its authored coordinate space while the three visible layers
// follow the actual display. Cap raster cost on very large or high-DPI screens.
new ResizeObserver(() => { rasterNeedsResize = true; }).observe(canvas);

function resizeRaster() {
  const dpr = window.devicePixelRatio || 1;
  if (!rasterNeedsResize && dpr === rasterDpr) return;
  rasterNeedsResize = false;
  rasterDpr = dpr;
  const box = canvas.getBoundingClientRect();
  if (box.width <= 0 || box.height <= 0) return;
  displayScale = box.width / width;
  const scale = Math.min(dpr, Math.sqrt(3_200_000 / (box.width * box.height)));
  const pixelWidth = Math.max(1, Math.round(box.width * scale));
  const pixelHeight = Math.max(1, Math.round(box.height * scale));
  if (pixelWidth !== canvas.width || pixelHeight !== canvas.height ||
      pixelWidth !== brickLayer.width || pixelHeight !== brickLayer.height) {
    for (const layer of [canvas, brickLayer, wallLayer]) {
      layer.width = pixelWidth;
      layer.height = pixelHeight;
    }
    stageArtInvalid = true;
  }
  rasterX = pixelWidth / width;
  rasterY = pixelHeight / height;
  ctx.setTransform(rasterX, 0, 0, rasterY, 0, 0);
  frameDirty = true;
}

function paintBrick(tile, bounds) {
  if (tile.cleared) return;
  const [x, y, w, h] = bounds;
  const size = Math.min(w, h);
  const isLast = remainingBricks <= 8;
  const color = tile.power && !stages[level].reference ? powerBrickColor : tile.color;
  drawBlock(bounds, isLast && size < 5 ? '#f2d594' : color, brickContext);
  if ((isLast || preferences.contrast) && size >= 5) {
    brickContext.strokeStyle = isLast ? '#f2d594' : '#aac9e8';
    brickContext.strokeRect(x + .5, y + .5, w - 2, h - 2);
  }
  if (tile.split && (size >= 2 || tile.starter)) {
    const mark = Math.max(1, Math.round(size * .23));
    brickContext.fillStyle = tile.starter ? '#f2d594' : '#d6e5f4';
    brickContext.fillRect(x + Math.floor((w - mark) / 2), y + Math.floor((h - mark) / 2), mark, mark);
  }
  if (tile.rescue && size >= 2) {
    brickContext.fillStyle = rescueColor;
    brickContext.fillRect(x, y + Math.floor((h - 1) / 2), Math.max(1, w - 1), 1);
  }
}

function renderStageArt() {
  const redraw = stageArtInvalid || stageArtContrast !== preferences.contrast;
  const layers = [
    [brickContext, tiles, dirtyBricks, paintBrick],
    [wallContext, wallBlocks, dirtyWalls, paintWall],
  ];
  for (const [context, blocks, dirty, paint] of layers) {
    if (redraw) context.clearRect(0, 0, canvas.width, canvas.height);
    for (const block of redraw ? blocks : dirty) {
      const bounds = pixelBounds(block);
      if (!bounds[2] || !bounds[3]) continue;
      if (!redraw) context.clearRect(...bounds);
      paint(block, bounds);
    }
    dirty.clear();
  }
  stageArtInvalid = false;
  stageArtContrast = preferences.contrast;
}

function draw() {
  ctx.drawImage(backdrop, 0, 0, width, height);
  shape(15.5, 15.5, width - 31, height - 31, 10, null, '#647f9e70');
  if (sideRoute && mode === 'serve' && time < routePreviewUntil) drawSideRoute();
  if (rescueReady) shape(16, height - 18, width - 32, 4, 2, rescueColor);
  renderStageArt();
  ctx.drawImage(brickLayer, 0, 0, width, height);
  ctx.drawImage(wallLayer, 0, 0, width, height);
  for (const pickup of pickups) {
    // The smaller artwork keeps the existing forgiving catch area.
    const size = Math.max(pickupDrawRadius, 2.7 / displayScale);
    shape(pickup.x - size, pickup.y - size, size * 2, size * 2, size * .32, pickup.color, '#0a121e');
    ctx.fillStyle = '#111c2a';
    ctx.font = `bold ${Math.round(size * 1.45)}px system-ui`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(pickup.symbol, pickup.x, pickup.y);
    ctx.textBaseline = 'alphabetic';
  }
  for (const p of particles) {
    ctx.globalAlpha = Math.min(1, p.life * 4);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x, p.y, 3, 3);
  }
  ctx.globalAlpha = 1;
  for (const ball of balls) {
    ball.trail.forEach((point, i) => {
      ctx.globalAlpha = .045 * i;
      shape(point.x - 4, point.y - 4, 8, 8, 4, '#b2cee8');
    });
    ctx.globalAlpha = 1;
    // Maintain a visible ball on small screens without enlarging its hitbox.
    const visibleRadius = Math.max(radius, 2 / displayScale);
    shape(ball.x - visibleRadius, ball.y - visibleRadius, visibleRadius * 2, visibleRadius * 2, visibleRadius,
      ball.chainHits > 0 || ball.cleanupShot || preferences.contrast ? '#fff2a8' : '#d8e6f3',
      preferences.contrast ? '#111924' : undefined);
  }
  shape(paddle.x - paddle.width / 2, paddle.y, paddle.width, paddle.height, 7, '#809bb8');
  shape(paddle.x - paddle.width / 2 + 7, paddle.y + 3, paddle.width - 14, 2, 1, '#c6d9ee9e');
  if (mode === 'serve') {
    drawAimGuide();
  }
}

let last = 0;
let accumulation = 0;
// Repaint at the browser's cadence and run physics in 1/240-second steps.
// Cap elapsed time after a stall to keep the game from jumping ahead.
function frame(now) {
  accumulation += Math.min(.04, (now - (last || now)) / 1000);
  last = now;
  while (accumulation >= physicsStep) {
    step(physicsStep);
    accumulation -= physicsStep;
  }
  // Commit DOM updates once per display frame, even when a chain hits many cells.
  if (hudDirty) hud();
  if (frameDirty || mode === 'play' || mode === 'serve') {
    updateClock();
    updatePowerStatus();
  }
  resizeRaster();
  if (frameDirty || mode === 'play' || mode === 'serve') {
    draw();
    frameDirty = false;
  }
  requestAnimationFrame(frame);
}
reset();
requestAnimationFrame(frame);
