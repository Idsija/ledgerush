// Browser checks: the page loads every way it is served, and the physics behaves.
// The game runs in headless Chromium with a seeded Math.random and the frame loop held, so checks step the
// simulation themselves and every run is the same. Top-level names in js/*.js (drive, track, PX, FEEL, ...)
// are page globals, so the checks call them directly.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { ROOT, playwright, startServer, launch, openGame } = require('./browser');
const { bundle } = require('../tools/bundle');
const { loadGame } = require('./load-node');

const skip = playwright ? false : 'Playwright is not installed (npm i --no-save playwright && npx playwright install chromium)';
let server, browser;

test.describe('browser', { skip }, () => {
  test.before(async () => { server = await startServer(); browser = await launch(); });
  test.after(async () => { if (browser) await browser.close(); if (server) server.stop(); });

  // ---------- loading ----------
  test('server.js serves the page, its stylesheet and scripts, and nothing else', async () => {
    const html = await (await fetch(server.url + '/')).text();
    const files = ['style.css', ...html.match(/js\/[a-z0-9-]+\.js/g)];
    assert.ok(files.length > 5);
    for (const f of files) {
      const r = await fetch(server.url + '/' + f);
      assert.equal(r.status, 200, f);
      assert.match(r.headers.get('content-type'), f.endsWith('.css') ? /text\/css/ : /javascript/);
    }
    for (const f of ['server.js', 'package.json', 'js/../server.js', 'js/core.js.bak', 'tools/bundle.js', '.git/config'])
      assert.equal((await fetch(server.url + '/' + f)).status, 404, f);
  });

  for (const [how, url] of [
    ['through server.js', () => server.url + '/'],
    ['as a local file (static hosting)', () => 'file://' + path.join(ROOT, 'index.html')],
  ]) {
    test(`the game starts ${how} without errors`, async () => {
      const page = await openGame(browser, url());
      const r = await page.evaluate(() => ({ state: __game.state, N: __game.N, slots: document.querySelectorAll('#slots .slot').length }));
      assert.deepEqual(page.errors, []);
      assert.equal(r.state, 'lobby');
      assert.ok(r.N > 100);
      assert.equal(r.slots, 4);
      await page.close();
    });
  }

  test('the single-file bundle plays exactly like the split files', async () => {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ledgerush-')), 'ledge-rush.html');
    fs.writeFileSync(file, bundle());
    assert.ok(!/<script src="js\//.test(fs.readFileSync(file, 'utf8')));
    const run = async url => {
      const page = await openGame(browser, url, { store: { 'lr2-mode': 'race', 'lr2-track': 'ridge' } });
      const out = await page.evaluate(() => {
        for (let k = 0; k < 4; k++) __game.join('cpu' + k);
        __game.startMatch(); __game.sim(10);
        return __game.cars.map(c => [c.x, c.z, c.y, c.prog].map(v => v.toFixed(4)).join(',')).join(';');
      });
      assert.deepEqual(page.errors, []);
      await page.close();
      return out;
    };
    assert.equal(await run('file://' + file), await run(server.url + '/'));
  });

  // ---------- physics ----------
  // opens the game on a track with the given cars (indexes into SPECS) seated as CPU drivers, in practice mode
  async function race(track, carIds, mode = 'practice', store = {}) {
    const page = await openGame(browser, server.url + '/', { store: { 'lr2-mode': mode, 'lr2-track': track, ...store } });
    await page.evaluate(ids => { slots = ids.map((car, k) => ({ src: 'cpu' + k, car, mode: 'turn' })); startMatch(); }, carIds);
    return page;
  }

  test('every car gets close to its top speed on the level, never past it, and brakes to a stop', async () => {
    const page = await race('classic', [0, 1, 2, 3]);
    const rows = await page.evaluate(() => {
      const hill = FEEL.hill; FEEL.hill = 0; // level road
      const out = cars.map(c => {
        place(c, 100, 0);
        let top = 0;
        for (let t = 0; t < 6; t += STEP) { drive(c, { thr: 1, steer: 0, hb: false }, STEP); top = Math.max(top, Math.hypot(c.vx, c.vz)); }
        let stop = 0;
        while (Math.hypot(c.vx, c.vz) > 1 && stop < 5) { drive(c, { thr: -1, steer: 0, hb: false }, STEP); stop += STEP; }
        return { id: c.spec.id, maxV: c.spec.maxV, top, stop };
      });
      FEEL.hill = hill;
      return out;
    });
    for (const r of rows) {
      assert.ok(r.top > r.maxV * .9, `${r.id} reaches ${r.top.toFixed(1)} of ${r.maxV}`);
      assert.ok(r.top <= r.maxV, `${r.id} stays under its top speed without a boost`);
      assert.ok(r.stop < 1.5, `${r.id} stops from top speed in ${r.stop.toFixed(2)} s`);
    }
    await page.close();
  });

  test('a car coasts faster downhill than uphill', async () => {
    const page = await race('classic', [0]);
    const [up, down] = await page.evaluate(() => {
      const coast = want => {
        let i = 0; while (i < N && !(want > 0 ? slopeAt(i) > .15 : slopeAt(i) < -.15)) i++;
        const c = cars[0]; place(c, i, 0); c.vx = TX[i] * 20; c.vz = TZ[i] * 20;
        for (let t = 0; t < .5; t += STEP) drive(c, { thr: 0, steer: 0, hb: false }, STEP);
        return Math.hypot(c.vx, c.vz);
      };
      return [coast(1), coast(-1)];
    });
    assert.ok(down > up + 1, `downhill ${down.toFixed(1)} vs uphill ${up.toFixed(1)}`);
    await page.close();
  });

  test('a head-on hit keeps total momentum, pushes the cars apart, and the heavier car is moved less', async () => {
    const page = await race('classic', [1, 2]); // Dart (light) and Hauler (heavy)
    const r = await page.evaluate(() => {
      const [a, b] = cars, i = 100;
      place(a, i, 0); place(b, i, 0);
      a.x = PX[i] - TX[i] * 1.5; a.z = PZ[i] - TZ[i] * 1.5; b.x = PX[i] + TX[i] * 1.5; b.z = PZ[i] + TZ[i] * 1.5;
      a.vx = TX[i] * 20; a.vz = TZ[i] * 20; b.vx = -TX[i] * 20; b.vz = -TZ[i] * 20;
      const p = () => [a.m * a.vx + b.m * b.vx, a.m * a.vz + b.m * b.vz], before = p();
      collide(a, b);
      return { before, after: p(), apart: (b.vx - a.vx) * TX[i] + (b.vz - a.vz) * TZ[i],
        dA: Math.hypot(a.vx - TX[i] * 20, a.vz - TZ[i] * 20), dB: Math.hypot(b.vx + TX[i] * 20, b.vz + TZ[i] * 20), ma: a.m, mb: b.m };
    });
    assert.ok(Math.abs(r.before[0] - r.after[0]) < 1e-6 && Math.abs(r.before[1] - r.after[1]) < 1e-6, 'momentum is kept');
    assert.ok(r.apart > 0, 'the cars move apart after the hit');
    assert.ok(r.ma < r.mb && r.dA > r.dB, 'the light car takes the bigger change in speed');
    await page.close();
  });

  test('a rail keeps a car on the road', async () => {
    const page = await race('classic', [0]);
    const r = await page.evaluate(() => {
      let k = 0; while (k < N && !(RAIL[k] && !BRIDGE[k] && RAIL[(k + 8) % N] && RAIL[(k + N - 8) % N])) k++;
      const c = cars[0]; place(c, k, .8); c.vx = NX[k] * 25; c.vz = NZ[k] * 25;
      let fell = false, out = 0;
      for (let t = 0; t < 1; t += STEP) {
        track(c, STEP); if (c.falling) fell = true;
        out = Math.max(out, Math.abs((c.x - PX[c.idx]) * NX[c.idx] + (c.z - PZ[c.idx]) * NZ[c.idx]) - HW[c.idx]);
      }
      return { k, fell, out };
    });
    assert.ok(r.k < 2000, 'found a railed stretch');
    assert.equal(r.fell, false);
    assert.ok(r.out <= 0, 'the car never got past the edge');
    await page.close();
  });

  test('a car that drives off an open edge falls and crashes on the ground below', async () => {
    const page = await race('classic', [0]);
    const r = await page.evaluate(() => {
      const open = k => { for (let d = -12; d <= 12; d++) { const j = (k + d + N) % N; if (RAIL[j] || CROSS[j] || BRIDGE[j]) return false; }
        for (const o of [2, 6, 12]) if (deckAt(PX[k] + NX[k] * (HW[k] + o), PZ[k] + NZ[k] * (HW[k] + o), -1e9, 1e9) >= 0) return false;
        return true; };
      let k = 0; while (k < N && !open(k)) k += 3;
      const c = cars[0]; place(c, k, .8); c.vx = NX[k] * 15; c.vz = NZ[k] * 15;
      let fellAt = -1, t = 0;
      for (; t < 5 && !c.crashed; t += STEP) { track(c, STEP); if (c.falling && fellAt < 0) fellAt = t; }
      return { k, fellAt, t, crashed: c.crashed, y: c.y, ground: groundAt(c.x, c.z).y };
    });
    assert.ok(r.fellAt >= 0 && r.fellAt < .5, `falls off within half a second (${r.fellAt})`);
    assert.equal(r.crashed, true);
    assert.ok(Math.abs(r.y - r.ground) < 1e-6, 'the wreck lies on the ground');
    await page.close();
  });

  for (const trackName of ['classic', 'ridge', 'corkscrew', 'pretzel']) {
    test(`on ${trackName}, a car on a bridge stays on it and a car on the road below stays below`, async () => {
      const page = await race(trackName, [0]);
      const rows = await page.evaluate(() => {
        const c = cars[0];
        const ride = k => {
          place(c, (k - 20 + N) % N, 0); let fell = false, y = null;
          for (let t = 0; t < 2.4; t += STEP) {
            c.vx = TX[c.idx] * 20; c.vz = TZ[c.idx] * 20; track(c, STEP);
            if (c.falling) fell = true;
            if (circDist(N, c.idx, k) < 3) y = c.y;
          }
          return { fell, y, road: PY[k] };
        };
        return CROSSINGS.filter(q => q.bridge).map(cx => ({ up: ride(cx.ci), down: ride(cx.cj) }));
      });
      assert.ok(rows.length >= 1, 'the track has a bridge');
      for (const r of rows) {
        for (const arm of [r.up, r.down]) {
          assert.equal(arm.fell, false);
          assert.ok(arm.y !== null && Math.abs(arm.y - arm.road) < .5, `rides at ${arm.y} on a road at ${arm.road}`);
        }
        assert.ok(r.up.y - r.down.y > 7, 'the two arms pass at different heights');
      }
      await page.close();
    });
  }

  for (const trackName of ['ridge', 'switchback']) {
    test(`on ${trackName}, dropping off the open edge lands on the road below as a short cut`, async () => {
      const page = await race(trackName, [0]);
      const r = await page.evaluate(() => {
        // of the drops off an open edge that are a short cut, the one where the lower road is closest beside
        let best = null;
        for (const [u, l] of analyzeLoop(curTrack).ledges) {
          const s = ((l - u) % N + N) % N / N, d = Math.hypot(PX[l] - PX[u], PZ[l] - PZ[u]);
          if (!RAIL[u] && s < SKIP && (!best || d < best.d)) best = { u, l, d };
        }
        const { u, l } = best, c = cars[0];
        place(c, u, 0); c.lapOk = true;
        const prog0 = c.prog, dx = PX[l] - PX[u], dz = PZ[l] - PZ[u], d = Math.hypot(dx, dz);
        c.vx = dx / d * 12; c.vz = dz / d * 12;
        for (let t = 0; t < 4 && !(c.drops > 0) && !c.crashed; t += STEP) track(c, STEP);
        return { drops: c.drops | 0, crashed: c.crashed, falling: c.falling, y: c.y, road: PY[c.idx], upper: PY[u], gain: (c.prog - prog0) / N, lapOk: c.lapOk };
      });
      assert.equal(r.crashed, false);
      assert.equal(r.falling, false);
      assert.equal(r.drops, 1, 'it landed once');
      assert.ok(Math.abs(r.y - r.road) < .5 && r.upper - r.y > 4, 'it is down on the lower road');
      assert.ok(r.gain > .05 && r.gain < .35, `it skipped ahead ${r.gain.toFixed(2)} of a lap`);
      assert.equal(r.lapOk, true, 'a short cut keeps the lap good for records');
      await page.close();
    });
  }

  test('on leap, the hump taken flat out clears the canyon and a slow car falls in', async () => {
    const page = await race('leap', [0]);
    const r = await page.evaluate(() => {
      const crest = curTrack.cp.findIndex(p => p[5] > 0); // the control point with the hump
      let hump = 0, best = -1e9; // the sample at the top of the hump crest
      for (let i = 0; i < N; i++) { const v = PY[i] - (PY[(i + 20) % N] + PY[(i - 20 + N) % N]) / 2; if (v > best) { best = v; hump = i; } }
      const jump = v => {
        const c = cars[0]; place(c, hump - 30, 0); c.drops = 0; c.crashed = false; c.falling = false; c.lapOk = true;
        const prog0 = c.prog;
        for (let t = 0; t < 4 && !c.crashed && !(c.drops > 0); t += STEP) {
          if (c.idx < hump && c.y <= c.gy + .02) { c.vx = TX[c.idx] * v; c.vz = TZ[c.idx] * v; } // held on the road up to the crest
          track(c, STEP);
        }
        const out = { crashed: c.crashed, drops: c.drops | 0, gain: (c.prog - prog0) / N, lapOk: c.lapOk, y: c.y, road: PY[c.idx] };
        // it comes down across the low road; with the wheel let go it must slide to a stop on it, not off it
        for (let t = 0; t < 2.5 && out.drops && !c.falling; t += STEP) { drive(c, { thr: 0, steer: 0, hb: false }, STEP); track(c, STEP); }
        out.stays = !c.falling;
        return out;
      };
      return { crest, top: jump(SPECS[0].maxV), slow: jump(30) };
    });
    assert.ok(r.crest > 0, 'the track has a hump');
    assert.equal(r.top.crashed, false, 'at top speed the car makes it across');
    assert.equal(r.top.drops, 1);
    assert.ok(Math.abs(r.top.y - r.top.road) < .5, 'and lands on the low road');
    assert.equal(r.top.stays, true, 'and stays on it after landing');
    assert.ok(r.top.gain > .1 && r.top.gain < .35, `skipping ${r.top.gain.toFixed(2)} of a lap`);
    assert.equal(r.top.lapOk, true, 'a short cut keeps the lap good for records');
    assert.equal(r.slow.crashed, true, 'at 30 the car drops into the canyon');
    await page.close();
  });

  test('the lobby Track button steps through every hand-made track, then Random', async () => {
    const page = await openGame(browser, server.url + '/', { store: { 'lr2-track': 'classic' } });
    const names = await page.evaluate(() => {
      const out = [];
      for (let k = 0; k < 7; k++) { out.push(document.querySelector('#tmode span').textContent.replace(/ #\d+$/, '')); document.getElementById('tmode').click(); }
      return out;
    });
    assert.deepEqual(names, ['Classic', 'Ridge', 'Corkscrew', 'Pretzel', 'Leap', 'Switchback', 'Random']);
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  // ---------- themes ----------
  test('the lobby Theme button cycles day, night and winter, and the choice is remembered', async () => {
    let page = await openGame(browser, server.url + '/', { store: { 'lr2-theme': 'day' } });
    const names = await page.evaluate(() => {
      const out = [];
      for (let k = 0; k < 4; k++) { out.push(document.querySelector('#theme span').textContent + ':' + __game.theme); document.getElementById('theme').click(); }
      return out;
    });
    assert.deepEqual(names, ['Day:day', 'Night:night', 'Winter:winter', 'Day:day']);
    assert.equal(await page.evaluate(() => localStorage.getItem('lr2-theme')), '"night"'); // four clicks: back round to night
    assert.deepEqual(page.errors, []);
    await page.close();
    page = await openGame(browser, server.url + '/', { store: { 'lr2-theme': 'night' } });
    assert.equal(await page.evaluate(() => __game.theme + ':' + document.querySelector('#theme span').textContent), 'night:Night');
    await page.close();
  });

  for (const theme of ['night', 'winter']) {
    test(`a ${theme} match draws in classic and in four-way split-screen battle, with handling unchanged`, async () => {
      const run = async (th, mode, srcs) => {
        const page = await openGame(browser, server.url + '/', { store: { 'lr2-mode': mode, 'lr2-track': 'ridge', 'lr2-theme': th } });
        const out = await page.evaluate(srcs => {
          // three.js spends Math.random on ids for every new object, and each theme builds different ones, so seed afresh here
          let a = 99; Math.random = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
          slots = srcs.map((src, k) => ({ src, car: k, mode: 'turn' })); startMatch(); __game.sim(6);
          for (let k = 0; k < 10; k++) sync(1 / 60);
          const lit = cars.filter(c => c.mesh.night && c.mesh.night.beam.visible).length;
          return { views: views.length, lit, pos: cars.map(c => [c.x, c.z].map(v => v.toFixed(4)).join(',')).join(';') };
        }, srcs);
        assert.deepEqual(page.errors, []);
        await page.close();
        return out;
      };
      const cpus = ['cpu0', 'cpu1', 'cpu2', 'cpu3'];
      const a = await run(theme, 'race', cpus), b = await run('day', 'race', cpus);
      assert.equal(a.pos, b.pos, 'the theme must not change how cars drive');
      if (theme === 'night') assert.ok(a.lit >= 3, 'headlights on at night'); else assert.equal(a.lit, 0);
      const c = await run(theme, 'battle', ['kb0', 'kb1', 'gp0', 'gp1']);
      assert.equal(c.views, 4);
    });
  }

  test('a network guest takes the host\'s theme without saving it as its own', async () => {
    const page = await openGame(browser, server.url + '/', { store: { 'lr2-theme': 'day' } });
    const r = await page.evaluate(() => {
      setTheme('winter'); const sent = netLobbyMsg({ no: 1 }).th; setTheme('day');
      const host = { id: 'h' }; net.role = 'guest'; net.host = host;
      netMsg(host, { t: 'lobby', v: NETV, you: 1, gm: 'race', bw: 'lives', tm: 'classic', seed: 0, th: 'night', open: true, slots: [] });
      return { sent, now: __game.theme, saved: localStorage.getItem('lr2-theme') };
    });
    assert.deepEqual(r, { sent: 'winter', now: 'night', saved: '"day"' });
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  test('each hand-made track keeps its own record book', async () => {
    const page = await race('pretzel', [0]);
    const r = await page.evaluate(() => {
      SD.books = {};
      record(cars[0], 'fastLap', 41000); record(cars[0], 'topSpeed', 400);
      $('sdlg').hidden = false; recTab = 'rec'; recBook = 'pretzel'; renderRecs();
      const tabs = [...document.querySelectorAll('#rbooks button')].map(b => b.textContent);
      const note = document.querySelector('#rbody .note').textContent;
      return { books: Object.keys(SD.books).sort(), lap: SD.books.pretzel && SD.books.pretzel.fastLap && SD.books.pretzel.fastLap.v, tabs, note };
    });
    assert.deepEqual(r.books, ['all', 'pretzel'], 'the lap and top speed went to the Pretzel book, top speed also to All');
    assert.equal(r.lap, 41000);
    for (const t of ['Classic track', 'Ridge track', 'Corkscrew track', 'Pretzel track', 'Leap track', 'Switchback track', 'Random tracks', 'All tracks'])
      assert.ok(r.tabs.includes(t), `the records screen has a ${t} tab`);
    assert.match(r.note, /Pretzel track/);
    await page.close();
  });

  test('a drop that skips more than SKIP of a lap counts as a lap behind', async () => {
    const page = await race('classic', [0]);
    const r = await page.evaluate(() => {
      const b = { idx: 10, rel: 10, lap: 0, prog: 10 };
      trackProg(b, 10 + Math.floor(N * .2), true); const short = { lap: b.lap, lapOk: b.lapOk };
      const c = { idx: 10, rel: 10, lap: 0, prog: 10 };
      trackProg(c, 10 + Math.floor(N * .5), true);
      return { short, long: { lap: c.lap, lapOk: c.lapOk, prog: c.prog }, N };
    });
    assert.deepEqual(r.short, { lap: 0, lapOk: undefined }, 'a short cut counts');
    assert.equal(r.long.lap, -1);
    assert.equal(r.long.lapOk, false, 'and that lap sets no record');
    assert.ok(r.long.prog < 10, 'progress went back');
    await page.close();
  });

  // ---------- whole races ----------
  // CPU drivers work from the track data alone, so they must get round every hand-made track and random ones
  // at racing speed. Four cars, one of each type, at the default (normal) level, power-ups and all.
  const RANDOM_SEEDS = [3, 77, 1234, 31337, 99999], HANDMADE = Object.keys(loadGame()('TRACKS'));
  for (const track of [...HANDMADE, ...RANDOM_SEEDS]) {
    test(`four CPU cars each lap ${typeof track === 'string' ? 'the hand-made track ' + track : 'random track ' + track} twice in practice, at racing pace`, async () => {
      const page = await race('classic', [0, 1, 2, 3]);
      const rows = await page.evaluate(seed => {
        const out = [];
        for (const name of [typeof seed === 'string' ? seed : 'random']) {
          setTrack(typeof seed === 'string' ? sampleLoop(TRACKS[name]) : randomTrack(seed));
          slots = [0, 1, 2, 3].map(car => ({ src: 'cpu' + car, car, mode: 'turn' })); startMatch(); __game.sim(3);
          const lapAt = cars.map(() => [0, null, null]); // when each car first reached one and two laps
          for (let t = 0; t < 80 && cars.some(c => c.prog < 2 * N); t += .25) {
            __game.sim(.25);
            cars.forEach((c, k) => { for (const l of [1, 2]) if (lapAt[k][l] === null && c.prog >= l * N) lapAt[k][l] = t + .25; });
          }
          const nums = cars.flatMap(c => [c.x, c.z, c.y, c.vx, c.vz, c.prog]);
          out.push({ name: typeof seed === 'string' ? name : 'random ' + seed, len: N * SPACING, laps: cars.map(c => c.prog / N), lapAt, finite: nums.every(Number.isFinite) });
        }
        return out;
      }, track);
      assert.deepEqual(page.errors, []);
      for (const r of rows) {
        assert.equal(r.finite, true, r.name);
        for (const l of r.laps) assert.ok(l >= 2, `${r.name}: every car does two laps in 80 s (${r.laps.map(v => v.toFixed(2)).join(', ')})`);
        // a lap of the second lap's length at an average under 22 units/s would be the old crawl through the bends
        const second = r.lapAt.map(t => t[2] - t[1]);
        const best = Math.min(...second);
        assert.ok(best < r.len / 26, `${r.name}: best lap ${best.toFixed(1)} s on a ${r.len.toFixed(0)} long track is racing pace`);
      }
      await page.close();
    });
  }

  test('harder CPU drivers are faster, and on ridge a hard one takes the drop on purpose', async () => {
    const time = async (level, track) => {
      const page = await race(track, [0], 'practice', { 'lr2-cpu': level });
      const r = await page.evaluate(() => {
        __game.sim(3); let t = 0; const start = Math.floor(cars[0].prog / N); let at = [];
        for (; t < 120 && at.length < 4; t += .25) { __game.sim(.25); if (Math.floor(cars[0].prog / N) - start > at.length) at.push(t); }
        return { laps: at.slice(1).map((v, k) => v - at[k]), drops: cars[0].drops | 0, level: cpuLevel };
      });
      assert.deepEqual(page.errors, []);
      assert.equal(r.level, level);
      await page.close();
      return r;
    };
    const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
    const easy = await time('easy', 'classic'), hard = await time('hard', 'classic');
    assert.equal(easy.laps.length, 3); assert.equal(hard.laps.length, 3);
    assert.ok(avg(easy.laps) > avg(hard.laps) * 1.12, `easy ${avg(easy.laps).toFixed(1)} s a lap, hard ${avg(hard.laps).toFixed(1)} s`);
    const ridge = await time('hard', 'ridge');
    assert.ok(ridge.drops >= 1, 'it dropped off the ridge onto the road below at least once in three laps');
    const switchback = await time('hard', 'switchback');
    assert.ok(switchback.drops >= 1, 'on switchback it dropped onto the terrace below a hairpin at least once in three laps');
  });

  test('the CPU plan finds the shortcuts in the track data: the ridge drop, the switchback terraces and the leap jump', async () => {
    const plan = async track => {
      const page = await openGame(browser, server.url + '/', { store: { 'lr2-track': track } });
      const r = await page.evaluate(() => { const P = planNow(); return { cuts: P.cuts.map(c => ({ flip: c.flip, gain: c.gain })), leaps: P.leaps.length, N }; });
      assert.deepEqual(page.errors, []);
      await page.close();
      return r;
    };
    const ridge = await plan('ridge'), switchback = await plan('switchback'), leap = await plan('leap'), classic = await plan('classic');
    assert.equal(ridge.cuts.filter(c => !c.flip).length, 1, 'ridge: one drop that runs the same way');
    assert.equal(switchback.cuts.filter(c => c.flip).length, 2, 'switchback: a terrace below each of its two hairpins');
    assert.equal(leap.leaps, 1, 'leap: one jump across the canyon');
    assert.deepEqual([classic.cuts.length, classic.leaps], [0, 0], 'classic has no shortcut');
    for (const t of [ridge, switchback]) for (const c of t.cuts) assert.ok(c.gain < t.N * .35, 'a shortcut never skips enough to cost a lap');
  });

  test('the lobby has a CPU level button that cycles easy, normal and hard and is remembered', async () => {
    const page = await openGame(browser, server.url + '/');
    const r = await page.evaluate(() => {
      const b = document.getElementById('cpulvl'), seen = [b.textContent];
      for (let k = 0; k < 3; k++) { b.click(); seen.push(b.textContent); }
      document.getElementById('cpulvl').click();
      return { seen, saved: JSON.parse(localStorage.getItem('lr2-cpu')) };
    });
    assert.deepEqual(r.seen, ['CPUnormal', 'CPUhard', 'CPUeasy', 'CPUnormal']);
    assert.equal(r.saved, 'hard');
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  for (const mode of ['race', 'battle']) {
    test(`a ${mode === 'race' ? 'classic' : 'two-minute battle'} match with four CPU cars runs to its end`, async () => {
      const page = await race('classic', [0, 1, 2, 3], mode, { 'lr2-battle': 120 });
      const r = await page.evaluate(() => {
        let t = 0; while (t < 900 && __game.state !== 'matchover') { __game.sim(5); t += 5; }
        return { state: __game.state, t, finite: cars.every(c => [c.x, c.z, c.y].every(Number.isFinite)) };
      });
      assert.deepEqual(page.errors, []);
      assert.equal(r.finite, true);
      assert.equal(r.state, 'matchover', `ended after ${r.t} s`);
      await page.close();
    });
  }
  test('in battle, CPU cars hunt each other down instead of spreading out round the track', async () => {
    const page = await race('classic', [0, 1, 2, 3], 'battle', { 'lr2-battle': 120 });
    const r = await page.evaluate(() => {
      __game.sim(4); let near = 0, n = 0;
      for (let t = 0; t < 60; t += .5) { __game.sim(.5); n++;
        // how often each car has a rival within two car lengths of road
        for (const c of cars) if (cars.some(o => o !== c && o.alive && Math.hypot(o.x - c.x, o.z - c.z) < 12)) near++; }
      return { near: near / n / cars.length, kos: cars.reduce((s, c) => s + c.kos, 0) };
    });
    assert.deepEqual(page.errors, []);
    assert.ok(r.near > .5, `cars spend ${Math.round(r.near * 100)}% of the time near a rival`);
    assert.ok(r.kos >= 3, `${r.kos} knock-offs in a minute`);
    await page.close();
  });
  // ---------- sound ----------
  test('sound starts after a key press, plays the race through, and stays quiet until then', async () => {
    const page = await race('classic', [0, 1, 2, 3], 'race');
    const before = await page.evaluate(() => { __game.sim(1); __audio.tick(1 / 60); return { ctx: !!__audio.ctx, counts: { ...__audio.counts } }; });
    assert.equal(before.ctx, false, 'no AudioContext before a user gesture');
    await page.keyboard.press('Shift');
    const r = await page.evaluate(() => {
      let t = 0; while (t < 900 && __game.state !== 'matchover') { __game.sim(1 / 30); __audio.tick(1 / 30); t += 1 / 30; }
      __audio.tick(1 / 30);
      return { state: __game.state, ctx: __audio.ctx.state, voices: __audio.voices, counts: __audio.counts };
    });
    assert.deepEqual(page.errors, []);
    assert.equal(r.state, 'matchover');
    assert.equal(r.ctx, 'running');
    assert.equal(r.voices, 4, 'one engine voice per car');
    const c = r.counts, uses = Object.keys(c).filter(k => k.startsWith('use:'));
    assert.ok(c.count >= 4, 'countdown beeps and GO');
    assert.ok((c.win || 0) + (c.nobody || 0) >= 5, 'a sting for every round');
    assert.equal(c.match, 1, 'one fanfare for the match');
    for (const k of ['pickup', 'hit', 'boost', 'out']) assert.ok(c[k] > 0, `${k} played (${JSON.stringify(c)})`);
    assert.ok(uses.length >= 3, 'item sounds: ' + uses.join(', '));
    await page.close();
  });

  test('the sound button cycles on, no music, off, and is remembered', async () => {
    const page = await openGame(browser, server.url + '/');
    const label = () => page.textContent('#snd');
    assert.equal(await label(), 'Sound: on');
    await page.click('#snd'); assert.equal(await label(), 'Sound: no music');
    await page.click('#snd'); assert.equal(await label(), 'Sound: off');
    await page.reload(); await page.waitForFunction(() => window.__audio);
    assert.equal(await label(), 'Sound: off');
    assert.equal(await page.evaluate(() => __audio.mode), 'off');
    await page.close();
  });

  test('in split-screen battle each player hears their own car from their side of the screen', async () => {
    const page = await race('classic', [0, 1], 'battle');
    const r = await page.evaluate(() => {
      slots = [{ src: 'kb0', car: 0, mode: 'turn' }, { src: 'kb1', car: 1, mode: 'turn' }]; startMatch(); __game.sim(4);
      const [a, b] = cars; place(b, a.idx + Math.round(N / 2), 0, 0); __game.sim(1);
      return { views: views.length, a: __audio.hear(a.x, a.z), b: __audio.hear(b.x, b.z) };
    });
    assert.equal(r.views, 2);
    assert.ok(r.a.p < 0 && r.b.p > 0, JSON.stringify(r));
    assert.ok(r.a.g > .8 && r.b.g > .8);
    await page.close();
  });
  // ---------- visual polish ----------
  test('a car under a bridge deck shows through it as a silhouette in its colour, and only where it is hidden', async () => {
    const page = await race('classic', [0, 1], 'race');
    const r = await page.evaluate(() => {
      __game.sim(3.5);
      const cx = CROSSINGS.find(c => c.bridge), low = BRIDGE[cx.ci] ? cx.cj : cx.ci, [a, b] = cars;
      place(a, low, 0); place(b, low - 60, 0); leader = a; camT.set(a.x, a.gy, a.z); camD = 50;
      look = 'clean'; resize(); update(STEP); sync(1 / 60);
      const sil = a.mesh.sil.length, on = a.mesh.silOn, gl = renderer.getContext(), px = new Uint8Array(4);
      const pixel = show => { a.mesh.sil.forEach(g => g.visible = show); renderer.render(scene, camera);
        const v = new THREE.Vector3(a.x, a.y + .8, a.z).project(camera);
        gl.readPixels(Math.round((v.x * .5 + .5) * gl.drawingBufferWidth), Math.round((v.y * .5 + .5) * gl.drawingBufferHeight), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        return [...px] };
      return { sil, on, under: pixel(true), hidden: pixel(false), deck: deckAt(a.x, a.z, a.gy + 2, a.gy + 60) >= 0 };
    });
    assert.ok(r.sil > 10 && r.on, 'every part of a racing car has a silhouette, switched on');
    assert.ok(r.deck, 'the car is under the bridge');
    assert.ok(r.under[0] > r.hidden[0] + 40, 'under the deck the car shows up red: ' + JSON.stringify(r));
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  test('a car in the open looks the same with its silhouette on', async () => {
    const page = await race('classic', [0, 1], 'race', { 'lr2-look': 'clean' });
    const r = await page.evaluate(() => {
      __game.sim(3.5); const a = cars[0]; place(a, 200, 0); leader = a; camT.set(a.x, a.gy, a.z); camD = 50; update(STEP); sync(1 / 60);
      for (const c of cars) if (c !== a) c.mesh.root.visible = false;
      look = 'clean'; resize(); const gl = renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
      const shot = on => { a.mesh.sil.forEach(g => g.visible = on); renderer.setRenderTarget(null); renderer.render(scene, camera);
        const px = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); return px };
      const x = shot(true), y = shot(false); let diff = 0; for (let k = 0; k < x.length; k += 4) if (Math.abs(x[k] - y[k]) > 8) diff++;
      return diff;
    });
    assert.ok(r < 30, 'the stencil keeps the silhouette off the visible car: ' + r + ' pixels changed');
    await page.close();
  });

  test('the round-winning slow motion slows the frames, not the clock: game time, laps and records stay true', async () => {
    const page = await race('classic', [0, 1], 'race');
    const r = await page.evaluate(() => {
      __game.sim(4);
      const [a, b] = cars; b.offT = 99; update(STEP); // b is out: a wins the round
      const st = state, slow = timeScale();
      const t0 = roundTime; __game.sim(.5); const simmed = roundTime - t0; // fixed steps still count in full
      const t1 = roundTime; let now = performance.now(); frame(now); for (let k = 0; k < 30; k++) frame(now += 1000 / 60);
      return { st, slow, simmed, framed: roundTime - t1, after: timeScale() };
    });
    assert.equal(r.st, 'roundover');
    assert.ok(r.slow < .5, 'slow motion starts');
    assert.ok(Math.abs(r.simmed - .5) < 1e-6, 'game time is counted in whole steps');
    assert.ok(r.framed < .3, 'half a second of frames moves the game on far less: ' + r.framed);
    await page.close();
  });

  test('the countdown numbers bounce in, each in its own colour', async () => {
    const page = await race('classic', [0, 1], 'race');
    const r = await page.evaluate(() => { update(STEP); const b = $('big'); return [b.textContent, b.dataset.n, b.className, getComputedStyle(b).animationName] });
    assert.deepEqual(r, ['3', '3', 'bump', 'bump']);
    await page.close();
  });
  // ---------- touch ----------
  test('a touch seat joins with point-the-way steering, and the stick and buttons drive it', async () => {
    const page = await openGame(browser, server.url + '/', { store: { 'lr2-mode': 'practice' } });
    const r = await page.evaluate(() => {
      touchMode(true); renderSlots();
      const tap = document.querySelector('#slots button.tjoin'); tap.click();
      startMatch(); const c = cars.find(c => c.src === 'tc0'), out = { mode: c.mode, ctl: ctl(c), drive: false };
      document.body.classList.add('playing');
      c.h = 0; TOUCH.x = 0; TOUCH.y = 1; out.ahead = readInput(c); // screen down is +z, the way the car faces
      TOUCH.x = 0; TOUCH.y = 0; out.idle = readInput(c);
      TOUCH.btn.drift.add(1); TOUCH.btn.item.add(2); out.btns = readInput(c); touchRelease(); out.released = readInput(c);
      c.mode = 'turn'; TOUCH.x = 1; TOUCH.btn.gas.add(3); out.classic = readInput(c); touchRelease();
      return out;
    });
    assert.equal(r.mode, 'point'); assert.equal(r.ctl, 'Touch');
    assert.ok(r.ahead.thr > .9 && Math.abs(r.ahead.steer) < .01, JSON.stringify(r.ahead));
    assert.equal(r.idle.thr, 0);
    assert.ok(r.btns.hb && r.btns.item); assert.ok(!r.released.hb && !r.released.item);
    assert.equal(r.classic.thr, 1); assert.equal(r.classic.steer, 1);
    assert.deepEqual(page.errors, []);
    await page.close();
  });
});
