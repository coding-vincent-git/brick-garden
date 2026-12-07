import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';

const args = process.argv.slice(2);
const source = readFileSync(args.find(arg => !arg.startsWith('--')) ?? new URL('../dist/game.js', import.meta.url), 'utf8');
const elements = new Map();
const paint = new Proxy({}, { get: () => () => paint });
const element = () => ({
  value: '', width: 1440, height: 900, firstChild: {},
  classList: { toggle() {} },
  getContext: () => paint,
  closest: () => ({ dataset: {} }),
  addEventListener() {}, append() {}, replaceChildren() {}, setAttribute() {},
});
const byId = id => {
  if (!elements.has(id)) elements.set(id, element());
  return elements.get(id);
};

const scenario = {
  density: args.includes('--dense') ? 'dense' : 'classic',
  difficulty: args.includes('--relaxed') ? 'relaxed' : 'standard',
};
const context = createContext({
  scenario,
  document: {
    activeElement: null, addEventListener() {}, documentElement: element(), getElementById: byId,
    createElement: element, createTextNode: () => ({}),
    querySelector: () => byId('field'), querySelectorAll: () => [],
  },
  window: { addEventListener() {}, localStorage: { getItem: () => null, setItem() {} } },
  HTMLButtonElement: class {},
  ResizeObserver: class { observe() {} },
  requestAnimationFrame() {},
});

// Drive the production simulation with seeded randomness and identical control
// logic for both categories. The controller is a comparison fixture, not a player.
const results = runInContext(source + `
  Math.random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  let seed;
  const median = values => values.sort((a, b) => a - b)[Math.floor(values.length / 2)];
  stages.map((stage, index) => {
    const samples = [71, 412, 883].map(run => {
      seed = run;
      populateStageChoices(Boolean(stage.classic));
      settings.stage.value = String(index);
      settings.layout.value = scenario.density;
      settings.difficulty.value = scenario.difficulty;
      reset();
      const initial = remainingBricks;
      let firstHit, firstSplit, half, lastSix;
      let peak = 1;
      let steerTo = paddle.x;
      let serves = 0;
      const dt = 1 / 240;
      for (let tick = 0; tick < 240 * 150 && (mode === 'intro' || mode === 'serve' || mode === 'play'); tick++) {
        if (mode === 'intro') act();
        if (mode === 'serve') {
          if (serves++) {
            const target = tiles.filter(tile => !tile.cleared)
              .sort((a, b) => b.y - a.y)[0];
            if (target) move(target.x + target.w / 2);
            aimAngle = 0;
          }
          act();
        }
        if (tick % 12 === 0) {
          const threat = balls.filter(ball => ball.vy > 0 && ball.y < paddle.y - radius)
            .sort((a, b) => (paddle.y - a.y) / a.vy - (paddle.y - b.y) / b.vy)[0];
          if (threat) {
            const minX = 16 + radius;
            const span = width - 2 * minX;
            const arrival = threat.x + (paddle.y - radius - threat.y) * threat.vx / threat.vy;
            const folded = ((arrival - minX) % (2 * span) + 2 * span) % (2 * span);
            const center = minX + Math.min(folded, 2 * span - folded);
            steerTo = center + .74 * paddleWidth / 2 * Math.sin(elapsed * 1.73 + run);
          }
        }
        move(paddle.x + Math.max(-850 * dt, Math.min(850 * dt, steerTo - paddle.x)));
        step(dt);
        if (remainingBricks < initial) firstHit ??= elapsed;
        if (balls.length > 1) firstSplit ??= elapsed;
        if (remainingBricks <= initial / 2) half ??= elapsed;
        if (remainingBricks <= 6) lastSix ??= elapsed;
        peak = Math.max(peak, balls.length);
      }
      return { initial, firstHit, firstSplit, half, peak, clear: mode === 'won' ? elapsed : undefined,
        lastSix, percent: (initial - remainingBricks) * 100 / initial };
    });
    const summarize = key => {
      const values = samples.map(sample => sample[key] ?? Infinity);
      const value = median(values);
      return Number.isFinite(value) ? Math.round(value * 10) / 10 : '—';
    };
    return {
      stage: stage.name, group: stage.classic ? 'Classic' : 'Original', rank: stage.rank ?? index,
      bricks: samples[0].initial, hit: summarize('firstHit'), multiball: summarize('firstSplit'),
      half: summarize('half'), sixLeft: summarize('lastSix'), clear: summarize('clear'),
      peak: summarize('peak'), percent: summarize('percent'),
      clears: samples.filter(sample => sample.clear !== undefined).length,
    };
  });
`, context);
console.table(results);

if (args.includes('--verify')) {
  const classicMix = runInContext(`
    ['standard', 'relaxed'].flatMap(difficulty => playerLayouts.map((_, index) => {
      populateStageChoices(true);
      settings.stage.value = String(campaignStageCount + index);
      settings.difficulty.value = difficulty;
      reset();
      return {
        difficulty, total: tiles.length,
        split: tiles.filter(tile => tile.split).length,
        wide: tiles.filter(tile => tile.power?.kind === 'wide').length,
        extra: tiles.filter(tile => tile.power?.kind === 'ball').length,
        rescue: tiles.filter(tile => tile.rescue).length,
      };
    }));
  `, context);
  for (const { difficulty, total, split, wide, extra, rescue } of classicMix) {
    const relaxed = difficulty === 'relaxed';
    const drops = Math.min(relaxed ? 120 : 75, Math.round(total * (relaxed ? .04 : .025)));
    assert.equal(wide + extra, drops);
    assert.equal(extra, Math.floor(drops / 4));
    assert.equal(rescue, 3);
    assert.ok(split / total <= (relaxed ? .13 : .09), 'Classic split density');
  }

  const recovery = runInContext(`
    {
      populateStageChoices(false);
      settings.stage.value = '0';
      reset();
      show('serve');
      launch();
      const [ball] = balls;
      elapsed = 14;
      const primed = recoveryReady() && !ball.chainHits;
      ball.y = paddle.y - radius - .5;
      ball.vy = stageBallSpeed();
      advanceBall(ball, 1 / 240, paddle.x);
      JSON.stringify({
        primed, charged: ball.chainHits === drillHits,
        returned: ball.vy < 0, cooldown: !recoveryReady(),
      });
    }
  `, context);
  assert.deepEqual(JSON.parse(recovery), { primed: true, charged: true, returned: true, cooldown: true });

  const guide = runInContext(`
    {
      populateStageChoices(true);
      settings.stage.value = '14';
      reset();
      const starter = traceServe(balls[0], 0, -1).kind;

      populateStageChoices(false);
      settings.stage.value = '1';
      reset();
      const rail = traceServe({ x: sideRoute.x, y: balls[0].y }, 0, -1).kind;
      const edge = traceServe({ x: 24, y: balls[0].y }, -.6, -.8).kind;
      sideRoute = null;

      tiles = [{ x: 100, y: 210, w: 6, h: 6, cleared: false }];
      wallBlocks = [{ x: 106, y: 180, w: 12, h: 45, hp: 2, breakable: false }];
      brickBuckets = indexBlocks(tiles);
      wallBuckets = indexBlocks(wallBlocks);
      remainingBricks = 1;
      elapsed = 10;
      const from = { x: 96, y: paddle.y - radius };
      const original = Math.atan2(7, from.y - 213);
      const assisted = cleanupAngle(from.x, original, false);
      const contact = angle => traceServe(from, Math.sin(angle), -Math.cos(angle)).kind;
      JSON.stringify({ starter, rail, edge, natural: contact(original), assisted: contact(assisted) });
    }
  `, context);
  assert.deepEqual(JSON.parse(guide), {
    starter: 'gate', rail: 'rail', edge: 'edge', natural: 'steel', assisted: 'brick',
  });

  const campaignRuns = runInContext(`
    Object.entries(campaigns).map(([key, course]) => {
      populateStageChoices(key === 'classic-campaign');
      settings.stage.value = key;
      reset();
      const first = level;
      const firstRecord = recordKey;
      const listed = stages.filter((_, i) => !byId('split-' + i).hidden).length;
      while (level < course.last) {
        elapsed += 10;
        finishStage();
        if (mode !== 'next') throw new Error('Campaign ended before its last stage');
        act();
        if (mode !== 'serve') throw new Error('The next stage must wait for a serve');
      }
      elapsed += 10;
      finishStage();
      return { first, last: level, mode, listed, firstRecord };
    });
  `, context);
  assert.deepEqual(Array.from(campaignRuns, run => [run.first, run.last, run.mode, run.listed]),
    [[0, 9, 'won', 10], [10, 14, 'won', 5]]);
  assert.notEqual(campaignRuns[0].firstRecord, campaignRuns[1].firstRecord);
  const group = name => results.filter(row => row.group === name);
  const original = group('Original');
  const classic = group('Classic');
  assert.equal(original.length, 10);
  assert.equal(classic.length, 5);
  for (const stages of [original, classic]) {
    assert.ok(stages.every((stage, i) => i === 0 || stage.rank > stages[i - 1].rank));
    for (const stage of stages) {
      assert.ok(Number.isFinite(stage.multiball) && stage.multiball < 3, stage.stage + ' opening split');
      assert.ok(stage.percent >= 95, stage.stage + ' progress at 150 seconds');
    }
  }
  const medianHalf = stages => {
    const times = stages.map(row => row.half).sort((a, b) => a - b);
    const middle = Math.floor(times.length / 2);
    return times.length % 2 ? times[middle] : (times[middle - 1] + times[middle]) / 2;
  };
  console.log(`Median time to half the bricks: Original ${medianHalf(original)}s, Classic ${medianHalf(classic)}s`);
  assert.ok(Math.abs(medianHalf(original) - medianHalf(classic)) <= 4, 'Category midpoint pacing');
}
