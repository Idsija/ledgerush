// Knock-out causes: how many classic knock-outs a weapon decides, which weapons, and how long rounds and matches run.
//   node tools/kocheck.js [--rounds 30] [--tracks classic,ridge,...] [--scen normal,mixed] [--json out.json]
// A knock-out counts as a weapon's when that weapon hit the car (or dazzled it, for the Flash) in the KO.window
// seconds before the car started to fall or first left the screen (koCause in js/items.js). The airstrike counts too.
// Scenarios (4 cars, one of each type, seats rotated every match):
//   normal  four normal CPU drivers
//   hard    four hard CPU drivers
//   mixed   two people (a beginner and an average driver, the persona model of tools/startcheck.js) and two normal CPUs
// Needs Playwright (npm i --no-save playwright).
const { startServer, launch, openGame } = require('../test/browser');

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const ROUNDS = +arg('rounds', 30);
const TRACKS = arg('tracks', 'classic,ridge,corkscrew,pretzel,leap,switchback,pier,random').split(',');
const SCEN = arg('scen', 'normal,mixed').split(',');
// --set '{"GUN":{"push":2},"STRIKE":{"reload":4}}' patches tuning tables (any global object) before the run
const SET = arg('set', '');
const PEOPLE = [
  { name: 'beginner', level: 'easy', lag: .45, noise: 1.1, drift: false, item: 'instant', start: [.5, .05] },
  { name: 'average', level: 'normal', lag: .3, noise: .5, item: 'slow', start: [.25, .35] }];

async function job(browser, url, track, scen, seed) {
  const level = scen === 'hard' ? 'hard' : 'normal';
  const page = await openGame(browser, url, { store: { 'lr2-mode': 'race', 'lr2-track': track, 'lr2-cpu': level }, seed });
  const out = await page.evaluate(([scen, ROUNDS, PEOPLE, SET]) => {
    if (SET) { const o = JSON.parse(SET); for (const k in o) Object.assign(eval(k), o[k]); }
    const step = k => { update(STEP); if (k % 2) aimCamera(STEP * 2); };
    const models = {}, orig = readInput;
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
      c.bot = true; const inp = botInput(c); c.bot = false; cpuLevel = saved;
      const k = Math.min(1, STEP / Math.max(STEP, (m.lag || 0) * .5));
      m.st = (m.st || 0) + (inp.steer - (m.st || 0)) * k;
      m.wn = (m.wn || 0) * .995 + (Math.random() - .5) * (m.noise || 0) * .06;
      const o = { thr: inp.thr, steer: heldSteer(c, clamp(m.st + m.wn, -1, 1), inp.thr < 0), hb: m.drift === false ? false : inp.hb, item: inp.item }; // classic steering builds up as it is held
      if (m.item === 'instant') { m.t = (m.t || 0) + STEP; o.item = !!c.item && m.t % .6 < .1; }
      return o;
    };
    // a person on the persona model also aims the airstrike like a normal CPU
    const res = { outs: [], rounds: 0, roundLen: 0, matches: 0, matchRounds: [], matchTime: [], used: {}, hits: {} };
    const oem = emit; emit = function (k, ...r) { if (k === 'strike' && state === 'race') res.used.strike = (res.used.strike || 0) + 1; return oem(k, ...r); };
    const ow = wpnHit; wpnHit = function (b, kind, ...r) { if (!b.crate && state === 'race') res.hits[kind] = (res.hits[kind] || 0) + 1; return ow(b, kind, ...r); };
    const oe = eliminate; eliminate = function (c, ...r) {
      if (state === 'race' && c.alive) {
        const how = c.crashed ? (c.inWater ? 'river' : 'fell') : c.falling ? 'fell' : 'off';
        res.outs.push({ t: +roundTime.toFixed(2), how, wpn: koCause(c), person: !c.bot, spec: c.spec.id, alive: cars.filter(o => o.alive).length });
      }
      return oe(c, ...r);
    };
    const ou = useItem; useItem = function (c, ...r) { if (state === 'race' && c.item) res.used[c.item] = (res.used[c.item] || 0) + 1; return ou(c, ...r); };
    const order = m => { const a = [0, 1, 2, 3]; for (let r = 0; r < m % 4; r++) a.push(a.shift()); return a; };
    let m = 0;
    while (res.rounds < ROUNDS) {
      slots = order(m).map((car, k) => ({ src: scen === 'mixed' && k < 2 ? 'kb' + k : 'cpu' + k, car, mode: 'turn' }));
      for (const k in models) delete models[k];
      if (scen === 'mixed') { const s = m % 2; models['kb' + s] = Object.assign({}, PEOPLE[0]); models['kb' + (1 - s)] = Object.assign({}, PEOPLE[1]); }
      m++;
      startMatch();
      // the persona players are not CPU cars, but once out they aim the airstrike as one
      for (const c of cars) if (models[c.src]) { const ab = c; Object.defineProperty(ab, 'bot', { get() { return !ab.alive; }, set() {}, configurable: true }); }
      let k = 0, rt = 0, mr = 0, mt = 0;
      while (state !== 'matchover' && res.rounds < ROUNDS) {
        const was = state; step(k++); mt += STEP;
        if (state === 'race') rt += STEP;
        if (was === 'race' && state === 'roundover') { res.rounds++; mr++; res.roundLen += rt; rt = 0; }
        if (state === 'race' && rt > 150) { res.rounds++; mr++; rt = 0; for (const c of cars) c.alive = false; }
      }
      if (state === 'matchover') { res.matches++; res.matchRounds.push(mr); res.matchTime.push(+mt.toFixed(0)); }
      toLobby();
    }
    return res;
  }, [scen, ROUNDS, PEOPLE, SET]);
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
      (results[j.s] = results[j.s] || {})[j.t] = await job(browser, server.url + '/', j.t, j.s, 3000 + jobs.indexOf(j) * 17);
      process.stderr.write('.');
    }
  }));
  await browser.close(); server.stop();
  process.stderr.write('\n');
  const pct = (a, b) => b ? Math.round(100 * a / b) + '%' : '-';
  const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
  for (const s of SCEN) {
    console.log(`\n== ${s} ==`);
    console.log('track        rounds  outs  weapon  fell  river   off  avgRound  rounds/match  match');
    const all = { outs: [], rounds: 0, roundLen: 0, matchRounds: [], matchTime: [], used: {}, hits: {} };
    for (const t of TRACKS) {
      const r = results[s][t]; all.outs.push(...r.outs); all.rounds += r.rounds; all.roundLen += r.roundLen;
      all.matchRounds.push(...r.matchRounds); all.matchTime.push(...r.matchTime);
      for (const k in r.used) all.used[k] = (all.used[k] || 0) + r.used[k];
      for (const k in r.hits) all.hits[k] = (all.hits[k] || 0) + r.hits[k];
      line(t, r);
    }
    line('all', all);
    function line(t, r) {
      const n = r.outs.length, c = h => r.outs.filter(o => o.how === h).length;
      console.log(t.padEnd(12), String(r.rounds).padStart(6), String(n).padStart(5), pct(r.outs.filter(o => o.wpn).length, n).padStart(7),
        pct(c('fell'), n).padStart(5), pct(c('river'), n).padStart(6), pct(c('off'), n).padStart(5), (r.roundLen / r.rounds).toFixed(1).padStart(9) + 's',
        (r.matchRounds.length ? avg(r.matchRounds).toFixed(1) : '-').padStart(13), (r.matchTime.length ? (avg(r.matchTime) / 60).toFixed(1) + 'min' : '-').padStart(7));
    }
    const by = {}; for (const o of all.outs) by[o.wpn || 'driving'] = (by[o.wpn || 'driving'] || 0) + 1;
    console.log('weapon hits (not counting the Flash)', pct(all.outs.filter(o => o.wpn && o.wpn !== 'flash').length, all.outs.length));
    console.log('by cause', Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ' ' + pct(v, all.outs.length)).join(', '));
    const p = all.outs.filter(o => o.person);
    if (p.length) console.log('people', p.length, 'outs,', pct(p.filter(o => o.wpn).length, p.length), 'by a weapon');
    console.log('cars hit per round', Object.entries(all.hits).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ' ' + (v / all.rounds).toFixed(2)).join(', '));
    console.log('items used per round', Object.entries(all.used).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ' ' + (v / all.rounds).toFixed(2)).join(', '));
  }
  if (arg('json', '')) require('fs').writeFileSync(arg('json'), JSON.stringify(results));
})();
