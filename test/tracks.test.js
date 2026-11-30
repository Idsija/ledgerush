// Track checks: every hand-made track and a spread of random ones must pass analyzeLoop.
// Runs in Node with no browser:  npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGame } = require('./load-node');

const g = loadGame();
const analyzeLoop = g('analyzeLoop'), sampleLoop = g('sampleLoop'), randomTrack = g('randomTrack'), circDist = g('circDist');
const TRACKS = g('TRACKS'), SPACING = g('SPACING'), CLEAR = g('CLEAR');

// the seeds the lobby can roll are 1..99999; check the start, the end and a spread in between
const SEEDS = [];
for (let s = 1; s <= 24; s++) SEEDS.push(s);
for (let s = 0; s < 12; s++) SEEDS.push(1000 + s * 8231);
SEEDS.push(99998, 99999);

function maxSlope(T) {
  let m = 0;
  for (let i = 0; i < T.n; i++) m = Math.max(m, Math.abs(T.py[(i + 1) % T.n] - T.py[i]) / SPACING);
  return m;
}
function finite(T) {
  for (const k of ['px', 'pz', 'py', 'tx', 'tz', 'hw']) for (const v of T[k]) if (!Number.isFinite(v)) return false;
  return true;
}

for (const name of Object.keys(TRACKS)) {
  test(`hand-made track "${name}" passes analyzeLoop`, () => {
    const T = sampleLoop(TRACKS[name]);
    assert.ok(finite(T), 'every sample is a finite number');
    const info = analyzeLoop(T);
    assert.equal(info.ok, true, `analyzeLoop says: ${info.why}`);
    for (const c of info.crossings.filter(c => c.bridge))
      assert.ok(T.py[c.ci] - T.py[c.cj] >= CLEAR - .05, `bridge at ${c.ci} clears the road below by ${CLEAR}`);
    assert.ok(maxSlope(T) <= .4 + 1e-9, 'no stretch is steeper than 0.4');
  });
}

// what each hand-made track is built around, so a later edit cannot quietly lose it
// (edges: Frost Pier's land and wall edges are checked in game.test.js, where the road is built)
const FEATURES = {
  classic: { bridges: 1, flat: 0, drops: false, hump: true },
  ridge: { bridges: 1, flat: 0, drops: true, hump: true },
  corkscrew: { bridges: 1, flat: 0, drops: false, hump: false },
  pretzel: { bridges: 2, flat: 0, drops: false, hump: false },
  leap: { bridges: 0, flat: 0, drops: false, hump: true },
  switchback: { bridges: 0, flat: 0, drops: true, hump: false },
  pier: { bridges: 1, flat: 0, drops: false, hump: false },
};
// share of a lap a drop from upper sample u to lower sample l skips, when it counts as a short cut. A drop backwards
// costs time, and one that skips more than SKIP (35%, js/physics.js) counts as a lap behind, so neither is a short cut.
const SKIP = .35;
const skipOf = (T, u, l) => { const s = ((l - u) % T.n + T.n) % T.n / T.n; return s < SKIP ? s : 0; };

test('every hand-made track is listed with its features and a lobby name', () => {
  const TRACKNAME = g('TRACKNAME');
  assert.deepEqual(Object.keys(TRACKS).sort(), Object.keys(FEATURES).sort());
  for (const name of Object.keys(TRACKS)) assert.ok(TRACKNAME[name], `${name} has a name`);
});

for (const name of Object.keys(FEATURES)) {
  test(`hand-made track "${name}" plays as designed`, () => {
    const F = FEATURES[name], CP = TRACKS[name], T = sampleLoop(CP), info = analyzeLoop(T);
    assert.equal(info.crossings.filter(c => c.bridge).length, F.bridges, 'bridges');
    assert.equal(info.crossings.filter(c => !c.bridge).length, F.flat, 'flat crossroads');
    assert.equal(CP.some(p => +p[5] > 0), F.hump, 'hump');
    const open = info.ledges.filter(([u]) => !T.rail[u]);
    assert.equal(open.some(([u, l]) => skipOf(T, u, l) > 0), F.drops, 'open drops that are a short cut');
    assert.ok(T.len >= 840 && T.len <= 1500, `length ${T.len.toFixed(0)} is within 840..1500`);
    // the grid at sample 0 sits away from every crossing and on a gentle stretch
    for (const c of info.crossings) assert.ok(Math.min(circDist(T.n, 0, c.ci), circDist(T.n, 0, c.cj)) >= 30, 'start is clear of crossings');
    for (let i = -24; i < 16; i++) assert.ok(Math.abs(T.py[(i + T.n) % T.n] - T.py[0]) < 3, 'the grid is on a gentle stretch');
    // a drop is a short cut, never most of a lap: no drop off an open edge comes close to SKIP
    for (const [u, l] of open) assert.ok(skipOf(T, u, l) <= .32, `a drop from ${u} to ${l} skips ${skipOf(T, u, l).toFixed(2)} of a lap`);
  });
}

for (const seed of SEEDS) {
  test(`random track ${seed} passes analyzeLoop`, () => {
    const T = randomTrack(seed);
    assert.ok(T, 'the generator found a track');
    assert.ok(finite(T), 'every sample is a finite number');
    assert.equal(T.seed, seed);
    assert.ok(T.len >= 816 && T.len <= 1536, `length ${T.len.toFixed(0)} is within 816..1536`);
    const info = analyzeLoop(T);
    assert.equal(info.ok, true, `analyzeLoop says: ${info.why}`);
    assert.ok(info.crossings.length >= 1, 'it crosses itself');
    assert.ok(maxSlope(T) <= .4 + 1e-9, 'no stretch is steeper than 0.4');
    // the grid sits at sample 0: it must be well clear of every crossing
    for (const c of info.crossings) assert.ok(Math.min(circDist(T.n, 0, c.ci), circDist(T.n, 0, c.cj)) >= 30, 'start is clear of crossings');
  });
}

test('a seed always gives the same track (network play rebuilds it from the seed)', () => {
  for (const seed of [7, 4242]) {
    const a = randomTrack(seed), b = randomTrack(seed);
    assert.equal(a.n, b.n);
    assert.equal(a.shift, b.shift);
    assert.deepEqual(Array.from(a.py), Array.from(b.py));
    assert.deepEqual(Array.from(a.px), Array.from(b.px));
  }
});

test('a random track rebuilt from its recipe matches (what a guest device does)', () => {
  for (const seed of [31, 2, 5]) {
    const T = randomTrack(seed);
    const R = sampleLoop(T.cp);
    assert.equal(R.n, T.n);
    for (let i = 0; i < T.n; i++) {
      const k = (i + T.shift) % T.n;
      assert.ok(Math.abs(R.py[k] - T.py[i]) < 1e-4);
      assert.equal(R.el[k], T.el[i], `left edge at ${i} of seed ${seed}`); assert.equal(R.er[k], T.er[i], `right edge at ${i} of seed ${seed}`);
      assert.equal(R.rail[k], T.rail[i]);
    }
  }
});

test('the generator makes both kinds of track: high ones on trestles and low ones at sea level, with walls, land and open edges', () => {
  let low = 0, high = 0, land = 0, oneWall = 0, bothWalls = 0;
  for (const seed of SEEDS) {
    const T = randomTrack(seed), has = (l, r) => Array.from(T.el).some((e, i) => (e === l && T.er[i] === r) || (e === r && T.er[i] === l));
    if (T.meta) {
      low++;
      assert.equal(JSON.stringify(T.meta), '{"sea":-2.7,"solid":true}');
      assert.ok(Array.from(T.py).every(y => Math.abs(y) < 1e-6), `low track ${seed} is flat`);
      assert.ok(Array.from(T.el).some((e, i) => !e && !T.er[i]), `low track ${seed} has open water on both sides somewhere`);
      assert.ok(Array.from(T.el).some((e, i) => e || T.er[i]), `low track ${seed} has a wall or land somewhere`);
    } else {
      high++;
      assert.ok(Math.max(...T.py) - Math.min(...T.py) > 1, `high track ${seed} has hills`);
      assert.ok(!has(2, 2) && !has(2, 0) && !has(2, 1), `high track ${seed} has no land edges`);
    }
    if (has(2, 0) || has(2, 1) || has(2, 2)) land++;
    if (has(1, 0)) oneWall++;
    if (has(1, 1)) bothWalls++;
    // land always has room: no other stretch of road inside the strip
    for (let i = 0; i < T.n; i += 3) for (const [e, sg] of [[T.el[i], -1], [T.er[i], 1]]) if (e === 2) {
      const x = T.px[i] + T.nx[i] * sg * (T.hw[i] + 6), z = T.pz[i] + T.nz[i] * sg * (T.hw[i] + 6);
      for (let j = 0; j < T.n; j += 3) if (circDist(T.n, i, j) > 30) assert.ok(Math.hypot(x - T.px[j], z - T.pz[j]) > T.hw[j], `seed ${seed}: road runs through the land at ${i}`);
    }
  }
  assert.ok(low >= 5 && high >= 15, `${low} low and ${high} high out of ${SEEDS.length}`);
  assert.ok(land >= 4 && oneWall >= 5 && bothWalls >= 10, `${land} with land, ${oneWall} with a wall on one side, ${bothWalls} with walls both sides`);
});
