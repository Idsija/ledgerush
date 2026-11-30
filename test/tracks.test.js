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
    // a ledge is open when the side that looks down on the lower road has no rail
    const open = info.ledges.filter(([u, l]) => !((T.px[l] - T.px[u]) * T.nx[u] + (T.pz[l] - T.pz[u]) * T.nz[u] < 0 ? T.el[u] : T.er[u]));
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

// The edges by rule (ruleEdges in js/track.js): what a side of the road is where no recipe letter says otherwise.
// Checked well inside a bend and well inside a straight; the stretches in between may be either.
function checkRule(T, name) {
  const RULE = g('RULE'), edgesOf = g('edgesOf'), n = T.n, w = i => ((i % n) + n) % n, S = RULE.span, raw = new Float32Array(n), k = new Float32Array(n);
  for (let i = 0; i < n; i++) { const a = w(i - S), b = w(i + S); raw[i] = Math.atan2(T.tx[a] * T.tz[b] - T.tz[a] * T.tx[b], T.tx[a] * T.tx[b] + T.tz[a] * T.tz[b]) / (2 * S * SPACING); }
  for (let i = 0; i < n; i++) { let m = 0; for (let d = -RULE.smooth; d <= RULE.smooth; d++) m += raw[w(i + d)]; k[i] = m / (2 * RULE.smooth + 1); }
  const ledge = [new Uint8Array(n), new Uint8Array(n)];
  for (const [u, l] of analyzeLoop(T).ledges) { const s = (T.px[l] - T.px[u]) * T.nx[u] + (T.pz[l] - T.pz[u]) * T.nz[u] < 0 ? 0 : 1; for (let d = -3; d <= 3; d++) ledge[s][w(u + d)] = 1; }
  const far = Math.round((RULE.after + RULE.join) / SPACING) + RULE.smooth;
  const VERGE = g('VERGE'), drop = e => e === 0 || e === 3, kinds = [0, 0, 0, 0];
  let bends = 0, straights = 0, one = 0, both = 0, ruled = 0;
  for (let i = 0; i < n; i++) {
    const own = edgesOf(T.cp[T.seg[i]]), e = [T.el[i], T.er[i]];
    if (!e[0] || !e[1]) one++; if (!e[0] && !e[1]) both++;
    for (const s of [0, 1]) if (own[s] < 0) { kinds[e[s]]++; ruled++; }
    if (Math.abs(k[i]) > 1.5 / RULE.R) { // well inside a bend: above 0 it turns toward the right-hand edge, so the left is the outside
      const out = k[i] > 0 ? 0 : 1; bends++;
      if (own[out] < 0 && !ledge[out][i]) assert.ok(drop(e[out]), `${name}: the outside of the bend at ${i} ends in a drop, at the road or beyond the rough ground (${e[out]})`);
      if (own[1 - out] < 0) assert.ok(!drop(e[1 - out]), `${name}: the inside of the bend at ${i} has land or a rail`);
    }
    let calm = true; for (let d = -far; d <= far; d++) if (Math.abs(k[w(i + d)]) > .8 / RULE.R) { calm = false; break; }
    if (calm) { straights++; for (const s of [0, 1]) if (own[s] < 0) assert.ok(!drop(e[s]), `${name}: the straight at ${i} has land or a rail on both sides`); }
    for (const s of [0, 1]) {
      if (own[s] < 0 && ledge[s][i]) assert.equal(e[s], 1, `${name}: the ridge at ${i} keeps its rail above the lower road`);
      // rough ground always has room: no other stretch of road inside the strip
      if (own[s] < 0 && e[s] >= 2 && i % 3 === 0) for (const o of [.5, 1]) { const d = T.hw[i] + VERGE * o, x = T.px[i] + T.nx[i] * (s ? 1 : -1) * d, z = T.pz[i] + T.nz[i] * (s ? 1 : -1) * d;
        for (let j = 0; j < n; j += 3) if (circDist(n, i, j) > 30) assert.ok(Math.hypot(x - T.px[j], z - T.pz[j]) > T.hw[j], `${name}: another stretch of road runs through the rough ground at ${i}`); }
    }
  }
  // of the sides the rule decides: [a drop at the road, a rail, land, shore]
  return { bends: bends / n, straights: straights / n, one: one / n, both: both / n, kinds: kinds.map(v => v / Math.max(1, ruled)) };
}

test('edges follow the rule on every track: rough ground beside the road where there is room, ending in a bank along the road and in a drop on the outside of a bend; a rail or a drop at the road only where there is no room', () => {
  const pc = v => (v * 100).toFixed(0) + '%';
  for (const name of Object.keys(TRACKS)) {
    const r = checkRule(sampleLoop(TRACKS[name]), name), [open, rail, land, shore] = r.kinds;
    assert.ok(r.bends > .05, `${name} has bends`);
    if (name === 'pier') continue; // Frost Pier's edges are all set by hand: its jetty and breakwater have no rails, as icy docks do
    assert.ok(land + shore > .6, `${name}: ${pc(land + shore)} of the edges the rule sets have rough ground to slide onto`);
    assert.ok(shore > .08 && shore < .5, `${name}: ${pc(shore)} of them end in a drop beyond that ground`);
    assert.ok(rail < .3 && open < .2, `${name}: ${pc(rail)} are a rail and ${pc(open)} a drop right at the road`);
    assert.ok(r.both < .08, `${name}: ${pc(r.both)} of the lap is open at the road on both sides`);
  }
  let rough = 0;
  for (const seed of SEEDS) { const r = checkRule(randomTrack(seed), 'seed ' + seed), [open, rail, land, shore] = r.kinds; rough += (land + shore) / SEEDS.length;
    assert.ok(land + shore > .3 && r.both < .08, `seed ${seed}: ${pc(land + shore)} rough ground, ${pc(rail)} rail, ${pc(open)} a drop at the road, ${pc(r.both)} open on both sides`); }
  assert.ok(rough > .55, `on a random track ${pc(rough)} of the edges have rough ground beside them on average`);
});

test('the generator makes both kinds of track: hilly ones and flat ones at sea level, with rails, rough ground and drops', () => {
  let low = 0, high = 0, land = 0, oneWall = 0, bothWalls = 0;
  for (const seed of SEEDS) {
    const T = randomTrack(seed), has = (l, r) => Array.from(T.el).some((e, i) => (e === l && T.er[i] === r) || (e === r && T.er[i] === l));
    if (T.meta) {
      low++;
      assert.equal(JSON.stringify(T.meta), '{"sea":-2.7,"solid":true}');
      assert.ok(Array.from(T.py).every(y => Math.abs(y) < 1e-6), `low track ${seed} is flat`);
      assert.ok(Array.from(T.el).some((e, i) => !e || !T.er[i] || e === 3 || T.er[i] === 3), `low track ${seed} has open water beside it somewhere`);
      assert.ok(Array.from(T.el).some((e, i) => e && T.er[i]), `low track ${seed} has a stretch that is safe on both sides`);
    } else {
      high++;
      assert.ok(Math.max(...T.py) - Math.min(...T.py) > 1, `high track ${seed} has hills`);
    }
    if (has(2, 0) || has(2, 1) || has(2, 2) || has(2, 3)) land++;
    if (has(1, 0) || has(1, 2) || has(1, 3)) oneWall++;
    if (has(1, 1)) bothWalls++;
    // land always has room: no other stretch of road inside the strip
    for (let i = 0; i < T.n; i += 3) for (const [e, sg] of [[T.el[i], -1], [T.er[i], 1]]) if (e === 2) {
      const x = T.px[i] + T.nx[i] * sg * (T.hw[i] + 6), z = T.pz[i] + T.nz[i] * sg * (T.hw[i] + 6);
      for (let j = 0; j < T.n; j += 3) if (circDist(T.n, i, j) > 30) assert.ok(Math.hypot(x - T.px[j], z - T.pz[j]) > T.hw[j], `seed ${seed}: road runs through the land at ${i}`);
    }
  }
  assert.ok(low >= 5 && high >= 15, `${low} low and ${high} high out of ${SEEDS.length}`);
  assert.ok(land >= SEEDS.length - 2 && oneWall >= 5 && bothWalls >= 5, `${land} with land, ${oneWall} with a rail on one side, ${bothWalls} with rails both sides`);
});
