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
const paddleSpeed = 850;
const paddle = { x: width / 2, y: height - 41, width: paddleWidth, height: 15 };
const powerUps = [
  { kind: 'wide', mark: 'W', color: '#d3f28f' },
  { kind: 'slow', mark: 'S', color: '#9be5ff' },
  { kind: 'ball', mark: '+', color: '#ffc58d' },
];
const powerDuration = 12;
const pickupRadius = 13;
const maxLives = 5;
const ball = { x: paddle.x, y: paddle.y - radius - 2, vx: 0, vy: 0 };
const colors = ['#c4d77e', '#a9cd77', '#85b96a', '#6da65d', '#58955a', '#4d8656'];
const flowers = ['#ff64b3', '#ffde47', '#c298ff', '#ff895c', '#55f0d5', '#ffb8ef'];
const bloomDuration = 1.2;
// Each string is a row. A 1 plants a tile, a 0 leaves a gap, and the row
// index selects its canopy color from the palette above.
const gardens = [
  ['001111111100', '011111111110', '111111111111', '111111111111', '111111111111', '011111111110'],
  ['111011110111', '111111111111', '111111111111', '011111111110', '011111111110', '001111111100'],
  ['101111111101', '111111111111', '111011110111', '111111111111', '111111111111', '101111111101'],
];
const brickWidth = 66;
const columnPitch = 78;
const rowPitch = 51;
const keys = new Set();
// Modes: intro, serve, play, paused, next, lost, won.
// The garden clock runs during play and while serving. Overlays freeze it.
let tiles, level, score, lives, mode, previousMode, time, particles, trail;
let pickups, canopyHits, wideUntil, slowUntil, pickupNotice, noticeUntil;

function hud() {
  byId('score').textContent = String(score).padStart(4, '0');
  byId('level').textContent = `${level + 1} / ${gardens.length}`;
  byId('lives').textContent = Array.from({ length: Math.max(3, lives) }, (_, i) => i < lives ? '●' : '○').join(' ');
  byId('lives').setAttribute('aria-label', `${lives} balls left`);
}

/** Change modes and synchronize the overlay and pause button. */
function show(next, title = '', description = '', button = '') {
  mode = next;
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
  ball.x = paddle.x;
  ball.y = paddle.y - radius - 2;
  trail = [];
}

/** Build the current garden and reset its clock and positions. */
function fillGarden() {
  const layout = gardens[level];
  const left = (width - (layout[0].length - 1) * columnPitch - brickWidth) / 2;
  tiles = layout.flatMap((row, r) => [...row].flatMap((cell, c) =>
    cell === '1' ? [{
      x: left + c * columnPitch, y: 61 + r * rowPitch, w: brickWidth, h: 32,
      color: colors[r], flower: flowers[(c + r * 2 + level) % flowers.length],
      bloomAt: -.52 + c * .025, state: 'leaf',
    }] : []));
  time = 0;
  particles = [];
  pickups = [];
  canopyHits = wideUntil = slowUntil = noticeUntil = 0;
  pickupNotice = '';
  paddle.width = paddleWidth;
  paddle.x = width / 2;
  dockBall();
  hud();
  updatePowerStatus();
}

function reset() {
  level = score = 0;
  lives = 3;
  fillGarden();
  show('intro', 'Ready to grow?', 'Break the leaves. Hit the exposed roots before the bricks grow back.', 'Play game');
}

function launch() {
  // Release button focus so Space can launch a replacement ball later.
  if (document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();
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

function move(x) {
  paddle.x = Math.max(16 + paddle.width / 2, Math.min(width - 16 - paddle.width / 2, x));
  if (mode === 'serve' || mode === 'intro') dockBall();
}

byId('action').onclick = act;
byId('pause').onclick = togglePause;
byId('restart').onclick = reset;
// Convert mouse, pen, or touch coordinates from the displayed board to
// canvas pixels so the paddle tracks the pointer at any screen size.
canvas.addEventListener('pointermove', event => {
  if (!['play', 'serve', 'intro'].includes(mode)) return;
  const box = canvas.getBoundingClientRect();
  move((event.clientX - box.left) * width / box.width);
});
canvas.addEventListener('pointerdown', event => {
  if (mode !== 'serve') return;
  const box = canvas.getBoundingClientRect();
  move((event.clientX - box.left) * width / box.width);
  launch();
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
function hit(tile) {
  const clearing = tile.state === 'root';
  // Drop a seed on the first fresh canopy hit and every fourth one after that.
  // Regrown canopies have already been counted.
  if (!clearing && !tile.harvested) {
    tile.harvested = true;
    if (canopyHits % 4 === 0) {
      const type = powerUps[(canopyHits / 4 + level) % powerUps.length];
      pickups.push({ ...type, x: tile.x + tile.w / 2, y: tile.y + tile.h });
    }
    canopyHits++;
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
      life: .25 + Math.random() * .28, color: clearing ? '#efc488' : tile.color,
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
  const direction = Number(keys.has('ArrowRight') || keys.has('KeyD')) - Number(keys.has('ArrowLeft') || keys.has('KeyA'));
  if (direction && ['play', 'serve'].includes(mode)) move(paddle.x + direction * paddleSpeed * dt);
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
    // Wait until the ball leaves the tile bounds before growing the canopy.
    if (tile.state === 'root' && time >= tile.until &&
        (ball.x < tile.x - radius || ball.x > tile.x + tile.w + radius ||
         ball.y < tile.y - radius || ball.y > tile.y + tile.h + radius)) {
      tile.state = 'leaf';
      tile.bloomAt = time;
    }
  }
  for (const p of particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  particles = particles.filter(p => p.life > 0);
  if (mode !== 'play') return;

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
  if (ball.vy > 0 && lastY + radius <= paddle.y && ball.y + radius >= paddle.y &&
      Math.abs(ball.x - paddle.x) <= paddle.width / 2 + radius) {
    // Edges deflect the ball more sharply. Give center hits a slight
    // horizontal component so the ball cannot loop straight up and down.
    const offset = Math.max(-1, Math.min(1, (ball.x - paddle.x) / (paddle.width / 2)));
    const angle = Math.abs(offset) < .08 ? (ball.vx < 0 ? -.08 : .08) : offset * 1.08;
    const speed = Math.min(545, Math.hypot(ball.vx, ball.vy) + 6);
    ball.y = paddle.y - radius;
    ball.vx = Math.sin(angle) * speed;
    ball.vy = -Math.cos(angle) * speed;
  }
  for (const tile of tiles) {
    if (tile.state === 'clear' || ball.x <= tile.x - radius || ball.x >= tile.x + tile.w + radius ||
        ball.y <= tile.y - radius || ball.y >= tile.y + tile.h + radius) continue;
    // Infer the entry face from the previous position. Undo movement on that
    // axis to separate the ball from the tile before the next step.
    if (lastY <= tile.y - radius || lastY >= tile.y + tile.h + radius) {
      ball.y = lastY;
      ball.vy *= -1;
    } else {
      ball.x = lastX;
      ball.vx *= -1;
    }
    hit(tile);
    break;
  }
  if (ball.y > height + radius) {
    pickups = [];
    lives--;
    hud();
    if (lives === 0) show('lost', 'Out of balls', `Final score · ${score}`, 'Try again');
    else {
      dockBall();
      show('serve');
    }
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

/** Draw the exposed root icon around its center. */
function drawRoots(x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = '#efc488';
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

/** Grow a flower up from its anchor near the top edge of the brick. */
function drawFlower(x, y, color, age, height) {
  const progress = Math.min(1, Math.max(0, age / bloomDuration));
  const growth = 1 - (1 - progress) ** 2;
  const tip = -2 - (height - 2) * growth;
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = '#245334';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(-2, tip / 2, 1, tip);
  ctx.stroke();
  ctx.strokeStyle = '#86ed79';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(-3.5, tip * .34, 4.5, 1.7, .44, 0, Math.PI * 2);
  ctx.fillStyle = '#3f9b55';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(3.2, tip * .55, 4, 1.5, -.5, 0, Math.PI * 2);
  ctx.fillStyle = '#86ed79';
  ctx.fill();

  ctx.translate(1, tip);
  const opening = .22 + .78 * growth;
  ctx.scale(opening, opening);
  ctx.fillStyle = color;
  ctx.strokeStyle = '#324433';
  ctx.lineWidth = .7;
  for (let petal = 0; petal < 5; petal++) {
    const angle = petal * Math.PI * 2 / 5 - Math.PI / 2;
    ctx.beginPath();
    ctx.ellipse(Math.cos(angle) * 4.7, Math.sin(angle) * 4.7, 3.9, 2.9, angle, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = '#fff1af';
  ctx.beginPath();
  ctx.arc(0, 0, 2.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

// Draw the static gradient and dot grid once, then copy them into each frame.
const backdrop = document.createElement('canvas');
backdrop.width = width;
backdrop.height = height;
const bg = backdrop.getContext('2d');
const gradient = bg.createLinearGradient(0, 0, 0, height);
gradient.addColorStop(0, '#253c2b');
gradient.addColorStop(1, '#14261c');
bg.fillStyle = gradient;
bg.fillRect(0, 0, width, height);
bg.fillStyle = '#b0d6a020';
for (let y = 24; y < height; y += 16) {
  for (let x = 24; x < width; x += 16) bg.fillRect(x, y, 1.2, 1.2);
}

/** Paint the board, including regrowth bars, particles, and the ball trail. */
function draw() {
  ctx.drawImage(backdrop, 0, 0);
  shape(15.5, 15.5, width - 31, height - 31, 10, null, '#73977370');
  for (const tile of tiles) {
    const { x, y, w, h, color, state } = tile;
    if (state === 'clear') {
      shape(x, y, w, h, 6, null, '#78966f29');
    } else if (state === 'leaf') {
      shape(x, y + 3, w, h, 6, '#0b170d80');
      shape(x, y, w, h, 6, color);
      shape(x + 2, y + 2, w - 4, h - 4, 4, null, '#efffd350');
      // The row gap leaves room for the tallest blossom above the brick.
      drawFlower(x + w / 2 - 17, y + 11, tile.flower, time - tile.bloomAt - .16, 16);
      drawFlower(x + w / 2, y + 11, tile.flower, time - tile.bloomAt, 21);
      drawFlower(x + w / 2 + 17, y + 11, tile.flower, time - tile.bloomAt - .3, 14);
    } else {
      shape(x, y, w, h, 6, '#514131', '#906d49');
      drawRoots(x + w / 2, y + 14);
      ctx.fillStyle = '#edb36d';
      ctx.fillRect(x + 5, y + 26, (w - 10) * Math.max(0, (tile.until - time) / 13), 2);
    }
  }
  for (const pickup of pickups) {
    shape(pickup.x - pickupRadius, pickup.y - pickupRadius,
      pickupRadius * 2, pickupRadius * 2, 8, pickup.color, '#16281c');
    ctx.fillStyle = '#182b1d';
    ctx.font = 'bold 15px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText(pickup.mark, pickup.x, pickup.y + 5);
  }
  for (const p of particles) {
    ctx.globalAlpha = Math.min(1, p.life * 4);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x, p.y, 3, 3);
  }
  ctx.globalAlpha = 1;
  if (mode === 'play') {
    trail.push({ x: ball.x, y: ball.y });
    if (trail.length > 7) trail.shift();
  }
  trail.forEach((point, i) => {
    ctx.globalAlpha = .045 * i;
    shape(point.x - 4, point.y - 4, 8, 8, 4, '#ffe4a3');
  });
  ctx.globalAlpha = 1;
  shape(paddle.x - paddle.width / 2, paddle.y, paddle.width, paddle.height, 7, '#caed92');
  shape(paddle.x - paddle.width / 2 + 7, paddle.y + 3, paddle.width - 14, 2, 1, '#f2ffda9e');
  shape(ball.x - radius, ball.y - radius, radius * 2, radius * 2, radius, '#ffe2a0');
  if (mode === 'serve') {
    ctx.fillStyle = '#edf4d9';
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
