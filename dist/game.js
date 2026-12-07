/**
 * Browser entry point. The canvas uses a fixed 1280 × 800 coordinate space
 * that CSS scales to fit. Positions are in canvas pixels, velocities in
 * pixels per second, and simulation durations in seconds.
 */
const canvas = document.querySelector('#field');
const ctx = canvas.getContext('2d');
const byId = id => document.getElementById(id);
const { width, height } = canvas;
// A ball must fit through the gap left by a single broken wall square.
const radius = 6;
const paddleWidth = 164;
const paddle = { x: width / 2, y: height - 41, width: paddleWidth, height: 15 };
const powerUps = [
  { kind: 'wide', symbol: '↔', color: '#668da0' },
  { kind: 'ball', symbol: '+', color: '#9d8776' },
];
const powerBrickColor = '#7893a9';
const powerDuration = 12;
const pickupRadius = 15;
const maxLives = 8;
const settings = {
  stage: byId('stage-choice'),
  layout: byId('layout-choice'),
  difficulty: byId('difficulty-choice'),
  paddleSpeed: byId('paddle-speed'),
};
let runOptions;
const brickBands = ['#466a90', '#557a99', '#567f87', '#665e8b'];
// Each layout fills broad brick banks and uses separate wall runs for its lanes.
// A wall run is [x, y, segment count, vertical]. Crossings share one segment.
const stages = [
  { name: 'Open Gate', layout: ['ABBA', 'CEEC', 'F..F'], walls: [[630, 28, 21, true], [98, 490, 25, false], [826, 490, 25, false]] },
  { name: 'Twin Wings', layout: ['ABCD', 'CEFC', 'DEED'], walls: [[364, 112, 22, true], [896, 112, 22, true], [392, 490, 15, false], [672, 490, 16, false]] },
  { name: 'Sidewind', layout: ['BFDA', 'E.AC', 'CFBE'], walls: [[98, 182, 25, false], [364, 182, 11, true], [364, 336, 27, false], [896, 336, 20, false]] },
  { name: 'Crossroads', layout: ['FEEC', 'ADDA', 'BEEF'], walls: [[630, 28, 9, true], [630, 336, 11, true], [98, 182, 24, false], [840, 182, 24, false], [294, 490, 16, false]] },
  { name: 'Terraces', layout: ['AAFA', 'CFBC', 'ECCE'], walls: [[98, 182, 27, false], [476, 182, 11, false], [630, 336, 21, false], [924, 336, 18, false], [896, 336, 11, true]] },
  { name: 'Split Orbit', layout: ['DCEA', 'BFEB', 'AFCD'], walls: [[98, 28, 14, false], [98, 28, 16, true], [1176, 28, 18, true], [994, 28, 14, false], [364, 490, 15, false], [700, 490, 15, false]] },
  { name: 'Switchback', layout: ['FCAB', 'BDEC', 'DEFA'], walls: [[364, 28, 23, true], [364, 336, 19, false], [896, 266, 16, true], [630, 490, 20, false], [98, 336, 14, false]] },
  { name: 'Crownline', layout: ['CEFD', 'AABF', 'EDAC'], walls: [[98, 28, 77, false], [98, 28, 27, true], [1176, 28, 27, true], [364, 182, 16, true], [896, 182, 16, true], [434, 490, 29, false]] },
  { name: 'Interlock', layout: ['BDEF', 'FACE', 'ECBD'], walls: [[364, 28, 12, true], [378, 182, 18, false], [630, 182, 11, true], [644, 336, 18, false], [896, 336, 12, true], [112, 490, 26, false]] },
  { name: 'Final Concourse', layout: ['FEDC', 'ABFE', 'DCBA'], walls: [[98, 28, 77, false], [98, 28, 25, true], [1176, 28, 25, true], [364, 182, 11, true], [630, 182, 11, true], [896, 182, 11, true], [98, 490, 28, false], [784, 490, 29, false]] },
];
const clusterPatterns = {
  A: [12, 14, 14, 14, 14, 12],
  B: [8, 10, 12, 14, 14, 14],
  C: [14, 14, 14, 12, 10, 8],
  D: [14, 14, 10, 10, 14, 14],
  E: [14, 14, 14, 14, 14, 14],
  F: [12, 14, 14, 14, 12, 10],
};
const brickSize = 52 / 3;
const wallSize = 14;
const wallDurability = 3;
const wallColor = '#778699';
const clusterColumns = [116, 384, 652, 920];
const clusterRows = [58, 204, 354];
const collisionBand = 32;
const cleanupDelay = 8;
const maxAimAssist = Math.PI / 15;
const maxAngleDegrees = 46;
const maxBallAngle = maxAngleDegrees * Math.PI / 180;
const stageTimes = byId('stage-time-list');
stages.forEach(({ name }, index) => {
  const option = document.createElement('option');
  option.value = String(index);
  option.textContent = `${index + 1}. ${name}`;
  settings.stage.append(option);
  const split = document.createElement('p');
  split.id = `split-${index}`;
  stageTimes.append(split);
});
settings.stage.value = '0';
const keys = new Set();
// Modes: intro, serve, play, paused, next, lost, won.
// The stage clock runs during play and while serving. Overlays freeze it.
let tiles, wallBlocks, level, score, lives, mode, previousMode, time, particles, balls;
let pickups, wideUntil, pickupNotice, noticeUntil;
let spawnedBalls;
let elapsed, recordKey, bestTime, audioContext;
let stageStart, aimAngle, remainingBricks;
let lastCleanupProgress, brickBandsByY, wallBandsByY;
let lastBrickSound = -Infinity;
const sessionRecords = new Map();
const timeDisplay = byId('run-time');
const bestDisplay = byId('best-time');
const aimControls = byId('aim-controls');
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
  const tenths = Math.floor(seconds * 10 + 1e-8);
  const minutes = String(Math.floor(tenths / 600)).padStart(2, '0');
  const remainder = String(Math.floor(tenths / 10) % 60).padStart(2, '0');
  return `${minutes}:${remainder}.${tenths % 10}`;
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

function loadBestTime() {
  // Keep times on the revised course separate from the previous layout.
  recordKey = `void-breaker:best:wide-banks:${runOptions.stage}:${Number(runOptions.dense)}:${Number(runOptions.relaxed)}:${runOptions.paddleSpeed}`;
  bestTime = readRecord(recordKey);
  bestDisplay.textContent = bestTime === undefined ? '—' : formatTime(bestTime);
}

/** Compare this split with the previous record before storing a faster time. */
function finishStage() {
  const seconds = elapsed - stageStart;
  const key = `${recordKey}:stage:${level + 1}`;
  const previousBest = readRecord(key);
  const faster = previousBest === undefined || seconds < previousBest;
  if (faster) saveRecord(key, seconds);
  const difference = previousBest === undefined ? '' :
    ` (${faster ? '−' : '+'}${formatTime(Math.abs(seconds - previousBest))})`;
  const split = `Stage ${level + 1} · ${formatTime(seconds)} · ${faster ? 'New best' : 'vs. best'}${difference}`;
  byId(`split-${level}`).textContent = `Stage ${level + 1}\n${formatTime(seconds)} · ${faster ? 'New best' : 'vs. best'}${difference}`;
  if (runOptions.stage !== 'campaign' || level === stages.length - 1) finishRun(split);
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
  const campaign = runOptions.stage === 'campaign';
  const title = campaign ? 'All stages cleared!' : `${stages[level].name} cleared!`;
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
  byId('score').textContent = String(score).padStart(4, '0');
  byId('level').textContent = `${level + 1} / ${stages.length}`;
  byId('remaining-bricks').textContent = remainingBricks;
  byId('lives').textContent = lives;
  byId('lives').setAttribute('aria-label', `${lives} balls left`);
}

/** Change modes and synchronize the overlay and pause button. */
function show(next, title = '', description = '', button = '') {
  if (next === 'serve' && document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();
  mode = next;
  aimControls.hidden = next !== 'serve';
  for (const control of Object.values(settings)) control.disabled = next !== 'intro';
  byId('overlay').hidden = ['play', 'serve'].includes(next);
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

/** Assemble the runs and share segments where rails or dividers meet. */
function buildWalls(runs, bricks) {
  const blocks = new Map();
  const hp = level < 4 || runOptions.relaxed ? 2 : wallDurability;
  const keyAt = (x, y) => x + ',' + y;
  const makeBlock = (x, y) => ({ x, y, w: wallSize, h: wallSize, hp, maxHp: hp });
  for (const [x, y, count, vertical] of runs) {
    for (let i = 0; i < count; i++) {
      const left = x + (vertical ? 0 : i * wallSize);
      const top = y + (vertical ? i * wallSize : 0);
      blocks.set(keyAt(left, top), makeBlock(left, top));
    }
  }
  // Extend each free endpoint by one square. Preserve at least two square
  // widths between facing endpoints and keep the walls clear of bricks.
  for (const [x, y, count, vertical] of runs) {
    const dx = vertical ? 0 : wallSize;
    const dy = vertical ? wallSize : 0;
    for (const [index, direction] of [[-1, -1], [count, 1]]) {
      const left = x + dx * index;
      const top = y + dy * index;
      if (left < 16 || left + wallSize > width - 16 || top < 16 || top + wallSize > paddle.y - 100) continue;
      if ([0, 1, 2].some(gap => blocks.has(keyAt(left + dx * gap * direction, top + dy * gap * direction)))) continue;
      if (bricks.some(brick => left < brick.x + brick.w && left + wallSize > brick.x &&
          top < brick.y + brick.h && top + wallSize > brick.y)) continue;
      blocks.set(keyAt(left, top), makeBlock(left, top));
    }
  }
  return [...blocks.values()];
}

/** Index solid blocks by height so each ball checks only nearby rows. */
function indexBlocks(blocks) {
  const bands = [];
  for (const block of blocks) {
    const first = Math.floor((block.y - radius) / collisionBand);
    const last = Math.floor((block.y + block.h + radius) / collisionBand);
    for (let band = first; band <= last; band++) (bands[band] ??= []).push(block);
  }
  return bands;
}

/** Pick a paddle-facing brick with a clear vertical path from the serve line. */
function findStarterBrick() {
  const candidates = [...tiles].sort((a, b) => b.y - a.y ||
    Math.abs(a.x + a.w / 2 - width / 2) - Math.abs(b.x + b.w / 2 - width / 2));
  const launchY = paddle.y - radius - 2;
  return candidates.find(tile => {
    const x = tile.x + tile.w / 2;
    const bottom = tile.y + tile.h;
    const blocksPath = block => block.y < launchY && block.y + block.h > bottom &&
      x > block.x - radius && x < block.x + block.w + radius;
    return !wallBlocks.some(blocksPath) && !tiles.some(block => block !== tile && blocksPath(block));
  });
}

/** Build the stage's brick grid and destructible walls. */
function fillStage() {
  tiles = clusterRows.flatMap((top, zoneRow) => clusterColumns.flatMap((left, zoneCol) => {
    const outline = clusterPatterns[stages[level].layout[zoneRow][zoneCol]];
    if (!outline) return [];
    const rows = runOptions.dense ? [...outline, 14] : outline;
    const cluster = rows.flatMap((count, row) => Array.from({ length: count }, (_, column) => ({
      x: left + ((14 - count) / 2 + column) * brickSize,
      y: top + row * brickSize,
      w: brickSize, h: brickSize, cleared: false,
      color: brickBands[(row + zoneRow + level) % brickBands.length],
    })));
    // Put split bricks at both ends of the lowest row to open up dense banks.
    cluster[cluster.length - 2].split = true;
    cluster[cluster.length - rows.at(-1) + 1].split = true;
    return cluster;
  }));
  wallBlocks = buildWalls(stages[level].walls, tiles);
  brickBandsByY = indexBlocks(tiles);
  wallBandsByY = indexBlocks(wallBlocks);
  const starter = findStarterBrick();
  if (starter) {
    starter.split = true;
    starter.starter = true;
  }
  const dropSpacing = runOptions.relaxed ? 3 : 5;
  tiles.forEach((tile, index) => {
    if (!tile.split && !tile.power && (index + level) % dropSpacing === 0) {
      tile.power = powerUps[Math.floor((index + level) / dropSpacing) % powerUps.length];
    }
  });
  time = 0;
  stageStart = elapsed;
  lastCleanupProgress = elapsed;
  remainingBricks = tiles.length;
  aimAngle = starter ? 0 : level % 2 ? -26 : 26;
  particles = [];
  pickups = [];
  spawnedBalls = [];
  wideUntil = noticeUntil = 0;
  pickupNotice = '';
  paddle.width = paddleWidth;
  paddle.x = starter ? starter.x + starter.w / 2 : width / 2;
  dockBall();
  hud();
  updatePowerStatus();
}

function reset() {
  const selection = settings.stage.value || '0';
  runOptions = {
    stage: selection,
    dense: settings.layout.value === 'dense',
    relaxed: settings.difficulty.value === 'relaxed',
    paddleSpeed: Number(settings.paddleSpeed.value) || 850,
  };
  level = selection === 'campaign' ? 0 : Number(selection);
  score = 0;
  lives = runOptions.relaxed ? 7 : 6;
  elapsed = 0;
  updateClock();
  loadBestTime();
  for (let i = 0; i < stages.length; i++) {
    const best = readRecord(`${recordKey}:stage:${i + 1}`);
    const item = byId(`split-${i}`);
    item.hidden = selection !== 'campaign' && i !== level;
    item.textContent = `${i + 1}. ${stages[i].name}\n${best === undefined ? '—' : `Best · ${formatTime(best)}`}`;
  }
  fillStage();
  show('intro', selection === 'campaign' ? 'All 10 stages' : stages[level].name,
    'Clear the bricks. Hit wall segments repeatedly to open a path.', 'Play game');
}

function launch() {
  // Release button focus so Space can launch a replacement ball later.
  if (document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();
  unlockAudio();
  const [ball] = balls;
  const angle = aimAngle * Math.PI / 180;
  const speed = 265 + level * 9 - (runOptions.relaxed ? 25 : 0);
  ball.vx = Math.sin(angle) * speed;
  ball.vy = -Math.cos(angle) * speed;
  show('play');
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

/** Pause play or serving, then resume whichever mode was active. */
function togglePause() {
  if (mode === 'paused') show(previousMode);
  else if (mode === 'play' || mode === 'serve') {
    previousMode = mode;
    show('paused', 'Taking a breather?', 'Your run is on hold.', 'Resume');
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
for (const control of Object.values(settings)) control.addEventListener('change', reset);

function move(x) {
  paddle.x = Math.max(16 + paddle.width / 2, Math.min(width - 16 - paddle.width / 2, x));
  if (mode === 'serve' || mode === 'intro') dockBall();
}

byId('action').onclick = act;
byId('pause').onclick = togglePause;
byId('restart').onclick = reset;
// Convert touch coordinates from the displayed board to canvas pixels.
function moveFromTouch(event) {
  const box = canvas.getBoundingClientRect();
  move((event.clientX - box.left) * width / box.width);
}

canvas.addEventListener('pointermove', event => {
  if (event.pointerType !== 'touch' || !event.isPrimary) return;
  if (mode === 'play' || mode === 'serve') moveFromTouch(event);
});
canvas.addEventListener('pointerdown', event => {
  if (event.pointerType !== 'touch' || !event.isPrimary) return;
  if (mode === 'play' || mode === 'serve') moveFromTouch(event);
  if (mode === 'serve') launch();
});
window.addEventListener('keydown', event => {
  if (mode === 'serve' && ['KeyQ', 'KeyE'].includes(event.code) && !event.target.matches?.('input, select')) {
    event.preventDefault();
    adjustAim(event.code === 'KeyQ' ? -3 : 3);
  }
  if (['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'].includes(event.code)) {
    event.preventDefault();
    keys.add(event.code);
  }
  // Focused buttons already respond to Space through native activation.
  if (event.code === 'Space' && !(event.target instanceof HTMLButtonElement)) {
    event.preventDefault();
    if (!event.repeat) act();
  }
  if (!event.repeat && ['KeyP', 'Escape'].includes(event.code)) togglePause();
});
window.addEventListener('keyup', event => keys.delete(event.code));
window.addEventListener('blur', () => {
  keys.clear();
  if (mode === 'play') togglePause();
});

/** Break a brick immediately and release its pickup, if it has one. */
function hit(tile, ball, face) {
  if (tile.power) pickups.push({ ...tile.power, x: tile.x + tile.w / 2, y: tile.y + tile.h });
  tile.cleared = true;
  lastCleanupProgress = elapsed;
  remainingBricks--;
  playBrickSound();
  if (tile.split) spawnSplitBalls(tile, ball, face);
  score += 35;
  hud();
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

function ballLimit() {
  return runOptions.relaxed ? 19 : 13;
}

/** Spawn three balls at the brick center and fan them out toward the open face. */
function spawnSplitBalls(tile, ball, face) {
  const slots = Math.max(0, ballLimit() - balls.length - spawnedBalls.length);
  const direction = face === 'side'
    ? (ball.vx > 0 ? 0 : Math.PI)
    : (ball.vy > 0 ? Math.PI / 2 : -Math.PI / 2);
  for (const offset of [-.52, 0, .52].slice(0, slots)) {
    const angle = direction + offset + (Math.random() - .5) * .28;
    const folded = Math.atan2(Math.cos(angle), Math.abs(Math.sin(angle)));
    const heading = clampBallAngle(folded);
    const speed = 265 + Math.random() * 45;
    spawnedBalls.push({
      x: tile.x + tile.w / 2, y: tile.y + tile.h / 2,
      vx: Math.sin(heading) * speed, vy: (Math.sin(angle) > 0 ? 1 : -1) * Math.cos(heading) * speed,
      trail: [],
    });
  }
}

/** Limit deviation from vertical while preserving left or right travel. */
function clampBallAngle(angle) {
  return Math.max(-maxBallAngle, Math.min(maxBallAngle, angle));
}

function updatePowerStatus() {
  const active = [
    wideUntil > time && `Wide paddle · ${Math.ceil(wideUntil - time)}s`,
    mode === 'play' && balls.length > 1 && `${balls.length} in play`,
    noticeUntil > time && pickupNotice,
  ].filter(Boolean).join(' / ');
  const status = byId('powers');
  const label = active || 'No active effects';
  if (status.textContent !== label) status.textContent = label;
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
  const direction = Number(keys.has('ArrowRight') || keys.has('KeyD')) - Number(keys.has('ArrowLeft') || keys.has('KeyA'));
  if (direction && ['play', 'serve'].includes(mode)) move(paddle.x + direction * runOptions.paddleSpeed * dt);
  if (mode !== 'play' && mode !== 'serve') return;
  if (mode === 'play') {
    elapsed += dt;
    updateClock();
  }
  time += dt;
  if (mode === 'play') updatePickups(dt);
  const nextWidth = time < wideUntil ? 226 : paddleWidth;
  if (paddle.width !== nextWidth) {
    paddle.width = nextWidth;
    move(paddle.x);
  }
  updatePowerStatus();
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
  if (balls.length) return;
  pickups = [];
  lives--;
  hud();
  if (lives === 0) show('lost', 'Out of balls', `Final score · ${score}`, 'Try again');
  else {
    dockBall();
    show('serve');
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
  const lastX = ball.x;
  const lastY = ball.y;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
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
    const angle = clampBallAngle(cleanupAngle(ball.x, naturalAngle));
    const speed = Math.min(400 + level * 9, Math.hypot(ball.vx, ball.vy) + 3);
    ball.y = paddle.y - radius;
    ball.vx = Math.sin(angle) * speed;
    ball.vy = -Math.cos(angle) * speed;
  }
  const band = Math.floor(ball.y / collisionBand);
  const wall = closestBlock(ball, wallBandsByY[band] ?? [], block => block.hp > 0);
  if (wall) {
    bounceOffBlock(ball, wall, lastX, lastY);
    wall.hp--;
    return;
  }
  const tile = closestBlock(ball, brickBandsByY[band] ?? [], brick => !brick.cleared);
  if (tile) {
    const face = bounceOffBlock(ball, tile, lastX, lastY);
    hit(tile, ball, face);
  }
}

/** Preserve the player's bounce angle while nudging it toward a late target. */
function cleanupAngle(x, angle) {
  if (remainingBricks > 6 || elapsed - lastCleanupProgress < cleanupDelay) return angle;
  let bestAngle = angle;
  let bestDistance = Infinity;
  for (const tile of tiles) {
    if (tile.cleared) continue;
    const dx = tile.x + tile.w / 2 - x;
    const dy = paddle.y - radius - (tile.y + tile.h / 2);
    const target = Math.atan2(dx, dy);
    const distance = Math.abs(target - angle);
    if (distance < bestDistance) {
      bestDistance = distance;
      bestAngle = target;
    }
  }
  lastCleanupProgress = elapsed;
  return angle + Math.max(-maxAimAssist, Math.min(maxAimAssist, bestAngle - angle));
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
gradient.addColorStop(0, '#182638');
gradient.addColorStop(1, '#0a121e');
bg.fillStyle = gradient;
bg.fillRect(0, 0, width, height);
bg.fillStyle = '#9db8d020';
for (let y = 24; y < height; y += 16) {
  for (let x = 24; x < width; x += 16) bg.fillRect(x, y, 1.2, 1.2);
}

/** Draw each touching square with a solid fill and a thin interior seam. */
function drawBlock(block, color) {
  const { x, y, w, h } = block;
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = preferences.contrast ? '#07101b' : '#142235';
  ctx.strokeRect(x + .5, y + .5, w - 1, h - 1);
}

function drawWall(block) {
  drawBlock(block, preferences.contrast ? '#e0e8ed' : wallColor);
  const { x, y } = block;
  if (preferences.contrast || block.hp < block.maxHp) {
    ctx.strokeStyle = preferences.contrast ? '#152132' : '#344454';
    ctx.beginPath();
    ctx.moveTo(x + 3, y + 2);
    ctx.lineTo(x + 8, y + 6);
    ctx.lineTo(x + 6, y + 9);
    ctx.lineTo(x + 11, y + 12);
    if (block.hp === 1) {
      ctx.moveTo(x + 8, y + 6);
      ctx.lineTo(x + 12, y + 4);
      ctx.moveTo(x + 6, y + 9);
      ctx.lineTo(x + 2, y + 12);
    }
    ctx.stroke();
  }
}

/** Show the initial trajectory up to the first edge of the playfield. */
function drawAimGuide() {
  const [ball] = balls;
  const angle = aimAngle * Math.PI / 180;
  const dx = Math.sin(angle);
  const dy = -Math.cos(angle);
  const edge = dx > 0 ? width - 16 - radius : 16 + radius;
  const length = Math.min(156, dx === 0 ? Infinity : (edge - ball.x) / dx);
  ctx.fillStyle = preferences.contrast ? '#fff2a8' : '#a4c6e4';
  for (let step = 18; step <= length; step += 13) {
    ctx.beginPath();
    ctx.arc(ball.x + dx * step, ball.y + dy * step, 2.8, 0, Math.PI * 2);
    ctx.fill();
  }
}

function draw() {
  ctx.drawImage(backdrop, 0, 0);
  shape(15.5, 15.5, width - 31, height - 31, 10, null, '#647f9e70');
  for (const tile of tiles) {
    if (tile.cleared) continue;
    drawBlock(tile, tile.power ? powerBrickColor : tile.color);
    if (remainingBricks <= 8 || preferences.contrast) {
      ctx.strokeStyle = remainingBricks <= 8 ? '#f2d594' : '#aac9e8';
      ctx.strokeRect(tile.x + 1.5, tile.y + 1.5, tile.w - 3, tile.h - 3);
    }
    if (tile.split) {
      ctx.fillStyle = '#b4c9de';
      ctx.fillRect(tile.x + tile.w / 2 - 2.5, tile.y + tile.h / 2 - 2.5, 5, 5);
      if (tile.starter) {
        ctx.strokeStyle = '#f2d594';
        ctx.strokeRect(tile.x + 2, tile.y + 2, tile.w - 4, tile.h - 4);
      }
    }
  }
  for (const block of wallBlocks) {
    if (block.hp > 0) drawWall(block);
  }
  for (const pickup of pickups) {
    shape(pickup.x - pickupRadius, pickup.y - pickupRadius,
      pickupRadius * 2, pickupRadius * 2, 8, pickup.color, '#0a121e');
    ctx.fillStyle = '#111c2a';
    ctx.font = 'bold 19px system-ui';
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
  for (const [index, ball] of balls.entries()) {
    const { trail } = ball;
    const trailLimit = balls.length < 8 ? 7 : index < 5 ? 3 : 0;
    if (mode === 'play' && trailLimit) {
      trail.push({ x: ball.x, y: ball.y });
    }
    if (trail.length > trailLimit) trail.splice(0, trail.length - trailLimit);
    trail.forEach((point, i) => {
      ctx.globalAlpha = .045 * i;
      shape(point.x - 4, point.y - 4, 8, 8, 4, '#b2cee8');
    });
    ctx.globalAlpha = 1;
    shape(ball.x - radius, ball.y - radius, radius * 2, radius * 2, radius,
      preferences.contrast ? '#fff2a8' : '#d8e6f3', preferences.contrast ? '#111924' : undefined);
  }
  shape(paddle.x - paddle.width / 2, paddle.y, paddle.width, paddle.height, 7, '#809bb8');
  shape(paddle.x - paddle.width / 2 + 7, paddle.y + 3, paddle.width - 14, 2, 1, '#c6d9ee9e');
  if (mode === 'serve') {
    drawAimGuide();
    ctx.fillStyle = '#dbe6f3';
    ctx.font = 'bold 24px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText('Space or tap to launch', width / 2, paddle.y - 182);
  }
}

let last = 0;
let accumulation = 0;
// Repaint at the browser's cadence and run physics in 1/240-second steps.
// Cap elapsed time after a stall to keep the game from jumping ahead.
function frame(now) {
  accumulation += Math.min(.04, (now - (last || now)) / 1000);
  last = now;
  while (accumulation >= 1 / 240) {
    step(1 / 240);
    accumulation -= 1 / 240;
  }
  draw();
  requestAnimationFrame(frame);
}
reset();
requestAnimationFrame(frame);
