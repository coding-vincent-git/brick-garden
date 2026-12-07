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
const brickColor = '#466380';
// Three four-slot bands let each stage use its own silhouettes and wall entrances.
const stages = [
  { name: 'Open Gate', layout: ['A..B', 'CDDC', '.AD.'], walls: [[5, 'bottom']] },
  { name: 'Twin Wings', layout: ['.EE.', 'A..B', 'CDDC'], walls: [[4, 'right'], [7, 'left']] },
  { name: 'Sidewind', layout: ['CAB.', '.DCF', 'B.EC'], walls: [[1, 'bottom'], [7, 'left']] },
  { name: 'Crossroads', layout: ['.FC.', 'EDBE', '.FAA'], walls: [[2, 'left'], [5, 'bottom'], [7, 'right']] },
  { name: 'Terraces', layout: ['ABCD', '.FE.', 'CBEA'], walls: [[0, 'right'], [6, 'top'], [11, 'left']] },
  { name: 'Split Orbit', layout: ['E.FB', 'DC.B', '.EAF'], walls: [[2, 'bottom'], [4, 'right'], [10, 'left']] },
  { name: 'Switchback', layout: ['FC.A', 'BAEC', 'D.FE'], walls: [[1, 'left'], [7, 'bottom'], [8, 'right'], [10, 'top']] },
  { name: 'Crownline', layout: ['CEFD', 'A.BF', 'EDAC'], walls: [[0, 'bottom'], [3, 'left'], [6, 'top'], [9, 'right']] },
  { name: 'Interlock', layout: ['BDEF', 'FAC.', 'ECBD'], walls: [[1, 'right'], [4, 'bottom'], [6, 'left'], [9, 'top'], [11, 'left']] },
  { name: 'Final Concourse', layout: ['FEDC', 'ABFE', 'DCBA'], walls: [[0, 'right'], [3, 'bottom'], [5, 'top'], [6, 'bottom'], [8, 'right'], [11, 'left']] },
];
const clusterPatterns = {
  A: ['0011111100', '0111111110', '1111111111', '0111111110', '0011111100'],
  B: ['0011111100', '0111111110', '1111111111', '1111111111', '1111111111'],
  C: ['1111111111', '1111111111', '0111111110', '0011111100', '0001111000'],
  D: ['1111111111', '1110000111', '1110000111', '1110000111', '1111111111'],
  E: ['0111111110', '1111111111', '1111111111', '1111111111', '0111111110'],
  F: ['1111111000', '1111111100', '0111111110', '0011111111', '0001111111'],
};
const brickSize = 52 / 3;
const wallSize = 14;
const wallDurability = 3;
const wallColor = '#778699';
const clusterColumns = [112, 406, 700, 994];
const clusterRows = [56, 207, 358];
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
  recordKey = `void-breaker:best:ten-stages:${runOptions.stage}:${Number(runOptions.dense)}:${Number(runOptions.relaxed)}:${runOptions.paddleSpeed}`;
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
  if (now - lastBrickSound < .032) return;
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

/** Build a one-square-thick frame with one side left open. */
function buildEnclosure({ column, row, opening }, brickRows) {
  const clearance = 14;
  const left = clusterColumns[column] - wallSize - clearance;
  const top = clusterRows[row] - wallSize - clearance;
  const columns = Math.ceil((10 * brickSize + 2 * clearance) / wallSize) + 2;
  const rows = Math.ceil((brickRows * brickSize + 2 * clearance) / wallSize) + 2;
  const blocks = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < columns; c++) {
      const onWall = (r === 0 && opening !== 'top') ||
        (r === rows - 1 && opening !== 'bottom') ||
        (c === 0 && opening !== 'left') ||
        (c === columns - 1 && opening !== 'right');
      if (onWall) {
        blocks.push({
          x: left + c * wallSize, y: top + r * wallSize,
          w: wallSize, h: wallSize, hp: wallDurability,
        });
      }
    }
  }
  return blocks;
}

/** Build the stage's brick grid and destructible walls. */
function fillStage() {
  tiles = clusterRows.flatMap((top, zoneRow) => clusterColumns.flatMap((left, zoneCol) => {
    const outline = clusterPatterns[stages[level].layout[zoneRow][zoneCol]];
    if (!outline) return [];
    const pattern = runOptions.dense ? [...outline, '0011111100'] : outline;
    const cluster = pattern.flatMap((row, r) => [...row].flatMap((cell, c) =>
      cell === '1' ? [{
        x: left + c * brickSize, y: top + r * brickSize,
        w: brickSize, h: brickSize, cleared: false,
      }] : []));
    // Exactly one split brick per cluster, along its accessible lower edge.
    cluster.at(-1 - (zoneRow + zoneCol + level) % 4).split = true;
    return cluster;
  }));
  wallBlocks = stages[level].walls.flatMap(([zone, opening]) => buildEnclosure({
    column: zone % clusterColumns.length,
    row: Math.floor(zone / clusterColumns.length),
    opening,
  }, runOptions.dense ? 6 : 5));
  const dropSpacing = runOptions.relaxed ? 3 : 5;
  tiles.forEach((tile, index) => {
    if (!tile.split && !tile.power && (index + level) % dropSpacing === 0) {
      tile.power = powerUps[Math.floor((index + level) / dropSpacing) % powerUps.length];
    }
  });
  time = 0;
  stageStart = elapsed;
  remainingBricks = tiles.length;
  aimAngle = level % 2 ? -26 : 26;
  particles = [];
  pickups = [];
  spawnedBalls = [];
  wideUntil = noticeUntil = 0;
  pickupNotice = '';
  paddle.width = paddleWidth;
  paddle.x = width / 2;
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
  aimAngle = Math.max(-65, Math.min(65, aimAngle + amount));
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
  remainingBricks--;
  playBrickSound();
  if (tile.split) spawnSplitBalls(tile, ball, face);
  score += 35;
  hud();
  for (let i = 0; i < 12; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 30 + Math.random() * 105;
    particles.push({
      x: ball.x, y: ball.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      life: .25 + Math.random() * .28, color: tile.power ? powerBrickColor : brickColor,
    });
  }
  if (remainingBricks === 0) finishStage();
}

function ballLimit() {
  return runOptions.relaxed ? 16 : 10;
}

/** Spawn three balls at the brick center and fan them out toward the open face. */
function spawnSplitBalls(tile, ball, face) {
  const slots = Math.max(0, ballLimit() - balls.length - spawnedBalls.length);
  const direction = face === 'side'
    ? (ball.vx > 0 ? 0 : Math.PI)
    : (ball.vy > 0 ? Math.PI / 2 : -Math.PI / 2);
  for (const offset of [-.52, 0, .52].slice(0, slots)) {
    const angle = direction + offset + (Math.random() - .5) * .28;
    const speed = 265 + Math.random() * 45;
    spawnedBalls.push({
      x: tile.x + tile.w / 2, y: tile.y + tile.h / 2,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      trail: [],
    });
  }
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
    const angle = Math.abs(offset) < .08 ? (ball.vx < 0 ? -.08 : .08) : offset * 1.08;
    const speed = Math.min(400 + level * 9, Math.hypot(ball.vx, ball.vy) + 3);
    ball.y = paddle.y - radius;
    ball.vx = Math.sin(angle) * speed;
    ball.vy = -Math.cos(angle) * speed;
  }
  const wall = closestBlock(ball, wallBlocks, block => block.hp > 0);
  if (wall) {
    bounceOffBlock(ball, wall, lastX, lastY);
    wall.hp--;
    return;
  }
  const tile = closestBlock(ball, tiles, brick => !brick.cleared);
  if (tile) {
    const face = bounceOffBlock(ball, tile, lastX, lastY);
    hit(tile, ball, face);
  }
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
  if (preferences.contrast || block.hp < wallDurability) {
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
    drawBlock(tile, tile.power ? powerBrickColor : brickColor);
    if (remainingBricks <= 8 || preferences.contrast) {
      ctx.strokeStyle = remainingBricks <= 8 ? '#f2d594' : '#aac9e8';
      ctx.strokeRect(tile.x + 1.5, tile.y + 1.5, tile.w - 3, tile.h - 3);
    }
    if (tile.split) {
      ctx.fillStyle = '#b4c9de';
      ctx.fillRect(tile.x + tile.w / 2 - 2.5, tile.y + tile.h / 2 - 2.5, 5, 5);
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
  for (const ball of balls) {
    const { trail } = ball;
    if (mode === 'play') {
      trail.push({ x: ball.x, y: ball.y });
      if (trail.length > 7) trail.shift();
    }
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
