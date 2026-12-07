/**
 * Browser entry point. The canvas uses a fixed 1040 × 690 coordinate space
 * that CSS scales to fit. Positions are in canvas pixels, velocities in
 * pixels per second, and simulation durations in seconds.
 */
const canvas = document.querySelector('#field');
const ctx = canvas.getContext('2d');
const byId = id => document.getElementById(id);
const { width, height } = canvas;
const radius = 7;
const paddleWidth = 112;
const paddle = { x: width / 2, y: height - 41, width: paddleWidth, height: 15 };
const powerUps = [
  { kind: 'wide', symbol: '↔', color: '#668da0' },
  { kind: 'slow', symbol: '◷', color: '#81789d' },
  { kind: 'ball', symbol: '+', color: '#9d8776' },
  { kind: 'multi', symbol: '×3', color: '#659789' },
];
const powerBrickColor = '#7893a9';
const powerDuration = 12;
const pickupRadius = 13;
const maxLives = 5;
const settings = {
  layout: byId('layout-choice'),
  difficulty: byId('difficulty-choice'),
  paddleSpeed: byId('paddle-speed'),
};
let runOptions;
const colors = ['#425e78', '#3e5871', '#3a526a', '#364d64', '#32475d', '#2f4359'];
// Each string is a row. A 1 plants a tile, a 0 leaves a gap, and the row
// index selects its canopy color from the palette above.
const gardens = [
  ['0011111111111100', '0111111111111110', '1111111111111111', '1111111111111111', '1111111111111111', '0111111111111110'],
  ['1111011111101111', '1111111111111111', '1111111111111111', '0111111111111110', '0111111111111110', '0011111111111100'],
  ['1011111111111101', '1111111111111111', '1111011111101111', '1111111111111111', '1111111111111111', '1011111111111101'],
];
const brickSize = 52 / 1.5;
const brickPitch = 49;
// Walls sit between the lowest dense row and the paddle. Staggering the
// later walls leaves routes around them while adding more rebound angles.
const wallsByLevel = [
  [{ x: 440, y: 446, w: 160, h: 16 }],
  [{ x: 260, y: 435, w: 180, h: 16 }, { x: 605, y: 495, w: 180, h: 16 }],
  [{ x: 145, y: 425, w: 225, h: 16 }, { x: 670, y: 425, w: 225, h: 16 },
   { x: 395, y: 495, w: 250, h: 16 }],
];
const keys = new Set();
// Modes: intro, serve, play, paused, next, lost, won.
// The garden clock runs during play and while serving. Overlays freeze it.
let tiles, level, score, lives, mode, previousMode, time, particles, balls;
let pickups, wideUntil, slowUntil, pickupNotice, noticeUntil;

function hud() {
  byId('score').textContent = String(score).padStart(4, '0');
  byId('level').textContent = `${level + 1} / ${gardens.length}`;
  byId('lives').textContent = Array.from({ length: Math.max(3, lives) }, (_, i) => i < lives ? '●' : '○').join(' ');
  byId('lives').setAttribute('aria-label', `${lives} balls left`);
}

/** Change modes and synchronize the overlay and pause button. */
function show(next, title = '', description = '', button = '') {
  mode = next;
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

/** Build the current garden and reset its clock and positions. */
function fillGarden() {
  const original = gardens[level];
  const layout = runOptions.dense
    ? [...original.map((row, i) => i % 2 ? row : '1111111111111111'), '0111011111101110']
    : original;
  const left = (width - (layout[0].length - 1) * brickPitch - brickSize) / 2;
  tiles = layout.flatMap((row, r) => [...row].flatMap((cell, c) =>
    cell === '1' ? [{
      x: left + c * brickPitch, y: 61 + r * brickPitch, w: brickSize, h: brickSize,
      color: colors[r % colors.length], state: 'leaf',
    }] : []));
  // Put a multiball brick near the center of the lowest row. Distribute the
  // other types across the board so players can aim for a specific pickup.
  const lowest = tiles.filter(tile => tile.y === tiles.at(-1).y);
  lowest[Math.floor(lowest.length / 2)].power = powerUps[3];
  const dropSpacing = runOptions.relaxed ? 3 : 5;
  tiles.forEach((tile, index) => {
    if (!tile.power && (index + level) % dropSpacing === 0) {
      tile.power = powerUps[Math.floor((index + level) / dropSpacing) % powerUps.length];
    }
  });
  time = 0;
  particles = [];
  pickups = [];
  wideUntil = slowUntil = noticeUntil = 0;
  pickupNotice = '';
  paddle.width = paddleWidth;
  paddle.x = width / 2;
  dockBall();
  hud();
  updatePowerStatus();
}

function reset() {
  runOptions = {
    dense: settings.layout.value === 'dense',
    relaxed: settings.difficulty.value === 'relaxed',
    paddleSpeed: Number(settings.paddleSpeed.value) || 850,
  };
  level = score = 0;
  lives = 3;
  fillGarden();
  show('intro', 'Ready to play?', 'Break the bricks, then clear their roots before they regrow.', 'Play game');
}

function launch() {
  // Release button focus so Space can launch a replacement ball later.
  if (document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();
  const [ball] = balls;
  ball.vx = (level % 2 ? -1 : 1) * 155;
  ball.vy = -315 - level * 22;
  show('play');
}

/** Pause play or serving, then resume whichever mode was active. */
function togglePause() {
  if (mode === 'paused') show(previousMode);
  else if (mode === 'play' || mode === 'serve') {
    previousMode = mode;
    show('paused', 'Taking a breather?', 'Your garden is on hold.', 'Resume');
  }
}

/** Route Space and the overlay button to the action for the current mode. */
function act() {
  if (mode === 'paused') togglePause();
  else if (mode === 'intro' || mode === 'serve') launch();
  else if (mode === 'next') {
    level++;
    fillGarden();
    launch();
  } else if (mode === 'lost' || mode === 'won') {
    reset();
    launch();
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

/**
 * Expose roots for 10 points, or clear exposed roots permanently for 35.
 * A newly exposed root can regrow after 13 seconds of garden time.
 * Clearing the last tile opens the next garden or the final score.
 */
function hit(tile, ball) {
  const clearing = tile.state === 'root';
  if (!clearing && tile.power) {
    pickups.push({ ...tile.power, x: tile.x + tile.w / 2, y: tile.y + tile.h });
    tile.power = undefined;
  }
  tile.state = clearing ? 'clear' : 'root';
  tile.until = time + 13;
  score += clearing ? 35 : 10;
  hud();
  for (let i = 0; i < 12; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 30 + Math.random() * 105;
    particles.push({
      x: ball.x, y: ball.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      life: .25 + Math.random() * .28, color: clearing ? '#9daab9' : tile.color,
    });
  }
  if (tiles.every(plant => plant.state === 'clear')) {
    if (level === gardens.length - 1) show('won', 'Garden cleared!', `Final score · ${score}`, 'Play again');
    else show('next', 'Garden cleared!', 'A new garden is ready for you.', 'Next garden');
  }
}

function updatePowerStatus() {
  const active = [
    wideUntil > time && `Wide paddle · ${Math.ceil(wideUntil - time)}s`,
    slowUntil > time && `Slow ball · ${Math.ceil(slowUntil - time)}s`,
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
      else if (pickup.kind === 'slow') slowUntil = time + powerDuration;
      else if (pickup.kind === 'multi') {
        // Launch from the paddle, where a clone cannot spawn inside a brick.
        const spread = runOptions.relaxed ? [-230, -110, 110, 230] : [-190, 190];
        const limit = runOptions.relaxed ? 9 : 5;
        const count = Math.min(spread.length, limit - balls.length);
        for (const vx of spread.slice(0, count)) {
          balls.push({ x: paddle.x, y: paddle.y - radius - 2, vx, vy: -310, trail: [] });
        }
        pickupNotice = count ? '' : 'Multiball full';
        noticeUntil = time + 2;
      } else {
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
  time += dt;
  if (mode === 'play') updatePickups(dt);
  const nextWidth = time < wideUntil ? 164 : paddleWidth;
  if (paddle.width !== nextWidth) {
    paddle.width = nextWidth;
    move(paddle.x);
  }
  updatePowerStatus();
  for (const tile of tiles) {
    // Wait until every ball leaves the tile bounds before regrowing a brick.
    if (tile.state === 'root' && time >= tile.until &&
        balls.every(ball => ball.x < tile.x - radius || ball.x > tile.x + tile.w + radius ||
         ball.y < tile.y - radius || ball.y > tile.y + tile.h + radius)) {
      tile.state = 'leaf';
    }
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
  // Scale movement only, so the original speed returns when the effect ends.
  const speedScale = time < slowUntil ? .65 : 1;
  ball.x += ball.vx * dt * speedScale;
  ball.y += ball.vy * dt * speedScale;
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
    const speed = Math.min(545, Math.hypot(ball.vx, ball.vy) + 6);
    ball.y = paddle.y - radius;
    ball.vx = Math.sin(angle) * speed;
    ball.vy = -Math.cos(angle) * speed;
  }
  for (const wall of wallsByLevel[level]) {
    if (bounceOffBlock(ball, wall, lastX, lastY)) return;
  }
  for (const tile of tiles) {
    if (tile.state !== 'clear' && bounceOffBlock(ball, tile, lastX, lastY)) {
      hit(tile, ball);
      return;
    }
  }
}

/** Resolve a solid rectangle hit along the ball's entry axis. */
function bounceOffBlock(ball, block, lastX, lastY) {
  if (ball.x <= block.x - radius || ball.x >= block.x + block.w + radius ||
      ball.y <= block.y - radius || ball.y >= block.y + block.h + radius) return false;
  if (lastY <= block.y - radius || lastY >= block.y + block.h + radius) {
    ball.y = lastY;
    ball.vy *= -1;
  } else {
    ball.x = lastX;
    ball.vx *= -1;
  }
  return true;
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

/** Draw the exposed root icon around its center. */
function drawRoots(x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = '#a9b9cc';
  ctx.lineWidth = 1.25;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-7, -6); ctx.lineTo(0, -2); ctx.lineTo(8, -7);
  ctx.moveTo(0, -6); ctx.lineTo(0, 8);
  ctx.moveTo(-10, 5); ctx.lineTo(-5, 1); ctx.lineTo(0, -2); ctx.lineTo(4, 2); ctx.lineTo(10, 5);
  ctx.moveTo(-5, 1); ctx.lineTo(-5, 7);
  ctx.moveTo(4, 2); ctx.lineTo(5, 7);
  ctx.stroke();
  ctx.restore();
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

/** Paint the board, including regrowth bars, particles, and the ball trail. */
function draw() {
  ctx.drawImage(backdrop, 0, 0);
  shape(15.5, 15.5, width - 31, height - 31, 10, null, '#647f9e70');
  for (const tile of tiles) {
    const { x, y, w, h, color, state } = tile;
    if (state === 'clear') {
      shape(x, y, w, h, 6, null, '#6983a029');
    } else if (state === 'leaf') {
      shape(x, y + 3, w, h, 6, '#05091280');
      shape(x, y, w, h, 6, tile.power ? powerBrickColor : color);
      shape(x + 2, y + 2, w - 4, h - 4, 4, null, '#cadaeb35');
    } else {
      shape(x, y, w, h, 6, '#253040', '#596b80');
      drawRoots(x + w / 2, y + h / 2 - 2);
      ctx.fillStyle = '#8ea4bb';
      ctx.fillRect(x + 5, y + h - 6, (w - 10) * Math.max(0, (tile.until - time) / 13), 2);
    }
  }
  for (const wall of wallsByLevel[level]) {
    shape(wall.x, wall.y, wall.w, wall.h, 4, '#344454', '#8594a5');
    shape(wall.x + 4, wall.y + 4, wall.w - 8, 2, 1, '#6d8195');
  }
  for (const pickup of pickups) {
    shape(pickup.x - pickupRadius, pickup.y - pickupRadius,
      pickupRadius * 2, pickupRadius * 2, 8, pickup.color, '#0a121e');
    ctx.fillStyle = '#111c2a';
    ctx.font = 'bold 15px system-ui';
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
    shape(ball.x - radius, ball.y - radius, radius * 2, radius * 2, radius, '#d8e6f3');
  }
  shape(paddle.x - paddle.width / 2, paddle.y, paddle.width, paddle.height, 7, '#809bb8');
  shape(paddle.x - paddle.width / 2 + 7, paddle.y + 3, paddle.width - 14, 2, 1, '#c6d9ee9e');
  if (mode === 'serve') {
    ctx.fillStyle = '#dbe6f3';
    ctx.font = 'bold 18px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText('Press Space or tap to launch', width / 2, paddle.y - 72);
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
