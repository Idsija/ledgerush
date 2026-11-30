// Start-of-round check: how many classic rounds are decided in the first seconds after GO, and why.
//   node tools/startcheck.js [--rounds 40] [--tracks classic,ridge,...] [--scen cpu,normal,mixed] [--early 6] [--json out.json]
// Scenarios (4 cars, one of each type, seats rotated every match):
//   cpu     four hard CPU drivers
//   normal  four normal CPU drivers
//   mixed   two people (a beginner and an average driver, the persona driver model from tools/persona-play.js) and two normal CPUs
// For every car that goes out it records when (seconds after GO), how (fell, river, off screen), what touched it in the
// 2 seconds before (a car, a weapon), where it started on the grid, and whether the round started on the track's own
// start line (round 1) or where the last round's winner was.
// Needs Playwright (npm i --no-save playwright).
const { startServer, launch, openGame } = require('../test/browser');

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const ROUNDS = +arg('rounds', 40), EARLY = +arg('early', 6);
const TRACKS = arg('tracks', 'classic,ridge,corkscrew,pretzel,leap,switchback,pier,random').split(',');
const SCEN = arg('scen', 'cpu,normal,mixed').split(',');
const START_OVERRIDE = arg('start', ''); // JSON patch for START in js/core.js, e.g. '{"fence":80,"fenceT":4}'
const PEOPLE = [
  { name: 'beginner', level: 'easy', lag: .45, noise: 1.1, drift: false, item: 'instant', start: [.5, .05] },
  { name: 'average', level: 'normal', lag: .3, noise: .5, item: 'slow', start: [.25, .35] }];

async function job(browser, url, track, scen, seed) {
  const level = scen === 'cpu' ? 'hard' : 'normal';
  const page = await openGame(browser, url, { store: { 'lr2-mode': 'race', 'lr2-track': track, 'lr2-cpu': level }, seed });
  const out = await page.evaluate(([scen, ROUNDS, PEOPLE, so]) => {
    if (so) Object.assign(START, JSON.parse(so));
    const step = k => { update(STEP); if (k % 2) aimCamera(STEP * 2); };
    // the persona driver model: the CPU plan, followed late and with a wandering wheel
    const models = {};
    const orig = readInput;
    readInput = function (c) {
      const m = !c.bot && models[c.src];
      if (!m) return orig(c);
      // on the grid a person holds the gas all the way and bogs down, waits for GO, or times a turbo start: `start`
      // is how often the first and the last ([bog, turbo]; the rest wait). An assumption, not playtest data
      if (state === 'countdown') {
        if (timer > (m.cd || 0)) { const r = Math.random(), [bog, turbo] = m.start || [.4, .2]; m.go = r < bog ? 9 : r < bog + turbo ? TURBO.window * (.3 + .6 * Math.random()) : 0; }
        m.cd = timer; return { thr: m.go && timer <= m.go ? 1 : 0, steer: 0, hb: false, item: false, drop: false };
      }
      m.cd = 0;
      const saved = cpuLevel; cpuLevel = m.level;
      c.bot = true; let inp = botInput(c); c.bot = false; cpuLevel = saved;
      const k = Math.min(1, STEP / Math.max(STEP, (m.lag || 0) * .5));
      m.st = (m.st || 0) + (inp.steer - (m.st || 0)) * k;
      m.wn = (m.wn || 0) * .995 + (Math.random() - .5) * (m.noise || 0) * .06;
      const o = { thr: inp.thr, steer: heldSteer(c, clamp(m.st + m.wn, -1, 1), inp.thr < 0), hb: m.drift === false ? false : inp.hb, item: inp.item }; // classic steering builds up as it is held
      if (m.item === 'instant') { m.t = (m.t || 0) + STEP; o.item = !!c.item && m.t % .6 < .1; }
      else if (m.item === 'slow') { if (c.item) { m.held = (m.held || 0) + STEP; o.item = m.held > 4 && m.held % 1.2 < .6; } else m.held = 0; } // after a while: the key down for .6 s, up for .6 s, until the item is used up
      return o;
    };
    // what touched each car last: another car (a real hit, not a nudge) or a weapon
    let inCollide = false;
    const oc = collide; collide = function (a, b) {
      const ha = a.hitAt, hb = b.hitAt, va = Math.hypot(a.vx, a.vz), vb = Math.hypot(b.vx, b.vz);
      inCollide = true; oc(a, b); inCollide = false;
      if (a.hitAt !== ha || b.hitAt !== hb) {
        const dv = Math.hypot(a.vx - b.vx, a.vz - b.vz);
        for (const x of [a, b]) if (!x.crate) { const o = x === a ? b : a; x.__car = roundTime; x.__carBy = o; x.__ram = !!(o.ai && o.ai.ramT > 0 && o.ai.ram === x); x.__dv = dv; }
      }
    };
    const obh = bodyHit; bodyHit = function (b, ...r) { if (!inCollide && !b.crate) b.__item = roundTime; return obh(b, ...r); };
    const ou = useItem; useItem = function (c, ...r) { if (state === 'race' && roundTime < 6) { res.startItems++; res.startUse[c.item] = (res.startUse[c.item] || 0) + 1; } return ou(c, ...r); };
    const res = { outs: [], rounds: 0, early: 0, roundLen: 0, decided: 0, rams: 0, startItems: 0, startUse: {}, starts: [] };
    let feat = null, base = 0, roundN = 0, firstOfMatch = true, gridOf = {};
    const oe = eliminate; eliminate = function (c, ...r) {
      if (state === 'race' && c.alive) {
        if (roundTime <= 6) res.starts[res.starts.length - 1].early++;
        const t0 = c.falling && c.fallAt != null ? c.fallAt : roundTime;
        const car = c.__car != null && t0 - c.__car < 2, item = c.__item != null && t0 - c.__item < 2;
        res.outs.push({ t: +roundTime.toFixed(2), t0: +t0.toFixed(2), how: c.crashed ? (c.inWater ? 'river' : 'fell') : c.falling ? 'fell' : 'off', car, item,
          by: car && c.__carBy ? (c.__carBy.bot ? 'cpu' : 'person') : null, ram: car && c.__ram, dv: car ? +c.__dv.toFixed(1) : 0, dist: +(c.prog * SPACING).toFixed(0), item0: c.__lastItem || null, person: !c.bot, spec: c.spec.id, grid: gridOf[c.src], first: firstOfMatch, round: roundN, base, feat, alive: cars.filter(o => o.alive).length });
      }
      return oe(c, ...r);
    };
    const osr = startRound; startRound = function (b) {
      osr(b); base = lastBase; roundN++;
      // the stretch the grid faces: the sharpest bend and the slowest corner speed in the first 100 m, and how much of it is open
      const P = planNow(), V = speedsFor(P, SPECS[0], BOTLEVEL.hard); let minV = 1e9, open = 0, at = 0;
      for (let k = 0; k < 100 / SPACING; k++) { const j = wrapI(lastBase + k); if (V[j] < minV) { minV = V[j]; at = k * SPACING; } if (!RAIL[j]) open++; }
      feat = { minV: +minV.toFixed(1), at: Math.round(at), open: +(open / (100 / SPACING)).toFixed(2) };
      res.starts.push(Object.assign({ first: roundN === 1, early: 0 }, feat));
      for (const c of cars) { const al = ((c.idx - lastBase) % N + N) % N; gridOf[c.src] = (al > N / 2 ? 'back' : 'front') + (((c.x - PX[c.idx]) * NX[c.idx] + (c.z - PZ[c.idx]) * NZ[c.idx]) < 0 ? 'L' : 'R'); c.__car = c.__item = null; }
    };
    const order = m => { const a = [0, 1, 2, 3]; for (let r = 0; r < m % 4; r++) a.push(a.shift()); return a; };
    let rounds = 0, m = 0;
    while (rounds < ROUNDS) {
      slots = order(m).map((car, k) => ({ src: scen === 'mixed' && k < 2 ? 'kb' + k : 'cpu' + k, car, mode: 'turn' }));
      for (const k in models) delete models[k];
      if (scen === 'mixed') { const s = m % 2; models['kb' + s] = Object.assign({}, PEOPLE[0]); models['kb' + (1 - s)] = Object.assign({}, PEOPLE[1]); }
      m++; roundN = 0; firstOfMatch = true;
      startMatch();
      let k = 0, rt = 0;
      while (state !== 'matchover' && rounds < ROUNDS) {
        const was = state; step(k++);
        if (state === 'race') rt += STEP;
        if (was === 'race' && state === 'roundover') { rounds++; res.roundLen += rt; rt = 0; firstOfMatch = false; }
        if (state === 'race' && rt > 150) { rounds++; rt = 0; for (const c of cars) c.alive = false; }
      }
      toLobby();
    }
    res.rounds = ROUNDS;
    return res;
  }, [scen, ROUNDS, PEOPLE, START_OVERRIDE]);
  if (page.errors.length) console.error(track, scen, page.errors.slice(0, 3));
  await page.close();
  return out;
}

(async () => {
  const server = await startServer(), browser = await launch();
  const jobs = [];
  for (const t of TRACKS) for (const s of SCEN) jobs.push({ t, s });
  const results = {};
  const PAR = +arg('par', 4);
  let next = 0;
  await Promise.all(Array.from({ length: PAR }, async () => {
    while (next < jobs.length) {
      const j = jobs[next++];
      (results[j.s] = results[j.s] || {})[j.t] = await job(browser, server.url + '/', j.t, j.s, 2000 + jobs.indexOf(j) * 13);
      process.stderr.write('.');
    }
  }));
  await browser.close(); server.stop();
  process.stderr.write('\n');
  const pct = (a, b) => b ? Math.round(100 * a / b) + '%' : '-';
  for (const s of SCEN) {
    console.log(`\n== ${s} ==   early = out within ${EARLY}s of GO`);
    console.log('track        rounds  outs  early  early%  r1-early  later-early  byCar  byItem  off  avgRound  ' + (s === 'mixed' ? 'personOuts personEarly' : ''));
    const all = { outs: [], rounds: 0, roundLen: 0 };
    for (const t of TRACKS) {
      const r = results[s][t]; all.outs.push(...r.outs); all.rounds += r.rounds; all.roundLen += r.roundLen;
      line(t, r);
    }
    line('all', all);
    function line(t, r) {
      const e = r.outs.filter(o => o.t <= EARLY), p = r.outs.filter(o => o.person), pe = p.filter(o => o.t <= EARLY);
      console.log(t.padEnd(12), String(r.rounds).padStart(6), String(r.outs.length).padStart(5), String(e.length).padStart(6), pct(e.length, r.outs.length).padStart(7),
        String(e.filter(o => o.first).length).padStart(9), String(e.filter(o => !o.first).length).padStart(12), String(e.filter(o => o.car).length).padStart(6), String(e.filter(o => o.item).length).padStart(7),
        String(e.filter(o => o.how === 'off').length).padStart(4), (r.roundLen / r.rounds).toFixed(1).padStart(9) + 's', s === 'mixed' ? String(p.length).padStart(10) + ' ' + (pe.length + ' (' + pct(pe.length, p.length) + ')').padStart(11) : '');
    }
    const e = all.outs.filter(o => o.t <= EARLY);
    const by = k => { const c = {}; for (const o of e) c[o[k]] = (c[o[k]] || 0) + 1; return JSON.stringify(c); };
    console.log('early by grid spot', by('grid'), ' by car', by('spec'), ' by how', by('how'));
    const hist = Array(EARLY).fill(0); for (const o of e) hist[Math.min(EARLY - 1, Math.floor(o.t))]++;
    console.log('early by second', hist.join(' '));
  }
  if (arg('json', '')) require('fs').writeFileSync(arg('json'), JSON.stringify(results));
})();
