// Car balance check: runs CPU-only races in headless Chromium and prints how each car does.
//   node tools/balance.js [--level hard|normal|easy] [--rounds 40] [--battles 12] [--tracks classic,ridge,...,random]
// Three numbers per car and track:
//   lap     solo lap time (practice, one CPU car alone, so no shoving), seconds
//   win     share of Classic rounds won with one car of each type on the grid (25% is even)
//   ko/out  Battle (lives): knock-offs scored and times knocked out or fallen, per match
// Needs Playwright (npm i --no-save playwright). Runs a few pages at once.
const path = require('path');
const { startServer, launch, openGame } = require('../test/browser');

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const LEVEL = arg('level', 'hard'), ROUNDS = +arg('rounds', 40), BATTLES = +arg('battles', 12), LAPS = +arg('laps', 3);
const TRACKS = arg('tracks', 'classic,ridge,corkscrew,pretzel,leap,switchback,pier,random').split(',');
const ONLY = arg('only', 'lap,win,battle').split(',');
const SPECS_OVERRIDE = arg('specs', ''); // JSON patch, e.g. '{"dart":{"mass":.7}}', applied before the run
const FEEL_OVERRIDE = arg('feel', '');

async function job(browser, url, track, kind, seed) {
  // Extras on: each car on its own row of the table (classic and practice otherwise put everyone in the same car)
  const store = { 'lr2-mode': kind === 'battle' ? 'battle' : kind === 'lap' ? 'practice' : 'race', 'lr2-track': track, 'lr2-cpu': LEVEL, 'lr2-extras': 'on' };
  const page = await openGame(browser, url, { store, seed });
  const out = await page.evaluate(([kind, ROUNDS, BATTLES, LAPS, so, fo]) => {
    if (so) { const p = JSON.parse(so); for (const S of SPECS) if (p[S.id]) Object.assign(S, p[S.id]); }
    if (fo) Object.assign(FEEL, JSON.parse(fo));
    const step = k => { update(STEP); if (k % 2) aimCamera(STEP * 2); };
    const ids = SPECS.map(S => S.id);
    const res = {};
    if (kind === 'lap') {
      for (let car = 0; car < SPECS.length; car++) {
        slots = [{ src: 'cpu0', car, mode: 'turn' }]; startMatch();
        let k = 0; while (state !== 'race') step(k++);
        const c = cars[0], times = []; let lapStart = null, lap = Math.floor(c.prog / N), drops = 0, t = 0;
        let falls = 0, was = false;
        while (times.length < LAPS && t < 400) {
          step(k++); t += STEP;
          if (c.crashed && !was) falls++; was = c.crashed;
          const l = Math.floor(c.prog / N);
          if (l > lap) { if (lapStart !== null) times.push(roundTime - lapStart); lapStart = roundTime; lap = l; }
        }
        res[ids[car]] = { laps: times, falls };
        toLobby();
      }
      return res;
    }
    for (const id of ids) res[id] = { wins: 0, rounds: 0, kos: 0, crashes: 0, mwins: 0, deaths: {} };
    const wrap = window.statsDeath; window.statsDeath = (c, kind) => { if (!c.crate && !c.dead && state === 'race') { const d = res[c.spec.id].deaths; d[kind] = (d[kind] || 0) + 1; } return wrap(c, kind); };
    // the four cars sit in a different order each match, so a seat never favours a car
    const order = m => { const a = [0, 1, 2, 3]; for (let r = 0; r < m % 4; r++) a.push(a.shift()); return a; };
    let draws = 0, timeouts = 0, totalT = 0;
    if (kind === 'win') {
      let rounds = 0, m = 0;
      while (rounds < ROUNDS) {
        slots = order(m++).map((car, k) => ({ src: 'cpu' + k, car, mode: 'turn' })); startMatch();
        let k = 0, rt = 0;
        while (state !== 'matchover' && rounds < ROUNDS) {
          const was = state; step(k++);
          if (state === 'race') rt += STEP;
          if (was === 'race' && state === 'roundover') { rounds++; totalT += rt; rt = 0; if (roundWinner) res[roundWinner.spec.id].wins++; else draws++; }
          if (state === 'race' && rt > 150) { timeouts++; rounds++; rt = 0; for (const c of cars) c.alive = false; } // nobody gets a point
        }
        toLobby();
      }
      for (const id of ids) res[id].rounds = ROUNDS;
      return { res, draws, timeouts, avgRound: totalT / ROUNDS };
    }
    // battle, lives: three crashes and you are out
    for (let m = 0; m < BATTLES; m++) {
      slots = order(m).map((car, k) => ({ src: 'cpu' + k, car, mode: 'turn' })); startMatch();
      let k = 0;
      while (state !== 'matchover' && roundTime < 240) step(k++);
      totalT += roundTime;
      if (state !== 'matchover') timeouts++;
      for (const c of cars) { const r = res[c.spec.id]; r.kos += c.kos; r.crashes += c.crashes; }
      if (roundWinner && state === 'matchover') res[roundWinner.spec.id].mwins++;
      toLobby();
    }
    return { res, timeouts, avgMatch: totalT / BATTLES };
  }, [kind, ROUNDS, BATTLES, LAPS, SPECS_OVERRIDE, FEEL_OVERRIDE]);
  if (page.errors.length) console.error(track, kind, page.errors.slice(0, 3));
  await page.close();
  return out;
}

(async () => {
  const server = await startServer(), browser = await launch();
  const jobs = [];
  for (const t of TRACKS) for (const kind of ONLY) jobs.push({ t, kind });
  const results = {};
  const PAR = +arg('par', 4);
  let next = 0;
  await Promise.all(Array.from({ length: PAR }, async () => {
    while (next < jobs.length) {
      const j = jobs[next++];
      const seed = 1000 + jobs.indexOf(j) * 7;
      (results[j.t] = results[j.t] || {})[j.kind] = await job(browser, server.url + '/', j.t, j.kind, seed);
      process.stderr.write('.');
    }
  }));
  await browser.close(); server.stop();
  process.stderr.write('\n');
  const ids = ['rally', 'dart', 'hauler', 'slider'];
  const pad = (s, n) => String(s).padStart(n);
  console.log(`level ${LEVEL}`);
  console.log('track       ' + ids.map(i => pad(i, 24)).join(''));
  const tot = {}; for (const id of ids) tot[id] = { lap: 0, ln: 0, falls: 0, wins: 0, rounds: 0, kos: 0, crashes: 0, mwins: 0 };
  for (const t of TRACKS) {
    const r = results[t];
    let line = pad(t, 11) + ' ';
    for (const id of ids) {
      const parts = [];
      if (r.lap) { const L = r.lap[id], avg = L.laps.length ? L.laps.reduce((a, b) => a + b, 0) / L.laps.length : NaN; parts.push(avg.toFixed(1) + 's' + (L.falls ? '/' + L.falls + 'f' : '')); if (L.laps.length) { tot[id].lap += avg; tot[id].ln++; } tot[id].falls += L.falls; }
      if (r.win) { const W = r.win.res[id]; parts.push(Math.round(100 * W.wins / W.rounds) + '%'); tot[id].wins += W.wins; tot[id].rounds += W.rounds; }
      if (r.battle) { const B = r.battle.res[id]; parts.push((B.kos / BATTLES).toFixed(1) + '/' + (B.crashes / BATTLES).toFixed(1)); tot[id].kos += B.kos; tot[id].crashes += B.crashes; tot[id].mwins += B.mwins; }
      line += pad(parts.join(' '), 24);
    }
    const extra = [];
    if (r.win) extra.push(`round ${r.win.avgRound.toFixed(0)}s${r.win.draws ? ' draws ' + r.win.draws : ''}${r.win.timeouts ? ' timeouts ' + r.win.timeouts : ''}`);
    if (r.battle) extra.push(`battle ${r.battle.avgMatch.toFixed(0)}s${r.battle.timeouts ? ' timeouts ' + r.battle.timeouts : ''}`);
    console.log(line + '   ' + extra.join(', '));
  }
  let line = pad('all', 11) + ' ';
  for (const id of ids) {
    const T = tot[id], parts = [];
    if (T.ln) parts.push((T.lap / T.ln).toFixed(1) + 's' + (T.falls ? '/' + T.falls + 'f' : ''));
    if (T.rounds) parts.push(Math.round(100 * T.wins / T.rounds) + '%');
    if (ONLY.includes('battle')) parts.push((T.kos / BATTLES / TRACKS.length).toFixed(2) + '/' + (T.crashes / BATTLES / TRACKS.length).toFixed(2) + ' w' + T.mwins);
    line += pad(parts.join(' '), 24);
  }
  console.log(line);
  if (arg('json', '')) require('fs').writeFileSync(arg('json'), JSON.stringify(results, null, 1));
})();
