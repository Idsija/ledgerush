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
      const r = await page.evaluate(() => ({ state: __game.state, N: __game.N, slots: document.querySelectorAll('#slots .slot').length, theme: __game.theme }));
      assert.deepEqual(page.errors, []);
      assert.equal(r.state, 'lobby');
      assert.equal(r.theme, 'day', 'a first visit is the valley by day');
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

  test('a car has weight: it takes over two seconds to get up to speed, a bump shoves it a little, and a blast in a race throws it half as far as one in a battle, with no push toward a drop', async () => {
    const page = await race('classic', [0, 1], 'race');
    const r = await page.evaluate(() => {
      while (state !== 'race') update(STEP);
      const [c, o] = cars, pick = () => { for (let k = 60; k < N; k++) { let ok = true; for (let d = -4; d <= 40 && ok; d++) { const j = (k + d) % N; ok = Math.abs(slopeAt(j)) < .05 && !CROSS[j] && !BRIDGE[j]; } if (ok) return k; } return -1; }, i = pick();
      o.alive = false; place(o, i + 300, 0);
      // from a standstill, flat out on the level
      place(c, i, 0); c.vx = c.vz = 0; let t = 0, t50 = 0, t90 = 0; const top = c.spec.maxV;
      while (t < 6 && !t90) { drive(c, { thr: 1, steer: 0, hb: false, item: false }, STEP); c.x += c.vx * STEP; c.z += c.vz * STEP; t += STEP; const v = Math.hypot(c.vx, c.vz); if (!t50 && v >= .5 * top) t50 = t; if (v >= .9 * top) t90 = t; }
      // a blast a third of a metre beside a parked car, twenty times: how fast it leaves, in a race and in a battle
      const thrown = () => { let s = 0; for (let k = 0; k < 20; k++) { place(c, i, 0); c.vx = c.vz = 0; c.vy = 0; blast(c.x + NX[i] * .3, c.gy, c.z + NZ[i] * .3, 10, 1, null, 'missile'); s += Math.hypot(c.vx, c.vz) / 20; c.knockT = 0; c.w = 0; } return s; };
      const out = { i, t50, t90, top, kick: FEEL.bumpKick, race: thrown(), racePush: WPN.edge.push, raceUp: WPN.up * WPN.pow };
      battle = true; out.battle = thrown(); out.battlePush = WPN.edge.push; out.battleUp = WPN.up * WPN.pow; battle = false;
      return out;
    });
    assert.deepEqual(page.errors, []);
    assert.ok(r.t50 > .5 && r.t50 < 1 && r.t90 > 2 && r.t90 < 2.8, `half its top speed after ${r.t50.toFixed(2)} s, nine tenths after ${r.t90.toFixed(2)} s`);
    assert.ok(r.kick / r.top > .04 && r.kick / r.top < .08, `a bump shoves a car apart at ${(r.kick / r.top * 100).toFixed(0)}% of top speed`);
    assert.ok(r.race / r.top > .25 && r.race / r.top < .4, `in a race a blast dead on throws a car sideways at ${(r.race / r.top * 100).toFixed(0)}% of top speed`);
    assert.ok(Math.abs(r.battle / r.race - 2) < .25, `in a battle twice as hard (${r.battle.toFixed(1)} against ${r.race.toFixed(1)} m/s)`);
    assert.deepEqual([r.racePush, r.battlePush > 0], [0, true], 'only a battle adds a push toward a drop');
    assert.ok(Math.abs(r.raceUp / r.battleUp - 1) < 1e-9, 'and a blast lifts a car as high in both');
    await page.close();
  });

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

  test('surfaces: wet is slower and slicker than dry; snow and ice keep the speed but slide, ice as in the Mashed games; Frost Pier is ice', async () => {
    const page = await race('classic', [0]);
    const r = await page.evaluate(() => {
      const hill = FEEL.hill; FEEL.hill = 0; const c = cars[0], first = surfId, out = {};
      const run = (bot, id) => {
        setSurface(id); place(c, 100, 0); c.bot = bot;
        let top = 0, t60 = 0;
        for (let t = 0; t < 9; t += STEP) { drive(c, { thr: 1, steer: 0, hb: false }, STEP); top = Math.max(top, Math.hypot(c.vx, c.vz)); if (!t60 && top > c.spec.maxV * .6) t60 = t; }
        let stop = 0; while (Math.hypot(c.vx, c.vz) > 1 && stop < 9) { drive(c, { thr: -1, steer: 0, hb: false }, STEP); stop += STEP; }
        // shoved sideways at 9 a second while rolling along: how far it slides before the tyres bite
        place(c, 100, 0); const h = c.h, x0 = c.x, z0 = c.z; c.vx = Math.sin(h) * 20 - Math.cos(h) * 9; c.vz = Math.cos(h) * 20 + Math.sin(h) * 9;
        for (let t = 0; t < 2; t += STEP) { drive(c, { thr: 0, steer: 0, hb: false }, STEP); c.x += c.vx * STEP; c.z += c.vz * STEP; }
        const slide = Math.abs(-(c.x - x0) * Math.cos(h) + (c.z - z0) * Math.sin(h));
        // rolling at 30 off the gas for 2 s
        place(c, 100, 0); c.vx = Math.sin(h) * 30; c.vz = Math.cos(h) * 30;
        for (let t = 0; t < 2; t += STEP) drive(c, { thr: 0, steer: 0, hb: false }, STEP);
        const coast = Math.hypot(c.vx, c.vz);
        // on the gas for 0.3 s at 20, sliding at 30 degrees and going straight: the speed gained along the nose
        const gain = ang => { place(c, 100, 0); c.vx = Math.sin(h + ang) * 20; c.vz = Math.cos(h + ang) * 20; const v0 = c.vx * Math.sin(h) + c.vz * Math.cos(h);
          for (let t = 0; t < .3; t += STEP) drive(c, { thr: 1, steer: 0, hb: false }, STEP); return c.vx * Math.sin(h) + c.vz * Math.cos(h) - v0; };
        const pull = gain(.5236) / gain(0);
        c.bot = false;
        return { top: top / c.spec.maxV, t60, stop, slide, coast, pull };
      };
      for (const id of ['dry', 'wet', 'snow', 'ice']) out[id] = run(false, id);
      out.iceCpu = run(true, 'ice');
      setSurface('dry'); const P = planNow(), L = BOTLEVEL[cpuLevel], dryV = Array.from(speedsFor(P, c.spec, L));
      setSurface('ice'); const iceV = Array.from(speedsFor(P, c.spec, L));
      setSurface(first); FEEL.hill = hill;
      const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
      return { first, out, plan: mean(iceV) / mean(dryV), never: iceV.every((v, i) => v <= dryV[i] + 1e-6) };
    });
    const { dry, wet, snow, ice, iceCpu } = r.out, f = x => x.toFixed(2);
    assert.equal(r.first, 'dry', 'classic is a dry road');
    assert.ok(dry.top > .9 && Math.abs(wet.top - .97 * dry.top) < .03 && Math.abs(ice.top - dry.top) < .03 && Math.abs(snow.top - dry.top) < .03, `top speeds ${f(dry.top)} ${f(wet.top)} ${f(snow.top)} ${f(ice.top)}`);
    assert.ok(dry.t60 < wet.t60 && ice.t60 < dry.t60 * 1.05, `off the line ${f(dry.t60)} ${f(wet.t60)} ${f(ice.t60)} s: ice pulls as hard as dry when the car points where it goes`);
    assert.ok(dry.stop < wet.stop && wet.stop < ice.stop && ice.stop > dry.stop * 1.5, `stopping takes ${f(dry.stop)} ${f(wet.stop)} ${f(ice.stop)} s`);
    assert.ok(ice.coast > dry.coast * 3 && snow.coast > dry.coast, `coasting keeps ${f(dry.coast)} ${f(snow.coast)} ${f(ice.coast)} m/s`);
    assert.ok(wet.slide > dry.slide * 1.25 && ice.slide > dry.slide * 2.5 && snow.slide > dry.slide && ice.slide > snow.slide, `a shove slides ${f(dry.slide)} ${f(wet.slide)} ${f(snow.slide)} ${f(ice.slide)} m`);
    assert.ok(ice.pull < .8 && dry.pull > .9, `sliding at 30 degrees a car pulls ${f(ice.pull)} of its straight-line pull on ice, ${f(dry.pull)} on dry`);
    assert.ok(iceCpu.slide < ice.slide * .8, `CPU cars get milder ice: ${f(iceCpu.slide)} against ${f(ice.slide)} m`);
    assert.ok(r.never && r.plan < .95, `CPU drivers plan ${(r.plan * 100).toFixed(0)}% of their dry speeds on ice`);
    await page.close();
    const pier = await race('pier', [0]);
    assert.equal(await pier.evaluate(() => surfId), 'ice');
    await pier.close();
  });

  test('ice is a weather on every track, and a track can name its own surface stretch by stretch', async () => {
    let page = await openGame(browser, server.url + '/', { store: { 'lr2-theme': 'valley/day/ice', 'lr2-track': 'classic' } });
    assert.equal(await page.evaluate(() => surfId + ' ' + (SURFAT === null)), 'ice true');
    const r = await page.evaluate(() => {
      const cp = TRACKS.classic.map((p, k) => k === 3 ? [p[0], p[1], p[2], p[3], p[4] || 0, p[5] || 0, p[6] || 0, 'snow'] : p.slice());
      const T = sampleLoop(cp); setTrack(T);
      const icy = surfAt(0).id, snowy = Array.from(T.sf).filter(k => k).length;
      applyTheme('day'); const dry = [surfAt(0).id, surfAt(Array.from(T.sf).findIndex(k => k)).id];
      return { icy, snowy, dry };
    });
    assert.equal(r.icy, 'ice', 'the ice weather freezes every stretch');
    assert.ok(r.snowy > 10, 'the stretch after point 3 is snow');
    assert.deepEqual(r.dry, ['dry', 'snow'], 'in clear weather the stretch keeps its own surface');
    assert.deepEqual(page.errors, []);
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
    const page = await race('classic', [1, 2], 'practice', { 'lr2-extras': 'on' }); // Dart (light) and Hauler (heavy), each on its own row of the car table
    const r = await page.evaluate(() => {
      const [a, b] = cars, i = 100;
      place(a, i, 0); place(b, i, 0);
      a.x = PX[i] - TX[i] * 2.5; a.z = PZ[i] - TZ[i] * 2.5; b.x = PX[i] + TX[i] * 2.5; b.z = PZ[i] + TZ[i] * 2.5; // nose to nose, just touching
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

  test('car against car gives back half the closing speed plus a fixed shove apart, and where everyone has the same car a head-on moves both alike', async () => {
    const page = await race('classic', [1, 2]); // a Dart and a Hauler by their looks; in practice both drive and weigh the same
    const r = await page.evaluate(() => {
      const [a, b] = cars, i = 100;
      place(a, i, 0); place(b, i, 0);
      a.x = PX[i] - TX[i] * 2.4; a.z = PZ[i] - TZ[i] * 2.4; b.x = PX[i] + TX[i] * 2.4; b.z = PZ[i] + TZ[i] * 2.4; // nose to nose, just touching
      a.vx = TX[i] * 20; a.vz = TZ[i] * 20; b.vx = -TX[i] * 20; b.vz = -TZ[i] * 20;
      collide(a, b);
      return { apart: (b.vx - a.vx) * TX[i] + (b.vz - a.vz) * TZ[i], dA: Math.hypot(a.vx - TX[i] * 20, a.vz - TZ[i] * 20), dB: Math.hypot(b.vx + TX[i] * 20, b.vz + TZ[i] * 20), ma: a.m, mb: b.m, F: FEEL };
    });
    assert.equal(r.F.restitution, .5);
    assert.ok(Math.abs(r.apart - (r.F.restitution * 40 + r.F.bumpKick)) < .01, `closing at 40 m/s the cars part at ${r.apart.toFixed(1)}`);
    assert.ok(r.ma === r.mb && Math.abs(r.dA - r.dB) < 1e-9, 'the same weight, the same change in speed');
    await page.close();
  });

  // ---------- the Mashed handling rules ----------
  test('classic, grand prix and practice put everyone in the same car; Extras, battle and a time trial give each car its own row, and only there a drift earns a boost', async () => {
    const page = await openGame(browser, server.url + '/', { store: { 'lr2-track': 'classic' } });
    const r = await page.evaluate(() => {
      const out = {};
      // a long slide held on the drift key and then let go: does it leave a boost?
      const slide = () => {
        const c = cars[0]; while (state !== 'race') update(STEP);
        place(c, 100, 0); const fx = Math.sin(c.h), fz = Math.cos(c.h);
        let boost = 0;
        for (let t = 0; t < .7; t += STEP) { c.vx = fx * 30 - fz * 10; c.vz = fz * 30 + fx * 10; drive(c, { thr: 1, steer: 0, hb: true }, STEP); } // kept sideways the whole time
        for (let t = 0; t < .8; t += STEP) { drive(c, { thr: 1, steer: 0, hb: false }, STEP); boost = Math.max(boost, c.boostT); }
        return boost > 0;
      };
      for (const [mode, extras] of [['race', 'off'], ['cup', 'off'], ['practice', 'off'], ['race', 'on'], ['practice', 'on'], ['battle', 'off'], ['trial', 'off']]) {
        gameMode = mode; extraId = extras;
        slots = mode === 'trial' ? [{ src: 'kb0', car: 2, mode: 'turn' }] : [0, 1, 2, 3].map((car, k) => ({ src: 'cpu' + k, car, mode: 'turn' }));
        startMatch();
        out[mode + ' ' + extras] = { ids: cars.map(c => c.spec.id).join(' '), drive: cars.map(c => [c.spec.maxV, c.spec.accel, c.spec.turn, c.spec.driftTurn, c.spec.grip, c.m].join(' ')), size: cars.map(c => c.cr), boost: slide() };
        toLobby();
      }
      // the lobby card says so in place of the bars
      gameMode = 'race'; extraId = 'off'; slots = [{ src: 'cpu0', car: 1, mode: 'turn' }]; renderSlots();
      out.cardEven = document.querySelector('.slot .stats').textContent; out.barsEven = document.querySelectorAll('.slot .stats .bar').length;
      extraId = 'on'; renderSlots(); out.barsOwn = document.querySelectorAll('.slot .stats .bar').length;
      gameMode = 'practice'; renderSlots(); out.extrasInPractice = !$('extrab').hidden;
      gameMode = 'battle'; extraId = 'off'; renderSlots(); out.barsBattle = document.querySelectorAll('.slot .stats .bar').length; out.extrasInBattle = !$('extrab').hidden;
      out.even = [EVEN.maxV, EVEN.accel, EVEN.turn, EVEN.driftTurn, EVEN.grip, EVEN.mass].join(' '); out.ratio = EVEN.driftTurn / EVEN.turn;
      return out;
    });
    for (const k of ['race off', 'cup off', 'practice off']) {
      assert.deepEqual([...new Set(r[k].drive)], [r.even], `${k}: every car drives on the one row`);
      assert.equal(r[k].ids, 'rally dart hauler slider', `${k}: the looks stay`);
      assert.equal(new Set(r[k].size).size, 1, `${k}: and has the one collider, whatever its body`);
      assert.equal(r[k].boost, false, `${k}: a drift earns no boost`);
    }
    for (const k of ['race on', 'practice on', 'battle off']) {
      assert.equal(new Set(r[k].drive).size, 4, `${k}: each car has its own row`);
      assert.equal(new Set(r[k].size).size, 4, `${k}: and the collider of its own body`);
      assert.equal(r[k].boost, true, `${k}: a drift earns a boost`);
    }
    assert.equal(r['trial off'].ids, 'hauler'); assert.notEqual(r['trial off'].drive[0], r.even, 'a time trial runs the car on its own row');
    assert.equal(r['trial off'].boost, true, 'and keeps the drift boost, so its records stay comparable');
    assert.equal(r.ratio, 1.5, 'the handbrake turns the shared car 1.5 times as fast as the wheel alone');
    assert.match(r.cardEven, /Same car for everyone/); assert.equal(r.barsEven, 0);
    assert.equal(r.barsOwn, 5, 'with Extras the card shows the five bars'); assert.equal(r.barsBattle, 5, 'battle always does');
    assert.ok(r.extrasInPractice && !r.extrasInBattle, 'the Extras button shows in practice, not in battle');
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  test('the four cars have the proportions of real cars, a collider that fits the body, and paint that mirrors the sky of the look', async () => {
    const page = await openGame(browser, server.url + '/', { store: { 'lr2-theme': 'day', 'lr2-track': 'classic', 'lr2-extras': 'on' } });
    const r = await page.evaluate(() => {
      const out = { cars: SPECS.map(S => { const B = CAR_BLUEPRINTS[S.id], C = B.chassis, z0 = C.top[0][0], z1 = C.top[C.top.length - 1][0], hw = Math.max(...C.width.map(w => w[1]));
        return { id: S.id, L: z1 - z0, W: 2 * hw, H: Math.max(...B.cabin.stations.map(q => q[1] || 0)), wheel: Math.max(...B.wheels.map(w => w[2])), inside: B.wheels.every(w => Math.abs(w[0]) + w[3] / 2 <= hw + (C.flare || 0) + .08),
          fitL: Math.abs(S.len + S.rad - (z1 - z0) / 2), fitW: Math.abs(S.rad - hw), mid: -(z0 + z1) / 2, loose: [...new Set(B.parts.filter(p => p.loose).map(p => p.loose))].sort().join() }; }) };
      slots = [0, 1, 2, 3].map((car, k) => ({ src: 'cpu' + k, car, mode: 'turn' })); gameMode = 'race'; startMatch();
      out.circles = cars.map(c => c.circles.join()); out.own = cars.map(c => [c.spec.len, c.cr].join());
      toLobby(); extraId = 'off'; startMatch(); out.even = [...new Set(cars.map(c => [c.spec.len, c.cr, c.circles.length].join()))]; out.EVEN = [EVEN.len, EVEN.rad, 3].join();
      // the paint: its three sky tones are the look's own, by day and by night, and a car's own copy of the material keeps the coat
      const tones = () => ['uSkyH', 'uSkyM', 'uSkyZ'].map(k => paintU[k].value.getHex());
      setTheme('valley/day/clear'); const day = tones(), want = TH.sky.map(c => srgb(c).getHex()); setTheme('valley/night/clear'); const night = tones();
      const m = cars[0].mesh.mats.find(q => q.isNodeMaterial && Object.hasOwn(q, 'setupLighting'));
      out.paint = { day: day.join() === want.join(), differs: day.join() !== night.join(), darker: new THREE.Color(night[2]).r + new THREE.Color(night[2]).g + new THREE.Color(night[2]).b < new THREE.Color(day[2]).r + new THREE.Color(day[2]).g + new THREE.Color(day[2]).b, coat: !!m };
      setTheme('day'); let now = performance.now(); frame(now); frame(now + 16);
      return out;
    });
    for (const c of r.cars) {
      assert.ok(c.L > 4.4 && c.L < 5.7 && c.W > 1.9 && c.W < 2.3, `${c.id} is ${c.L.toFixed(1)} long and ${c.W.toFixed(1)} wide`);
      assert.ok(c.L / c.W > 2.1 && c.L / c.W < 2.8, `${c.id}: ${(c.L / c.W).toFixed(2)} times as long as wide, like a real car`);
      assert.ok(c.H > 1.2 && c.H < 2.1 && c.H < c.W, `${c.id} is ${c.H.toFixed(2)} tall, lower than it is wide`);
      assert.ok(c.wheel < .55 && c.wheel > .3 && c.inside, `${c.id}: wheels of ${c.wheel} inside the arches`);
      assert.ok(c.fitL < .35 && c.fitW < .15 && Math.abs(c.mid) < .12, `${c.id}: its collider is within ${c.fitL.toFixed(2)} of the body's length and ${c.fitW.toFixed(2)} of its width`);
      assert.ok(c.loose.length > 0, `${c.id} has parts that can come off (${c.loose})`);
    }
    assert.ok(r.circles.every(q => q.split(',').length === 3 && +q.split(',')[1] === 0), 'three circles along each car, so nothing slips in between the ends');
    assert.equal(new Set(r.own).size, 4, 'with Extras each car has the collider of its own body'); assert.deepEqual(r.even, [r.EVEN], 'without, all four share one');
    assert.deepEqual(r.paint, { day: true, differs: true, darker: true, coat: true }, 'the paint mirrors the sky of the look, and each car keeps the coat');
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  test('damage shows where the car was hit: parts hang and then come off at that end, a side hit bends the wheels there, only a hurt engine smokes, and a fresh round mends it all', async () => {
    const page = await race('classic', [3, 0]);
    const r = await page.evaluate(() => {
      while (state !== 'race') update(STEP);
      const c = cars[0], m = c.mesh, out = { D: DMG }, hit = (dir, hard) => { bodyHit(c, c.x + Math.sin(c.h) * 2.4 * dir, c.z + Math.cos(c.h) * 2.4 * dir, hard); sync(1 / 60); };
      const smoke = () => { let n = 0; const was = puff; puff = (...a) => { n++; return was(...a); }; for (let k = 0; k < 24; k++) sync(.1); puff = was; return n; }; // puffs made in 24 frames of a tenth of a second: a frame makes one at the most, and frames this long leave little to chance
      const ends = l => [...new Set(l.map(p => p.userData.loose))].sort().join(), gone = () => ends(m.loose.filter(p => !p.visible)); // an end can have parts of several materials
      c.vx = c.vz = 0; m.pipes = null; cars[1].mesh.pipes = null; // no exhaust puffs
      out.fresh = { loose: ends(m.loose), gone: gone(), smoke: smoke() };
      const side = hard => { bodyHit(c, c.x + Math.cos(c.h) * 1.2, c.z - Math.sin(c.h) * 1.2, hard); sync(1 / 60); }, askew = () => ends(m.loose.filter(p => p.visible && p.rotation.z !== 0)), bent = () => m.pivots.filter(p => p.rotation.z !== 0).map(p => Math.sign(p.userData.x)).join();
      hit(-1, 9); out.tap = { crumple: m.crumple, rear: m.dmg.rear, gone: gone(), askew: askew(), smoke: smoke() };                 // a light knock on the tail
      hit(-1, 12.5); out.hang = { rear: m.dmg.rear, gone: gone(), askew: askew() };                                                 // a harder one: the rear parts hang
      hit(-1, 30); out.rear = { rear: m.dmg.rear, front: m.dmg.front, engine: m.engine, gone: gone(), flying: flying.length, smoke: smoke() };
      side(15); out.side = { zone: dmgZone(c.hitA), dmg: m.dmg.left + m.dmg.right, bent: bent(), engine: m.engine, smoke: smoke() };
      hit(1, 30); out.front = { engine: m.engine, gone: gone(), flying: flying.length, smoke: smoke() };
      for (let k = 0; k < 140; k++) updateFx(1 / 60); out.landed = flying.length;
      resetLook(c); out.reset = { crumple: m.crumple, gone: gone(), dmg: m.dmg.front + m.dmg.rear + m.dmg.left + m.dmg.right + m.engine, askew: askew(), bent: bent() };
      return out;
    });
    assert.equal(r.fresh.loose, 'front,rear'); assert.equal(r.fresh.gone, '', 'a whole car has all its parts');
    assert.ok(r.tap.crumple > 0 && r.tap.rear === 0 && r.tap.gone === '' && r.tap.askew === '' && r.tap.smoke <= r.fresh.smoke + 1, `a light knock dents and nothing more (${r.fresh.smoke} puffs before, ${r.tap.smoke} after)`);
    assert.ok(r.hang.rear >= r.D.hang && r.hang.rear < r.D.off && r.hang.gone === '' && r.hang.askew === 'rear', 'a harder one leaves the rear parts hanging askew');
    assert.ok(r.rear.rear >= r.D.off && r.rear.front === 0 && r.rear.gone === 'rear' && r.rear.flying >= 1, 'a hard hit on the tail knocks the rear part off, and only that');
    assert.ok(r.rear.engine === 0 && r.rear.smoke <= r.fresh.smoke + 1, `however hard the tail is hit, the engine does not smoke (${r.rear.smoke} puffs)`);
    assert.ok(r.side.zone === 'right' && r.side.dmg >= r.D.bend && r.side.bent === '1,1', `a hard hit on a side bends the wheels there (${r.side.bent})`);
    assert.ok(r.side.engine > 0 && r.side.engine < r.D.smoke && r.side.smoke <= r.fresh.smoke + 1, 'and hurts the engine a little, not enough to smoke');
    assert.ok(r.front.gone === 'front,rear' && r.front.flying >= 1, 'a hard hit on the nose takes the front part too'); // the rear part has landed by now
    assert.ok(r.front.engine >= r.D.smoke && r.front.smoke > r.fresh.smoke + 12, `and the engine smokes (${r.front.smoke} puffs in 24 frames, ${r.fresh.smoke} from a whole car)`);
    assert.equal(r.landed, 0, 'the parts that flew off are gone after a moment');
    assert.deepEqual(r.reset, { crumple: 0, gone: '', dmg: 0, askew: '', bent: '' }, 'a fresh car is whole again');
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  test('smoke, dust and debris are one lit batch: a puff swells, drifts and thins out into the haze of the look, debris keeps its colour, and both are gone when their time is up', async () => {
    const page = await race('classic', [0]);
    const r = await page.evaluate(() => {
      const size = k => { const e = puffIM.instanceMatrix.array, i = k * 16; return Math.hypot(e[i], e[i + 1], e[i + 2]); };
      const col = k => Array.from(puffIM.instanceColor.array.slice(k * 3, k * 3 + 3)), fog = scene.fog.color, far = c => Math.hypot(c[0] - fog.r, c[1] - fog.g, c[2] - fog.b);
      for (const p of puffs) if (p.life > 0) p.life = 1e-6; updateFx(1 / 60); // whatever the start left in the air is gone
      const out = { batch: puffIM.isInstancedMesh && puffIM.count === PUFFS && puffs.length === PUFFS, lit: puffIM.material.isMeshLambertMaterial, shown: puffs.filter(p => size(p.k) > 0).length };
      puff(0, 5, 0, 0x808080, 2, 0, 0, 1, .8, 0); const s = puffs[puffNext];   // smoke: no weight, one second
      puff(0, 5, 0, 0xff0000, 0, 4, 0, 1, .8, 20); const d = puffs[puffNext];  // debris: it falls
      updateFx(.1); out.young = { size: size(s.k), x: s.x, far: far(col(s.k)), d: col(d.k), dsize: size(d.k) };
      for (let k = 0; k < 7; k++) updateFx(.1); out.old = { size: size(s.k), x: s.x, far: far(col(s.k)), d: col(d.k), dy: d.y };
      for (let k = 0; k < 4; k++) updateFx(.1); out.gone = size(s.k) + size(d.k);
      return out;
    });
    assert.deepEqual(page.errors, []);
    assert.equal(r.batch, true, 'one instanced mesh holds every puff'); assert.equal(r.lit, true, 'and the light of the scene falls on it');
    assert.equal(r.shown, 0, 'a puff that is over takes no room');
    assert.ok(r.young.size > .6 && r.young.dsize > 0 && r.old.size > 0 && r.old.size < r.young.size, `the smoke swells and then shrinks (${r.young.size} to ${r.old.size})`);
    assert.ok(r.old.x > r.young.x + 1 && r.old.dy < 3, 'the smoke drifts and the debris falls');
    assert.ok(r.old.far < r.young.far * .7, `old smoke is closer to the colour of the haze (${r.young.far} to ${r.old.far})`);
    assert.deepEqual(r.old.d, r.young.d, 'debris keeps its colour'); assert.deepEqual(r.young.d, [1, 0, 0]);
    assert.equal(r.gone, 0);
    await page.close();
  });

  test('wheels kick dust off the rough ground beside the road and the grit along a drop, in the colour of the land and white in the snow; none on the road, at a crawl, in the wet or on ice', async () => {
    const page = await race('classic', [0]);
    const r = await page.evaluate(() => {
      while (state !== 'race') update(STEP);
      const c = cars[0]; c.mesh.pipes = null; // no exhaust puffs
      const pick = ok => { for (let k = 60; k < N; k++) { let all = true; for (let d = -6; d <= 6; d++) if (!ok((k + d + N) % N)) all = false; if (all) return k; } return -1; };
      // a stretch with a drop on its right: at the road, or beyond the rough ground of a shore. edge: on the grit, the last strip before it
      const i = pick(j => !fenceAt(j) && dropEdge(j, 1) > 0 && Math.abs(slopeAt(j)) < .02), edge = (dropEdge(i, 1) - (RIM.band - .4)) / HW[i];
      // eight frames of a quarter second each: a frame makes one puff at the most, and a drawn frame is slow in a test browser
      const dust = (lat, v) => { place(c, i, lat); c.vx = TX[i] * v; c.vz = TZ[i] * v; drive(c, { thr: 0, steer: 0, hb: false, item: false }, STEP); c.rough = Math.abs(lat) * HW[i] > HW[i] + .3;
        let n = 0; const was = puff, hex = dustHex(); puff = (...a) => { if (a[3] === hex) n++; return was(...a); }; for (let k = 0; k < 8; k++) sync(.25); puff = was; return { n, grit: c.grit, hex }; };
      const out = { i, land: TH.ground[0], edge: dust(edge, 30), road: dust(0, 30), crawl: dust(edge, 4) };
      const land = pick(j => ER[j] === 2 && !BRIDGE[j]); if (land >= 0) { const was = i; out.verge = (() => { place(c, land, 1 + 5 / HW[land]); c.vx = TX[land] * 30; c.vz = TZ[land] * 30; drive(c, { thr: 0, steer: 0, hb: false, item: false }, STEP); c.rough = true;
        let n = 0; const wp = puff, hex = dustHex(); puff = (...a) => { if (a[3] === hex) n++; return wp(...a); }; for (let k = 0; k < 8; k++) sync(.25); puff = wp; return { n, grit: c.grit }; })(); }
      setLook(2, 'snow'); out.snow = dust(edge, 30); setLook(2, 'rain'); out.wet = dust(edge, 30); out.wetIs = surfAt(c.idx).id;
      setLook(2, 'ice'); out.ice = dust(edge, 30); out.iceIs = surfAt(c.idx).id; out.packed = dustHex('snow');
      return out;
    });
    assert.deepEqual(page.errors, []);
    assert.ok(r.i > 0 && r.edge.grit && !r.road.grit);
    assert.ok(r.edge.n >= 6, `a car at speed on the grit trails dust (${r.edge.n} puffs in 8 frames)`);
    assert.ok(r.verge && r.verge.n >= 6 && !r.verge.grit, 'and so does one on the rough ground beside the road, well away from any drop');
    const rgb = h => [h >> 16 & 255, h >> 8 & 255, h & 255], d = rgb(r.edge.hex), l = rgb(r.land);
    assert.ok(d.every((v, k) => Math.abs(v - l[k]) < 40) && r.edge.hex !== 0xffffff, `the dust has the colour of the land (${r.edge.hex.toString(16)} on ${r.land.toString(16)})`);
    assert.equal(r.road.n, 0, 'none in the middle of the road'); assert.equal(r.crawl.n, 0, 'none at a crawl');
    assert.ok(r.snow.n >= 6 && rgb(r.snow.hex).every(v => v > 235), `in the snow it is white (${r.snow.hex.toString(16)})`);
    assert.equal(r.wetIs, 'wet'); assert.equal(r.wet.n, 0, 'a wet road throws spray, not dust');
    assert.equal(r.iceIs, 'ice'); assert.equal(r.ice.n, 0, 'ice gives off none');
    assert.equal(r.packed, r.snow.hex, 'a stretch of packed snow gives white dust in any look');
    await page.close();
  });

  test('the start: gas pressed just before GO is a turbo start, held too long the engine bogs down, the back of a four-car grid is shoved harder, and a time trial has neither', async () => {
    const page = await race('classic', [0]);
    const r = await page.evaluate(() => {
      botInput = () => ({ thr: 1, steer: 0, hb: false, item: false, drop: false }); // flat out and straight
      const out = {};
      // one CPU car alone: its foot goes down `gas` seconds before GO and stays down
      const run = (gas, rear) => {
        toLobby(); startMatch(); const c = cars[0]; c.botGas = gas; let wind = 0; for (const k of calls) k.t = 0;
        while (state !== 'race') { update(STEP); wind = Math.max(wind, c.wind); }
        if (rear) c.kickRear = true;
        const kick = c.kickT, x = c.x, z = c.z, call = calls.filter(k => k.t > 0).length;
        while (roundTime < 2) update(STEP);
        return { wind, kick, call, d: Math.hypot(c.x - x, c.z - z) };
      };
      out.none = run(0); out.best = run(TURBO.window * .97); out.late = run(.02); out.early = run(.5); out.all = run(9); out.rear = run(TURBO.window * .97, true);
      out.names = [callTex.turbo, callTex.bog].map(Boolean); out.T = TURBO;
      // four cars: only the two at the back are shoved harder; three cars: nobody is
      const grid = n => { toLobby(); slots = Array.from({ length: n }, (_, k) => ({ src: 'cpu' + k, car: 0, mode: 'turn' })); gameMode = 'race'; startMatch(); for (const c of cars) c.botGas = .2;
        while (state !== 'race') update(STEP); return cars.slice().sort((a, b) => a.grid - b.grid).map(c => c.kickRear); };
      out.four = grid(4); out.three = grid(3);
      // a person: the gas key held through the countdown bogs down, pressed in the last moment it is a turbo start
      const person = (mode, from) => { toLobby(); gameMode = mode; slots = [{ src: 'kb0', car: 0, mode: 'turn' }]; startMatch(); const c = cars[0];
        while (state !== 'race') { if (timer <= from) keys.add(KB[0].keys.up); update(STEP); } keys.clear(); return c.kickT; };
      out.held = person('practice', 9); out.timed = person('practice', .25); out.trial = person('trial', 9);
      // CPU drivers: the harder the level, the more turbo starts
      out.cpu = ['easy', 'normal', 'hard'].map(l => { cpuLevel = l; let n = 0; for (let k = 0; k < 400; k++) { const g = botStart(); if (g > 0 && g <= TURBO.window) n++; } return n / 400; });
      return out;
    });
    const T = r.T, near = (a, b, tol = .012) => Math.abs(a - b) < tol;
    assert.equal(r.none.kick, 0, 'no gas before GO: an ordinary start'); assert.equal(r.none.call, 0);
    assert.ok(near(r.best.kick, (r.best.wind + T.window) * T.len) && r.best.kick > .15, `the best turbo start shoves for ${r.best.kick.toFixed(3)} s`);
    assert.ok(near(r.late.kick, T.window * T.len), 'gas right on GO is still a short one');
    assert.ok(near(r.early.kick, -.5 * T.len) && near(r.all.kick, -T.len), 'wound up for longer than the window the engine bogs down, a quarter of a second at most');
    assert.equal(r.all.wind, 1, 'the wind-up stops at a second');
    assert.ok(r.best.d > r.late.d && r.late.d > r.none.d && r.none.d > r.early.d && r.early.d > r.all.d, 'best, late, none, early, held all the way: in that order after two seconds');
    assert.ok(r.best.d - r.none.d > 8 && r.best.d - r.none.d < 20, `a turbo start is worth ${(r.best.d - r.none.d).toFixed(1)} m after two seconds`); // about three car lengths: more than it was, now that a car without one gets going more slowly
    assert.ok(r.none.d - r.all.d > 6 && r.none.d - r.all.d < 14, `bogging down costs ${(r.none.d - r.all.d).toFixed(1)} m`);
    assert.ok(r.rear.d > r.best.d + 2, 'the back of the grid is shoved harder');
    assert.equal(r.best.call, 1); assert.equal(r.all.call, 1); assert.deepEqual(r.names, [true, true], 'both starts are called out over the car');
    assert.deepEqual(r.four, [false, false, true, true]); assert.deepEqual(r.three, [false, false, false]);
    assert.ok(r.held < 0, 'a person who holds the gas through the countdown bogs down'); assert.ok(r.timed > 0, 'pressed a quarter of a second before GO it is a turbo start');
    assert.equal(r.trial, 0, 'a time trial has neither');
    assert.ok(r.cpu[0] < r.cpu[1] && r.cpu[1] < r.cpu[2] && r.cpu[2] > .6, 'harder CPU drivers get more turbo starts');
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  test('slipstream: straight behind another car within six car lengths a car has less drag and runs past its top speed; early in a round with three or more racing, a car left behind has half its drag', async () => {
    const page = await race('classic', [0, 0, 0], 'race');
    const r = await page.evaluate(() => {
      while (state !== 'race') update(STEP);
      const hill = FEEL.hill; FEEL.hill = 0; // level road
      const [a, b, c] = cars, i = 100, L = CAM.len, out = {};
      place(c, 400, 0); // out of the way
      // b sits `back` car lengths behind a and `side` beside its line, both doing 40 m/s down the road
      const put = (back, side = 0, speed = 40) => { place(a, i, 0); place(b, i, 0);
        b.x = a.x - TX[i] * back * L + NX[i] * side * L; b.z = a.z - TZ[i] * back * L + NZ[i] * side * L;
        a.vx = TX[i] * speed; a.vz = TZ[i] * speed; b.vx = TX[i] * 40; b.vz = TZ[i] * 40; return dragOf(b); };
      out.at3 = put(3); out.at1 = put(1); out.at7 = put(7); out.beside = put(3, 2); out.ahead = put(-3); out.parked = put(3, 0, 0);
      out.leader = (put(3), dragOf(a));
      // held three lengths behind: the top speed it settles at, and the same car in clear air
      const top = tow => { put(3); let v = 0;
        for (let t = 0; t < 6; t += STEP) { if (tow) { a.x = b.x + TX[i] * 3 * L; a.z = b.z + TZ[i] * 3 * L } else { a.x = b.x + NX[i] * 40; a.z = b.z + NZ[i] * 40 }
          drive(b, { thr: 1, steer: 0, hb: false }, STEP); v = Math.hypot(b.vx, b.vz); } return v; };
      out.towed = top(true); out.clear = top(false); out.maxV = b.spec.maxV;
      // left behind
      put(7); b.off = true; roundTime = 5; out.far3 = dragOf(b); c.alive = false; out.far2 = dragOf(b); c.alive = true; roundTime = DRAFT.early + 1; out.late = dragOf(b);
      b.off = false; roundTime = 5; out.near = dragOf(b);
      // the game sets it: nine car lengths behind the leader is in the warning zone, also while the start fence still stands
      place(a, i, 0); place(c, i - 4, .4); place(b, i - Math.round(9 * L / SPACING), 0); roundTime = 1; update(STEP);
      out.flag = [a.off, c.off, b.off, b.alive, fenceUp()];
      FEEL.hill = hill; out.D = DRAFT;
      return out;
    });
    const near = (a, b) => Math.abs(a - b) < .02;
    assert.ok(near(r.at3, 1 - 3 * r.D.gain) && near(r.at1, 1 - 5 * r.D.gain), `three lengths back leaves ${r.at3.toFixed(2)} of the drag, one length ${r.at1.toFixed(2)}`);
    assert.equal(r.at7, 1, 'past six lengths there is no tow'); assert.equal(r.beside, 1, 'nor beside the line the car ahead travels on');
    assert.equal(r.ahead, 1, 'nor in front of it'); assert.equal(r.parked, 1, 'nor behind a car that stands still'); assert.equal(r.leader, 1, 'the car in front gets nothing from the one behind');
    assert.ok(r.clear <= r.maxV && r.clear > r.maxV * .9, 'clear air: the usual top speed');
    assert.ok(r.towed > r.maxV * 1.12 && r.towed <= r.maxV / Math.sqrt(r.at3) + .1, `in the tow at three lengths the car reaches ${r.towed.toFixed(1)} of ${r.maxV}`);
    assert.equal(r.far3, r.D.far, 'left behind with three racing: half the drag'); assert.equal(r.far2, 1, 'not with two'); assert.equal(r.late, 1, 'not late in the round'); assert.equal(r.near, 1);
    assert.deepEqual(r.flag, [false, false, true, true, true], 'the car nine lengths back is warned, and so helped, while the start fence still stands');
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  test('classic steering builds up while it is held and the brake turns the car in; gas and brake together are the handbrake; point-the-way and CPU drivers steer as before', async () => {
    const page = await openGame(browser, server.url + '/', { store: { 'lr2-mode': 'practice', 'lr2-track': 'classic' } });
    const r = await page.evaluate(() => {
      slots = [{ src: 'kb0', car: 0, mode: 'turn' }, { src: 'cpu0', car: 0, mode: 'turn' }]; startMatch(); while (state !== 'race') update(STEP);
      const c = cars[0], K = KB[0].keys, out = {}, r3 = v => Math.round(v * 1000) / 1000;
      const rest = () => { keys.clear(); readInput(c); };
      const hold = (ks, t) => { keys.clear(); for (const k of ks) keys.add(K[k]); let inp; for (let s = 0; s < t; s += STEP) inp = readInput(c); return inp; };
      rest(); out.tap = r3(hold(['left'], STEP).steer); out.half = r3(hold(['left'], 1).steer); out.full = r3(hold(['left'], 1.5).steer);
      out.cross = r3(hold(['right'], STEP).steer); // straight over to the other side: it starts again
      rest(); out.brake = hold(['left', 'down'], STEP); out.brake.steer = r3(out.brake.steer);
      rest(); out.both = hold(['left', 'up', 'down'], STEP); out.both.steer = r3(out.both.steer);
      rest(); out.gas = hold(['up'], STEP); out.drift = hold(['up', 'drift'], STEP);
      // a gamepad the same: stick hard left, then with both triggers down
      const pad = (ax, lt, rt) => ({ axes: [ax, 0], buttons: Array.from({ length: 16 }, (_, k) => { const v = k === 6 ? lt : k === 7 ? rt : 0; return { value: v, pressed: v > .5 }; }) });
      c.src = 'gp0'; padList = [pad(-1, 0, 1)]; readInput(c); out.padTap = r3(readInput(c).steer); padList = [pad(-1, 1, 1)]; out.padBoth = readInput(c); out.padBoth.steer = r3(out.padBoth.steer);
      // point the way steers toward a heading and does not build up
      c.src = 'kb0'; c.mode = 'point'; rest(); out.point = Math.abs(hold(['left'], 3).steer) <= 1;
      // the car itself at full lock: on the wheel, and on the handbrake
      c.mode = 'turn';
      const turn = hb => { place(c, 100, 0); c.vx = Math.sin(c.h) * 25; c.vz = Math.cos(c.h) * 25; c.steer = -1; drive(c, { thr: 1, steer: -1, hb }, STEP); return Math.abs(c.yr); }; // one step, at the same speed
      out.wheel = turn(false); out.handbrake = turn(true);
      out.cpu = Math.abs(botInput(cars[1]).steer) <= 1; out.S = STEER;
      return out;
    });
    const S = r.S, f = v => Math.round(v * 1000) / 1000;
    assert.equal(r.tap, -f(S.from), 'a tap is two thirds of full lock'); assert.ok(Math.abs(r.half + S.from * 1.5) < .005, 'held for a second it is at full lock');
    assert.equal(r.full, -f(S.from * 2), 'and after two seconds at twice the start, where it stays'); assert.equal(r.cross, f(S.from), 'crossing over starts it again');
    assert.equal(r.brake.steer, -f(S.from * S.brake), 'with the brake down it is at full lock at once'); assert.equal(r.brake.thr, -1); assert.equal(r.brake.hb, false);
    assert.equal(r.both.thr, 1); assert.equal(r.both.hb, true, 'gas and brake together: the handbrake, with the drive kept'); assert.equal(r.both.steer, -f(S.from * S.brake));
    assert.deepEqual([r.gas.thr, r.gas.hb, r.drift.thr, r.drift.hb], [1, false, 1, true], 'the drift key is the same handbrake');
    assert.ok(Math.abs(r.padTap + S.from) < .005, 'a stick builds up the same way'); assert.deepEqual([r.padBoth.thr, r.padBoth.hb, r.padBoth.steer], [1, true, -f(S.from * S.brake)], 'and both triggers are the handbrake');
    assert.ok(r.point, 'point-the-way steering stays within full lock'); assert.ok(r.cpu, 'so do CPU drivers');
    assert.ok(Math.abs(r.handbrake / r.wheel - 1.5) < .02, `the handbrake turns the car ${(r.handbrake / r.wheel).toFixed(2)} times as fast as the wheel`);
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  test('tyre stacks stand along the open outside of the bends, a little in from the drop: a car that slides into one is caught and the stack is shoved off, and it is back the next round', async () => {
    const page = await race('classic', [0, 0], 'race');
    const r = await page.evaluate(() => {
      const out = {}, stacks = crates.filter(b => b.tyre), side = b => b.home[1] > 0 ? 1 : -1;
      out.n = stacks.length; out.crates = crates.length - stacks.length; out.C = CLUTTER;
      // each one: on an edge the rule opened, CLUTTER.in from it, clear of bridges and crossings
      out.placed = stacks.every(b => { const [i, f] = b.home, s = side(b); return openEdge(i, s) && edgesOf(curTrack.cp[curTrack.seg[i]])[s > 0 ? 1 : 0] < 0 && Math.abs(Math.abs(f) * HW[i] - (dropEdge(i, s) - CLUTTER.in)) < .01; });
      // never closer together along one edge than CLUTTER.gap
      let near = 1e9; for (const a of stacks) for (const b of stacks) if (a !== b && side(a) === side(b)) { const d = Math.min((a.home[0] - b.home[0] + N) % N, (b.home[0] - a.home[0] + N) % N) * SPACING; near = Math.min(near, d); }
      out.near = near;
      // other tracks: Frost Pier's edges are all set by hand, so it has none; a random track has them too; the same ones every time
      const count = () => crates.filter(b => b.tyre).length, homes = () => JSON.stringify(crates.filter(b => b.tyre).map(b => b.home));
      const here = homes();
      toLobby(); trackMode = 'pier'; rollTrack(); out.pier = count();
      trackMode = 'ridge'; rollTrack(); out.ridgeDrop = crates.filter(b => b.tyre).some(b => edgesOf(curTrack.cp[curTrack.seg[b.home[0]]])[side(b) > 0 ? 1 : 0] >= 0);
      trackMode = 'random'; setTrack(randomTrack(7)); out.random = count(); const r1 = homes(); setTrack(randomTrack(7)); out.same = r1 === homes();
      trackMode = 'classic'; rollTrack(); out.again = here === homes();
      // a car sliding out at 12 m/s, from 4 m inside a stack: with the stack there, and with it taken away
      slots = [0, 0].map((car, k) => ({ src: 'cpu' + k, car, mode: 'turn' })); startMatch(); while (state !== 'race') update(STEP); roundTime = START.fenceT + 1;
      const c = cars[0], b = crates.filter(q => q.tyre && q.alive).find(q => { const d = (q.home[0] - lastBase + N) % N; return d > 60 && d < N - 60 && Math.abs(slopeAt(q.home[0])) < .03; }), [i] = b.home, s = side(b);
      const slide = withStack => { place(b, b.home[0], b.home[1]); b.alive = withStack; place(c, i, 0); c.x = b.x - NX[i] * s * 4; c.z = b.z - NZ[i] * s * 4; c.vx = NX[i] * s * 12; c.vz = NZ[i] * s * 12;
        let fell = false, hit = false; for (let t = 0; t < .9; t += STEP) { if (b.alive && !b.falling) { const v = c.vx; collide(c, b); if (c.vx !== v) hit = true; } track(c, STEP); if (b.alive) track(b, STEP); if (c.falling) fell = true; }
        return { fell, hit, v: (c.vx * NX[i] + c.vz * NZ[i]) * s, moved: Math.hypot(b.x - (PX[i] + NX[i] * b.home[1] * HW[i]), b.z - (PZ[i] + NZ[i] * b.home[1] * HW[i])), gone: b.falling || b.crashed || !b.alive }; };
      out.bare = slide(false); out.caught = slide(true);
      // the next round: every stack stands again where it was (those right by the grid wait a round, as crates do)
      cars[1].alive = false; startRound(lastBase); const d = (b.home[0] - lastBase + N) % N;
      out.back = { alive: b.alive, home: Math.hypot(b.x - (PX[i] + NX[i] * b.home[1] * HW[i]), b.z - (PZ[i] + NZ[i] * b.home[1] * HW[i])) < .01, clearOfGrid: d > 40 && d < N - 20 };
      return out;
    });
    assert.ok(r.n >= 8 && r.n <= r.C.max + 4, `${r.n} tyre stacks on Classic`); assert.equal(r.crates, 9, 'the crates on the road are still there');
    assert.ok(r.placed, 'each stands on an edge the rule opened, a little in from the drop');
    assert.ok(r.near >= r.C.gap - 2, `never closer together than ${r.C.gap} m (${r.near.toFixed(0)})`);
    assert.equal(r.pier, 0, 'Frost Pier, with its edges set by hand, has none'); assert.equal(r.ridgeDrop, false, 'none stand on the edge of the ridge that is a short cut');
    assert.ok(r.random >= 4 && r.same && r.again, 'a random track has them too, and a track always gets the same ones');
    assert.ok(r.bare.fell && !r.bare.hit, 'without a stack the sliding car goes over the edge');
    assert.ok(r.caught.hit && !r.caught.fell && r.caught.v < 6, `with one it is caught: ${r.caught.v.toFixed(1)} m/s left of 12`);
    assert.ok(r.caught.moved > 2 || r.caught.gone, 'and the stack is shoved off');
    assert.deepEqual(r.back, { alive: true, home: true, clearOfGrid: true }, 'the next round it stands there again');
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  test('a race has no rails: where one stood a car runs off onto the land', async () => {
    const page = await race('classic', [0]);
    const r = await page.evaluate(() => {
      let k = 0; while (k < N && !(RAIL[k] && !BRIDGE[k] && RAIL[(k + 8) % N] && RAIL[(k + N - 8) % N])) k++;
      const c = cars[0]; place(c, k, .8); c.vx = NX[k] * 25; c.vz = NZ[k] * 25;
      let fell = false, out = 0, land = false;
      for (let t = 0; t < 1; t += STEP) {
        track(c, STEP); if (c.falling) fell = true; land = land || !!c.land;
        out = Math.max(out, Math.abs((c.x - PX[c.idx]) * NX[c.idx] + (c.z - PZ[c.idx]) * NZ[c.idx]) - HW[c.idx]);
      }
      return { k, fell, out, land, bar: barrierAt(k, 1), y: c.y - landY(c.x, c.z) };
    });
    assert.ok(r.k < 2000, 'found a railed stretch');
    assert.equal(r.bar, 0, 'nothing holds a car there');
    assert.ok(!r.fell && r.land && r.out > 5, `the car ran ${r.out.toFixed(1)} m out onto the land`);
    assert.ok(Math.abs(r.y) < .3, `and stands on the ground as it is drawn (${r.y.toFixed(2)} m off it)`);
    await page.close();
  });

  test('a car can slide off the road and come back: rough ground lies beside it, open land lies beyond that along the road and a drop ends it on the outside of a bend', async () => {
    const page = await race('classic', [0]);
    const r = await page.evaluate(() => {
      const c = cars[0], pick = e => { for (let k = 60; k < N; k++) { let ok = Math.abs(slopeAt(k)) < .05; for (let d = -10; d <= 14 && ok; d++) ok = ER[(k + d + N) % N] === e && !fenceAt((k + d + N) % N); if (ok) return k; } return -1; };
      const lat = () => (c.x - PX[c.idx]) * NX[c.idx] + (c.z - PZ[c.idx]) * NZ[c.idx];
      // running wide: from a metre inside the edge of the road, heading 20 degrees out of it at 30 m/s with the gas down. Nobody steers, or
      // the driver steers back for the road once the car is on the rough ground. How far out it gets and what becomes of it
      const wide = (i, back, sec = 2.5) => { place(c, i, 1 - 1 / HW[i]); const a = 20 * Math.PI / 180, dx = TX[i] * Math.cos(a) + NX[i] * Math.sin(a), dz = TZ[i] * Math.cos(a) + NZ[i] * Math.sin(a);
        c.h = Math.atan2(dx, dz); c.vx = dx * 30; c.vz = dz * 30; c.falling = c.crashed = false; c.tip = 0; c.steer = 0;
        let out = 0, rough = false, fell = false, v = 30;
        for (let t = 0; t < sec && !c.crashed; t += STEP) { const k = c.idx, home = Math.atan2(TX[k] - NX[k] * .4, TZ[k] - NZ[k] * .4), err = wrapA(home - c.h);
          drive(c, { thr: 1, steer: back && lat() > HW[k] - 1 ? -clamp(err * 2, -1, 1) : 0, hb: false, item: false }, STEP); track(c, STEP);
          out = Math.max(out, lat() - HW[c.idx]); rough = rough || !!c.rough; fell = fell || c.falling; if (c.rough) v = Math.min(v, Math.hypot(c.vx, c.vz)); }
        return { out, rough, fell, crashed: c.crashed, end: lat() - HW[c.idx], slowest: v, v: Math.hypot(c.vx, c.vz) }; };
      const land = pick(2), shore = pick(3), out = { land, shore, landHW: HW[land], V: VERGE, kinds: [0, 0, 0, 0], top: c.spec.maxV, rough: FEEL.rough };
      for (let i = 0; i < N; i++) { out.kinds[EL[i]]++; out.kinds[ER[i]]++; }
      out.landRun = wide(land, false); out.shoreRun = wide(shore, false, 4); out.landBack = wide(land, true); out.shoreBack = wide(shore, true, 4); // round the outside of a bend the way back is longer
      out.drop = [dropEdge(land, 1), dropEdge(shore, 1) - HW[shore], barrierAt(land, 1) - HW[land], barrierAt(shore, 1)];
      return out;
    });
    assert.deepEqual(page.errors, []);
    assert.ok(r.land > 0 && r.shore > 0, 'Classic has both kinds of rough ground');
    const n = r.kinds.reduce((a, b) => a + b, 0);
    assert.ok((r.kinds[2] + r.kinds[3]) / n > .7 && r.kinds[1] / n < .25, `most of its edges are rough ground, few are a rail (${r.kinds.map(v => Math.round(v / n * 100) + '%')}: drop at the road, rail, land, shore)`);
    assert.deepEqual(r.drop, [0, r.V, -r.landHW, 0], 'no bank ends the land; a shore ends at a drop the width of the strip from the road');
    assert.ok(r.landRun.rough && r.landRun.out > r.V && !r.landRun.fell && !r.landRun.crashed, `a car that runs wide along the road goes on over the open land (${r.landRun.out.toFixed(1)} m out)`);
    assert.ok(r.shoreRun.rough && r.shoreRun.fell && r.shoreRun.out > r.V, 'on the outside of a bend it goes over the drop beyond the rough ground');
    for (const [name, q] of [['along the road', r.landBack], ['on the outside of a bend', r.shoreBack]]) {
      assert.ok(q.rough && q.out > 1 && q.out < r.V - 1 && !q.fell, `${name}, a driver who steers back has been ${q.out.toFixed(1)} m off the road`);
      assert.ok(q.end < 0 && q.slowest > r.top * .5 && q.v > r.top * .7, `and is back on it, having kept most of the speed (${q.slowest.toFixed(0)} m/s at the least, ${q.v.toFixed(0)} at the end)`);
    }
    await page.close();
  });

  test('frost pier: the quay beside the road slows a car and ends in the sea, as the pier does', async () => {
    const page = await race('pier', [0], 'practice', { 'lr2-theme': 'winter' });
    const r = await page.evaluate(() => {
      const c = cars[0], lat = () => (c.x - PX[c.idx]) * NX[c.idx] + (c.z - PZ[c.idx]) * NZ[c.idx];
      let k = 0; while (k < N && !((EL[k] === 2 || ER[k] === 2) && [-10, 10].every(d => EL[(k + d + N) % N] === EL[k] && ER[(k + d + N) % N] === ER[k]))) k++;
      const sg = ER[k] === 2 ? 1 : -1, other = sg > 0 ? EL[k] : ER[k];
      place(c, k, .8 * sg); c.vx = NX[k] * 25 * sg; c.vz = NZ[k] * 25 * sg;
      let fell = false, out = 0, rough = false;
      for (let t = 0; t < 1.5; t += STEP) { track(c, STEP); if (c.falling) fell = true; rough = rough || !!c.rough; out = Math.max(out, lat() * sg - HW[c.idx]); }
      // flat out along the rough ground
      place(c, k, .8 * sg); c.falling = c.crashed = false; c.y = c.gy = PY[k]; c.vy = 0;
      c.vx = TX[c.idx] * 5; c.vz = TZ[c.idx] * 5; c.h = Math.atan2(TX[c.idx], TZ[c.idx]);
      let v = 0; for (let t = 0; t < 2; t += STEP) { c.rough = true; drive(c, { thr: 1, steer: 0, hb: false }, STEP); v = Math.hypot(c.vx, c.vz); }
      // and off the pier, where both sides are open
      let p = 0; while (p < N && !(EL[p] === 0 && ER[p] === 0 && !fenceAt(p) && EL[(p + 12) % N] === 0 && EL[(p + N - 12) % N] === 0)) p += 3;
      place(c, p, .8); c.vx = NX[p] * 15; c.vz = NZ[p] * 15; c.falling = false;
      let fellAt = -1; for (let t = 0; t < 4 && !c.crashed; t += STEP) { track(c, STEP); if (c.falling && fellAt < 0) fellAt = t; }
      return { k, p, other, fell, out, rough, v, top: c.spec.maxV, fellAt, crashed: c.crashed, y: c.y, sea: waterLevel(), road: PY[p] };
    });
    assert.ok(r.k < 2000 && r.p < 2000, 'found a land edge and an open pier');
    assert.ok(r.rough && r.out > 12 && r.fell, `nothing holds a car on the quay: it ran ${r.out.toFixed(1)} m out and went over its end`);
    assert.ok(r.v < r.top * .9 && r.v > r.top * .6, `a little slower on rough ground: ${r.v.toFixed(1)} of ${r.top}`);
    assert.ok(r.fellAt >= 0 && r.fellAt < .6 && r.crashed, 'off the pier into the sea');
    assert.ok(r.road - r.sea < 4, `the pier stands low over the water (${(r.road - r.sea).toFixed(1)} m)`);
    await page.close();
  });

  test('a round restarts on a straight stretch with the view straight behind the grid, low and close with every car in it', async () => {
    for (const track of ['classic', 'leap', 'pier']) {
      const page = await race(track, [0, 1, 2, 3], 'race', { 'lr2-theme': 'day' });
      const r = await page.evaluate(() => {
        let worst = 0, far = 0, fwd = 0;
        for (let b = 40; b < N; b += 37) {
          startRound(b);
          const moved = wrapI(b - lastBase); if (moved > N / 2) fwd = Math.max(fwd, N - moved); else far = Math.max(far, moved);
          for (const c of cars) worst = Math.max(worst, Math.abs(wrapA(camYaw - c.h)));
        }
        startRound(0); const at0 = lastBase;
        while (state === 'countdown') { update(STEP); frameCamera(STEP); }
        // at GO the view sits where the gap between the front and the back of the grid puts it, and shows all four cars
        const gap = Math.max(...cars.map(a => Math.max(...cars.map(b => Math.hypot(a.x - b.x, a.z - b.z))))) / CAM.len;
        const go = camD, want = zoomDist(CAM.gap * gap), tilt = tiltFor(camD) / DEG; aimCamera(STEP);
        const seen = cars.every(c => { const v = new THREE.Vector3(c.x, c.y + .6, c.z).project(camera); return Math.abs(v.x) < 1 && Math.abs(v.y) < 1; });
        const D = []; for (let k = 0; k < 3; k++) { for (let t = 0; t < 1; t += STEP) { update(STEP); frameCamera(STEP); } D.push(camD); }
        return { worst: worst * 180 / Math.PI, far, fwd, at0, go, want, tilt, seen, D, lo: zoomDist(CAM.floor), hi: zoomDist(10), search: START.search };
      });
      assert.ok(r.worst < 18, `${track}: no car on a restart grid faces more than ${r.worst.toFixed(0)} degrees off the view`);
      assert.ok(r.far <= r.search && r.fwd <= 80, `${track}: the grid only moves back (${r.far}), or forward off a crossing (${r.fwd})`);
      assert.equal(r.at0, 0, `${track}: the first round still starts under the gantry`);
      assert.ok(Math.abs(r.go - r.want) < .5 && r.tilt < 35, `${track}: at GO the view is ${r.go.toFixed(1)} m away (the grid's gap asks for ${r.want.toFixed(1)}), ${r.tilt.toFixed(0)} degrees down`);
      assert.ok(r.seen, `${track}: every car on the grid is in the picture`);
      assert.ok(r.D.every(d => d >= r.lo - .01 && d <= r.hi + .01), `${track}: after GO the view stays between its tightest and its widest: ${r.D.map(d => d.toFixed(0))}`);
      assert.deepEqual(page.errors, []);
      await page.close();
    }
  });

  test('the shared view looks at the middle of the first and the last car and zooms by the gap between them', async () => {
    const page = await race('pier', [0, 1], 'race', { 'lr2-theme': 'day' });
    const r = await page.evaluate(() => {
      __game.sim(3.5); readInput = () => ({ thr: 0, steer: 0, hb: false, item: false });
      let i = 0; // a long straight
      for (let k = 60; k < N && !i; k++) { let ok = true; for (let d = -30; d <= 90; d++) if (Math.abs(TX[wrapI(k + d)] - TX[k]) > .01 || Math.abs(TZ[wrapI(k + d)] - TZ[k]) > .01) ok = false; if (ok) i = k; }
      const [a, b] = cars, out = { i, shots: [] };
      for (const lengths of [1, 5, 12]) {
        const n = Math.round(lengths * CAM.len / SPACING);
        for (let t = 0; t < 6; t += STEP) { place(a, i + n, 0, 0); place(b, i, 0, 0); update(STEP); }
        const gap = Math.hypot(a.x - b.x, a.z - b.z) / CAM.len, z = Math.min(10, Math.max(CAM.floor, CAM.gap * gap));
        aimCamera(STEP);
        const on = c => { const v = new THREE.Vector3(c.x, c.y + .6, c.z).project(camera); return Math.abs(v.x) < 1 && Math.abs(v.y) < 1; };
        out.shots.push({ lengths, z, D: camD, wantD: zoomDist(z), tilt: tiltFor(camD) / DEG, wantTilt: CAM.pitch + 5 * z - 5,
          ahead: ((camT.x - (a.x + b.x) / 2) * TX[i] + (camT.z - (a.z + b.z) / 2) * TZ[i]) / CAM.len, wantAhead: CAM.ahead * (1 - z / 5),
          seen: on(a) && on(b), alive: a.alive && b.alive });
      }
      return out;
    });
    assert.deepEqual(page.errors, []);
    assert.ok(r.i > 0, 'the pier has a long straight');
    for (const v of r.shots) {
      const at = `${v.lengths} car lengths apart (zoom ${v.z.toFixed(1)})`;
      assert.ok(v.alive && v.seen, `${at}: both cars are in the race and in the picture`);
      assert.ok(Math.abs(v.D - v.wantD) < .3, `${at}: the camera is ${v.D.toFixed(1)} m away, the rule says ${v.wantD.toFixed(1)}`);
      assert.ok(Math.abs(v.tilt - v.wantTilt) < .5, `${at}: it looks down ${v.tilt.toFixed(1)} degrees, the rule says ${v.wantTilt.toFixed(1)}`);
      assert.ok(Math.abs(v.ahead - v.wantAhead) < .15, `${at}: it looks ${v.ahead.toFixed(2)} car lengths past the middle, the rule says ${v.wantAhead.toFixed(2)}`);
    }
    assert.ok(r.shots[0].D < 22 && r.shots[0].tilt < 16, 'together, the view is low and close');
    assert.ok(r.shots[2].D > 50 && r.shots[2].tilt > 50, 'far apart, it is high and wide');
    assert.ok(r.shots[0].ahead > 1.5 && r.shots[2].ahead < -1.5, 'it looks ahead of a tight pack and back over a stretched one');
    await page.close();
  });

  test('classic: a car that falls 12.5 car lengths behind the leader is out on the spot, its badge warns before, Assist gets a little more room', async () => {
    const page = await race('pier', [0, 1, 2], 'race', { 'lr2-theme': 'day' });
    const r = await page.evaluate(() => {
      __game.sim(3.5); readInput = () => ({ thr: 0, steer: 0, hb: false, item: false });
      let i = 0;
      for (let k = 60; k < N && !i; k++) { let ok = true; for (let d = -30; d <= 90; d++) if (Math.abs(TX[wrapI(k + d)] - TX[k]) > .01 || Math.abs(TZ[wrapI(k + d)] - TZ[k]) > .01) ok = false; if (ok) i = k; }
      const [a, b, c] = cars, n = L => Math.round(L * CAM.len / SPACING), behind = o => Math.hypot(o.x - a.x, o.z - a.z);
      const put = (lb, lc) => { place(a, i + 70, 0, 0); place(b, i + 70 - n(lb), 0, 0); place(c, i + 70 - n(lc), 0, 0); update(STEP); };
      const out = { lim: outAt(b), assistLim: 0 };
      put(8, 13); out.fence = { alive: c.alive, warned: c.off, up: fenceUp() }; // 13 lengths back, but the start fence still stands
      roundTime = START.fenceT + .1;
      put(8, 10); out.warn = { b: b.off, c: c.off, left: c.left, want: out.lim - behind(c), alive: c.alive };
      c.assist = true; out.assistLim = outAt(c);
      put(8, 13); out.assist = { alive: c.alive, warned: c.off }; // an assisted car is still in at 13 lengths
      c.assist = false;
      put(8, 12.2); out.near = c.alive;
      put(8, 12.8); out.gone = { c: c.alive, b: b.alive, a: a.alive, pts: cars.map(o => o.points), state };
      return out;
    });
    assert.deepEqual(page.errors, []);
    assert.ok(Math.abs(r.lim - 12.5 * 4.3) < 1e-9 && Math.abs(r.assistLim / r.lim - 1.2) < 1e-9, `a car is out at ${r.lim} m, an assisted one at ${r.assistLim}`);
    assert.deepEqual(r.fence, { alive: true, warned: true, up: true }, 'nobody is out while the start fence stands, but the badge warns');
    assert.ok(!r.warn.b && r.warn.c && r.warn.alive, 'the badge shows from seven tenths of the distance, not before');
    assert.ok(Math.abs(r.warn.left - r.warn.want) < .01 && r.warn.left > 5 && r.warn.left < 15, `the badge counts the metres left: ${r.warn.left}`);
    assert.deepEqual(r.assist, { alive: true, warned: true });
    assert.equal(r.near, true, 'just inside the distance the car is still racing');
    assert.deepEqual([r.gone.c, r.gone.b, r.gone.a], [false, true, true], 'past it the car is out at once, the others race on');
    assert.deepEqual(r.gone.pts, [4, 4, 3]); assert.equal(r.gone.state, 'race');
    await page.close();
  });

  test('house rules: Extras is off unless picked, is kept and sent to guests, and brings the late-round squeeze of the view back', async () => {
    const page = await openGame(browser, server.url + '/', { store: { 'lr2-theme': 'day', 'lr2-track': 'pier', 'lr2-mode': 'race' } });
    const r = await page.evaluate(() => {
      const eb = document.getElementById('extrab'), out = { first: eb.textContent, hidden: eb.hidden, msg0: netLobbyMsg({ no: 0 }).ex };
      const late = () => { for (let k = 0; k < 4; k++) join('cpu' + k); quickStart(); __game.sim(3.5); readInput = () => ({ thr: 0, steer: 0, hb: false, item: false });
        roundTime = CAM.close.after + 8; update(STEP); const cap = camCap, lim = outAt(cars[0]); roundTime = 999; update(STEP); const least = camCap; toLobby(); return { cap, lim, least }; };
      out.off = late();
      eb.click(); out.names = eb.textContent; out.saved = localStorage.getItem('lr2-extras'); out.msg = netLobbyMsg({ no: 0 }).ex;
      out.on = late();
      gameMode = 'trial'; renderSlots(); out.hiddenInTrial = eb.hidden; gameMode = 'battle'; renderSlots(); out.hiddenInBattle = eb.hidden;
      return out;
    });
    assert.deepEqual(page.errors, []);
    assert.equal(r.first, 'ExtrasOff'); assert.equal(r.hidden, false); assert.equal(r.msg0, 'off');
    assert.deepEqual(r.off, { cap: 10, lim: 12.5 * 4.3, least: 10 }, 'without Extras the view never closes in');
    assert.equal(r.names, 'ExtrasOn'); assert.equal(r.saved, '"on"'); assert.equal(r.msg, 'on');
    assert.ok(Math.abs(r.on.cap - 8) < .01 && Math.abs(r.on.lim - 10 * 4.3) < .1 && r.on.least === 4, `with Extras the highest zoom comes down late in a round: ${JSON.stringify(r.on)}`);
    assert.ok(r.hiddenInTrial && r.hiddenInBattle, 'the button only shows where it does something');
    await page.close();
  });

  test('a low random track sits at sea level on a quay and tells guests so, a high one lies on land of its own, and only a bridge stands on legs', async () => {
    const page = await openGame(browser, server.url + '/', { store: { 'lr2-theme': 'day', 'lr2-track': 'random', 'lr2-mode': 'practice' } });
    const r = await page.evaluate(() => {
      let lo = 1, hi = 1; while (!randomTrack(lo).meta) lo++; while (randomTrack(hi).meta) hi++;
      const see = s => { trackSeed = s; setTrack(randomTrack(s)); const m = netTrackMsg();
        return { sea: seaY, solid: SOLID, water: +waterLevel().toFixed(1), meta: JSON.stringify(m.meta), edges: m.cp.every(p => /^[owl-]{2}$/.test(p[6])), legs: trackGroup.children.filter(o => o.isInstancedMesh && o.geometry === TR_LEG_G).reduce((n, o) => n + o.count, 0), bridges: CROSSINGS.filter(c => c.bridge).length }; };
      const low = see(lo); join('kb0'); startMatch(); setTrack(randomTrack(lo)); __game.sim(1); sync(1 / 60);
      const c = cars[0], E = k => dropEdge(k, -1) > 0 ? -1 : dropEdge(k, 1) > 0 ? 1 : 0; // which side of sample k ends in a drop, at the road or beyond its rough ground
      let p = 0; while (p < N && !(E(p) && E((p + 10) % N) === E(p) && E((p + N - 10) % N) === E(p))) p += 3;
      const sg = E(p); place(c, p, (dropEdge(p, sg) - 2) / HW[p] * sg); c.vx = NX[p] * 15 * sg; c.vz = NZ[p] * 15 * sg; let t = 0; for (; t < 4 && !c.crashed; t += STEP) track(c, STEP); // two metres from the drop, sliding toward it
      const splash = { crashed: c.crashed, drop: PY[p] - c.y };
      toLobby(); return { low, splash, high: see(hi) };
    });
    assert.deepEqual(page.errors, []);
    assert.deepEqual({ sea: r.low.sea, solid: r.low.solid, water: r.low.water, meta: r.low.meta, edges: r.low.edges }, { sea: -2.7, solid: true, water: -2.7, meta: '{"sea":-2.7,"solid":true}', edges: true });
    assert.ok(r.splash.crashed && r.splash.drop > 2 && r.splash.drop < 4, `off the quay into the water ${r.splash.drop.toFixed(1)} below`);
    assert.deepEqual({ sea: r.high.sea, solid: r.high.solid, meta: r.high.meta, edges: r.high.edges }, { sea: null, solid: false, meta: 'null', edges: true });
    for (const k of ['low', 'high']) assert.equal(r[k].legs > 0, r[k].bridges > 0, `${k} track: legs only under a bridge (${r[k].legs} legs, ${r[k].bridges} bridges)`);
    await page.close();
  });

  test('a car that drives off an open edge falls and crashes on the ground below', async () => {
    const page = await race('classic', [0]);
    const r = await page.evaluate(() => {
      // a stretch with a drop on its right (at the road, or beyond the rough ground of a shore) and nothing to land on past it
      const open = k => { for (let d = -12; d <= 12; d++) { const j = (k + d + N) % N; if (!(dropEdge(j, 1) > 0)) return false; }
        for (const o of [2, 6, 12]) if (deckAt(PX[k] + NX[k] * (dropEdge(k, 1) + o), PZ[k] + NZ[k] * (dropEdge(k, 1) + o), -1e9, 1e9) >= 0) return false;
        return true; };
      let k = 0; while (k < N && !open(k)) k += 3;
      const c = cars[0]; place(c, k, (dropEdge(k, 1) - 1.7) / HW[k]); c.vx = NX[k] * 15; c.vz = NZ[k] * 15;
      let fellAt = -1, t = 0;
      for (; t < 5 && !c.crashed; t += STEP) { track(c, STEP); if (c.falling && fellAt < 0) fellAt = t; }
      return { k, fellAt, t, crashed: c.crashed, y: c.y, ground: groundAt(c.x, c.z).y };
    });
    assert.ok(r.fellAt >= 0 && r.fellAt < .5, `falls off within half a second (${r.fellAt})`);
    assert.equal(r.crashed, true);
    assert.ok(Math.abs(r.y - r.ground) < 1e-6, 'the wreck lies on the ground');
    await page.close();
  });

  test('a car past an open edge teeters before it falls, steering back saves it, and a hard shove still goes straight over', async () => {
    const page = await race('leap', [0]); // its last bend has a level open stretch of even width
    const r = await page.evaluate(() => {
      let i = 0; // a level stretch with a drop on its right-hand side (at the road, or beyond the rough ground of a shore) and nothing below it, past the start fence
      const open = k => { for (let d = -12; d <= 12; d++) { const j = (k + d + N) % N; if (fenceAt(j) || !(dropEdge(j, 1) > 0) || Math.abs(dropEdge(j, 1) - dropEdge(k, 1)) > .05) return false; }
        for (const o of [1, 2, 6, 12]) if (deckAt(PX[k] + NX[k] * (dropEdge(k, 1) + o), PZ[k] + NZ[k] * (dropEdge(k, 1) + o), -1e9, 1e9) >= 0) return false;
        return Math.abs(slopeAt(k)) < .02; };
      for (let k = 60; k < N; k++) if (open(k)) { i = k; break; }
      const c = cars[0], saves = []; c.bot = false; const was = FX.saved; FX.saved = slot => saves.push(slot), E = dropEdge(i, 1); // E: where the drop is
      const park = over => { place(c, i, 0); c.x += NX[i] * (E + over); c.z += NZ[i] * (E + over); };
      const fallTime = (over, vOut = 0) => { park(over); c.vx = NX[i] * vOut; c.vz = NZ[i] * vOut;
        let t = 0; for (; t < 3 && !c.falling; t += STEP) track(c, STEP); return c.falling ? t : -1; };
      const near = fallTime(.15), far = fallTime(.7), shoved = fallTime(-1, 15);
      c.assist = true; const assisted = fallTime(.15); c.assist = false;
      // hang over the edge for a moment, then get pulled back in
      park(.3); let t = 0; for (; t < .42; t += STEP) track(c, STEP);
      const tipped = c.tip, lean = Math.hypot(c.leanR, c.leanF), hung = !c.falling;
      c.vx = -NX[i] * 8; c.vz = -NZ[i] * 8; for (t = 0; t < 1; t += STEP) track(c, STEP);
      FX.saved = was;
      return { i, near, far, shoved, assisted, tipped, lean, hung, falling: c.falling, tipAfter: c.tip, saves };
    });
    assert.deepEqual(page.errors, []);
    assert.ok(r.i > 0);
    assert.ok(r.near > .45 && r.near < 1.2, `just past the edge it hangs for a moment before it goes (${r.near})`);
    assert.ok(r.far > .15 && r.far < r.near, `further out it goes sooner (${r.far})`);
    assert.ok(r.shoved >= 0 && r.shoved < .35, `a hard shove carries it straight over (${r.shoved})`);
    assert.ok(r.assisted > r.near * 1.25, `Assist gives more time (${r.assisted})`);
    assert.ok(r.hung && r.tipped > .3 && r.tipped < 1 && Math.abs(r.lean - r.tipped) < 1e-6, `it tips while it hangs (${r.tipped})`);
    assert.equal(r.falling, false); assert.equal(r.tipAfter, 0);
    assert.deepEqual(r.saves, [0], 'pulling back onto the road is a save');
    await page.close();
  });

  test('classic: a start fence holds the open edges ahead of the grid until it sinks away, and nobody is out for falling behind meanwhile', async () => {
    const page = await race('pretzel', [0, 1, 2, 3], 'race'); // its first bend comes soon after the line, with the drop on the right
    const r = await page.evaluate(() => {
      const fenced = []; for (let k = 0; k < START.fence / SPACING; k++) { const j = wrapI(lastBase + k); if (dropEdge(j, 1) > 0) fenced.push(j); } // a drop on the right: at the road, or beyond the rough ground of a shore
      const k = fenced[Math.floor(fenced.length / 2)], c = cars[0];
      // a staggered grid: four different distances from the line
      const rows = new Set(cars.map(o => Math.round(((o.idx - lastBase) % N + N) % N))).size;
      __game.sim(3.2); // GO
      sync(STEP); const fenceOn = fenceAt(k), mesh = !!fenceMesh && fenceMesh.visible;
      place(c, k, .8); c.vx = NX[k] * 25; c.vz = NZ[k] * 25;
      let fell = false; for (let t = 0; t < .5; t += STEP) { track(c, STEP); if (c.falling) fell = true; }
      // a car far behind stays in the race while the fence stands
      const back = cars[1]; place(back, lastBase - 160, 0); back.vx = back.vz = 0;
      for (let t = 0; t < 3; t += STEP) { update(STEP); back.vx = back.vz = 0; aimCamera(STEP); }
      const backIn = back.alive, warned = back.off;
      while (roundTime < START.fenceT + .1) { update(STEP); aimCamera(STEP); }
      const after = fenceAt(k);
      for (let t = 0; t < .6; t += STEP) sync(STEP);
      place(c, k, (dropEdge(k, 1) - 1.7) / HW[k]); c.vx = NX[k] * 25; c.vz = NZ[k] * 25; // the same shove with the fence gone, from as near the drop
      let fellAfter = false; for (let t = 0; t < .5; t += STEP) { track(c, STEP); if (c.falling) fellAfter = true; }
      return { n: fenced.length, rows, fenceOn, mesh, fell, backIn, warned, after, gone: !fenceMesh || !fenceMesh.visible, fellAfter };
    });
    assert.ok(r.n > 20, 'pretzel has an open edge after the start line');
    assert.equal(r.rows, 4);
    assert.ok(r.fenceOn && r.mesh, 'the fence stands at GO and is drawn');
    assert.equal(r.fell, false, 'the fence holds a car sliding out');
    assert.ok(r.backIn && r.warned, 'nobody is out for falling behind while the fence stands, but the badge warns');
    assert.ok(!r.after && r.gone, 'the fence sinks away after START.fenceT');
    assert.equal(r.fellAfter, true, 'after that the edge is open again');
    await page.close();
  });

  test('the start fence is only for knockout rounds: practice and battle have none', async () => {
    for (const mode of ['practice', 'battle']) {
      const page = await race('ridge', [0, 1], mode);
      assert.equal(await page.evaluate(() => { __game.sim(3.3); sync(STEP); return fenceUp() || !!(fenceMesh && fenceMesh.visible); }), false, mode);
      await page.close();
    }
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
          const side = (PX[l] - PX[u]) * NX[u] + (PZ[l] - PZ[u]) * NZ[u]; // the lower road lies on this side of the upper one
          if (edgeOf(u, side) === 0 && s < SKIP && (!best || d < best.d)) best = { u, l, d }; // a drop right at the road, as a recipe opens it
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
      for (let k = 0; k < 8; k++) { out.push(document.querySelector('#tmode span').textContent.replace(/ #\d+$/, '')); document.getElementById('tmode').click(); }
      return out;
    });
    assert.deepEqual(names, ['Classic', 'Ridge', 'Corkscrew', 'Pretzel', 'Leap', 'Switchback', 'Frost Pier', 'Random']);
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  // ---------- themes ----------
  test('the lobby has Scenery, Time and Weather buttons, the choice is remembered, and a saved look the game no longer has loads as the valley', async () => {
    let page = await openGame(browser, server.url + '/', { store: { 'lr2-theme': 'day' } });
    const r = await page.evaluate(() => {
      const txt = id => document.getElementById(id).hidden ? '-' : document.querySelector('#' + id + ' span').textContent;
      const now = () => [txt('theme'), txt('tod'), txt('weather'), __game.theme].join(' ');
      const out = [now()], click = id => { document.getElementById(id).click(); out.push(now()); };
      click('tod'); click('weather'); click('weather'); click('weather'); click('weather'); click('tod'); // night, then rain, snow, ice and clear, then day
      click('weather'); click('tod');                                                    // a rainy night
      click('theme'); click('theme'); click('theme'); click('weather'); click('weather'); // forest, mountain, desert, where it never snows
      click('theme'); click('tod'); click('weather'); click('weather'); click('weather');  // back to the valley, where the rain carries over, then day, snow, ice and clear
      return out;
    });
    assert.deepEqual(r, ['Valley Day Clear day', 'Valley Night Clear night', 'Valley Night Rain valley/night/rain', 'Valley Night Snow valley/night/snow',
      'Valley Night Ice valley/night/ice', 'Valley Night Clear night', 'Valley Day Clear day', 'Valley Day Rain valley/day/rain', 'Valley Night Rain valley/night/rain',
      'Forest Night Rain forest/night/rain', 'Mountain Night Rain mountain/night/rain', 'Desert Night Rain desert/night/rain', 'Desert Night Clear desert/night/clear', 'Desert Night Rain desert/night/rain',
      'Valley Night Rain valley/night/rain', 'Valley Day Rain valley/day/rain', 'Valley Day Snow winter', 'Valley Day Ice valley/day/ice', 'Valley Day Clear day']);
    assert.deepEqual(page.errors, []);
    await page.evaluate(() => { document.getElementById('weather').click(); document.getElementById('weather').click(); });
    assert.equal(await page.evaluate(() => localStorage.getItem('lr2-theme')), '"winter"'); // a snowy day in the valley keeps its old name
    await page.close();
    for (const [saved, look] of [['night', 'night:Valley Night Clear'], ['valley/night/rain', 'valley/night/rain:Valley Night Rain'], ['playroom', 'day:Valley Day Clear'], ['wood', 'day:Valley Day Clear'], ['constructor', 'day:Valley Day Clear'], ['nowhere', 'day:Valley Day Clear']]) {
      page = await openGame(browser, server.url + '/', { store: { 'lr2-theme': saved } });
      assert.equal(await page.evaluate(() => __game.theme + ':' + [SCENERY[sceneryId].name, TIMES[timeId].name, WEATHERS[weatherId].name].join(' ')), look, saved);
      assert.deepEqual(page.errors, [], saved);
      await page.close();
    }
  });

  test('in every scenery the road lies on the land: level with it beside rough ground, a drop beside an open edge and beyond a shore, never through the road; the desert is dry unless the track brings its sea, and every weather draws', async () => {
    const page = await openGame(browser, server.url + '/', { store: { 'lr2-theme': 'day', 'lr2-track': 'classic' } });
    const r = await page.evaluate(() => {
      const out = { over: [], lie: [], looks: 0 }, tracks = [...Object.keys(TRACKS), 'random', 'random'];
      for (const scn of ['valley', 'forest', 'mountain', 'desert']) {
        for (const t of tracks) {
          trackMode = t; rollTrack(); setTheme(scn + '/day/clear');
          // nowhere on the road, out to its edges, does the ground come up through the surface
          let worst = 1e9; for (let i = 0; i < N; i += 2) for (const o of [-.95, -.5, 0, .5, .95]) worst = Math.min(worst, PY[i] - hillY(PX[i] + NX[i] * HW[i] * o, PZ[i] + NZ[i] * HW[i] * o));
          if (worst < .1) out.over.push(scn + ' ' + t + ' ' + worst.toFixed(2) + ' seed ' + trackSeed); // the land is laid 0.6 m under the road; on a random track it comes as near as 0.2 in places (seed 68)
          // 2 m out from the edge: under the rough ground of a land edge the land is about level with the road. 2 m
          // past a drop (the edge of the road where it is open, the far side of the rough ground of a shore) it is
          // always a step down, and a full drop (or the sea) along most of it: the cliff tapers where such a
          // stretch ends, and a drop onto a lower terrace is only as deep as the terrace. Under a shore's own
          // rough ground the land never stands above the road
          let level = 0, lands = 0, deep = 0, opens = 0, least = 1e9, proud = 1e9; const full = seaY === null ? CLIFF.drop - 1 : 2;
          const under = (i, sg, o) => PY[i] - groundAt(PX[i] + NX[i] * sg * o, PZ[i] + NZ[i] * sg * o).y;
          for (let i = 0; i < N; i += 3) { if (CROSS[i] || BRIDGE[i]) continue;
            for (const sg of [-1, 1]) { const e = sg < 0 ? EL[i] : ER[i];
              if (e === 0 || e === 3) { const d = under(i, sg, dropEdge(i, sg) + 2); opens++; least = Math.min(least, d); if (d >= full) deep++; if (e === 3) proud = Math.min(proud, under(i, sg, HW[i] + VERGE * .5)); }
              else if (e === 2) { lands++; if (under(i, sg, HW[i] + 2) < 3) level++; } } }
          if (least < 1.5 || deep / opens < .8 || lands && level / lands < .7 || proud < .2) out.lie.push(scn + ' ' + t + ': least drop ' + least.toFixed(1) + ', a full drop past ' + (deep / opens * 100).toFixed(0) + '% of the drops, level under ' + (level / lands * 100).toFixed(0) + '% of the land edges, land ' + proud.toFixed(1) + ' under a shore at the least');
          if (scn === 'desert' && (t === 'pier' || seaY === null)) out[t === 'pier' ? 'pierSea' : 'dry'] = [water.visible, groundAt(riverX(0), 0).water].join(); // a random track may bring its own sea too
        }
        for (const tm of timesOf(scn)) for (const w of weathersOf(scn)) { setTheme([scn, tm, w].join('/')); sync(1 / 60); out.looks++; }
      }
      trackMode = 'classic'; rollTrack(); setTheme('mountain/day/clear'); const peak = Math.max(...Array.from({ length: 64 }, (_, k) => hillY(Math.cos(k / 10) * 420, Math.sin(k / 10) * 420)));
      setTheme('day'); const hill = Math.max(...Array.from({ length: 64 }, (_, k) => hillY(Math.cos(k / 10) * 420, Math.sin(k / 10) * 420)));
      return { ...out, peak, hill, desertSnow: weathersOf('desert').includes('snow'), cactus: !!THEMES.desert.dress.cactus };
    });
    assert.deepEqual(page.errors, []);
    assert.deepEqual(r.over, [], 'the land stays under the road');
    assert.deepEqual(r.lie, [], 'the land comes up to the road under its rough ground and falls away at a drop');
    assert.equal(r.dry, 'false,false', 'no water in the desert'); assert.equal(r.pierSea, 'true,true', 'but Frost Pier keeps its sea');
    assert.equal(r.looks, 6 * 4 + 4, 'every time and weather of the four outdoor sceneries');
    assert.ok(r.peak > r.hill + 25, `mountains stand taller (${r.peak.toFixed(0)}) than the valley's hills (${r.hill.toFixed(0)})`);
    assert.equal(r.desertSnow, false); assert.ok(r.cactus);
    await page.close();
  });

  test('rain makes every road wet and CPU drivers slow down for it; snow, night and scenery leave the road alone; the ice weather freezes it; Frost Pier stays ice', async () => {
    const page = await openGame(browser, server.url + '/', { store: { 'lr2-theme': 'day', 'lr2-track': 'classic', 'lr2-mode': 'practice' } });
    await page.keyboard.press('Shift'); // sound on
    const r = await page.evaluate(() => {
      const out = {}, see = k => { out[k] = surfId + (rain.visible ? ' rain' : '') + (snow.visible ? ' snow' : ''); };
      join('kb0'); startMatch(); see('day');
      const dry = Array.from(speedsFor(planNow(), cars[0].spec, BOTLEVEL.hard));
      setTheme('valley/day/rain'); see('rain');
      const wet = Array.from(speedsFor(planNow(), cars[0].spec, BOTLEVEL.hard));
      themeTick(1 / 60); sync(1 / 60); __audio.tick(1 / 60); const hiss = !!AU.rain;
      setTheme('valley/night/rain'); see('rainNight'); setTheme('winter'); see('snow'); setTheme('night'); see('night'); setTheme('forest/day/clear'); see('forest'); setTheme('valley/day/ice'); see('ice');
      toLobby(); trackMode = 'pier'; rollTrack(); setTheme('valley/day/rain'); see('pierRain'); setTheme('day'); see('pier');
      const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
      return { out, hiss, slower: wet.every((v, i) => v <= dry[i] + 1e-6), ratio: mean(wet) / mean(dry) };
    });
    assert.deepEqual(page.errors, []);
    assert.deepEqual(r.out, { day: 'dry', rain: 'wet rain', rainNight: 'wet rain', snow: 'dry snow', night: 'dry', forest: 'dry', ice: 'ice snow', pierRain: 'ice rain', pier: 'ice' });
    assert.ok(r.hiss, 'rain can be heard');
    assert.ok(r.slower && r.ratio < .975, `CPU drivers plan ${(r.ratio * 100).toFixed(0)}% of their dry speeds in the rain`);
    await page.close();
  });

  for (const theme of ['night', 'winter', 'mountain/night/snow', 'desert/day/clear']) {
    test(`a ${theme} match draws in classic and in four-way split-screen battle, with handling unchanged`, async () => {
      const run = async (th, mode, srcs) => {
        const page = await openGame(browser, server.url + '/', { store: { 'lr2-mode': mode, 'lr2-track': 'ridge', 'lr2-theme': th } });
        const out = await page.evaluate(srcs => {
          // three.js spends Math.random on ids for every new object, and each look builds different ones, so seed afresh
          // here and give three.js its own stream for those ids
          const gen = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
          const game = gen(99), ids = gen(7); Math.random = () => (/three(\.min)?\.js/.test(new Error().stack) ? ids : game)();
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
      if (theme.includes('night')) assert.ok(a.lit >= 3, 'headlights on at night'); else assert.equal(a.lit, 0);
      const c = await run(theme, 'battle', ['kb0', 'kb1', 'gp0', 'gp1']);
      assert.equal(c.views, 4);
    });
  }

  test('the picture starts crisp and smooth, as sharp as the screen, in every scenery, with no Look button, and the Pixels slider always there', async () => {
    const page = await openGame(browser, server.url + '/', { store: { 'lr2-theme': 'day', 'lr2-track': 'classic' } });
    const r = await page.evaluate(() => {
      const out = { button: !!document.getElementById('fx'), slider: !document.getElementById('pxs').hidden, px: document.getElementById('stage').classList.contains('px'), rows: [rt.height, rt.width, rt.samples, postMat.uniforms.crisp.value, pxRows === PXROWS.max], names: [typeof look, typeof LOOKS, typeof glowMat] };
      slots = [0, 1].map(car => ({ src: 'cpu' + car, car, mode: 'turn' })); startMatch(); __game.sim(1);
      const lit = () => { sync(1 / 60); const gl = renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(4 * 16); let sum = 0;
        for (const [x, y] of [[.5, .5], [.3, .6], [.7, .4]]) { gl.readPixels(w * x | 0, h * y | 0, 4, 4, gl.RGBA, gl.UNSIGNED_BYTE, px); for (let k = 0; k < 64; k += 4) sum += px[k] + px[k + 1] + px[k + 2]; }
        return sum / (3 * 16 * 3 * 255); };
      out.day = lit();
      for (const th of ['night', 'forest', 'mountain', 'desert']) { setTheme(th); out[th] = lit() > .02; }
      return out;
    });
    assert.deepEqual(page.errors, []);
    assert.equal(r.button, false, 'no Look button'); assert.equal(r.slider, true); assert.equal(r.px, false, 'no hard pixels');
    assert.deepEqual(r.names, ['undefined', 'undefined', 'undefined'], 'the other looks are gone');
    assert.deepEqual(r.rows, [640, 1000, 4, 1, true], 'every pixel of the window, with smoothed edges and no dithering');
    assert.ok(r.day > .05, `the picture is lit (${r.day})`);
    assert.ok(r.night && r.forest && r.mountain && r.desert);
    await page.close();
  });

  test('the page is set in one typeface with figures of one width, and so is the text drawn on the cars and over them', async () => {
    const page = await race('classic', [0, 1, 2, 3], 'race');
    const r = await page.evaluate(() => {
      while (state !== 'race') update(STEP);
      say('Red wins!', 'Red +2 (8)'); toast('Blue knocked Green off!', CSS[1]); koCall(0, 1, 1);
      const fam = e => getComputedStyle(e).fontFamily.split(',')[0].trim().replace(/["']/g, ''), els = [...document.querySelectorAll('h1, .tagline, #lobbyNote, button, kbd, .chip b, .chip .num, #big, #small, #toast, #ko b, #ko small, .rc-lbl, h2, th, td, .note')];
      const links = [...document.querySelectorAll('link[rel=stylesheet]')].map(l => l.href).filter(h => /fonts\.googleapis/.test(h));
      return { n: els.length, faces: [...new Set(els.map(fam))], face: FACE.split(',')[0], links, families: links.map(h => (h.match(/family=/g) || []).length),
        figures: [...new Set(els.map(e => getComputedStyle(e).fontVariantNumeric))], css: getComputedStyle(document.documentElement).getPropertyValue('--face').trim() };
    });
    assert.deepEqual(page.errors, []);
    assert.ok(r.n > 20); assert.deepEqual(r.faces, [r.face], 'every kind of text on the page is set in the one face');
    assert.ok(r.css.startsWith(r.face), 'and it is the face the canvas text is drawn in');
    assert.deepEqual(r.families, [1], `one family is asked for (${r.links})`); assert.ok(r.links[0].includes(r.face));
    assert.deepEqual(r.figures, ['tabular-nums'], 'figures have one width everywhere, so clocks and scores stand still');
    await page.close();
  });

  test('a knockout throws a three-line call-out: who did it, the car in its colour and how it went; a second takes its place and it clears by itself', async () => {
    const page = await race('classic', [0, 1, 2, 3], 'race');
    const r = await page.evaluate(() => {
      while (state !== 'race') update(STEP);
      const ko = $('ko'), now = () => ({ lines: [...ko.children].map(e => e.textContent), on: ko.classList.contains('on'), c: ko.style.getPropertyValue('--c'), by: ko.style.getPropertyValue('--by'), shown: getComputedStyle(ko).display !== 'none' });
      const out = { css: CSS, before: now(), sent: [] }, oe = FX.out; FX.out = (...a) => { out.sent.push(a); oe(...a); };
      eliminate(cars[2], false, false); out.behind = now();                                             // dropped off the back of the view
      cars[0].falling = true; cars[0].fellBy = cars[1]; eliminate(cars[0], false, true); out.knocked = now(); // shoved over the edge by Blue
      cars[3].falling = true; cars[3].fellBy = null; eliminate(cars[3], false, true); out.fell = now();   // went over by itself
      FX.out = oe; FX.out(1, 2, -1); out.lives = now();                                                   // what a guest is told in a battle
      for (let k = 0; k < Math.ceil(KOCALL.t / .25) + 1; k++) sync(.25); out.after = now();
      return out;
    });
    assert.deepEqual(page.errors, []);
    assert.equal(r.before.shown, false, 'nothing on the screen before a knockout');
    assert.deepEqual(r.sent, [[2, 0, -1], [0, 1, 1], [3, 1, -1]], 'the seat, how it went and who did it go to every device');
    assert.deepEqual(r.behind.lines, ['Out!', 'Yellow', 'Left behind']); assert.ok(r.behind.on && r.behind.shown); assert.equal(r.behind.c, r.css[2]);
    assert.deepEqual(r.knocked.lines, ['Blue takes out', 'Red', 'Off the edge']); assert.equal(r.knocked.c, r.css[0]); assert.equal(r.knocked.by, r.css[1], 'the top line carries the colour of the car that did it');
    assert.deepEqual(r.fell.lines, ['Out!', 'Green', 'Off the edge']);
    assert.deepEqual(r.lives.lines, ['Out!', 'Blue', 'Out of lives']);
    assert.equal(r.after.on, false, 'it is gone again after a moment');
    await page.close();
  });

  test('the world moves: tree crowns sway and cloud shade drifts over the land by day, not at night or in the rain, and reduced motion keeps both still', async () => {
    const page = await race('classic', [0], 'practice', { 'lr2-theme': 'day' });
    const r = await page.evaluate(() => {
      while (state !== 'race') update(STEP);
      const lit = () => { sync(1 / 60); const gl = renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(4 * 16); let sum = 0;
        for (const [x, y] of [[.5, .5], [.45, .55], [.55, .45]]) { gl.readPixels(w * x | 0, h * y | 0, 4, 4, gl.RGBA, gl.UNSIGNED_BYTE, px); for (let k = 0; k < 64; k += 4) sum += px[k] + px[k + 1] + px[k + 2]; }
        return sum / (3 * 16 * 3 * 255); };
      const crowns = () => { const o = []; scene.traverse(n => { if (n.isInstancedMesh && n.geometry === pineG && n.material.positionNode) o.push(n.count); }); return o.length; };
      const P = shadeGroup.children, out = { n: P.length, S: SHADE, day: { on: shadeGroup.visible, crowns: crowns(), amp: swayU.value.y } };
      const t0 = swayU.value.x, x0 = P[0].position.x, z0 = P[0].position.z; worldTick(2);
      out.moved = { t: swayU.value.x - t0, x: P[0].position.x - x0, z: P[0].position.z - z0 };
      P[1].position.x = SHADE.box - 1; worldTick(1); out.wrapped = P[1].position.x;
      calmView = true; const t1 = swayU.value.x, x1 = P[0].position.x; worldTick(2); out.calm = [swayU.value.x - t1, P[0].position.x - x1]; calmView = false;
      for (const m of P) m.position.set(4000, SHADE.y, 4000); out.clear = lit(); P[0].position.set(camT.x, SHADE.y, camT.z); out.shaded = lit(); // a patch over the cars
      setLook(2, 'rain'); out.rain = { on: shadeGroup.visible, amp: swayU.value.y }; setLook(2, 'clear'); setLook(1, 'night'); out.night = shadeGroup.visible;
      setLook(1, 'day'); setLook(0, 'desert'); out.desert = { on: shadeGroup.visible, crowns: crowns() };
      return out;
    });
    assert.deepEqual(page.errors, []);
    assert.ok(r.n >= 4 && r.day.on, 'patches of cloud shade by day'); assert.ok(r.day.crowns >= 2, 'the crowns of the trees are drawn with the wind in them');
    assert.ok(r.moved.t > 1.5 && Math.abs(r.moved.x - 2 * r.S.wind[0]) < 1e-6 && Math.abs(r.moved.z - 2 * r.S.wind[1]) < 1e-6, 'the wind blows and the shade drifts with it');
    assert.ok(r.wrapped < 0 && r.wrapped > -r.S.box, 'a patch that leaves on one side comes back on the other');
    assert.deepEqual(r.calm, [0, 0], 'with reduced motion nothing moves');
    assert.ok(r.shaded < r.clear * .95 && r.shaded > r.clear * .6, `under a patch the picture is dimmer, not dark (${r.clear} to ${r.shaded})`);
    assert.equal(r.rain.on, false, 'no cloud shade under rain clouds'); assert.ok(r.rain.amp > r.day.amp, 'and more wind in the trees');
    assert.equal(r.night, false, 'none at night');
    assert.deepEqual(r.desert, { on: true, crowns: 0 }, 'a cactus stands stiff');
    await page.close();
  });

  test('a wreck lies the way it landed: crushed where it hit, with the parts and wheels there broken off, rolled onto its wheels, its roof or a side, and whole again when it is put back', async () => {
    const page = await race('classic', [0, 1], 'practice', { 'lr2-theme': 'day' });
    const r = await page.evaluate(() => {
      while (state !== 'race') update(STEP);
      const c = cars[0], m = c.mesh, i = c.idx, out = { dig: WRECK.dig };
      const drop = (rx, ry, rz) => { resetLook(c); c.crashed = false; c.x = PX[i] + NX[i] * (HW[i] + 30); c.z = PZ[i] + NZ[i] * (HW[i] + 30); const g = groundAt(c.x, c.z); c.y = g.y + .5; c.vx = c.vz = 0; c.vy = -12; c.falling = true;
        m.rig.rotation.set(rx, ry, rz); let k = 0; while (!c.crashed && k++ < 300) track(c, STEP);
        m.root.visible = true; wreckStart(m, c); const W = m.wreck, moved = m.panels.reduce((n, p) => { const v = p.geometry.attributes.position.array, r0 = p.geometry.userData.rest; let d = 0; for (let q = 0; q < v.length; q++)d = Math.max(d, Math.abs(v[q] - r0[q])); return Math.max(n, d) }, 0);
        const at = t => { c.crashT = t; wreckPose(m, c); const up = new THREE.Vector3(0, 1, 0).applyQuaternion(m.rig.quaternion), lo = Math.min(...[0, 1, 2, 3, 4, 5, 6, 7].map(n => new THREE.Vector3(n & 1 ? m.size[0] : -m.size[0], n & 2 ? m.hh : 0, n & 4 ? m.size[1] : -m.size[1]).applyQuaternion(m.rig.quaternion).y + m.rig.position.y)); return [+up.y.toFixed(2), +lo.toFixed(2)] };
        return { water: g.water, part: W.part, face: W.face, off: W.off.slice(), hidden: m.pivots.filter(p => !p.visible).length, parts: flying.filter(f => f.own === m).length, moved, hit: at(0), rest: at(5) } };
      out.nose = drop(1.2, 0, 0); out.flat = drop(0, 0, 0); out.side = drop(0, 0, 1.4); out.roof = drop(3, 0, 0); out.tail = drop(-1.2, 0, 0);
      for (let k = 0; k < 400; k++)updateFx(STEP); out.lying = flying.filter(f => f.own === m && f.rest).length; out.flying = flying.filter(f => f.own === m).length;
      resetLook(c); out.back = [m.wreck, m.pivots.every(p => p.visible && p.rotation.z === 0), m.rig.position.y, m.crumple, flying.filter(f => f.own === m).length, m.rig.quaternion.w];
      return out;
    });
    assert.deepEqual(page.errors, []);
    for (const k of ['nose', 'flat', 'side', 'roof', 'tail']) {
      const o = r[k]; assert.equal(o.water, false, 'dropped on land');
      assert.ok(o.moved > .3, `${k}: the body is crushed in (${o.moved.toFixed(2)} m)`);
      assert.ok(o.hidden >= 1 && o.hidden === o.off.length && o.parts >= o.hidden, `${k}: wheels break off and tumble away (${o.hidden} off, ${o.parts} parts)`);
      assert.ok(Math.abs(o.rest[1] + r.dig) < .05, `${k}: it rests on the ground (${o.rest[1]})`);
    }
    assert.deepEqual([r.nose.part, r.flat.part, r.side.part, r.roof.part, r.tail.part], ['nose', 'wheels', 'side', 'roof', 'tail']);
    assert.deepEqual(r.nose.off, [...r.nose.off].sort(), 'wheel numbers'); assert.ok(r.nose.off.length === 2 && r.tail.off.length === 2 && r.nose.off.join() !== r.tail.off.join(), 'the front wheels on the nose, the back ones on the tail');
    assert.ok(r.nose.hit[0] < .5 && r.nose.rest[0] > .98, `on its nose it hits standing up and falls back on its wheels (${r.nose.hit[0]} to ${r.nose.rest[0]})`);
    assert.ok(r.roof.rest[0] < -.98, 'on its roof it stays on its roof'); assert.ok(Math.abs(r.side.rest[0]) < .05, 'on its side it stays on its side'); assert.ok(r.flat.rest[0] > .98);
    assert.ok(r.flying >= 1 && r.lying === r.flying, `the broken parts come to rest on the land (${r.lying} of ${r.flying})`);
    assert.deepEqual(r.back, [null, true, 0, 0, 0, 1], 'put back on the road the car is whole and upright again and its parts are cleared');
    await page.close();
  });

  test('rock stands out of the land: clusters of crags clear of the verge, small mountains that stay back from the road, and a skyline of far ones', async () => {
    const page = await race('classic', [0], 'practice', { 'lr2-theme': 'day' });
    const r = await page.evaluate(() => {
      while (state !== 'race') update(STEP);
      const T = curTrack, gap = (x, z) => { let m = 1e9; for (let i = 0; i < T.n; i++)m = Math.min(m, Math.hypot(x - T.px[i], z - T.pz[i]) - T.hw[i]); return m }, out = {};
      for (const look of ['valley/day/clear', 'forest/day/clear', 'mountain/day/clear', 'desert/day/clear', 'valley/day/snow']) {
        setTheme(look); const R = sceneryGroup.userData.rock, kids = sceneryGroup.children;
        out[look] = { crags: R.crags.length, drawn: kids.filter(o => o.userData.crags).reduce((n, o) => n + o.count, 0), near: Math.min(...R.crags.map(c => gap(c[0], c[2]))),
          peaks: R.peaks.length, tall: Math.max(0, ...R.peaks.map(p => p[3])), steep: Math.max(0, ...R.peaks.map(p => p[3] / (gap(p[0], p[1]) - CRAGS.back))),
          mesh: kids.filter(o => o.userData.peaks).length, skyline: kids.filter(o => o.userData.skyline && !o.material.fog).length };
      }
      return { out, C: CRAGS };
    });
    assert.deepEqual(page.errors, []);
    for (const [look, o] of Object.entries(r.out)) {
      assert.ok(o.crags >= 12 && o.drawn === o.crags, `${look}: crags stand beside the road (${o.crags}, ${o.drawn} drawn)`);
      assert.ok(o.near >= r.C.clear - 1.5, `${look}: none on the verge (${o.near.toFixed(1)} m from the road)`);
      assert.ok(o.peaks >= 1 && o.mesh === 1 && o.tall >= 12, `${look}: small mountains (${o.peaks}, the tallest ${o.tall.toFixed(0)} m)`);
      assert.ok(o.steep <= r.C.slope + .01, `${look}: no mountain stands over the road (${o.steep.toFixed(2)})`);
      assert.equal(o.skyline, 1, `${look}: a skyline that the fog does not hide`);
    }
    assert.ok(r.out['mountain/day/clear'].tall > r.out['valley/day/clear'].tall, 'the mountain scenery has the tall ones');
    await page.close();
  });

  test('the road, the land and the rock carry a surface made in code, tufts and stones lie beside the road', async () => {
    const page = await race('classic', [0], 'practice', { 'lr2-theme': 'day' });
    const r = await page.evaluate(() => {
      while (state !== 'race') update(STEP);
      sync(1 / 60);
      const out = { ok: ground.material.isNodeMaterial === true && !!ground.material.colorNode, names: Object.keys(detailTex).sort(), px: detailTex.grass.image.width, phong: [roadMat, edgeMat, ground.material].every(m => m.isMeshPhongMaterial) };
      const d = detailTex.asphalt.image.data; let lo = 255, hi = 0; for (let i = 3; i < d.length; i += 4) { lo = Math.min(lo, d[i]); hi = Math.max(hi, d[i]); } out.relief = hi - lo;
      const top = () => Object.keys(detailTex).find(k => detailTex[k] === landU.uDetTop.value), litter = () => sceneryGroup.children.filter(o => o.isInstancedMesh && o.geometry === tuftG).reduce((n, o) => n + o.count, 0);
      out.day = [top(), litter()]; out.shineDry = roadU.uDetS.value.y;
      setTheme('desert/day/clear'); out.desert = [top(), litter()];
      setTheme('valley/day/snow'); out.snow = [top(), litter()];
      setTheme('valley/day/rain'); out.shineWet = roadU.uDetS.value.y;
      return out;
    });
    assert.deepEqual(page.errors, []);
    assert.equal(r.ok, true); assert.deepEqual(r.names, ['asphalt', 'dirt', 'grass', 'gravel', 'ice', 'rock', 'sand', 'snow']); assert.equal(r.px, 256);
    assert.ok(r.phong, 'lit per pixel, so the relief shows');
    assert.ok(r.relief > 120, `the asphalt has real relief (${r.relief})`);
    assert.equal(r.day[0], 'grass'); assert.equal(r.desert[0], 'sand'); assert.equal(r.snow[0], 'snow');
    assert.ok(r.day[1] > 500, `tufts beside the road (${r.day[1]})`); assert.ok(r.desert[1] > 0 && r.desert[1] < r.day[1], 'fewer in the desert'); assert.equal(r.snow[1], 0, 'none in the snow');
    assert.ok(r.shineWet > r.shineDry * 2, 'a wet road shines more');
    await page.close();
  });

  test('the road is earth by the look: gravel through grass, dirt in the desert, ice when it snows with grip as on a dry road, and the water knows its depth', async () => {
    const page = await race('classic', [0], 'practice', { 'lr2-theme': 'day' });
    const r = await page.evaluate(() => {
      while (state !== 'race') update(STEP);
      const top = () => Object.keys(detailTex).find(k => detailTex[k] === roadU.uDetTop.value), road = () => trackGroup.children.find(o => o.material === roadMat);
      // how many of the road's corners have the red of a curb
      const red = () => { const c = road().geometry.attributes.color, q = new THREE.Color(0xd93c2e).convertSRGBToLinear(); let n = 0; for (let i = 0; i < c.count; i++) if (Math.abs(c.getX(i) - q.r) + Math.abs(c.getY(i) - q.g) + Math.abs(c.getZ(i) - q.b) < .01) n++; return n / c.count; };
      const out = { soft: softRoad, day: top(), deck: !!road().geometry.attributes.aDeck, redDay: red(), shoulder: shoulderAt(40) !== null };
      setTheme('desert/day/clear'); out.desert = top();
      setTheme('valley/day/snow'); out.snow = top(); out.snowSurf = surfId; out.snowGrip = SURF.grip;
      setTheme('valley/day/ice'); out.ice = top(); out.iceSurf = surfId;
      setTheme('valley/day/clear'); sync(1 / 60);
      const d = depthTex.image.data; let lo = 255, hi = 0; for (let i = 0; i < d.length; i++) { lo = Math.min(lo, d[i]); hi = Math.max(hi, d[i]); }
      out.depth = [lo, hi, d.length === (GROUND_SEG + 1) ** 2]; out.sea = [waterMat.map === null, seaU.uSeaIce.value, seaU.uSeaT.value > 0];
      setTheme('valley/day/snow'); out.seaIce = seaU.uSeaIce.value;
      return out;
    });
    assert.deepEqual(page.errors, []);
    assert.ok(r.soft && r.deck && r.shoulder, 'an earth road with a worn shoulder');
    assert.equal(r.day, 'gravel'); assert.equal(r.desert, 'dirt'); assert.equal(r.ice, 'ice');
    assert.equal(r.snow, 'ice', 'the road looks icy when it snows'); assert.equal(r.snowSurf, 'dry'); assert.equal(r.snowGrip, 1, 'and grips as ever');
    assert.equal(r.iceSurf, 'ice');
    assert.ok(r.redDay < .04, `curbs only in corners (${(r.redDay * 100).toFixed(1)}% of the road)`);
    assert.ok(r.depth[0] === 0 && r.depth[1] > 100 && r.depth[2], `the water has land above it and depth below (${r.depth})`);
    assert.ok(r.sea[0] && r.sea[1] === 0 && r.sea[2], 'the water draws itself from the depth, and moves'); assert.equal(r.seaIce, 1, 'ice plates when it snows');
    await page.close();
  });

  test('the light is warm where the sun lands and violet in the shade, from the sun alone, and bushes and round trees are balls of leaf cards with two tones, turned to autumn colours in the forest', async () => {
    const page = await race('classic', [0], 'practice', { 'lr2-theme': 'forest/day/clear' });
    const r = await page.evaluate(() => {
      const out = {}, rgb = c => [c.r, c.g, c.b];
      for (const look of ['forest/day/clear', 'day', 'winter', 'night', 'valley/day/rain']) { applyTheme(look); out[look] = { light: rgb(twoLightU.value), shade: rgb(twoShadeU.value), lights: scene.children.filter(o => o.isLight && !o.isSpotLight && !o.isPointLight).length }; }
      const col = g => { const c = g.attributes.color; let lo = 9, hi = 0; for (let i = 0; i < c.count; i++) { const v = c.getX(i) + c.getY(i); lo = Math.min(lo, v); hi = Math.max(hi, v); } return { lo, hi, n: g.attributes.position.count, uv: !!g.attributes.uv }; };
      out.bush = col(bushG); out.tree = col(roundTreeG); out.fogs = FOGS;
      applyTheme('forest/day/clear'); const lm = leafMat(LEAF.fall[0]); out.leaf = [lm.alphaTest > 0, lm.map === leafTex, lm.side === THREE.DoubleSide, !!lm.positionNode];
      const crowns = new Set(); scene.traverse(o => { if (o.isInstancedMesh && o.geometry === roundTreeG && o.count) crowns.add(o.material.color.getHex()); }); out.hues = crowns.size;
      return out;
    });
    for (const look of ['forest/day/clear', 'day', 'winter', 'night', 'valley/day/rain']) {
      const l = r[look];
      assert.ok(l.shade[2] > l.shade[0] && l.shade[2] > l.shade[1], `${look}: the shade is violet (${l.shade.map(v => v.toFixed(2))})`);
      assert.ok(l.light[0] + l.light[1] + l.light[2] > (l.shade[0] + l.shade[1] + l.shade[2]) * 1.5, `${look}: the light is well above the shade`);
      assert.equal(l.lights, 1, `${look}: the sun is the one light over everything (no sky light, no rim light)`);
    }
    for (const look of ['forest/day/clear', 'day', 'winter']) assert.ok(r[look].light[0] > r[look].light[2] * 1.3, `${look}: the sun is warm`);
    for (const g of [r.bush, r.tree]) assert.ok(g.hi > g.lo * 1.5 && g.n > 200 && g.uv, 'a crown runs from shade to sun over many leaf cards');
    assert.deepEqual(r.leaf, [true, true, true, true], 'what is not leaf on a card is cut away, and the crown sways');
    assert.equal(r.hues, 3, 'a forest has crowns in three colours');
    assert.ok(r.fogs[0] >= 60 && r.fogs[1] > r.fogs[0] + 150, 'haze starts well behind the cars');
    await page.close();
  });

  test('leaves fall where trees are leafy, lie, and fly up when a car passes; wind streaks blow by; an earth road is dusty under a fast car and a car on the land leaves wheel marks', async () => {
    const page = await race('classic', [0], 'practice', { 'lr2-theme': 'forest/day/clear' });
    const r = await page.evaluate(() => {
      while (state !== 'race') update(STEP);
      const out = {}, c = cars[0], tick = n => { for (let k = 0; k < n; k++) { swayU.value.x += 1 / 30; airTick(1 / 30, c.x, c.z); } };
      calmView = false; sync(1 / 60);
      out.forest = leafCount(); tick(600);
      const live = leaves.slice(0, leafIM.count);
      out.rest = live.filter(l => l.rest).length; out.air = live.length - out.rest;
      out.near = live.every(l => Math.abs(l.x - c.x) <= AIR.leaves.box[0] + 3 && Math.abs(l.z - c.z) <= AIR.leaves.box[0] + 3);
      out.wind = 0; for (let k = 0; k < 300; k++) { tick(1); out.wind = Math.max(out.wind, windLines.filter(w => w.m.visible).length); }
      // a leaf lying beside a passing car is thrown up
      const l = leaves.find(l => l.rest) || leaves[0]; l.rest = true; l.lie = 99; l.x = c.x + 1; l.z = c.z; l.y = c.gy; c.vx = 20; c.vz = 0; tick(1); out.kicked = !l.rest && l.vy > 0;
      c.vx = 0;
      // dust on the earth road, in the road's tone and not the verge's
      const idx = 260; c.x = PX[idx]; c.z = PZ[idx]; c.y = c.gy = PY[idx]; c.idx = idx; c.h = Math.atan2(TX[idx], TZ[idx]); c.vf = 30; c.vx = TX[idx] * 30; c.vz = TZ[idx] * 30; c.grit = c.rough = c.land = false;
      const tone = hexMix(dustHex(), ...AIR.dust.tone); let n = 0; const was = puff; puff = (...a) => { if (a[3] === tone) n++; return was(...a); };
      for (let k = 0; k < 60; k++) sync(1 / 60); out.dust = n; out.soft = softRoad;
      n = 0; setLook(2, 'rain'); for (let k = 0; k < 30; k++) sync(1 / 60); out.wetDust = n; puff = was;
      setLook(2, 'clear');
      // wheel marks on the land
      const n0 = skN; c.land = true; c.slip = 0; c.slickT = 0; for (let k = 0; k < 6; k++) { c.x += TX[idx] * .5; c.z += TZ[idx] * .5; sync(1 / 60); } out.marks = skN - n0;
      applyTheme('desert/day/clear'); out.desert = leafCount(); applyTheme('winter'); out.winter = leafCount(); applyTheme('day'); out.valley = leafCount();
      calmView = true; out.calm = leafCount(); calmView = false;
      return out;
    });
    assert.ok(r.forest === 150 && r.valley === 60 && r.desert === 0 && r.winter === 0 && r.calm === 0, `leaves by look (${JSON.stringify([r.forest, r.valley, r.desert, r.winter, r.calm])})`);
    assert.ok(r.rest > 20 && r.air > 20 && r.near, `some leaves lie and some fall, all around the view (${r.rest} lie, ${r.air} fall)`);
    assert.ok(r.wind >= 1 && r.wind <= 4, `wind streaks blow by (${r.wind})`);
    assert.ok(r.kicked, 'a passing car throws a lying leaf up');
    assert.ok(r.soft && r.dust > 3 && r.wetDust === 0, `an earth road is dusty when dry and not when wet (${r.dust}, ${r.wetDust})`);
    assert.ok(r.marks >= 6, `a car on the land leaves wheel marks (${r.marks})`);
    await page.close();
  });

  test('the frame budget: a smaller shadow map, no smoothing at two device pixels, and a frame counter that can be switched on', async () => {
    const page = await race('classic', [0], 'practice', { 'lr2-theme': 'day' });
    const r = await page.evaluate(() => {
      while (state !== 'race') update(STEP);
      const out = { lite: LITE, shadow: sun.shadow.mapSize.x, Q: QUALITY, aa: renderer.samples > 0, dpr: window.devicePixelRatio };
      sync(1 / 60);
      out.off = [$('fps').hidden, FPS.on, renderer.info.autoReset];
      $('fpsb').click(); out.on = [$('fps').hidden, FPS.on, renderer.info.autoReset, $('fpsb').getAttribute('aria-pressed')];
      sync(1 / 60); for (let k = 0; k < 40; k++) fpsTick(16); out.text = $('fps').textContent; out.calls = renderer.info.render.calls;
      dispatchEvent(new KeyboardEvent('keydown', { code: 'F3' })); out.again = [$('fps').hidden, FPS.on, renderer.info.autoReset];
      return out;
    });
    assert.ok(r.shadow === r.Q.shadow[r.lite ? 1 : 0] && r.Q.shadow[0] <= 2048 && r.Q.shadow[1] <= 1024, `the shadow map is ${r.shadow} px`);
    assert.equal(r.aa, r.dpr < r.Q.smoothBelow, 'edges are smoothed only below two device pixels a pixel');
    assert.deepEqual(r.off, [true, false, true], 'the counter is off to begin with');
    assert.deepEqual(r.on, [false, true, false, 'true'], 'the FPS button switches it on');
    assert.match(r.text, /^\d+ fps  worst \d+ ms\n\d+ draws  \d+k tris/, `it shows frames, the worst frame and what was drawn (${JSON.stringify(r.text)})`);
    assert.deepEqual(r.again, [true, false, true], 'F3 switches it off again');
    await page.close();
  });

  test('a frame stays inside its draw budget: a wheel and its brake are one mesh each, only the large body shapes have a silhouette, the clouds are one mesh', async () => {
    const page = await race('ridge', [0, 1, 2, 3], 'race', { 'lr2-theme': 'forest/day/clear' });
    const r = await page.evaluate(() => {
      while (state !== 'race') update(STEP);
      for (let k = 0; k < 120; k++) update(STEP);
      renderer.info.autoReset = false; renderer.info.reset(); sync(1 / 60);
      const m = cars[0].mesh, n = o => { let k = 0; o.traverse(q => { if (q.isMesh && !q.userData.sil) k++; }); return k; };
      let car = 0; m.root.traverse(o => { if (o.isMesh) { let v = true; for (let p = o; p; p = p.parent) if (!p.visible) v = false; if (v) car++; } });
      return { calls: renderer.info.render.calls, wheel: n(m.wheels[0]), pivot: n(m.pivots[0]), sil: m.sil.length, car, clouds: cloudGroup.children.length, tones: m.wheels[0].children[0].geometry.attributes.color.array.slice(0, 3).join() !== m.wheels[0].children[0].geometry.attributes.color.array.slice(-3).join(), cars: cars.length };
    });
    assert.equal(r.cars, 4);
    assert.ok(r.wheel === 1 && r.pivot === 2 && r.tones, `a wheel is one mesh in several tones and its brake another (${r.wheel}, ${r.pivot})`);
    assert.ok(r.sil >= 3 && r.sil <= 10, `only the large shapes have a silhouette (${r.sil})`);
    assert.ok(r.car <= 50, `a car is at most 50 draws (${r.car})`);
    assert.equal(r.clouds, 1, 'the clouds are one mesh');
    assert.ok(r.calls < 330, `a frame with four cars on Ridge is under 330 draw calls (${r.calls})`);
    await page.close();
  });

  test('grass lies flat where a wheel pressed it, stands up again, and a new track starts with none pressed', async () => {
    const page = await race('classic', [0], 'practice', { 'lr2-theme': 'day' });
    const r = await page.evaluate(() => {
      while (state !== 'race') update(STEP);
      const d = grassT.image.data, P = PRESS.px, at = (x, z) => d[((Math.floor(z * P / PRESS.span) % P + P) % P) * P + (Math.floor(x * P / PRESS.span) % P + P) % P], out = {};
      out.fresh = [at(30, 40), tracksLow, grassU.uGT.value === grassT];
      grassPress(30, 40); out.pressed = [at(30, 40), at(30 + PRESS.r * 3, 40), tracksLow];
      grassRise(PRESS.back / 2); out.half = at(30, 40);
      grassRise(PRESS.back); out.up = [at(30, 40), tracksLow];
      grassPress(-500, 700.5); out.far = at(-500, 700.5); // anywhere on the land, the picture repeats
      grassRoad(curTrack); out.cleared = [at(-500, 700.5), tracksLow];
      return out;
    });
    assert.deepEqual(r.fresh, [255, false, true]);
    assert.ok(r.pressed[0] < 255 * .2 && r.pressed[1] === 255 && r.pressed[2], `a wheel presses only the grass under it (${r.pressed})`);
    assert.ok(r.half > r.pressed[0] + 80 && r.half < 255, `half way up after half the time (${r.half})`);
    assert.deepEqual(r.up, [255, false]); assert.ok(r.far < 100, `pressed far from the middle too (${r.far})`); assert.deepEqual(r.cleared, [255, false]);
    await page.close();
  });

  test('flowers stand in the grass in clusters as one mesh, off the road, and not in the desert or the snow', async () => {
    const page = await race('classic', [0], 'practice', { 'lr2-theme': 'day' });
    const r = await page.evaluate(() => {
      while (state !== 'race') update(STEP);
      const fl = () => sceneryGroup.children.filter(o => o.userData.flowers), out = {}, m = new THREE.Matrix4(), v = new THREE.Vector3();
      const f = fl(); out.meshes = f.length; out.count = f[0].count; out.geo = f[0].geometry === flowerG; let onRoad = 0;
      for (let k = 0; k < f[0].count; k++) { f[0].getMatrixAt(k, m); v.setFromMatrixPosition(m); let best = 1e9, bi = 0; for (let i = 0; i < PX.length; i++) { const d = Math.hypot(v.x - PX[i], v.z - PZ[i]); if (d < best) { best = d; bi = i; } } if (best < HW[bi] + 1) onRoad++; }
      out.onRoad = onRoad;
      setTheme('desert/day/clear'); out.desert = fl().length; setTheme('valley/day/snow'); out.snow = fl().length;
      return out;
    });
    assert.equal(r.meshes, 1); assert.ok(r.geo && r.count > 400 && r.count <= 3000, `clusters of flowers (${r.count})`);
    assert.equal(r.onRoad, 0, 'none stands on the road'); assert.deepEqual([r.desert, r.snow], [0, 0]);
    await page.close();
  });

  test('the game runs on the WebGPU renderer, with WebGL 2 where a browser has no WebGPU: it starts, drives a race and draws frames without an error, and there is no other engine or Engine button', async () => {
    const page = await openGame(browser, server.url + '/', { store: { 'lr2-mode': 'race', 'lr2-track': 'ridge', 'lr2-theme': 'forest/day/clear' } });
    const r = await page.evaluate(() => {
      slots = [0, 1, 2].map((car, k) => ({ src: 'cpu' + k, car, mode: 'turn' })); startMatch();
      while (state !== 'race') update(STEP);
      for (let k = 0; k < 90; k++) update(STEP);
      sync(1 / 60); sync(1 / 60);
      return { gpu: !document.getElementById('gpub'), kind: renderer.isWebGPURenderer === true, backend: renderer.backend.isWebGPUBackend ? 'webgpu' : 'webgl2', state, sun: [sun._lux > 0, Math.abs(sun.intensity / sun._lux - Math.PI) < 1e-6], thumbs: document.querySelectorAll('img[src^="data:image/png"]').length };
    });
    assert.deepEqual(page.errors, []);
    assert.ok(r.gpu && r.kind && ['webgpu', 'webgl2'].includes(r.backend), `the WebGPU renderer, on ${r.backend}`);
    assert.equal(r.state, 'race');
    assert.deepEqual(r.sun, [true, true], 'lamps keep the strength the game was tuned on');
    await page.close();
  });

  test('a plain sheet is shaded by the two-tone light (the light colour where the sun lands, the shade colour where it does not, a soft turn between), lamps add their light, a material can stand in its own shade or lift it, a thing at the level of the water is white, there is no tone curve, haze has the colours meant and runs across the picture, and the ground is coated', async () => {
    const shade = () => {
      const home = [sun.position.clone(), sun.target.position.clone()], aim = (x, y) => { sun.position.set(x, y, 0); sun.target.position.set(0, 0, 0); };
      twoLightU.value.setRGB(.8, .8, .8); twoShadeU.value.setRGB(.2, .2, .2);
      const cases = {
        shade: sc => { aim(0, -10); sc.add(sun, sun.target); }, // the sun from below: all shade
        noon: sc => { aim(0, 10); sc.add(sun, sun.target); },
        lifted: sc => { aim(0, -10); sc.add(sun, sun.target); const m = new THREE.MeshLambertNodeMaterial({ color: new THREE.Color(.5, .5, .5) }); m.shadeFloor = .5; return m; }, // all shade, lifted half way to the light (water)
        waterline: sc => { aim(0, 10); sc.add(sun, sun.target); waterYU.value = 0; }, // standing at the water's level: the white line
        shaded: sc => { aim(0, 10); sc.add(sun, sun.target); const m = new THREE.MeshLambertNodeMaterial({ color: new THREE.Color(.5, .5, .5) }); m.shadeNode = THREE.TSL.float(1); return m; }, // in the sun, but in its own shade (grass)
        slant: sc => { aim(Math.sqrt(3) * 10, 10); sc.add(sun, sun.target); },
        spot: sc => { twoShadeU.value.setRGB(0, 0, 0); const d = new THREE.SpotLight(0xffffff, 2.4, 46, .5, .55, 1); d.position.set(0, 8, 0); d.target.position.set(3, 0, 0); sc.add(d, d.target); },
        sprite: sc => { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(.6, .3, .1) }); return m; },
        shiny: sc => { twoShadeU.value.setRGB(.2, .2, .2); aim(0, 10); sc.add(sun, sun.target); return new THREE.MeshPhongMaterial({ color: new THREE.Color(.5, .5, .5), specular: new THREE.Color(.3, .3, .3), shininess: 20 }); },
        haze: sc => { aim(0, -10); sc.add(sun, sun.target); sc.fog = new THREE.Fog(0xffffff, 1, 19); hazeAU.value.setRGB(.5, .3, .1); hazeBU.value.setRGB(.5, .3, .1); },
        across: sc => { aim(0, -10); sc.add(sun, sun.target); sc.fog = new THREE.Fog(0xffffff, 1, 2); hazeAU.value.setRGB(1, 0, 0); hazeBU.value.setRGB(0, 0, 1); },
      };
      const out = {}, cv = document.createElement('canvas'); cv.width = cv.height = 8; const g = cv.getContext('2d', { willReadFrequently: true });
      for (const k in cases) {
        waterYU.value = -999; // no water, but where a case puts it
        const sc = new THREE.Scene(), geo = new THREE.PlaneGeometry(100, 100); geo.rotateX(-Math.PI / 2);
        const m = cases[k](sc) || new THREE.MeshLambertMaterial({ color: new THREE.Color(.5, .5, .5) });
        sc.add(new THREE.Mesh(geo, m)); const cam = new THREE.PerspectiveCamera(50, 1, .1, 100); cam.position.set(0, 10, 0); cam.lookAt(0, 0, 0);
        renderer.setViewport(0, 0, innerWidth, innerHeight); renderer.setScissorTest(false); renderer.render(sc, cam);
        const W = renderer.domElement.width, H = renderer.domElement.height;
        out[k] = (k === 'across' ? [[.03, .03], [.97, .97]] : [[.5, .5], [.62, .5]]).map(([x, y]) => { g.drawImage(renderer.domElement, Math.round(W * x), Math.round(H * y), 1, 1, 0, 0, 1, 1); return [...g.getImageData(0, 0, 1, 1).data].slice(0, 3); });
      }
      scene.add(sun, sun.target); sun.position.copy(home[0]); sun.target.position.copy(home[1]); applyTheme(themeId);
      return out;
    };
    // a grey of .5 under a light of .8 and a shade of .2: in the shade .5 x .2; the sun straight above, .5 x .8; the sun
    // 60 degrees over, .5 x (.2 + .6 x smoothstep(-.25, 1, .5)); each through the sRGB curve only. The spot lamp and the shine
    // are as drawn when the tone curve went. Haze: half way, laid over the shade grey.
    const g = v => Math.round(255 * (v <= .0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - .055)), t = .6, ss = t * t * (3 - 2 * t);
    const a = { shade: [[g(.1), g(.1), g(.1)]], shaded: [[g(.1), g(.1), g(.1)]], lifted: [[g(.25), g(.25), g(.25)]], waterline: [[255, 255, 255]], noon: [[g(.4), g(.4), g(.4)]], slant: [[g(.5 * (.2 + .6 * ss)), g(.5 * (.2 + .6 * ss)), g(.5 * (.2 + .6 * ss))]], sprite: [[203, 149, 89], [203, 149, 89]],
      haze: [[Math.round((g(.1) + 127.5) / 2), Math.round((g(.1) + 76.5) / 2), Math.round((g(.1) + 25.5) / 2)]] };
    const page = await openGame(browser, server.url + '/'), b = await page.evaluate(shade);
    if (process.env.LR_SHOW) console.log('SHADES ' + JSON.stringify(b));
    for (const k in a) for (let i = 0; i < a[k].length; i++) for (let c = 0; c < 3; c++) assert.ok(Math.abs(a[k][i][c] - b[k][i][c]) <= 3, `${k}: meant ${a[k][i]}, drawn ${b[k][i]}`);
    assert.ok(b.spot[1][0] > b.spot[0][0] + 8 && b.spot[0][0] > 120, `a spot lamp lights its pool, brightest toward its target (${b.spot})`);
    assert.ok(b.shiny[0][0] > g(.4) + 6, `paint shines in the sun (${b.shiny[0]})`);
    assert.ok(b.across[0][0] > 200 && b.across[0][2] < 60 && b.across[1][2] > 200 && b.across[1][0] < 60, `the haze runs from its first colour in the top left corner to its second across the picture (${b.across})`);
    const r = await page.evaluate(() => ({ ground: [ground.material.isNodeMaterial === true, !!ground.material.colorNode, !!ground.material.normalNode], road: roadMat.isNodeMaterial === true }));
    assert.deepEqual(r, { ground: [true, true, true], road: true });
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  test('the finish: the picture is kept in half floats, what is brighter than white glows, the top and bottom are a little out of focus, the haze starts behind the cars, the sky is the haze, cars take shadows and rocks cast them', async () => {
    const page = await race('classic', [0, 1], 'race', { 'lr2-theme': 'forest/day/clear' });
    const r = await page.evaluate(() => {
      calmView = true; // no camera shake between the two frames compared below
      while (state !== 'race') update(STEP);
      for (let i = 0; i < 120; i++) update(STEP);
      sync(1 / 60);
      const v = new THREE.Vector3(camT.x, camT.y, camT.z).applyMatrix4(camera.matrixWorldInverse);
      const out = { half: rt.texture.type === THREE.HalfFloatType, aim: -v.z, near: scene.fog.near, far: scene.fog.far,
        across: hazeAU.value.getHex() !== hazeBU.value.getHex(), sky: scene.children.some(o => o.isMesh && o.geometry === skyGeo && o.material.fog === true),
        blur: [BLUR.on === !LITE, BLUR.amount > 0, BLUR.from < BLUR.to], soft: sun.shadow.radius,
        cars: cars.map(c => { let n = 0, all = 0; c.mesh.body.traverse(o => { if (o.isMesh && !o.userData.sil) { all++; if (o.receiveShadow) n++; } }); return n === all && all > 3; }),
        rocks: sceneryGroup.children.filter(o => o.userData.rocks && o.count).map(o => o.castShadow) };
      // a lamp brighter than white just above the aim point: the pixels around it are lit with the glow on, not with it off
      const R = 1.2, ball = new THREE.Mesh(new THREE.SphereGeometry(R, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 6, 6), fog: false }));
      ball.position.set(camT.x, camT.y + 3, camT.z); scene.add(ball);
      const el = renderer.domElement, W = el.width, H = el.height, cv = document.createElement('canvas'); cv.width = cv.height = 1; const g = cv.getContext('2d', { willReadFrequently: true });
      const at = p => { const q = p.clone().project(camera); return [(q.x * .5 + .5) * W, (-q.y * .5 + .5) * H]; };
      const c0 = at(ball.position), side = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0), r = Math.hypot(...at(ball.position.clone().addScaledVector(side, R)).map((x, i) => x - c0[i]));
      const read = k => { g.drawImage(el, Math.round(c0[0] + r * k), Math.round(c0[1]), 1, 1, 0, 0, 1, 1); const d = g.getImageData(0, 0, 1, 1).data; return d[0] + d[1] + d[2]; };
      const frame = s => { GLOW.node.strength.value = s; sync(0); return [1.6, 2.4, 12].map(read); };
      out.glow = { on: frame(GLOW.strength), off: frame(0), r };
      GLOW.node.strength.value = GLOW.strength; scene.remove(ball);
      return out;
    });
    assert.ok(r.half, 'the picture is drawn into half floats');
    assert.ok(r.near > r.aim * 1.1 && r.far > r.near * 1.5, `the haze starts behind the cars (${r.near.toFixed(0)} to ${r.far.toFixed(0)}, the cars ${r.aim.toFixed(0)} away)`);
    assert.ok(r.across && r.sky, 'the haze runs between two colours, and the sky is drawn in it');
    assert.deepEqual(r.blur, [true, true, true]);
    assert.ok(r.soft >= 1, `shadow edges are softened (${r.soft})`);
    assert.deepEqual(r.cars, [true, true], 'every part of a car body takes shadows');
    assert.ok(r.rocks.length && r.rocks.every(Boolean), 'rocks cast shadows');
    if (process.env.LR_SHOW) console.log('GLOW ' + JSON.stringify(r.glow) + ' HAZE ' + JSON.stringify([r.aim, r.near, r.far]));
    const { on, off } = r.glow;
    assert.ok(on[0] > off[0] + 12 && on[1] > off[1] + 4, `a lamp brighter than white glows (${on} with the glow, ${off} without; ${r.glow.r.toFixed(1)} pixels across)`);
    assert.ok(Math.abs(on[2] - off[2]) < 6, `and the glow stays near it (${on[2]}, ${off[2]})`);
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  test('leaves thin out round a car behind a crown, and only there, so trees can stand closer to the road', async () => {
    const page = await race('classic', [0, 1], 'race', { 'lr2-theme': 'forest/day/clear' });
    const r = await page.evaluate(() => {
      calmView = true;
      while (state !== 'race') update(STEP);
      const t = TREES.find(t => t.o.alive), out = { sight: Infinity };
      for (const k of cars) { k.x = t.x + 3; k.z = t.z + 3; k.y = k.gy = t.y; k.vx = k.vz = 0; }
      leader = cars[0]; camT.set(t.x, t.y, t.z); sync(0);
      // how near the road the trees stand now (from the road's edge)
      for (const u of TREES) for (let i = 0; i < PX.length; i += 3) out.sight = Math.min(out.sight, Math.hypot(u.x - PX[i], u.z - PZ[i]) - HW[i]);
      const el = renderer.domElement, W = el.width, H = el.height, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d', { willReadFrequently: true });
      const shot = on => { PEEK.on = on; sync(0); g.drawImage(el, 0, 0); return g.getImageData(0, 0, W, H).data; };
      const a = shot(true), p = peekU.array[0].clone(), cx = p.x * W, cy = p.y * H, R = p.z * H;
      out.entry = [p.z > 0, p.w > 0, peekU.array.filter(v => v.w > 0).length];
      const b = shot(false); PEEK.on = true;
      let near = 0, far = 0;
      for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) { const i = (y * W + x) * 4, d = Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
        if (d > 24) { if (Math.hypot(x - cx, y - cy) < R * 1.05) near++; else far++; } }
      out.near = near; out.far = far;
      return out;
    });
    if (process.env.LR_SHOW) console.log('PEEK ' + JSON.stringify(r));
    assert.deepEqual(r.entry, [true, true, 2], 'each car in the race is known to the leaves');
    assert.ok(r.near > 40, `leaves round the cars are thinned (${r.near} pixels changed)`);
    assert.ok(r.far < r.near / 10, `and nothing else changes (${r.far} pixels further out)`);
    assert.ok(r.sight > 10 && r.sight < 20, `trees stand from about 12 m off the road (${r.sight.toFixed(1)} m)`);
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  test('the pieces of the picture are in place as node materials: grass, swaying trees, water, glossy paint, snow as squares, and a car under a bridge shows as a silhouette only where it is hidden', async () => {
    const page = await openGame(browser, server.url + '/', { store: { 'lr2-mode': 'race', 'lr2-track': 'classic', 'lr2-theme': 'forest/day/clear' } });
    const r = await page.evaluate(() => {
      slots = [0, 1].map((car, k) => ({ src: 'cpu' + k, car, mode: 'turn' })); startMatch(); __game.sim(3.5);
      const cv = document.createElement('canvas'), g = cv.getContext('2d', { willReadFrequently: true }), el = renderer.domElement;
      const grab = () => { cv.width = el.width; cv.height = el.height; g.drawImage(el, 0, 0); return g.getImageData(0, 0, cv.width, cv.height).data; };
      const [a, b] = cars, body = a.mesh.root.getObjectByProperty('isMesh', true);
      let paint = null; a.mesh.root.traverse(o => { if (o.material && o.material.isNodeMaterial && o.material.hasOwnProperty('setupLighting')) paint = o.material; });
      const out = { grass: grassField && grassField.material.isNodeMaterial === true && !!grassField.material.positionNode, water: waterMat.isNodeMaterial === true && !!waterMat.colorNode,
        leaf: !!leafMat(0x336633).positionNode, sway: !!swayMat(0x335533).positionNode, paint: !!paint && paint.stencilWrite === true, snow: snow.isSprite === true && snow.count === SNOW && snow.material.isPointsNodeMaterial === true, stars: stars.isSprite === true };
      // in the open: the silhouette changes nothing
      place(a, 200, 0); leader = a; camT.set(a.x, a.gy, a.z); camD = 50; update(STEP); sync(1 / 60); b.mesh.root.visible = false;
      const shot = on => { a.mesh.sil.forEach(q => q.visible = on); renderer.render(scene, camera); return grab(); };
      { const x = shot(true), y = shot(false); let d = 0; for (let k = 0; k < x.length; k += 4) if (Math.abs(x[k] - y[k]) > 8) d++; out.open = d; }
      // under a bridge deck: it shows through in the car's colour
      const cx = CROSSINGS.find(c => c.bridge), low = BRIDGE[cx.ci] ? cx.cj : cx.ci;
      place(a, low, 0); place(b, low - 30, 0); camT.set(a.x, a.gy, a.z); camD = 50; update(STEP); sync(1 / 60);
      const at = on => { const d = shot(on), v = new THREE.Vector3(a.x, a.y + .8, a.z).project(camera), i = (Math.round((.5 - v.y * .5) * el.height) * el.width + Math.round((v.x * .5 + .5) * el.width)) * 4; return [d[i], d[i + 1], d[i + 2]]; };
      out.under = at(true); out.hidden = at(false); out.deck = deckAt(a.x, a.z, a.gy + 2, a.gy + 60) >= 0;
      return out;
    });
    assert.deepEqual([r.grass, r.water, r.leaf, r.sway, r.paint, r.snow, r.stars], [true, true, true, true, true, true, true], JSON.stringify(r));
    assert.ok(r.open < 30, 'the stencil keeps the silhouette off the visible car: ' + r.open + ' pixels changed');
    assert.ok(r.deck && r.under[0] > r.hidden[0] + 40, 'under the deck the car shows up red: ' + JSON.stringify(r));
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  test('the picture is the right way up and has the colours the game was tuned on', async () => {
    const page = await openGame(browser, server.url + '/', { store: { 'lr2-mode': 'race', 'lr2-track': 'ridge', 'lr2-theme': 'forest/day/clear' } });
    const b = await page.evaluate(() => {
      // the lobby's wide view, as the mean colour of nine bands from top to bottom: land, water, land
      sync(1 / 60); sync(1 / 60);
      const el = renderer.domElement, cv = document.createElement('canvas'); cv.width = 16; cv.height = 9; const g = cv.getContext('2d', { willReadFrequently: true });
      g.drawImage(el, 0, 0, 16, 9); const d = g.getImageData(0, 0, 16, 9).data, rows = [];
      for (let y = 0; y < 9; y++) { const c = [0, 0, 0]; for (let x = 0; x < 16; x++) for (let k = 0; k < 3; k++) c[k] += d[(y * 16 + x) * 4 + k] / 16; rows.push(c); }
      return rows;
    });
    // what the game draws there since its light became two-toned, its haze runs across the picture and its lens is long; LR_SHOW=1 prints the bands as drawn
    const a = [[136, 102, 108], [160, 127, 65], [112, 135, 126], [51, 99, 104], [125, 101, 85], [168, 97, 77], [186, 100, 66], [111, 66, 82], [99, 82, 81]];
    if (process.env.LR_SHOW) console.log('ROWS ' + JSON.stringify(b.map(r => r.map(Math.round))));
    let d = 0, flip = 0;
    for (let y = 0; y < 9; y++) for (let c = 0; c < 3; c++) { d += Math.abs(a[y][c] - b[y][c]) / 27; flip += Math.abs(a[8 - y][c] - b[y][c]) / 27; }
    assert.ok(d < 8, `nearly the picture meant (mean difference ${d.toFixed(1)} of 255)`);
    assert.ok(flip > d * 2 && flip > 20, `and not upside down (${flip.toFixed(1)} against ${d.toFixed(1)})`);
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  test('the game starts with a long lens from farther away that frames the same road at the aim point as the wide one the Lens button switches to, and who is out does not depend on it', async () => {
    const page = await race('classic', [0, 1], 'race', { 'lr2-theme': 'day' });
    const r = await page.evaluate(() => {
      while (state !== 'race') update(STEP);
      const out = {}, half = () => { sync(1 / 60); const d = camera.position.distanceTo(new THREE.Vector3(camT.x, camT.y, camT.z)); return { d, w: d * Math.tan(camera.fov / 2 * Math.PI / 180), fov: camera.fov }; };
      out.start = [LENS.id, $('lensb').textContent]; out.long = half(); out.outLong = outAt(cars[1]);
      $('lensb').click(); out.id = [LENS.id, $('lensb').textContent, store.get('lr2-lens')]; out.wide = half(); out.outWide = outAt(cars[1]);
      $('lensb').click(); out.back = [LENS.id, camera.fov];
      return out;
    });
    assert.deepEqual(r.start, ['long', 'Lens: Long'], 'the game starts with the long lens'); assert.deepEqual(r.id, ['wide', 'Lens: Wide', 'wide']);
    assert.ok(r.long.fov < r.wide.fov - 15 && r.long.d > r.wide.d * 1.5, `the long lens is narrower and farther away (${r.long.fov} degrees at ${r.long.d.toFixed(0)} m, wide ${r.wide.fov} at ${r.wide.d.toFixed(0)} m)`);
    assert.ok(Math.abs(r.long.w / r.wide.w - 1) < .03, `both frame the same height at the aim point (${r.long.w.toFixed(1)}, ${r.wide.w.toFixed(1)})`);
    assert.equal(r.outLong, r.outWide, 'the distance that puts a car out is the same');
    assert.deepEqual(r.back, ['long', 36]);
    await page.close();
  });

  test('grass stands in a field that follows the view, off the road and only where the land is green; a dry land has barrel cactus, shrubs and slab rock', async () => {
    const page = await race('classic', [0], 'practice', { 'lr2-theme': 'day' });
    const r = await page.evaluate(() => {
      while (state !== 'race') update(STEP);
      sync(1 / 60);
      const P = GRASS.px, at = (x, z) => grassM.image.data[Math.round((z / GROUND_SIZE + .5) * P - .5) * P + Math.round((x / GROUND_SIZE + .5) * P - .5)];
      const grow = () => { const d = grassH.image.data; let n = 0; for (let i = 2; i < d.length; i += 4) if (d[i]) n++; return n; };
      const count = g => sceneryGroup.children.filter(o => o.isInstancedMesh && o.geometry === g).reduce((n, o) => n + o.count, 0);
      const out = { field: !!grassField, blades: grassField.geometry.attributes.position.count / 3, on: grassField.visible, road: at(PX[60], PZ[60]), far: grassM.image.data.reduce((n, v) => n + (v === 255), 0) / P / P,
        centre: [grassU.uGP.value.x - camT.x, grassU.uGP.value.y - camT.z], green: grow(), dayDry: [count(barrelG), count(slabG)] };
      out.shade = [!!grassField.material.shadeNode, !!ground.material.shadeNode, grassU.uGW.value.y];
      setTheme('forest/day/clear'); sync(1 / 60); out.forest = grow();
      setTheme('valley/day/snow'); sync(1 / 60); out.snow = [grow(), grassField.visible];
      setTheme('desert/day/clear'); sync(1 / 60); out.desert = [grow(), grassField.visible, count(barrelG), count(slabG)];
      return out;
    });
    assert.deepEqual(page.errors, []);
    assert.ok(r.field && r.blades > 20000 && r.on, `a field of blades (${r.blades})`);
    assert.equal(r.road, 0, 'none on the road'); assert.ok(r.far > .9 && r.far < 1, `and the road is a small part of the land (${r.far})`);
    assert.deepEqual(r.centre, [0, 0], 'the field is where the view looks');
    assert.ok(r.green > 2000, `much of the land is green (${r.green} points)`); assert.ok(r.forest > 2000, `and the olive land of the forest (${r.forest} points)`);
    assert.deepEqual(r.shade, [true, true, 1], 'a blade is in the shade at its foot, and so is the ground under the grass while the field is drawn');
    assert.deepEqual(r.snow, [0, false], 'no grass in the snow'); assert.deepEqual(r.desert.slice(0, 2), [0, false], 'nor in the desert');
    assert.deepEqual(r.dayDry, [0, 0]); assert.ok(r.desert[2] > 40 && r.desert[3] > 10, `barrel cactus and slab rock in the desert (${r.desert.slice(2)})`);
    await page.close();
  });

  test('damage is felt a little: a smoking engine loses some top speed, bent wheels pull to their side, and a fresh car has neither', async () => {
    const page = await race('classic', [0], 'practice');
    const r = await page.evaluate(() => {
      while (state !== 'race') update(STEP);
      const c = cars[0], out = { H: HURT };
      // on the straight, flat out with the wheel let go: where the car ends up to its own right after two seconds, and how fast
      const run = () => { const i = 60; c.x = PX[i]; c.z = PZ[i]; c.y = c.gy = PY[i]; c.idx = i; c.h = Math.atan2(TX[i], TZ[i]); c.vx = TX[i] * 20; c.vz = TZ[i] * 20; c.w = 0; c.steer = 0; c.falling = false; c.alive = true;
        const rx = Math.cos(c.h), rz = -Math.sin(c.h), x0 = c.x, z0 = c.z; for (let k = 0; k < 480; k++) { drive(c, { steer: 0, thr: 1, hb: false }, STEP); track(c, STEP); } return { side: (c.x - x0) * rx + (c.z - z0) * rz, v: Math.hypot(c.vx, c.vz) }; };
      hurtReset(c); out.fresh = run(); out.top0 = hurtTop(c);
      hurtReset(c); bodyHit(c, c.x + Math.cos(c.h) * 1.2, c.z - Math.sin(c.h) * 1.2, 30); out.zone = dmgZone(c.hitA); out.pull = hurtPull(c); out.right = run();
      hurtReset(c); bodyHit(c, c.x - Math.cos(c.h) * 1.2, c.z + Math.sin(c.h) * 1.2, 30); out.left = run();
      hurtReset(c); c.hurtE = 1; out.top1 = hurtTop(c); c.hurtE = DMG.smoke; out.topSmoke = hurtTop(c);
      hurtReset(c); bodyHit(c, c.x - Math.sin(c.h) * 2.4, c.z - Math.cos(c.h) * 2.4, 40); out.rear = [c.hurtE, hurtPull(c)];
      resetLook(c); out.reset = [c.hurtE, c.hurtL, c.hurtR];
      return out;
    });
    assert.deepEqual(page.errors, []);
    assert.ok(Math.abs(r.fresh.side) < .3 && r.top0 === 1, `a whole car runs straight (${r.fresh.side.toFixed(2)} m)`);
    assert.ok(r.zone === 'right' && r.pull > 0 && r.right.side > r.fresh.side + 1, `bent wheels on the right pull the car to the right (${r.right.side.toFixed(1)} m in two seconds)`);
    assert.ok(r.left.side < r.fresh.side - 1, `and on the left to the left (${r.left.side.toFixed(1)} m)`);
    assert.ok(r.right.side < 12, 'not so much that it cannot be held');
    assert.ok(Math.abs(r.top1 - (1 - r.H.top)) < 1e-9 && r.topSmoke === 1 && r.H.top <= .1, 'an engine at its worst loses a little top speed, one that only just smokes none');
    assert.deepEqual(r.rear, [0, 0], 'a knock on the tail hurts neither'); assert.deepEqual(r.reset, [0, 0, 0]);
    await page.close();
  });

  test('open land: a car on it keeps at most half its top speed, rocks and, below the speed that knocks one over, trees stop it, a cactus bursts, and water ends the round for it', async () => {
    const page = await race('classic', [0], 'practice', { 'lr2-theme': 'day' });
    const r = await page.evaluate(() => {
      while (state !== 'race') update(STEP);
      const c = cars[0], out = { O: OPEN, top: c.spec.maxV, solids: OBST.filter(o => o.scenery && o.hard).length };
      const put = (x, z, hx, hz, v) => { c.x = x; c.z = z; c.y = c.gy = landY(x, z); c.vy = 0; c.h = Math.atan2(hx, hz); c.vx = hx * v; c.vz = hz * v; c.falling = c.crashed = false; c.alive = true; c.tip = 0; c.idx = nearest(x, z, 0, N); };
      // flat out over the land beside a stretch that had a rail, along the road and 12 m from it
      const off = (i, sd) => HW[i] + ((sd < 0 ? EL : ER)[i] === 2 ? VERGE : 0) + 10, dry = (i, sd) => { const e = (sd < 0 ? EL : ER)[i], x = PX[i] + NX[i] * sd * off(i, sd), z = PZ[i] + NZ[i] * sd * off(i, sd), g = landY(x, z); return !BRIDGE[i] && !CROSS[i] && !fenceAt(i) && (e === 1 || e === 2) && g > waterLevel() + .5 && Math.abs(g - PY[i]) < 4; };
      let k = 0, sd = 1; find: for (k = 0; k < N; k++) for (sd of [1, -1]) if ([0, 8, 16, 24, 32].every(d => dry((k + d) % N, sd))) break find;
      out.k = k < N; put(PX[k] + NX[k] * sd * off(k, sd), PZ[k] + NZ[k] * sd * off(k, sd), TX[k], TZ[k], 30); c.idx = k;
      let land = 0, n = 0; for (let t = 0; t < 1.2; t += STEP) { drive(c, { thr: 1, steer: 0, hb: false }, STEP); track(c, STEP); n++; if (c.land) land++; }
      out.cruise = { v: Math.hypot(c.vx, c.vz), land: land / n, fell: c.falling };
      // into a tree
      const tree = OBST.filter(o => o.scenery && o.hard && o.r < 1.2 && !OBST.some(q => q !== o && Math.hypot(q.x - o.x, q.z - o.z) < q.r + 9)).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0];
      put(tree.x - 5, tree.z, 1, 0, 9); const h0 = c.hits | 0; let min = 1e9; for (let t = 0; t < 1; t += STEP) { c.idx = nearest(c.x, c.z, c.idx, 25); obstHit(c, 2); c.x += c.vx * STEP; c.z += c.vz * STEP; min = Math.min(min, Math.hypot(c.x - tree.x, c.z - tree.z)); }
      out.tree = { min, R: tree.r + c.rr, hits: (c.hits | 0) - h0, v: c.vx };
      // into the water
      let w = null; for (let i = 0; i < N && !w; i += 5) for (const s of [-1, 1]) for (let d = 14; d < 80 && !w; d += 4) { const x = PX[i] + NX[i] * s * (HW[i] + d), z = PZ[i] + NZ[i] * s * (HW[i] + d); if (landY(x, z) < waterLevel() - .4 && landY(x - NX[i] * s * 8, z - NZ[i] * s * 8) > waterLevel() + .2 && !BRIDGE[i]) w = [x - NX[i] * s * 8, z - NZ[i] * s * 8, NX[i] * s, NZ[i] * s]; }
      out.water = !!w;
      if (w) { put(w[0], w[1], w[2], w[3], 14); for (let t = 0; t < 4 && !c.crashed; t += STEP) track(c, STEP); out.sunk = [c.crashed, !!c.inWater]; }
      setTheme('desert/day/clear'); out.cactus = OBST.filter(o => o.scenery && !o.hard).length;
      return out;
    });
    assert.deepEqual(page.errors, []);
    assert.ok(r.cruise.land > .9 && !r.cruise.fell, `the car stayed on the land (${JSON.stringify(r.cruise)})`);
    assert.ok(r.cruise.v < r.top * .6 && r.cruise.v > r.top * .3 && r.O.slow <= .5, `at half its top speed or less (${r.cruise.v.toFixed(1)} of ${r.top})`);
    assert.ok(r.solids > 30, `trees, rocks and cabins are solid (${r.solids})`);
    assert.ok(r.tree.min > r.tree.R - .2 && r.tree.hits === 1 && r.tree.v < 1, `a tree stops a car and dents it (${r.tree.min.toFixed(2)} m)`);
    assert.ok(r.water && r.sunk[0] && r.sunk[1], 'a car that drives into the water is out');
    assert.ok(r.cactus > 20, `a cactus is something a car breaks (${r.cactus})`);
    await page.close();
  });

  test('scenery breaks: a fast car knocks a tree over and ploughs on, a slow one is stopped, a blast fells trees and bursts bushes, and a new round stands them up again', async () => {
    const page = await race('classic', [0], 'practice', { 'lr2-theme': 'forest/day/clear' });
    const r = await page.evaluate(() => {
      while (state !== 'race') update(STEP);
      const c = cars[0], out = { trees: TREES.length, solid: TREES.every(t => t.o.alive && t.o.hard && t.o.tree === TREES.indexOf(t)) };
      // into tree t along +x at v m/s
      const ram = (t, v) => { c.x = t.x - (t.o.r + c.rr) + .2; c.z = t.z; c.y = c.gy = t.y; c.vx = v; c.vz = 0; c.alive = true; c.falling = false; const h = c.hits | 0; obstHit(c, 2); return { v: c.vx, dent: (c.hits | 0) - h, up: t.o.alive, fall: t.fall > 0 }; };
      const [a, b] = TREES, far = TREES.reduce((m, t) => Math.hypot(t.x - a.x, t.z - a.z) > Math.hypot(m.x - a.x, m.z - a.z) ? t : m);
      out.slow = ram(a, 6); out.fast = ram(b, 20); out.way = [b.dx, b.dz];
      const m0 = new THREE.Matrix4(), m1 = new THREE.Matrix4(), [im, k] = b.parts[b.parts.length - 1], top = () => { im.getMatrixAt(k, m1); return new THREE.Vector3(0, 6, 0).applyMatrix4(m1).y - b.y; };
      out.standing = top(); for (let n = 0; n < 90; n++) treeTick(1 / 60); out.lying = top(); out.done = b.fall;
      out.again = ram(b, 20).v; // nothing left to hit
      // a blast next to the first tree, and a bush by the road
      const bush = OBST.find(o => !o.hard && !o.scenery);
      blast(a.x + 3, a.y, a.z, 11, 1); blast(bush.x + 2, bush.y, bush.z, 11, 1);
      out.blast = { tree: a.fall > 0 && !a.o.alive, away: a.dx < 0, bush: !bush.alive, farTree: far.o.alive && !far.fall };
      startRound(0); out.back = [a.o.alive, b.o.alive, a.fall, b.fall, bush.alive, Math.abs(top() - out.standing) < 1e-6];
      return out;
    });
    assert.deepEqual(page.errors, []);
    assert.ok(r.trees > 20 && r.solid, `the forest's trees can all be hit (${r.trees})`);
    assert.ok(r.slow.up && !r.slow.fall && r.slow.v <= 0, `a slow car is stopped by a tree (${r.slow.v.toFixed(1)} m/s)`);
    assert.ok(!r.fast.up && r.fast.fall && Math.abs(r.fast.v - 20 * .5) < .01 && r.fast.dent === 1, `a fast one knocks it over, keeps half its speed and is dented (${r.fast.v.toFixed(1)} m/s)`);
    assert.ok(r.way[0] > .9, 'it falls the way the car was going');
    assert.ok(r.standing > 4 && r.lying < 1.5 && r.done === 1, `it ends up lying down (crown from ${r.standing.toFixed(1)} m to ${r.lying.toFixed(1)} m up)`);
    assert.equal(r.again, 20, 'and is no longer in the way');
    assert.deepEqual(r.blast, { tree: true, away: true, bush: true, farTree: true }, 'a blast fells the tree beside it, away from it, and bursts a bush; trees out of reach stand');
    assert.deepEqual(r.back, [true, true, 0, 0, true, true], 'a new round stands everything up again');
    await page.close();
  });


  test('fences, signs and crates stand beside the road and break: a car through one scatters its boards and keeps most of its speed, a blast breaks them too, the boards come to rest and are gone, and a new round builds them again', async () => {
    const page = await race('classic', [0], 'practice', { 'lr2-theme': 'forest/day/clear' });
    const r = await page.evaluate(() => {
      while (state !== 'race') update(STEP);
      const c = cars[0], props = OBST.filter(o => o.prop !== undefined), out = { kinds: PROPS.map((P, n) => props.filter(o => o.prop === n).length), soft: props.every(o => !o.hard && o.alive && o.im && o.r === PROPS[o.prop].r) };
      const flying = () => chips.filter(p => p.life > 0), a = props[0], b = props.find(o => o !== a && Math.hypot(o.x - a.x, o.z - a.z) > 30);
      out.before = flying().length;
      c.x = a.x - .5; c.z = a.z; c.y = c.gy = a.y; c.vx = 20; c.vz = 0; c.alive = true; c.falling = false; const h = c.hits | 0; obstHit(c, 2);
      out.hit = { v: c.vx, dent: (c.hits | 0) - h, up: a.alive, boards: flying().length, want: PROPS[a.prop].bits.reduce((n, q) => n + q[4], 0), along: flying().reduce((n, p) => n + p.vx, 0) / flying().length };
      const m = new THREE.Matrix4(); a.im.getMatrixAt(a.k, m); out.hidden = m.elements[0] === 0;
      for (let n = 0; n < 90; n++) chipTick(1 / 60); out.rest = flying().filter(p => p.rest).length; out.low = flying().every(p => p.y >= p.floor - 1e-6 && p.y < a.y + 4);
      for (let n = 0; n < 240; n++) chipTick(1 / 60); out.gone = flying().length;
      blast(b.x + 2, b.y, b.z, 11, 1); out.blast = { up: b.alive, boards: flying().length };
      startRound(0); a.im.getMatrixAt(a.k, m); out.back = [a.alive, b.alive, m.elements[0] !== 0];
      return out;
    });
    assert.deepEqual(page.errors, []);
    assert.ok(r.kinds.length === 3 && r.kinds.every(n => n > 0) && r.soft, `fences, signs and crates stand along the track (${r.kinds})`);
    assert.equal(r.before, 0, 'nothing flies before a hit');
    assert.ok(!r.hit.up && r.hidden && Math.abs(r.hit.v - 20 * .86) < .01 && r.hit.dent === 0, `a car goes through one, undented, with most of its speed (${r.hit.v.toFixed(1)} m/s)`);
    assert.ok(r.hit.boards === r.hit.want && r.hit.along > 4, `its boards fly the way the car went (${r.hit.boards}, ${r.hit.along.toFixed(1)} m/s)`);
    assert.ok(r.rest > 0 && r.low, `they come down and lie on the ground (${r.rest} at rest)`);
    assert.equal(r.gone, 0, 'and are gone after a moment');
    assert.ok(!r.blast.up && r.blast.boards > 0, 'a blast breaks one too');
    assert.deepEqual(r.back, [true, true, true], 'a new round builds them again');
    await page.close();
  });

  test('an explosion is a ball of fire with a brighter heart that burns out, a black mark left on the ground for a while, clods of earth thrown up and smoke', async () => {
    const page = await race('classic', [0], 'practice', { 'lr2-theme': 'forest/day/clear' });
    const r = await page.evaluate(() => {
      while (state !== 'race') update(STEP);
      const c = cars[0], lit = () => fires.filter(f => f.m.visible), marks = () => scorches.filter(q => q.m.visible), clods = () => chips.filter(p => p.life > 0).length, smoke = () => puffs.filter(p => p.life > 0 && !p.grav).length;
      const out = { before: [lit().length, marks().length, clods()] }, s0 = smoke();
      FX.mine(c.x + 6, c.z, 11); const tick = t => { for (let n = 0; n < t * 60; n++) { chipTick(1 / 60); boomTick(1 / 60); } };
      tick(.1); const f = lit();
      out.fire = { n: f.length, sizes: f.map(q => q.m.scale.x).sort((a, b) => a - b), hot: f.map(q => q.m.material.color.r > .9).every(Boolean), over: Math.abs(f[0].m.position.x - c.x - 6) < 1e-6 };
      out.mark = { n: marks().length, r: marks()[0].m.scale.x, y: marks()[0].m.position.y - baseY(c.x + 6, c.z) }; out.clods = clods(); out.smoke = smoke() - s0;
      tick(.5); out.burnt = lit().length; out.stays = marks().length;
      tick(BOOM.scorch[0]); out.after = [lit().length, marks().length, clods()];
      return out;
    });
    assert.deepEqual(page.errors, []);
    assert.deepEqual(r.before, [0, 0, 0]);
    assert.ok(r.fire.n === 2 && r.fire.sizes[0] < r.fire.sizes[1] && r.fire.sizes[1] < 11 * .5 && r.fire.hot && r.fire.over, `a ball of fire with a smaller heart stands over the blast (${r.fire.sizes.map(v => v.toFixed(1))})`);
    assert.ok(r.mark.n === 1 && r.mark.r > 3 && r.mark.r < 6 && r.mark.y > 0 && r.mark.y < .2, `a black mark lies on the ground under it (${r.mark.r.toFixed(1)} m)`);
    assert.ok(r.clods >= 9 && r.smoke >= 6, `clods fly and smoke rises (${r.clods}, ${r.smoke})`);
    assert.ok(r.burnt === 0 && r.stays === 1, 'the fire burns out in half a second and the mark stays');
    assert.deepEqual(r.after, [0, 0, 0], 'until it fades too');
    await page.close();
  });
  test('things beside the road can be hit: a car goes through a bush, which bursts and costs it speed; a boulder stops it and dents it; a new round puts the bushes back', async () => {
    const page = await race('classic', [0], 'practice', { 'lr2-theme': 'day' });
    const r = await page.evaluate(() => {
      while (state !== 'race') update(STEP);
      const V = OBST.filter(o => !o.scenery), c = cars[0], soft = V.find(o => !o.hard && o.i > 220), hard = V.find(o => o.hard && o.i > 220), out = { n: V.length, soft: V.filter(o => !o.hard).length, hard: V.filter(o => o.hard).length, scenery: OBST.length - V.length };
      out.onVerge = V.every(o => { const lat = Math.abs((o.x - PX[o.i]) * NX[o.i] + (o.z - PZ[o.i]) * NZ[o.i]); return lat > HW[o.i] + 2 && lat < HW[o.i] + VERGE - 2 && (lat > 0) && o.i >= OBS.clear; });
      // drive at o from the road side, along the road's normal
      const ram = (o, v) => { const s = Math.sign((o.x - PX[o.i]) * NX[o.i] + (o.z - PZ[o.i]) * NZ[o.i]), nx = NX[o.i] * s, nz = NZ[o.i] * s; c.x = o.x - nx * 3.2; c.z = o.z - nz * 3.2; c.idx = o.i; c.y = c.gy = PY[o.i]; c.vy = 0; c.h = Math.atan2(nx, nz); c.vx = nx * v; c.vz = nz * v; c.falling = false; c.alive = true;
        let min = 1e9; for (let k = 0; k < 120; k++) { track(c, STEP); min = Math.min(min, Math.hypot(c.x - o.x, c.z - o.z)); } return { min, v: c.vx * nx + c.vz * nz }; };
      const h0 = c.hits | 0;
      out.bush = ram(soft, 14); out.bushGone = !soft.alive; out.bushHits = (c.hits | 0) - h0;
      out.rock = ram(hard, 14); out.rockThere = hard.alive; out.rockHits = (c.hits | 0) - h0; out.zone = dmgZone(c.hitA); out.R = hard.r + c.rr;
      startRound(0); out.back = soft.alive;
      setTheme('desert/day/clear'); out.desert = OBST.length;
      return out;
    });
    assert.deepEqual(page.errors, []);
    assert.ok(r.soft >= 8 && r.hard >= 3 && r.onVerge, `bushes and boulders stand on the rough ground, clear of the grid (${r.soft} and ${r.hard})`);
    assert.ok(r.bushGone && r.bush.min < 1 && r.bush.v > 8 && r.bush.v < 14 * .9 && r.bushHits === 0, `a car goes through a bush, slower, without a dent (${r.bush.v.toFixed(1)} m/s)`);
    assert.ok(r.rockThere && r.rock.min > r.R - .05 && r.rock.v < 1, `a boulder stops it (${r.rock.min.toFixed(2)} m, ${r.rock.v.toFixed(1)} m/s)`);
    assert.ok(r.rockHits === 1 && r.zone === 'front', 'and dents its nose');
    assert.ok(r.back, 'a new round puts the bush back'); assert.ok(r.desert > 8, 'the desert has its own');
    await page.close();
  });

  test('an open edge has a glowing rim and a strip of grit that slows a car; walls, land edges and crossroads have neither', async () => {
    const page = await race('classic', [0]);
    const r = await page.evaluate(() => {
      const rims = trackGroup.children.filter(o => o.userData.rim).length;
      const c = cars[0], coast = (i, f) => { place(c, i, f); c.vx = TX[i] * 30; c.vz = TZ[i] * 30;
        for (let t = 0; t < .5; t += STEP) drive(c, { thr: 0, steer: 0, hb: false, item: false }, STEP); return { v: Math.hypot(c.vx, c.vz), grit: c.grit }; };
      const pick = ok => { for (let k = 60; k < N; k++) { let all = true; for (let d = -6; d <= 6; d++) if (!ok((k + d + N) % N)) all = false; if (all) return k; } return -1; };
      const open = pick(j => !fenceAt(j) && dropEdge(j, 1) > 0 && Math.abs(slopeAt(j)) < .02), wall = pick(j => RAIL[j] && Math.abs(slopeAt(j)) < .05);
      const f = i => ((dropEdge(i, 1) || HW[i]) - (RIM.band - .4)) / HW[i]; // on the last strip before the drop, at the road or beyond the rough ground of a shore
      const out = { rims, open, wall, mid: coast(open, 0), edge: coast(open, f(open)), wallMid: coast(wall, 0), wallEdge: coast(wall, f(wall) - .25) };
      // every hand-made track has a stretch with a drop beside it that is about two thirds as wide as its widest
      out.pinch = Object.keys(TRACKS).map(k => { const T = sampleLoop(TRACKS[k]); let lo = 1e9, hi = 0; for (let i = 0; i < T.n; i++) { hi = Math.max(hi, T.hw[i]); if ([T.el[i], T.er[i]].some(e => e === 0 || e === 3)) lo = Math.min(lo, T.hw[i]); } return k + ':' + (lo / hi < .76); }).join(' ');
      return out;
    });
    assert.deepEqual(page.errors, []);
    assert.equal(r.rims, 2, 'the rim and the grit strip');
    assert.ok(r.open > 0 && r.wall > 0);
    assert.equal(r.mid.grit, false); assert.equal(r.edge.grit, true);
    assert.ok(r.edge.v < r.mid.v * .9 && r.edge.v > r.mid.v * .7, `the strip costs speed, but not much (${r.edge.v} against ${r.mid.v})`);
    assert.equal(r.wallEdge.grit, false); assert.ok(Math.abs(r.wallEdge.v - r.wallMid.v) < 1e-6, 'no strip beside a wall');
    assert.equal(r.pinch, 'classic:true ridge:true corkscrew:true pretzel:true leap:true switchback:true pier:true');
    await page.close();
  });

  test('house rules: Loose handling lets slides run on, Floaty jumps hang longer, both are lobby buttons that are kept, and a time trial ignores them', async () => {
    const page = await openGame(browser, server.url + '/', { store: { 'lr2-theme': 'day', 'lr2-track': 'classic', 'lr2-mode': 'practice' } });
    const r = await page.evaluate(() => {
      const hb = document.getElementById('handb'), jb = document.getElementById('jumpb'), out = { first: hb.textContent + '/' + jb.textContent };
      join('kb0'); renderSlots(); slots = [{ src: 'kb0', car: 0, mode: 'turn' }]; startMatch(); __game.sim(3.5);
      const c = cars[0]; let i = 0;
      for (let k = 60; k < N; k++) { let ok = true; for (let d = -20; d <= 20; d++) { const j = (k + d + N) % N; if (CROSS[j] || BRIDGE[j] || Math.abs(slopeAt(j)) > .01) ok = false; } if (ok) { i = k; break; } }
      const none = { thr: 0, steer: 0, hb: false, item: false };
      // a car thrown sideways at 12 while rolling at 20: how much of the slide is left after a third of a second
      const slide = side => { place(c, i, 0); const fx = Math.sin(c.h), fz = Math.cos(c.h); c.vx = fx * 20 - fz * side; c.vz = fz * 20 + fx * side;
        for (let t = 0; t < .33; t += STEP) drive(c, none, STEP); return Math.abs(c.vr); };
      // a car tossed up at 12 on the road: how long until it is back down
      const hop = () => { place(c, i, 0); c.y += .1; c.vy = 12; let t = 0; for (; t < 3; t += STEP) { track(c, STEP); if (c.y <= c.gy + .02) break; } return t; };
      // a car that has gone over the edge falls at full gravity whatever the rule
      const drop = () => { place(c, i, 0); c.falling = true; c.vy = 0; const y = c.y; for (let t = 0; t < .2; t += STEP) track(c, STEP); return y - c.y; };
      out.grip = { big: slide(12), small: slide(2), hop: hop(), drop: drop(), surf: SURF.grip };
      hb.click(); jb.click();
      out.names = hb.textContent + '/' + jb.textContent; out.saved = localStorage.getItem('lr2-handling') + localStorage.getItem('lr2-jumps');
      out.loose = { big: slide(12), small: slide(2), hop: hop(), drop: drop(), surf: SURF.grip };
      setSurface('wet'); out.wet = SURF.grip; setSurface('ice'); out.ice = SURF.grip; setSurface('dry');
      out.msg = [netLobbyMsg({ no: 0 }).hd, netLobbyMsg({ no: 0 }).jp].join();
      toLobby(); gameMode = 'trial'; renderSlots(); out.hiddenInTrial = hb.hidden && jb.hidden;
      startMatch(); out.trial = trial + ' ' + SURF.grip + ' ' + JUMP.g;
      toLobby(); gameMode = 'practice'; renderSlots(); startMatch(); out.after = SURF.grip + ' ' + JUMP.g + ' ' + !hb.hidden;
      return out;
    });
    assert.deepEqual(page.errors, []);
    assert.equal(r.first, 'HandlingGrip/JumpsNormal'); assert.equal(r.names, 'HandlingLoose/JumpsFloaty'); assert.equal(r.saved, '"loose""floaty"');
    assert.equal(r.grip.surf, 1); assert.equal(r.loose.surf, .45);
    assert.ok(r.loose.big > r.grip.big * 3, `a big slide runs on (${r.loose.big} against ${r.grip.big})`);
    assert.ok(r.loose.small < .6, `a small one is still caught (${r.loose.small})`);
    assert.ok(Math.abs(r.loose.hop / r.grip.hop - 1 / .7) < .08, `a hop lasts ${r.loose.hop} against ${r.grip.hop}`);
    assert.ok(Math.abs(r.loose.drop - r.grip.drop) < 1e-9, 'falling off the road is not floaty');
    assert.ok(Math.abs(r.wet - .315) < 1e-9); assert.ok(Math.abs(r.ice - .225) < 1e-9);
    assert.equal(r.msg, 'loose,floaty');
    assert.equal(r.hiddenInTrial, true); assert.equal(r.trial, 'true 1 1'); assert.equal(r.after, '0.45 0.7 true');
    await page.close();
  });

  test('the Pixels slider turns the sharp picture into hard pixels, sets how many rows they have, and is kept between visits', async () => {
    const page = await openGame(browser, server.url + '/', { store: { 'lr2-theme': 'day', 'lr2-pixels': 240 } });
    const r = await page.evaluate(() => {
      const res = () => postMat.uniforms.res.value.y, r = document.getElementById('pxr'), shown = () => !document.getElementById('pxs').hidden;
      const look = () => [postMat.uniforms.crisp.value, rt.samples, document.getElementById('stage').classList.contains('px')];
      const out = { start: res(), slider: +r.value, shown: shown(), chunky: look() };
      r.value = 500; r.dispatchEvent(new Event('input'));
      out.moved = res(); out.saved = localStorage.getItem('lr2-pixels');
      setPxRows(720); out.capped = res(); // 720 rows, but the 640 tall window only has 640
      setPxRows(9999); out.top = [res(), ...look()]; // the top of the slider: the sharp picture
      setPxRows(5); out.floor = pxRows;
      return out;
    });
    assert.deepEqual(r, { start: 240, slider: 240, shown: true, chunky: [0, 0, true], moved: 500, saved: '500', capped: 640, top: [640, 1, 4, false], floor: 180 });
    const fresh = await openGame(browser, server.url + '/', {});
    assert.deepEqual(await fresh.evaluate(() => [postMat.uniforms.res.value.y, postMat.uniforms.crisp.value]), [640, 1], 'a first visit starts with the sharp picture');
    assert.deepEqual(page.errors, []); assert.deepEqual(fresh.errors, []);
    await page.close(); await fresh.close();
  });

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
          // 90 s: weapons hit hard enough to decide most classic rounds, and in practice the pack loses time to them too
          for (let t = 0; t < 90 && cars.some(c => c.prog < 2 * N); t += .25) {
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
        for (const l of r.laps) assert.ok(l >= 2, `${r.name}: every car does two laps in 90 s (${r.laps.map(v => v.toFixed(2)).join(', ')})`);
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
  test('battle keeps the drop right at the road on the outside of the bends: the rough ground before a drop is for the racing modes, and the track is built again when the mode changes', async () => {
    const page = await openGame(browser, server.url + '/', { store: { 'lr2-mode': 'race', 'lr2-track': 'classic' } });
    const r = await page.evaluate(() => {
      const kinds = () => { const k = [0, 0, 0, 0]; for (let i = 0; i < N; i++) { k[EL[i]]++; k[ER[i]]++; } return k; }, stacks = () => crates.filter(b => b.tyre).map(b => +(Math.abs(b.home[1]) * HW[b.home[0]] - HW[b.home[0]]).toFixed(1));
      const out = { race: kinds(), raceArena: ARENA };
      while (gameMode !== 'battle') document.getElementById('gmode').click();
      out.battle = kinds(); out.battleArena = ARENA; out.rule = [0, 0, 0, 0]; for (let i = 0; i < N; i++) { out.rule[curTrack.el[i]]++; out.rule[curTrack.er[i]]++; }
      slots = [0, 1].map((car, k) => ({ src: 'cpu' + k, car, mode: 'turn' })); startMatch(); out.started = kinds(); out.stacks = [...new Set(stacks())]; toLobby();
      gameMode = 'race'; startMatch(); out.back = kinds(); out.backStacks = [...new Set(stacks())]; out.backArena = ARENA;
      return out;
    });
    assert.deepEqual(page.errors, []);
    assert.ok(r.race[3] > 100 && r.raceArena === false, 'a race has shores');
    assert.deepEqual(r.battle, [r.race[0] + r.race[3], r.race[1], r.race[2], 0], 'in battle every shore is a drop at the road, the rest is as it was');
    assert.equal(r.battleArena, true); assert.deepEqual(r.rule, r.race, 'the track itself still says shore');
    assert.deepEqual(r.started, r.battle); assert.ok(r.stacks.every(d => d < 0), 'the tyre stacks stand on the road there');
    assert.deepEqual(r.back, r.race, 'and a race after it has its shores again'); assert.equal(r.backArena, false); assert.ok(r.backStacks.every(d => d > 5), 'with the stacks out on the rough ground');
    await page.close();
  });

  test('in battle, CPU cars hunt each other down instead of spreading out round the track', async () => {
    // two draws: a minute and a half gives 1 to 16 knock-offs from draw to draw (about 7 on average), so one draw alone says little
    let near = 0, kos = 0;
    for (const seed of [12345, 1]) {
      const page = await openGame(browser, server.url + '/', { store: { 'lr2-mode': 'battle', 'lr2-track': 'classic', 'lr2-battle': 120 }, seed });
      const r = await page.evaluate(() => {
        slots = [0, 1, 2, 3].map((car, k) => ({ src: 'cpu' + k, car, mode: 'turn' })); startMatch(); __game.sim(4); let near = 0, n = 0;
        // 90 seconds: blasts throw cars apart now and then, so a shorter sample swings too much from seed to seed
        for (let t = 0; t < 90; t += .5) { __game.sim(.5); n++;
          // how often each car has a rival close by (the roads are a fifth bigger than when this was 12)
          for (const c of cars) if (cars.some(o => o !== c && o.alive && Math.hypot(o.x - c.x, o.z - c.z) < 14.4)) near++; }
        return { near: near / n / cars.length, kos: cars.reduce((s, c) => s + c.kos, 0) };
      });
      assert.deepEqual(page.errors, []);
      near += r.near / 2; kos += r.kos;
      await page.close();
    }
    assert.ok(near > .42, `cars spend ${Math.round(near * 100)}% of the time near a rival`);
    assert.ok(kos >= 4, `${kos} knock-offs in two battles of a minute and a half`);
  });

  test('in battle, a car that falls again right after a respawn starts further back each time', async () => {
    const page = await race('leap', [0, 1], 'battle');
    const r = await page.evaluate(() => {
      BRESPAWN.far = 1e9; // here only the run-up: never moved near a rival
      __game.sim(4); const c = cars[0], back = i => ((370 - i) % N + N) % N, out = [];
      for (let k = 0; k < 4; k++) { c.safe = 370; respawn(c); out.push(back(c.idx)); __game.sim(1); }
      roundTime += 20; c.safe = 370; respawn(c); out.push(back(c.idx));
      return out;
    });
    assert.deepEqual(page.errors, []);
    assert.deepEqual(r, [4, 34, 64, 94, 4]);
    await page.close();
  });

  test('in battle, a car that falls far from the fight comes back on the road a little behind the nearest rival', async () => {
    const page = await race('classic', [0, 1], 'battle');
    const r = await page.evaluate(() => {
      __game.sim(4); const [c, o] = cars, gap = (p, q) => { const d = ((p - q) % N + N) % N; return Math.min(d, N - d) * SPACING; };
      c.safe = wrapI(o.safe + Math.round(N / 2)); respawn(c); const far = gap(c.idx, o.safe);
      __game.sim(1); roundTime += 20; c.safe = wrapI(o.safe - Math.round(30 / SPACING)); const near0 = c.safe; respawn(c); const near = gap(c.idx, near0);
      return { far, near };
    });
    assert.ok(r.far > 30 && r.far < 90, `back ${r.far.toFixed(0)} m behind the rival`);
    assert.ok(r.near < 15, 'a rival close by already: back where it last had grip');
    assert.deepEqual(page.errors, []);
    await page.close();
  });
  test('in battle, a car that parks is called out, shelled, and blows up if it stays', async () => {
    const page = await race('classic', [0, 1], 'battle');
    const r = await page.evaluate(() => {
      __game.sim(4); const [c] = cars, toasts = [], oe = FX.camp; FX.camp = s => { toasts.push(s); oe(s); };
      const ori = readInput; readInput = k => k === c ? NOINPUT : ori(k);
      let shells = 0; const od = dropShellOn; dropShellOn = t => { if (t === c) shells++; od(t); };
      const crashes0 = c.crashes; let called = null;
      for (let t = 0; t < CAMP.T + 3.5 && c.crashes === crashes0; t += STEP) { update(STEP); if (called === null && c.camping) called = t; }
      // still there at the end of the meter: it blows up
      place(c, c.safe, 0); c.camping = true; c.campT = CAMP.wreck; c.shieldT = 0; campRules(STEP); const wrecked = c.crashed;
      return { called, toasts, shells, wrecked };
    });
    assert.ok(r.called !== null && r.called >= 3.9 && r.called < 7.5, `called out after ${r.called}`);
    assert.deepEqual(r.toasts.slice(0, 1), [0]);
    assert.ok(r.shells >= 1, `${r.shells} shells dropped on it`);
    assert.ok(r.wrecked, 'and it blows up if it stays');
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  // ---------- grand prix and time trial ----------
  test('the Mode button steps through classic, battle, grand prix, time trial and practice, and each shows only its own options', async () => {
    const page = await openGame(browser, server.url + '/', { store: { 'lr2-mode': 'race' } });
    const r = await page.evaluate(() => {
      join('kb0'); join('cpu0');
      const seen = [], vis = id => !document.getElementById(id).hidden;
      for (let k = 0; k < 5; k++) {
        seen.push({ mode: $('gmode').textContent, track: vis('tmode'), cup: vis('cupb'), cpu: vis('cpulvl'), addCpu: !!document.querySelector('.addcpu'), start: $('start').textContent });
        $('gmode').click();
      }
      const cups = []; for (let k = 0; k < 3; k++) { cups.push($('cupb').textContent); $('cupb').click(); }
      return { seen, saved: JSON.parse(localStorage.getItem('lr2-mode')) };
    });
    assert.deepEqual(r.seen.map(s => s.mode), ['Modeclassic', 'Modebattle', 'Modegrand prix', 'Modetime trial', 'Modepractice']);
    const [classic, , cup, trial] = r.seen;
    assert.deepEqual([classic.track, classic.cup, classic.cpu, classic.addCpu], [true, false, true, true]);
    assert.deepEqual([cup.track, cup.cup, cup.cpu, cup.start], [false, true, true, 'Start grand prix']);
    assert.deepEqual([trial.track, trial.cup, trial.cpu, trial.addCpu, trial.start], [true, false, false, false, 'Start time trial']);
    assert.equal(r.saved, 'race');
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  // drives the people on this device with the CPU brain, so a check can run laps without pressing keys
  const autopilot = () => { readInput = c => c.net ? NOINPUT : { ...botInput(c), item: false }; };

  test('time trial: one driver, no power-ups or crates, laps leave a ghost per track and car that replays the best lap', async () => {
    const page = await openGame(browser, server.url + '/', { store: { 'lr2-mode': 'trial', 'lr2-track': 'corkscrew' } });
    const r = await page.evaluate(autopilot => {
      eval('(' + autopilot + ')')();
      join('kb0'); join('cpu0'); quickStart();
      const out = { cars: cars.length, gems: pickups.filter(p => p.mesh.visible).length, crates: crates.filter(b => b.alive).length };
      __game.sim(3 + 70);
      const g = JSON.parse(localStorage.getItem('lr2-ghosts'));
      out.keys = Object.keys(g); out.ghost = g['corkscrew|' + cars[0].spec.id];
      out.laps = SD.tot.laps; out.rec = SD.books.corkscrew.fastLap; out.ach = ['trial', 'ghost', 'lap1'].map(a => !!SD.ach[a]);
      out.items = cars[0].item; out.hazards = hazards.length;
      // the ghost sits exactly where the recorded lap was at the same time into the lap
      const c = cars[0], d = ghost.d; roundTime = c.lapAt + 5; ghostSync();
      const p = ghostCar.mesh.root.position;
      out.ghostAt = [p.x - d[200] / 10, p.z - d[202] / 10].map(v => Math.abs(v) < 1e-6);
      out.ghostSeen = ghostCar.mesh.root.visible;
      return out;
    }, autopilot.toString());
    assert.equal(r.cars, 1, 'only the person drives');
    assert.equal(r.gems, 0);
    assert.equal(r.crates, 0);
    assert.equal(r.items, null);
    assert.equal(r.hazards, 0);
    assert.deepEqual(r.keys, [r.keys[0]]);
    assert.ok(r.laps >= 2, `laps ${r.laps}`);
    assert.ok(r.ghost.t > 15000 && r.ghost.t < 60000, `ghost lap ${r.ghost.t}`);
    assert.equal(r.ghost.sp.length, 2, 'two splits');
    assert.ok(Math.abs(r.ghost.d.length / 4 * 100 - r.ghost.t) < 250, 'a sample every tenth of a second');
    assert.equal(r.rec.v, r.ghost.t, 'the best trial lap is the fastest-lap record');
    assert.equal(r.rec.mode, 'trial');
    assert.deepEqual(r.ach, [true, true, true]);
    assert.deepEqual(r.ghostAt, [true, true]);
    assert.equal(r.ghostSeen, true);
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  test('time trial: a crash or the item key puts you back on the line with a fresh lap', async () => {
    const page = await openGame(browser, server.url + '/', { store: { 'lr2-mode': 'trial', 'lr2-track': 'classic' } });
    const r = await page.evaluate(autopilot => {
      eval('(' + autopilot + ')')();
      join('kb0'); quickStart(); __game.sim(3 + 6);
      const c = cars[0], out = { away: c.prog > 50 };
      c.falling = c.crashed = true; c.crashT = 1; update(STEP);
      out.crash = [c.prog, c.crashed, c.lapAt === roundTime, c.alive];
      __game.sim(4); out.moved = c.prog > 20;
      readInput = () => ({ thr: 0, steer: 0, hb: false, item: true }); update(STEP);
      out.restart = [c.prog, Math.hypot(c.vx, c.vz), c.lapAt === roundTime];
      return out;
    }, autopilot.toString());
    assert.equal(r.away, true);
    assert.deepEqual(r.crash, [0, false, true, true]);
    assert.equal(r.moved, true);
    assert.deepEqual(r.restart, [0, 0, true]);
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  test('time trial on a random track keeps the track for a retry and its ghost under the track number', async () => {
    const page = await openGame(browser, server.url + '/', { store: { 'lr2-mode': 'trial', 'lr2-track': 'random' } });
    const r = await page.evaluate(() => {
      join('kb0'); const seed = trackSeed; quickStart(); toLobby(); quickStart();
      const out = { same: trackSeed === seed, key: ghostKey('rally') === 'random#' + seed + '|rally' };
      toLobby(); // a few more random tracks: only the newest GHOST_RANDOM keep their ghosts
      for (let s = 1; s <= GHOST_RANDOM + 2; s++) { trackSeed = 1000 + s; trackId = 'random'; ghostSave('rally', { t: 30000, sp: [], at: s, d: [0, 0, 0, 0, 1, 1, 1, 1] }) }
      trackId = 'ridge'; ghostSave('rally', { t: 30000, sp: [], at: 0, d: [0, 0, 0, 0, 1, 1, 1, 1] });
      out.kept = Object.keys(ghostsAll()).sort();
      return out;
    });
    assert.equal(r.same, true);
    assert.equal(r.key, true);
    assert.equal(r.kept.length, 8 + 1);
    assert.ok(r.kept.includes('ridge|rally') && r.kept.includes('random#1010|rally') && !r.kept.includes('random#1001|rally'));
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  test('grand prix: each round scores a point per car outlasted, cars out together share their place', async () => {
    const page = await openGame(browser, server.url + '/', { store: { 'lr2-mode': 'cup', 'lr2-cup': 'meadow' } });
    const r = await page.evaluate(() => {
      for (let k = 0; k < 4; k++) join('cpu' + k);
      quickStart(); __game.sim(4);
      const [a, b, c, d] = cars;
      __game.drop(a, b); // two out in the same moment: neither outlasted anyone
      __game.drop(c);    // then one more: it outlasted those two
      return { pts: cars.map(k => k.score), state, track: trackId, chips: $('chips').textContent };
    });
    assert.deepEqual(r.pts, [0, 0, 2, 3]);
    assert.equal(r.state, 'roundover');
    assert.equal(r.track, 'classic');
    assert.match(r.chips, /1\/3 · round 1/);
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  test('classic points are a tug of war as Mashed scores it: four cars start on 6 of 12 and a round pays -2, -1, +1 and +2; only the round winner can take the winning point, and the end game stops the losses', async () => {
    const page = await openGame(browser, server.url + '/', { store: { 'lr2-mode': 'race', 'lr2-track': 'classic' } });
    const r = await page.evaluate(() => {
      for (let k = 0; k < 4; k++) join('cpu' + k);
      const note = $('lobbyNote').textContent;
      quickStart(); __game.sim(4);
      const start = cars.map(k => k.points), pips = document.querySelectorAll('#chips .chip')[0].querySelectorAll('.pip').length;
      const [a, b, c] = cars;
      const outs = () => { __game.drop(a); __game.drop(b); __game.drop(c); };
      outs(); // first out loses two, the second one, the third takes one and the last car left two
      const one = cars.map(k => k.points), line = $('small').textContent;
      endRound(); __game.sim(4);
      __game.drop(a); __game.drop(b, c); const draw = cars.map(k => k.points); // the next two go out together: both get the points of the first of them
      for (const k of cars) k.points = 6; endRound(); __game.sim(4);
      matchT = TUG.end + 1;                 // the end game: nobody loses points any more
      outs();
      const two = cars.map(k => k.points);
      for (const k of cars) k.points = 11; endRound(); __game.sim(4); // 11 each: only whoever takes the next round wins the match
      outs(); endRound();
      return { note, start, pips, one, line, draw, two, state, win: cars.map(k => k.points) };
    });
    assert.match(r.note, /First to 12 wins/);
    assert.deepEqual(r.start, [6, 6, 6, 6]); assert.equal(r.pips, 12);
    assert.deepEqual(r.one, [4, 5, 7, 8]);
    assert.match(r.line, /Red −2 \(4\).*Blue −1 \(5\).*Yellow \+1 \(7\).*Green \+2 \(8\).*first to 12/);
    assert.deepEqual(r.draw, [2, 4, 6, 10], 'two cars out in the same moment both get the points of the first of them');
    assert.deepEqual(r.two, [6, 6, 7, 8], 'in the end game nobody loses points');
    assert.equal(r.state, 'matchover');
    assert.deepEqual(r.win, [11, 11, 11, 12], 'third place cannot take the winning point, the round winner does');
    assert.deepEqual(page.errors, []);
    await page.close();
    // two and three cars: a bar of 8 from 4, plus one and minus one
    for (const n of [2, 3]) {
      const few = await race('classic', [0, 1, 2].slice(0, n), 'race');
      const f = await few.evaluate(() => { __game.sim(4); const start = cars.map(k => k.points); for (const k of cars.slice(0, -1)) __game.drop(k); return { start, end: cars.map(k => k.points), pips: document.querySelectorAll('#chips .chip')[0].querySelectorAll('.pip').length, line: $('small').textContent }; });
      assert.deepEqual(f.start, Array(n).fill(4)); assert.equal(f.pips, 8);
      assert.deepEqual(f.end, n === 2 ? [3, 5] : [3, 4, 5]); assert.match(f.line, /first to 8/);
      await few.close();
    }
  });

  test('grand prix: three tracks of three rounds, a table between tracks, a podium and the cup achievements at the end', async () => {
    const page = await openGame(browser, server.url + '/', { store: { 'lr2-mode': 'cup', 'lr2-cup': 'cliff', 'lr2-cpu': 'hard' } });
    const r = await page.evaluate(() => {
      join('kb0'); for (let k = 0; k < 3; k++) join('cpu' + k);
      const out = { tracks: [], tables: [], matches: SD.tot.matches };
      quickStart();
      for (let round = 0; round < 9; round++) {
        while (state !== 'race') update(STEP);
        out.tracks.push(trackId);
        __game.drop(...cars.filter(c => c.bot)); // the person outlasts every CPU car
        __game.sim(3);
        if (state === 'cuptable') { out.tables.push([$('cuphead').textContent, $('cup').hidden, $('cuprows').querySelectorAll('tr').length]); cupNext(); }
      }
      out.end = [state, $('cup').hidden, $('cup').classList.contains('final'), $('cupwin').textContent, !!podMesh, cars[0].score];
      out.ach = ['cup', 'giant', 'podium'].map(a => !!SD.ach[a]); out.cups = SD.cups; out.matches = SD.tot.matches - out.matches;
      out.log = SD.log[SD.log.length - 1];
      out.onPodium = cars[0].y - podium.y;
      onKey('Escape'); out.lobby = [state, $('cup').hidden, trackId, !!podMesh];
      return out;
    });
    assert.deepEqual(r.tracks, ['ridge', 'ridge', 'ridge', 'leap', 'leap', 'leap', 'switchback', 'switchback', 'switchback']);
    assert.deepEqual(r.tables, [['Cliff cup · after Ridge (1 of 3)', false, 4], ['Cliff cup · after Leap (2 of 3)', false, 4]]);
    assert.deepEqual(r.end, ['podium', false, true, 'Red wins the Cliff cup!', true, 27]);
    assert.ok(Math.abs(r.onPodium - 3.2) < .01, 'the winner stands on the top block');
    assert.deepEqual(r.ach, [true, true, true]);
    assert.deepEqual(r.cups, { cliff: 1 });
    assert.equal(r.matches, 1, 'a whole cup is one match');
    assert.equal(r.log.result, 'won');
    assert.deepEqual(r.lobby, ['lobby', true, 'classic', false]);
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  test('grand prix over the network: a guest sees each points table and the podium, and counts the cup once', async () => {
    const wait = ms => new Promise(res => setTimeout(res, ms));
    const host = await openGame(browser, server.url + '/', { store: { 'lr2-mode': 'cup', 'lr2-cup': 'meadow' } });
    const guest = await openGame(browser, server.url + '/', { store: { 'lr2-mode': 'trial' }, seed: 777 });
    await host.evaluate(() => netHost());
    for (let k = 0; k < 40 && !(await host.evaluate(() => net.role === 'host')); k++) await wait(100);
    await guest.evaluate(() => netJoin());
    for (let k = 0; k < 60 && !(await guest.evaluate(() => net.lobbyOk)); k++) await wait(100);
    await guest.evaluate(() => join('kb0'));
    for (let k = 0; k < 40 && (await host.evaluate(() => slots.length)) < 1; k++) await wait(100);
    const lobby = await guest.evaluate(() => [gameMode, $('cupb').hidden, $('cupb').disabled, $('cupb').textContent]);
    await host.evaluate(() => { join('cpu0'); quickStart(); });
    const seen = [];
    // the host runs each round to its end (the CPU car goes out), then goes on from each table
    for (let round = 0; round < 9; round++) {
      await host.evaluate(() => { while (state !== 'race') update(STEP); __game.drop(...cars.filter(c => c.bot)); for (let k = 0; k < 240 * 3; k++) update(STEP); netTick(); });
      for (let k = 0; k < 40; k++) {
        await wait(50);
        const g = await guest.evaluate(() => [state, $('cup').hidden, $('cuphead').textContent]);
        if (!g[1]) { seen.push(g[2]); break; }
        if (round % 3 !== 2) break;
      }
      await host.evaluate(() => { if (state === 'cuptable') cupNext(); netTick(); });
      await wait(100);
    }
    for (let k = 0; k < 40 && (await guest.evaluate(() => state)) !== 'podium'; k++) { await host.evaluate(() => netTick()); await wait(50); }
    const end = await guest.evaluate(() => [state, !!podMesh, $('cupwin').textContent, $('cupgo').hidden, SD.tot.matches, SD.log[SD.log.length - 1].result]);
    assert.deepEqual(lobby, ['cup', false, true, 'CupMeadow cup']);
    assert.deepEqual(seen, ['Meadow cup · after Classic (1 of 3)', 'Meadow cup · after Corkscrew (2 of 3)', 'Meadow cup · final standings']);
    assert.deepEqual(end, ['podium', true, 'Red wins the Meadow cup!', true, 1, 'won']);
    assert.deepEqual(host.errors, []);
    assert.deepEqual(guest.errors, []);
    await host.close(); await guest.close();
  });

  // ---------- weapons ----------
  // two CPU cars parked on a straight with nothing crossing it; only the items are stepped, so each check is exact
  async function armory(track = 'classic', mode = 'practice') {
    const page = await race(track, [0, 0], mode);
    await page.evaluate(() => {
      state = 'race';
      window.straight = () => { const ok = k => { for (let d = -5; d < 50; d++) { const j = (k + d + N) % N; if (CROSS[j] || BRIDGE[j]) return false; } return true; };
        let i = 0; while (i < N && !ok(i)) i += 3; return i; };
      window.park = (c, k, f = 0) => { place(c, wrapI(k), f); c.vx = c.vz = 0; };
      window.stepItems = sec => { for (let t = 0; t < sec; t += STEP) updateItems(STEP); };
      // fire: the item key goes down, and stays down. tap: down and up again (what the Mortar needs to fire)
      window.fire = (c, k) => { giveItem(c, k); useItem(c); };
      window.tap = c => { useItem(c); releaseItem(c); };
    });
    return page;
  }

  test('the power-up table: every item has a name, an icon, a sound, a place in the Help legend and a CPU rule', async () => {
    const page = await openGame(browser, server.url + '/');
    const r = await page.evaluate(() => {
      const bot = String(botWantsItem);
      return Object.keys(ITEMS).map(k => ({ k, ok: !!(ITEMS[k].name && ITEMS[k].does && ITEMS[k].svg && (SFX.use[k] || SFX[k])) && bot.includes(`case'${k}'`),
        legend: document.getElementById('legend').textContent.includes(ITEMS[k].name) }));
    });
    assert.deepEqual(Object.fromEntries(r.map(x => [x.k, x.ok && x.legend])), Object.fromEntries(r.map(x => [x.k, true])));
    assert.deepEqual(r.map(x => x.k).sort(), ['drum', 'flame', 'flash', 'gun', 'hook', 'mine', 'missile', 'mortar', 'oil', 'scatter', 'shield', 'strike']);
    await page.close();
  });

  test('a Rattler fires its 50 rounds only while the key is held, knocks the car ahead sideways and twists it, credits the shooter, and a shield stops it', async () => {
    const page = await armory();
    const r = await page.evaluate(() => {
      const [a, b] = cars, i = straight(), k = i + Math.round(18 / SPACING), side = () => (b.vx * NX[k] + b.vz * NZ[k]);
      park(a, i); park(b, k); fire(a, 'gun'); const rounds = a.ammo; let spin = 0;
      for (let t = 0; t < .6; t += STEP) { updateItems(STEP); spin = Math.max(spin, Math.abs(b.w)); }
      const after = a.ammo; releaseItem(a); stepItems(.6); const paused = a.ammo, kept = a.item; // key up: the stream stops, the rest stays
      useItem(a); for (let t = 0; t < 3.2; t += STEP) { updateItems(STEP); spin = Math.max(spin, Math.abs(b.w)); }
      const hit = { side: Math.abs(side()), along: b.vx * TX[k] + b.vz * TZ[k], by: b.hitBy === a, left: shots.length, spin, item: a.item };
      park(a, i); park(b, k); b.shieldT = 5; fire(a, 'gun'); stepItems(3.6);
      return { rounds, after, paused, kept, every: GUN.every, hit, shielded: Math.hypot(b.vx, b.vz) };
    });
    assert.equal(r.rounds, 50);
    assert.ok(Math.abs((50 - r.after) - .6 / r.every) <= 1.5, `held for .6 s it fired ${50 - r.after} rounds, one every ${r.every} s`);
    assert.ok(r.paused === r.after && r.kept === 'gun', 'with the key up nothing fires and the gun stays in hand');
    assert.ok(r.hit.side > 12, `pushed ${r.hit.side.toFixed(1)} sideways`);
    assert.ok(r.hit.side > Math.abs(r.hit.along), 'more sideways than forward');
    assert.ok(r.hit.spin > 1.5, `twisted (${r.hit.spin.toFixed(2)} rad/s), so it is hard to steer`);
    assert.ok(r.hit.by, 'the shooter gets the knock-off');
    assert.ok(r.hit.left === 0 && r.hit.item === null, 'every round is gone after the stream, and the gun with it');
    assert.equal(r.shielded, 0);
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  test('laser sights: green while searching, red on a lock; the Seeker hunts the car it locked on, and the Rattler stream bends toward it', async () => {
    const page = await armory('classic', 'race');
    const r = await page.evaluate(() => {
      const [a, b] = cars, i = straight(); park(a, i); park(b, i + Math.round(40 / SPACING), .35);
      giveItem(a, 'gun'); sync(1 / 60); const S = sights[a.slot];
      const gunLock = { lock: lockOn(a, 'gun') === b, red: S.m.color.equals(LASER_RED), shown: S.beam.visible && S.ring.visible };
      park(b, i + Math.round(40 / SPACING), .35); b.x += NX[b.idx] * 9; b.z += NZ[b.idx] * 9; // well off the beam
      sync(1 / 60); const free = { lock: !!lockOn(a, 'gun'), green: S.m.color.equals(LASER_GREEN), ring: S.ring.visible };
      // the stream bends toward a locked car that sits a little off the nose
      park(b, i + Math.round(30 / SPACING)); b.x = a.x + Math.sin(a.h) * 30 - Math.cos(a.h) * 3; b.z = a.z + Math.cos(a.h) * 30 + Math.sin(a.h) * 3; fire(a, 'gun'); stepItems(.1);
      const lt = s => (s.vx * NX[i] + s.vz * NZ[i]) * Math.sign((b.x - a.x) * NX[i] + (b.z - a.z) * NZ[i]);
      const bend = shots.length ? shots.reduce((m, s) => m + lt(s), 0) / shots.length : -99;
      clearItems(); a.item = null;
      // a Seeker with a lock goes for the locked car, not the leader
      park(b, i + Math.round(50 / SPACING)); leader = a; giveItem(a, 'missile'); const locked = lockOn(a, 'missile') === b; useItem(a);
      return { gunLock, free, bend, locked, target: missiles[0] && missiles[0].t === b, none: !S.beam.visible || !!a.item };
    });
    assert.deepEqual(r.gunLock, { lock: true, red: true, shown: true });
    assert.deepEqual(r.free, { lock: false, green: true, ring: false });
    assert.ok(r.bend > 1, `the stream bends toward the locked car (${r.bend})`);
    assert.ok(r.locked && r.target, 'the Seeker hunts the car its laser locked on');
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  test('a Scattergun blasts out of both sides at once: it throws a car on each side outward, lifts a light car more than a heavy one, and misses cars ahead', async () => {
    const page = await armory();
    const r = await page.evaluate(() => {
      const [a, b] = cars, i = straight();
      // a second rival, so one shot can hit a car on each side
      const c = newBody({ spec: SPECS[2], m: SPECS[2].mass, I: SPECS[2].mass * 1.6, circles: [-SPECS[2].len, SPECS[2].len], cr: SPECS[2].rad, reach: SPECS[2].len + SPECS[2].rad, rr: SPECS[2].rad + .2, src: 'cpu9', bot: true, slot: 2, mesh: carMesh('hauler', COLORS[2]) });
      cars.push(c); scene.add(c.mesh.root);
      const side = (o, s) => (o.vx * NX[i] + o.vz * NZ[i]) * s;
      const both = () => { park(a, i); park(b, i, 0); park(c, i, 0); b.x += NX[i] * 4.5; b.z += NZ[i] * 4.5; c.x -= NX[i] * 4.5; c.z -= NZ[i] * 4.5; b.hitBy = c.hitBy = null; b.spec = SPECS[1]; b.m = SPECS[1].mass; };
      both(); fire(a, 'scatter');
      const two = { b: side(b, 1), c: side(c, -1), bUp: b.vy, cUp: c.vy, by: b.hitBy === a && c.hitBy === a, kick: Math.hypot(a.vx, a.vz) };
      park(a, i); park(b, i + Math.round(9 / SPACING)); park(c, i + 60); b.hitBy = null; fire(a, 'scatter');
      const ahead = { v: Math.hypot(b.vx, b.vz), by: b.hitBy };
      both(); b.shieldT = 5; fire(a, 'scatter'); const shielded = Math.hypot(b.vx, b.vz);
      return { two, ahead, shielded, light: b.m, heavy: c.m };
    });
    assert.ok(r.two.b > 8 && r.two.c > 4, `both thrown outward (${r.two.b.toFixed(1)}, ${r.two.c.toFixed(1)})`);
    assert.ok(r.two.by, 'the shooter gets both knock-offs');
    assert.ok(r.two.bUp > 10, `the light car flies (${r.two.bUp.toFixed(1)} up)`);
    assert.ok(r.two.bUp > r.two.cUp * 2, 'the heavy car barely leaves the road');
    assert.ok(r.two.kick < .01, 'two equal blasts: the shooter is not pushed');
    assert.ok(r.ahead.v < .01 && !r.ahead.by, 'a car straight ahead is untouched');
    assert.equal(r.shielded, 0);
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  test('a Grapple reels you in toward the car ahead on the road, drags it back, lets go when close, and never hooks across a gap', async () => {
    const page = await armory();
    const r = await page.evaluate(() => {
      const [a, b] = cars, i = straight(), k = i + Math.round(40 / SPACING);
      park(a, i); park(b, k); fire(a, 'hook'); const hooked = a.hook === b;
      let gap0 = Math.hypot(b.x - a.x, b.z - a.z), top = 0, bBack = 0;
      for (let s = 0; s < 240 * .5; s++) { updateItems(STEP); top = Math.max(top, a.vx * TX[i] + a.vz * TZ[i]); bBack = Math.min(bBack, b.vx * TX[k] + b.vz * TZ[k]); }
      const pulling = a.hookT > 0;
      for (let s = 0; s < 240 * 1; s++) { a.x += a.vx * STEP; a.z += a.vz * STEP; updateItems(STEP); }
      const done = a.hookT === 0;
      // a car further round the track but close in a straight line (across the gap of a bend) is not hooked
      park(a, i); park(b, k); b.idx = (i + N - 30) % N; fire(a, 'hook'); const noBack = !a.hook;
      return { hooked, top, bBack, pulling, done, noBack, maxV: a.spec.maxV };
    });
    assert.ok(r.hooked, 'hooks the car ahead');
    assert.ok(r.top > 20, `reels in at ${r.top.toFixed(1)}`);
    assert.ok(r.top <= r.maxV * 1.3 + .01, 'never faster than the cap');
    assert.ok(r.bBack < -3, 'drags the target back');
    assert.ok(r.pulling && r.done, 'pulls for about a second, then lets go');
    assert.ok(r.noBack, 'a car behind on the road is not hooked');
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  test('Rattler rounds set off a mine in their path and shoot down a missile', async () => {
    const page = await armory();
    const r = await page.evaluate(() => {
      const [a, b] = cars, i = straight(); park(a, i); park(b, i + 60);
      const fx = Math.sin(a.h), fz = Math.cos(a.h);
      dropMine(b); const mine = hazards[0]; mine.x = a.x + fx * 14; mine.z = a.z + fz * 14; mine.y = a.gy; mine.arm = 0;
      fire(a, 'gun'); stepItems(1); const mineGone = !hazards.length;
      clearItems();
      // b turns round and shoots at a missile coming for it
      park(a, i); park(b, i + Math.round(36 / SPACING)); b.h += Math.PI; leader = b; fire(a, 'missile'); const m = missiles[0]; m.pos = a.idx + 8 / SPACING; m.lat = 0;
      fire(b, 'gun'); stepItems(.5);
      return { mineGone, missileGone: !missiles.length, bHit: Math.hypot(b.vx, b.vz) };
    });
    assert.ok(r.mineGone, 'the mine went off');
    assert.ok(r.missileGone, 'the missile was shot down');
    assert.equal(r.bHit, 0, 'the missile never reached its target');
    await page.close();
  });

  test('a Seeker follows the road to the leader and blows up on it; one that has gone past burns out', async () => {
    const page = await armory();
    const r = await page.evaluate(() => {
      const [a, b] = cars, i = straight(); park(a, i); park(b, i + Math.round(60 / SPACING), .3); leader = b;
      fire(a, 'missile'); let t = 0; while (missiles.length && t < 4) { stepItems(STEP); t += STEP; }
      const hit = { t, dv: Math.hypot(b.vx, b.vz), up: b.vy, by: b.hitBy === a };
      park(a, i); park(b, i + 40); leader = b; fire(a, 'missile');
      const m = missiles[0]; m.x = b.x + Math.sin(b.h) * 6; m.z = b.z + Math.cos(b.h) * 6; m.h = b.h; m.pos = b.idx; // just past it, flying away
      stepItems(1.5);
      return { hit, missed: !missiles.length && Math.hypot(b.vx, b.vz) === 0 };
    });
    assert.ok(r.hit.t < 1.5, `hit after ${r.hit.t.toFixed(2)} s`);
    assert.ok(r.hit.dv > 10 && r.hit.up > 5, 'the target is thrown');
    assert.ok(r.hit.by);
    assert.ok(r.missed, 'a missile that has gone past does not turn back');
    await page.close();
  });

  test('a Mortar holds three shells, one a press, lobbed when the key is let go; each ring shows just ahead of landing, a direct hit throws the car high, and a car far from the rings is safe', async () => {
    const page = await armory();
    const r = await page.evaluate(() => {
      const [a, b] = cars, i = straight(), k = i + Math.round(40 / SPACING); park(a, i); park(b, k);
      fire(a, 'mortar'); stepItems(.3); const cocked = mortars.length; releaseItem(a); const first = mortars.length, left = a.ammo; tap(a); tap(a); const gone = a.item;
      const three = mortars.length, near = Math.min(...mortars.map(m => Math.hypot(m.tx - b.x, m.tz - b.z))), marks = mortars.every(m => m.mark.parent === scene);
      let up = 0; for (let t = 0; t < 1.6; t += STEP) { updateItems(STEP); up = Math.max(up, b.vy); }
      const hit = { dv: Math.hypot(b.vx, b.vz), up, gone: !mortars.length };
      // a direct hit beats a near miss
      park(b, k); blast(b.x, b.gy, b.z + MORTAR_R * .8, MORTAR_R, MOR.pow, a); const miss = b.vy;
      park(a, i); park(b, k); giveItem(a, 'mortar'); tap(a); tap(a); tap(a); let far = k + Math.round(50 / SPACING); while (Math.hypot(PX[wrapI(far)] - PX[wrapI(i)], PZ[wrapI(far)] - PZ[wrapI(i)]) < 95) far += 5; // out of the mortar's reach, wherever the road goes
      park(b, far); stepItems(2.2);
      return { cocked, first, left, gone, three, near, marks, hit, miss, dodged: Math.hypot(b.vx, b.vz) };
    });
    assert.equal(r.cocked, 0, 'nothing flies while the key is held down');
    assert.deepEqual([r.first, r.left], [1, 2], 'letting go lobs one shell and leaves two');
    assert.ok(r.three === 3 && r.gone === null, 'two more presses, three in the air, and the Mortar is spent');
    assert.ok(r.near < 6, `aimed near the parked car (${r.near.toFixed(1)} off)`);
    assert.ok(r.marks, 'each shell has its ring');
    assert.ok((r.hit.up > 8 || r.hit.dv > 10) && r.hit.gone, `the car is hit (thrown up at ${r.hit.up.toFixed(1)}, sideways at ${r.hit.dv.toFixed(1)})`); // the shells land a little off on purpose, so how hard, and which way most, depends on the draw
    assert.ok(r.hit.up > r.miss, `thrown higher (${r.hit.up.toFixed(1)}) than by a near miss (${r.miss.toFixed(1)})`);
    assert.equal(r.dodged, 0);
    await page.close();
  });

  test('a Mortar never drops a ring where the car that fired it will be: chasing a rival at speed, or with nobody ahead', async () => {
    const page = await armory();
    const r = await page.evaluate(() => {
      const [a, b] = cars, i = straight(), out = [];
      const go = (gap, v) => { park(a, i); park(b, i + Math.round(gap / SPACING)); a.vx = TX[i] * v; a.vz = TZ[i] * v; a.vf = v; b.vx = TX[i] * v; b.vz = TZ[i] * v;
        for (const m of mortars) { scene.remove(m.mesh); scene.remove(m.mark); } mortars = [];
        for (let k = 0; k < 3; k++) fireShell(a, k);
        const ax = a.x + a.vx * MOR.T, az = a.z + a.vz * MOR.T; return Math.min(...mortars.map(m => Math.hypot(m.tx - ax, m.tz - az))); };
      out.push(go(12, 44), go(20, 40), go(40, 30));
      park(b, i + 400); out.push(go(1000, 46)); // nobody ahead: down the road
      return out;
    });
    for (const d of r) assert.ok(d > 9, `a ring ${d.toFixed(1)} m from where the shooter will be`);
    await page.close();
  });
  test('a Scattergun holds three shells, one per press, and the same car hit again quickly is thrown harder', async () => {
    const page = await armory();
    const r = await page.evaluate(() => {
      const [a, b] = cars, i = straight(), held = [];
      const put = () => { park(a, i); park(b, i); b.x += NX[i] * 5; b.z += NZ[i] * 5; };
      giveItem(a, 'scatter'); const push = [];
      for (let k = 0; k < 3; k++) { put(); roundTime += SCAT.gap + .01; useItem(a); push.push(Math.hypot(b.vx, b.vz)); held.push(a.item); }
      put(); roundTime += .05; giveItem(a, 'scatter'); useItem(a); roundTime += .1; put(); useItem(a); const tooSoon = a.ammo;
      // a rival a little ahead on one side: that side's blast swings toward it
      park(a, i); park(b, i + Math.round(9 / SPACING)); b.x += NX[i] * 6; b.z += NZ[i] * 6; b.scatBy = null; giveItem(a, 'scatter'); useItem(a); const angled = Math.hypot(b.vx, b.vz);
      return { held, push, tooSoon, angled };
    });
    assert.deepEqual(r.held, ['scatter', 'scatter', null], 'kept until the third shell');
    assert.ok(r.push[1] > r.push[0] * 1.2 && r.push[2] > r.push[1] * 1.2, `harder each hit (${r.push.map(v => v.toFixed(1))})`);
    assert.equal(r.tooSoon, 2, 'a second press right away does nothing');
    assert.ok(r.angled > 5, `a rival ahead on that side is hit (${r.angled.toFixed(1)})`);
    await page.close();
  });
  test('Mines: two in a pickup, one dropped a press right behind the car; each arms after a moment, when its red light comes on, and blows a 7 m hole', async () => {
    const page = await armory();
    const r = await page.evaluate(() => {
      const [a, b] = cars, i = straight(); park(a, i + 40); park(b, i);
      fire(a, 'mine'); stepItems(.5); const one = hazards.length, kept = [a.item, a.ammo]; releaseItem(a);
      const m = hazards[0], behind = -((m.x - a.x) * TX[a.idx] + (m.z - a.z) * TZ[a.idx]), aside = Math.abs((m.x - a.x) * NX[a.idx] + (m.z - a.z) * NZ[a.idx]);
      sync(1 / 60); const dark = m.mesh.userData.cap.material === mineLightOff;
      // driving over one that is not armed yet does nothing
      b.x = m.x; b.z = m.z; b.y = b.gy = m.y; stepItems(STEP); const early = !m.dead;
      park(b, i); stepItems(MINE.arm); sync(1 / 60);
      const lit = [mineLightOn, mineLightDim].includes(m.mesh.userData.cap.material);
      // a car just inside the blast is thrown, one just outside is not
      park(a, i + 200); park(b, i); b.x = m.x + NX[i] * (MINE.R + 1); b.z = m.z + NZ[i] * (MINE.R + 1); detonateMine(m); stepItems(STEP); const outside = Math.hypot(b.vx, b.vz);
      fire(a, 'mine'); useItem(a); const two = hazards.length, spent = a.item; // the second press drops the second mine
      // a metre to one side of the two, so both throw the car the same way (dead on a mine the throw goes a random way, and two can cancel)
      const m2 = hazards[0]; stepItems(MINE.arm + .01); park(b, i); b.x = m2.x + NX[a.idx]; b.z = m2.z + NZ[a.idx]; b.y = b.gy = m2.y; stepItems(STEP);
      return { one, kept, behind, aside, dark, early, lit, outside, two, spent, boom: m2.dead, dv: Math.hypot(b.vx, b.vz), arm: MINE.arm, R: MINE.R };
    });
    assert.equal(r.one, 1, 'one press, one mine, however long the key is held');
    assert.deepEqual(r.kept, ['mine', 1], 'the second stays in hand');
    assert.ok(r.behind > 4 && r.aside < .5, `dropped ${r.behind.toFixed(1)} m straight behind`);
    assert.ok(r.dark && r.early, 'dark and harmless while arming');
    assert.ok(r.lit, 'the red light is on once armed');
    assert.deepEqual([r.arm, r.R], [.75, 7]);
    assert.equal(r.outside, 0, 'a car a metre outside the blast is not touched');
    assert.ok(r.two === 2 && r.spent === null, 'the second press drops the second and the hands are empty');
    assert.ok(r.boom && r.dv > 10, `and it goes off under a car (${r.boom ? 'thrown at ' + r.dv.toFixed(1) : 'it did not'})`);
    await page.close();
  });

  test('an Oil slick is laid while the key is held, a pool every 1.3 m driven and ten in all; a car that drives over it spins, each pool wears out, and it lies for over a minute', async () => {
    const page = await armory();
    const r = await page.evaluate(() => {
      const [a, b] = cars, i = straight(); park(a, i + 30); park(b, i);
      const roll = sec => { for (let t = 0; t < sec; t += STEP) { a.x += a.vx * STEP; a.z += a.vz * STEP; updateItems(STEP); } }, pools = () => hazards.filter(h => h.k === 0);
      fire(a, 'oil'); stepItems(.3); const parked = pools().length; // standing still: just the first pool
      a.vx = TX[a.idx] * 30; a.vz = TZ[a.idx] * 30; roll(.13); const some = pools().length; releaseItem(a); roll(.3); const paused = pools().length, kept = [a.item, a.ammo];
      useItem(a); roll(1); const all = pools(), spread = Math.hypot(all[0].x - all[all.length - 1].x, all[0].z - all[all.length - 1].z), gone = a.item;
      const gaps = []; for (let k = 2; k < 4; k++) gaps.push(Math.hypot(all[k].x - all[k - 1].x, all[k].z - all[k - 1].z));
      stepItems(.6); const h = all[0];
      const hits = []; for (let n = 0; n < OIL.hits + 1; n++) { b.x = h.x; b.z = h.z; b.y = b.gy = h.y; b.slickT = 0; b.w = 0; stepItems(STEP); hits.push(b.slickT > 0 && Math.abs(b.w) > 3 ? h.hits : 0); }
      const last = all[all.length - 1]; stepItems(60); const stillThere = !last.dead; stepItems(10.5);
      return { parked, some, paused, kept, n: all.length, spread, gaps, gone, hits, left: h.dead, stillThere, dried: last.dead };
    });
    assert.equal(r.parked, 1, 'a parked car lays one pool and no more');
    assert.ok(r.some >= 3 && r.some <= 5, `rolling at 30 m/s for .13 s adds a few (${r.some})`);
    assert.ok(r.paused === r.some && r.kept[0] === 'oil' && r.kept[1] === 10 - r.some, 'key up: no more pools, the rest stays in hand');
    assert.ok(r.n === 10 && r.gone === null, 'ten pools in all');
    assert.ok(r.gaps.every(g => Math.abs(g - 1.3) < .2), `a pool every 1.3 m (${r.gaps.map(g => g.toFixed(2))})`);
    assert.deepEqual(r.hits.slice(0, 3), [1, 2, 3], 'three cars spin on one pool, then it is gone');
    assert.ok(r.left);
    assert.ok(r.stillThere && r.dried, 'a pool nobody touches lies for 70 seconds');
    await page.close();
  });

  test('a Flamethrower burns while the key is held, for 2.4 seconds in all; the car behind slows, twists and scorches, and its owner goes a little faster unless it leads', async () => {
    const page = await armory();
    const r = await page.evaluate(() => {
      const [a, b] = cars, i = straight(); park(a, i + Math.round(8 / SPACING)); park(b, i);
      b.vx = TX[i] * 30; b.vz = TZ[i] * 30; fire(a, 'flame'); const T = a.ammo;
      let w = 0; for (let t = 0; t < .5; t += STEP) { updateItems(STEP); w = Math.max(w, Math.abs(b.w)); }
      const burnt = { v: b.vx * TX[i] + b.vz * TZ[i], w, by: b.hitBy === a, dents: b.hits | 0 };
      const used = T - a.ammo; releaseItem(a); stepItems(.3); const out = a.flameT, kept = [a.item, a.ammo];
      useItem(a); stepItems(2.2); const spent = a.item;
      // top speed with and without the fire, behind another car and in the lead
      const top = (fire, first) => { park(a, i); leader = first ? a : b; a.flameT = fire ? 99 : 0; let v = 0; for (let t = 0; t < 6; t += STEP) { drive(a, { thr: 1, steer: 0, hb: false, item: false }, STEP); v = Math.max(v, a.vf); } return v; };
      return { T, burnt, used, out, kept, spent, plain: top(false, false), fire: top(true, false), lead: top(true, true), battle };
    });
    assert.equal(r.T, 2.4, 'fire for a couple of seconds in all');
    assert.ok(Math.abs(r.used - .5) < .02, `half a second held burns half a second of it (${r.used.toFixed(2)})`);
    assert.ok(r.out === 0 && r.kept[0] === 'flame' && Math.abs(r.kept[1] - 1.9) < .02, 'key up: the fire stops and the rest stays in hand');
    assert.equal(r.spent, null, 'held again, it burns out');
    assert.ok(r.burnt.v < 24, `the car behind slows (${r.burnt.v.toFixed(1)})`);
    assert.ok(r.burnt.w > 1 && r.burnt.by && r.burnt.dents > 0, 'twisted, credited and scorched');
    assert.ok(r.fire > r.plain * 1.05, `faster with the fire (${r.fire.toFixed(1)} vs ${r.plain.toFixed(1)})`);
    assert.ok(r.battle || Math.abs(r.lead - r.plain) < .01, `but not for the car that leads (${r.lead.toFixed(1)})`);
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  test('a Barrel bomb holds two barrels, one a press, rolled back down the road; steering swings one to that side, and it goes off on a car, on a wall or after 5 seconds with a 14 m blast', async () => {
    const page = await armory();
    const r = await page.evaluate(() => {
      const [a, b] = cars, i = straight(), k = i + Math.round(30 / SPACING); park(b, i + 80);
      const land = steer => { park(a, k); a.steer = steer; fire(a, 'drum'); stepItems(STEP); const p = barrels[0]; let x = p.x, z = p.z, rolled = false, gone = 0;
        for (let t = 0; t < 1.2 && !p.dead; t += STEP) { x = p.x; z = p.z; updateItems(STEP); rolled = rolled || !!p.rolling; }
        for (let t = 0; t < DRUM.life && !p.dead; t += STEP) { updateItems(STEP); gone = t; }
        stepItems(.5); const left = a.ammo; a.item = null; return { back: -((x - a.x) * TX[k] + (z - a.z) * TZ[k]), side: (x - a.x) * NX[k] + (z - a.z) * NZ[k], rolled, dead: p.dead, lasted: gone, one: barrels.length === 0, left }; };
      const straightOn = land(0), right = land(1), left = land(-1);
      // a car behind is thrown by a barrel landing on it
      park(a, k); park(b, k - Math.round(16 / SPACING)); a.steer = 0; fire(a, 'drum'); stepItems(1.5); const hit = Math.hypot(b.vx, b.vz), by = b.hitBy === a;
      useItem(a); const second = [barrels.length, a.item]; for (const q of barrels) q.dead = true; stepItems(STEP);
      // a car 13 m from a barrel that goes off is thrown, one 15 m away is not
      const reach = d => { park(b, k); b.vx = b.vz = 0; barrelBoom({ x: b.x + NX[k] * d, y: b.gy, z: b.z + NZ[k] * d, owner: a, mesh: barrelMesh() }); return Math.hypot(b.vx, b.vz) > 0; };
      // a barrel that rolls into a wall goes off there
      let j = 0; while (j < N && !(RAIL[j] && RAIL[wrapI(j + 6)] && RAIL[wrapI(j - 6)] && !CROSS[j])) j++;
      park(a, j + 150); park(b, j + 150); const q = { id: 9e6, x: PX[j] + NX[j] * (HW[j] - 3), y: PY[j] + .72, z: PZ[j] + NZ[j] * (HW[j] - 3), vx: NX[j] * 12, vz: NZ[j] * 12, vy: 0, owner: a, arm: 0, rot: 0, life: DRUM.life, rolling: true, mesh: barrelMesh() };
      barrels.push(q); let wallT = 0; for (; wallT < 1 && !q.dead; wallT += STEP) updateItems(STEP);
      return { straightOn, right, left, hit, by, second, near: reach(13), far: reach(15), life: DRUM.life, R: DRUM.R, railed: j < N, wall: q.dead, wallT };
    });
    assert.ok(r.straightOn.back > 10 && Math.abs(r.straightOn.side) < 3, `straight back ${r.straightOn.back.toFixed(1)}`);
    assert.ok(r.straightOn.rolled && r.straightOn.dead && r.straightOn.one, 'it lands, rolls and goes off by itself');
    assert.ok(r.straightOn.left === 1 && r.straightOn.lasted > 2, `one press rolls one barrel and leaves one; it rolled on for ${r.straightOn.lasted.toFixed(1)} s more before it went off`);
    assert.deepEqual([r.life, r.R], [5, 14]);
    assert.ok(Math.abs(r.right.side) > 6 && Math.abs(r.left.side) > 6 && Math.sign(r.right.side) !== Math.sign(r.left.side), `swung ${r.right.side.toFixed(1)} and ${r.left.side.toFixed(1)}`);
    assert.ok(r.hit > 10 && r.by, 'the car behind is thrown');
    assert.deepEqual(r.second, [1, null], 'the second press rolls the second barrel and empties the hands');
    assert.ok(r.near && !r.far, 'the blast reaches 14 m');
    assert.ok(r.railed, 'found the stretch that had rails'); // a race has no walls now; a barrel that leaves the road is gone like any other
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  test('pickups stand in rows of four across the road, three or four rows a lap, each of the four a different item, clear of crossings, and the same on every device', async () => {
    const page = await openGame(browser, server.url + '/', { store: { 'lr2-mode': 'race', 'lr2-theme': 'day' } });
    const r = await page.evaluate(() => {
      const out = {};
      for (const id of [...Object.keys(TRACKS), 'random']) {
        trackMode = id; rollTrack();
        const rows = {}; for (const p of pickups) (rows[p.row] = rows[p.row] || []).push(p);
        const spots = pickups.map(p => [p.x, p.z].map(v => v.toFixed(3)).join()).join(';'); setupProps();
        const R = Object.values(rows), at = R.map(q => q[0].i).sort((a, b) => a - b), gaps = at.map((i, k) => ((at[(k + 1) % at.length] - i + N) % N || N) * SPACING);
        out[id] = { lap: Math.round(N * SPACING), n: pickups.length, rows: R.length,
          four: R.every(q => q.length === 4 && q.every(p => p.i === q[0].i) && new Set(q.map(p => p.k)).size === 4),
          across: Math.min(...R.map(q => (q[3].lat - q[0].lat) / (2 * HW[q[0].i]))), // share of the road's width a row spans
          edge: Math.min(...R.map(q => Math.min(HW[q[0].i] + q[0].lat, HW[q[0].i] - q[3].lat))), // metres from the outer ones to the edge
          apart: Math.min(...R.map(q => q[1].lat - q[0].lat)), gap: Math.min(...gaps),
          clear: pickups.every(p => !CROSS[p.i] && !nearCrossing(p.x, p.z, 14)), same: spots === pickups.map(p => [p.x, p.z].map(v => v.toFixed(3)).join()).join(';') };
      }
      return out;
    });
    assert.deepEqual(page.errors, []);
    for (const [id, v] of Object.entries(r)) {
      assert.ok(v.rows >= 3 && v.rows <= 4 && v.n === v.rows * 4, `${id}: ${v.rows} rows on a ${v.lap} m lap`);
      assert.ok(v.four, `${id}: every row is four different items side by side`);
      assert.ok(v.across > .55 && v.edge >= 1.39 && v.edge < 2.6 && v.apart > 2.5, `${id}: a row spans ${(v.across * 100).toFixed(0)}% of the road, ${v.edge.toFixed(1)} m in from the edge, ${v.apart.toFixed(1)} m apart`);
      assert.ok(v.gap > 150, `${id}: rows are at least ${v.gap.toFixed(0)} m apart`);
      assert.ok(v.clear && v.same, `${id}: clear of crossings, and placed the same way every time`);
    }
    await page.close();
  });

  test('a pickup goes to the empty-handed car that drives through it and is back 20 seconds later; a car that already holds something only knocks it; its name shows for everyone; no Oil while a slick lies, and no Shield or Grapple without Extras', async () => {
    const page = await race('classic', [0, 1], 'race', { 'lr2-theme': 'day' });
    const r = await page.evaluate(() => {
      __game.sim(3.5); readInput = () => ({ thr: 0, steer: 0, hb: false, item: false });
      const [a, b] = cars, stepItems = sec => { for (let t = 0; t < sec; t += STEP) updateItems(STEP); }, on = (c, p) => { place(c, p.i, p.lat / HW[p.i]); c.vx = c.vz = 0; };
      // a row that stands on the starting grid is not there when the round starts
      const onGrid = o => { const d = ((o.i - lastBase) % N + N) % N; return d > N - 15 || d < 22; }, out = { grid: 0, gridOk: true };
      for (const k of [0, 4, 8]) { startRound(pickups[k].i + 8); out.grid = Math.max(out.grid, pickups.filter(onGrid).length); out.gridOk = out.gridOk && pickups.every(o => onGrid(o) === o.t > 0); }
      startRound(0); __game.sim(3.5);
      const row = pickups.filter(p => p.t <= 0 && p.row === pickups.find(q => q.t <= 0).row), [p, q] = row; out.rowLive = row.length;
      place(b, p.i + 150, 0); giveItem(b, 'mine'); const want = p.k;
      on(a, p); stepItems(STEP);
      out.take = { got: a.item === want, ammo: a.ammo === ammoOf(want), gone: p.t > 19.9 && !p.mesh.visible, call: calls.some(c => c.t > 0 && c.m.visible && c.m.material.map === callTex[want]) };
      on(b, q); stepItems(STEP); out.bump = { kept: b.item, there: q.t <= 0, hop: q.bumpT > 0 }; stepItems(.2); out.hopped = q.mesh.position.y - (q.y + 1.6) > .5;
      on(a, q); stepItems(STEP); out.full = { item: a.item === want, there: q.t <= 0 }; // hands full: the second one stays
      place(a, p.i + 150, .3); place(b, p.i + 150, -.3); stepItems(GEM.call); updateFx(GEM.call * .8); const fading = calls.some(c => c.t > 0 && c.m.material.opacity < 1); updateFx(GEM.call * .3); out.callGone = fading && calls.every(c => c.t <= 0 && !c.m.visible);
      stepItems(19.5 - GEM.call); out.notYet = p.t > 0; stepItems(.5); out.back = p.t <= 0 && p.mesh.visible && row.filter(o => o !== p && o.t <= 0).every(o => o.k !== p.k);
      const count = {}, roll = tally => { const seen = new Set(); for (let n = 0; n < 900; n++) { const k = rollPickup(null); seen.add(k); if (tally) count[k] = (count[k] || 0) + 1; } return [...seen].sort().join(); };
      out.plain = roll(true); out.even = [Math.min(...Object.values(count)), Math.max(...Object.values(count))]; hazards.push({ k: 0, dead: false, life: 9, hits: 0, arm: 0, x: 1e4, z: 1e4, y: 0, r: 1, mesh: oilMesh() }); out.slick = roll(); clearItems();
      EXTRA = EXTRASETS.on; out.extras = roll(); EXTRA = EXTRASETS.off; battle = true; out.battle = roll(); battle = false;
      return out;
    });
    assert.deepEqual(page.errors, []);
    assert.ok(r.gridOk && r.grid === 4 && r.rowLive === 4, `a row on the starting grid is not there at the start of a round, the others are (${r.grid} held back)`);
    assert.deepEqual(r.take, { got: true, ammo: true, gone: true, call: true }, 'the car gets what the pickup showed, with its ammo, and the name shows over the spot');
    assert.deepEqual(r.bump, { kept: 'mine', there: true, hop: true }, 'a car that holds something cannot take another'); assert.ok(r.hopped, 'the pickup it ran into hops');
    assert.deepEqual(r.full, { item: true, there: true });
    assert.ok(r.callGone, 'the name is gone after a second');
    assert.ok(r.notYet && r.back, 'back after 20 seconds, with an item none of its row has');
    assert.equal(r.plain, 'drum,flame,flash,gun,mine,missile,mortar,oil,scatter', 'classic offers the nine Mashed weapons');
    assert.ok(r.even[0] > 65 && r.even[1] < 140, `each about as often as the next: between ${r.even[0]} and ${r.even[1]} times in 900`);
    assert.equal(r.slick, 'drum,flame,flash,gun,mine,missile,mortar,scatter', 'no Oil while a slick lies on the road');
    assert.equal(r.extras, 'drum,flame,flash,gun,hook,mine,missile,mortar,oil,scatter,shield', 'the Shield and the Grapple come with Extras');
    assert.equal(r.battle, 'drum,flame,flash,gun,hook,mine,missile,mortar,oil,scatter,shield', 'and battle keeps them');
    await page.close();
  });

  test('a blast throws a car sideways and up, and each weapon has its own balance of the two: a mine lifts most, the Airstrike least', async () => {
    const page = await armory();
    const r = await page.evaluate(() => {
      const [a, b] = cars, i = straight(), out = { up: WPN.up, spread: WPN.spread };
      for (const kind of ['mine', 'drum', 'missile', 'mortar', 'strike']) {
        let side = 0, up = 0, lo = 1e9, hi = 0; const n = 60;
        for (let k = 0; k < n; k++) { park(a, i + 200); park(b, i); blast(b.x + NX[i] * 2, b.gy, b.z + NZ[i] * 2, 10, 1, a, kind); const h = Math.hypot(b.vx, b.vz); side += h / n; up += b.vy / n; lo = Math.min(lo, h); hi = Math.max(hi, h); }
        out[kind] = { ratio: up / side, want: LIFT[kind] * WPN.up, side, up, range: hi / lo };
      }
      out.seeker = 0; for (let k = 0; k < 40; k++) { park(a, i + 200); park(b, i); blast(b.x + NX[i] * .3, b.gy, b.z + NZ[i] * .3, MIS.R, MIS.pow, a, 'missile'); out.seeker += b.vy * b.vy / (2 * G) / CAM.len / 40; } // the mean of 40, because each blast lands WPN.spread either side of its number // how high a Seeker dead on throws a car, in car lengths
      return out;
    });
    for (const kind of ['mine', 'drum', 'missile', 'mortar', 'strike']) {
      const v = r[kind];
      assert.ok(Math.abs(v.ratio / v.want - 1) < .1, `${kind}: up ${v.up.toFixed(1)} for ${v.side.toFixed(1)} sideways, ${v.ratio.toFixed(2)} against ${v.want.toFixed(2)}`);
      assert.ok(v.range > 1.2 && v.range <= (1 + r.spread) / (1 - r.spread) + .01, `${kind}: no two hits alike, within a fifth either side (${v.range.toFixed(2)})`);
    }
    assert.ok(r.mine.ratio > r.drum.ratio && r.drum.ratio > r.missile.ratio && r.missile.ratio > r.mortar.ratio && r.mortar.ratio > r.strike.ratio, 'a mine lifts most, then the barrel bomb, the Seeker, the Mortar and the Airstrike');
    assert.ok(r.seeker > 1.2 && r.seeker < 1.9, `a Seeker dead on throws a car ${r.seeker.toFixed(3)} car lengths up`);
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  test('the Drop key throws away what a car holds, unused; every keyboard layout has one, a guest can send it, and a saved key that clashes leaves it unset', async () => {
    const page = await openGame(browser, server.url + '/', { store: { 'lr2-mode': 'practice', 'lr2-track': 'classic' } });
    const r = await page.evaluate(() => {
      join('kb0'); join('kb1'); startMatch(); while (state !== 'race') update(STEP);
      const [a, b] = cars, K = KB[0].keys, out = { keys: KB.map(m => m.keys.drop), label: ACTLABEL.drop, rows: document.querySelectorAll('#binds button').length };
      giveItem(a, 'mine'); keys.add(K.drop); update(STEP); keys.delete(K.drop); update(STEP);
      out.mine = { item: a.item, ammo: a.ammo, laid: hazards.length };
      giveItem(a, 'gun'); keys.add(K.item); for (let k = 0; k < 60; k++) update(STEP); const fired = 50 - a.ammo;
      keys.add(K.drop); update(STEP); const left = shots.length; keys.delete(K.drop); for (let k = 0; k < 240; k++) update(STEP); keys.delete(K.item);
      out.gun = { fired: fired > 2, item: a.item, stopped: shots.length === 0 && left > 0, trig: a.trig };
      keys.add(K.drop); update(STEP); keys.delete(K.drop); out.empty = a.item; // nothing in hand: nothing happens
      // a guest's car: the host reads the drop from what that device sent
      giveItem(b, 'oil'); b.net = 1; b.netIn = { thr: 0, steer: 0, hb: false, item: false, drop: false, latch: false, dlatch: true, at: performance.now(), q: 1, used: 0 };
      update(STEP); out.guest = { item: b.item, pools: hazards.filter(h => h.k === 0).length };
      return out;
    });
    assert.deepEqual(page.errors, []);
    assert.deepEqual(r.keys, ['KeyQ', 'Period', 'KeyP', 'KeyB', 'NumpadSubtract']); assert.equal(r.label, 'Drop item');
    assert.deepEqual(r.mine, { item: null, ammo: -1, laid: 0 }, 'the mines are gone and none was laid');
    assert.deepEqual(r.gun, { fired: true, item: null, stopped: true, trig: false }, 'dropping a Rattler in mid-stream stops it');
    assert.equal(r.empty, null);
    assert.deepEqual(r.guest, { item: null, pools: 0 });
    await page.close();
    const old = await openGame(browser, server.url + '/', { store: { 'lr2-keys': [{ up: 'KeyQ' }, null, { item: 'Period' }] } });
    const k = await old.evaluate(() => ({ drops: KB.map(m => m.keys.drop), up: KB[0].keys.up, item: KB[2].keys.item, name: keyName(KB[0].keys.drop) }));
    assert.deepEqual(k, { drops: ['', '', 'KeyP', 'KeyB', 'NumpadSubtract'], up: 'KeyQ', item: 'Period', name: 'none' }, 'a key somebody already uses is not taken for Drop');
    assert.deepEqual(old.errors, []);
    await old.close();
  });

  test('a Flash dazzles everyone else with one soft rise and fade (no flicker), and dazzled CPU drivers lose their line', async () => {
    const page = await armory('classic', 'race');
    const r = await page.evaluate(() => {
      const [a, b] = cars, i = straight(); park(a, i); park(b, i + 20);
      fire(a, 'flash'); const blind = [a.blindT, b.blindT];
      const levels = []; for (let t = 0; t < FLASH.T + .2; t += 1 / 30) { levels.push(flashLevel(b.blindT)); for (let s = 0; s < 8; s++) updateItems(STEP); }
      let ups = 0; for (let k = 1; k < levels.length; k++) if (levels[k] > levels[k - 1] + 1e-6 && levels[k - 1] >= .999) ups++;
      const peakAt = levels.indexOf(Math.max(...levels)) / 30, rises = levels.slice(0, levels.indexOf(Math.max(...levels)) + 1).every((v, k, l) => !k || v >= l[k - 1] - 1e-9);
      const falls = levels.slice(levels.indexOf(Math.max(...levels))).every((v, k, l) => !k || v <= l[k - 1] + 1e-9);
      // on one shared screen nobody's view whites out (it would blind the one who fired it too): the dazzled car flares
      b.blindT = FLASH.T - .5; sync(1 / 60); const shown = $('flash').style.display, flare = !!flares[b.slot] && flares[b.slot].visible && !(flares[a.slot] && flares[a.slot].visible);
      b.blindT = 0; sync(1 / 60); const after = !flares[b.slot].visible;
      // a dazzled person's steering wanders too, a little
      b.blindT = FLASH.T - .5; const bot = b.bot; b.bot = false; const p = dazzle(b, { thr: 1, steer: 0, hb: false, item: false }); b.bot = bot;
      // a dazzled CPU driver steers off its line
      b.blindT = FLASH.T - .5; const k = botBlind(b, { thr: 1, steer: 0, hb: false, item: true });
      return { blind, peakAt, rises, falls, max: Math.max(...levels), end: levels[levels.length - 1], shown, flare, after, k, p };
    });
    assert.equal(r.blind[0], 0, 'not the one who set it off');
    assert.ok(r.blind[1] > 3);
    assert.ok(r.rises && r.falls, 'it only rises, then only falls');
    assert.ok(r.peakAt >= .15 && r.peakAt < 1, `peaks after ${r.peakAt.toFixed(2)} s, not at once`);
    assert.ok(r.max <= 1 && r.end === 0);
    assert.equal(r.shown, 'none', 'no whiteout on a shared screen');
    assert.ok(r.flare, 'the dazzled car flares, the one who fired it does not');
    assert.ok(r.after, 'and the flare goes when the dazzle does');
    assert.ok(Math.abs(r.p.steer) > .05 && r.p.thr === 1, 'a dazzled person steers off a little, at full throttle');
    assert.ok(r.k.thr < 1 && Math.abs(r.k.steer) > .05 && !r.k.item, 'the CPU driver eases off and wanders');
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  test('a car knocked out of a classic round gets an Airstrike: its keys move a crosshair, the item key drops a bomb that throws a racing car, then it reloads', async () => {
    const page = await armory('classic', 'race');
    const r = await page.evaluate(() => {
      const [a, b] = cars, i = straight(); park(a, i); park(b, i + 30);
      // a third car, so the round goes on after one is out
      const c = newBody({ spec: SPECS[0], m: 1, I: 1.6, circles: [-.85, .85], cr: 1.05, reach: 1.9, rr: 1.25, src: 'kb0', bot: false, mine: true, slot: 2, mode: 'turn', mesh: carMesh('rally', COLORS[2]) });
      cars.push(c); scene.add(c.mesh.root); makeTags(); park(c, i - 30);
      eliminate(c, false, false); leader = b; camT.set(b.x, b.gy, b.z); camYaw = Math.PI; // north at the top, so screen right is +x
      stepItems(.5); const early = !!c.strike && c.strike.cd > 0;
      stepItems(1); const s = c.strike, start = [s.x, s.z];
      keys.add(KB[0].keys.right); stepItems(.5); keys.clear(); const moved = s.x - start[0];
      s.x = b.x; s.z = b.z; keys.add(KB[0].keys.item); stepItems(STEP); keys.clear(); const bomb = !!s.bomb, cd = s.cd;
      stepItems(STRIKE.T + .05);
      const hit = { dv: Math.hypot(b.vx, b.vz), by: b.hitBy === c };
      keys.add(KB[0].keys.item); stepItems(.1); keys.clear(); const again = !!s.bomb;
      sync(1 / 60); const drawn = crosses[2].g.visible, chip = document.querySelectorAll('#chips .chip')[2].querySelector('.itm') !== null, tag = c.tag.style.display;
      const snap = JSON.parse(JSON.stringify(netSnapshot())).as;
      return { early, moved, bomb, cd, hit, again, drawn, chip, tag, snap };
    });
    assert.ok(r.early, 'the crosshair comes a moment after going out');
    assert.ok(r.moved > 15, `the right key moves it right (${r.moved.toFixed(1)})`);
    assert.ok(r.bomb && r.cd > 4, 'the item key drops a bomb and starts the reload');
    assert.ok(r.hit.dv > 10 && r.hit.by, 'the racing car under it is thrown, credited to the bomber');
    assert.equal(r.again, false, 'no second bomb until it has reloaded');
    assert.ok(r.drawn && r.chip && r.tag === 'flex', 'crosshair, chip badge and tag show');
    assert.equal(r.snap.length, 1, 'the host sends the crosshair');
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  test('over the network, a guest that is out steers its crosshair: it sends the screen direction it holds, and the host moves the crosshair that way', async () => {
    const page = await armory('classic', 'race');
    const r = await page.evaluate(() => {
      const [a, b] = cars;
      // the guest side: an own car that is out, with a crosshair from the host
      b.mine = true; b.src = 'kb0'; b.alive = false; b.strike = { x: 0, z: 0, y: 0, cd: 0, bomb: null };
      net.role = 'guest'; keys.add(KB[0].keys.left); keys.add(KB[0].keys.up); netGuestUpdate(STEP); keys.clear();
      const e = net.hist.get(b.slot).slice(-1)[0]; net.role = null;
      // the host side: the same numbers arriving from that device
      b.mine = false; b.src = 'n1:kb0'; b.net = 1; b.bot = false; b.strike = null; b.netIn = { thr: e[1], steer: e[2], hb: false, item: false, latch: false, at: performance.now(), q: -1, used: 0 };
      const c = cars[0]; place(c, 10, 0); const third = newBody({ spec: SPECS[0], m: 1, I: 1.6, circles: [-.85, .85], cr: 1.05, reach: 1.9, rr: 1.25, src: 'cpu7', bot: true, slot: 2, mesh: carMesh('rally', COLORS[2]) });
      cars.push(third); place(third, 40, 0); leader = c; camT.set(c.x, c.gy, c.z); camYaw = Math.PI; // north at the top of the shared screen
      for (let t = 0; t < 1.5; t += STEP) updateItems(STEP);
      const s = b.strike; s.x = camT.x; s.z = camT.z; const x0 = s.x, z0 = s.z; for (let t = 0; t < .2; t += STEP) updateItems(STEP);
      return { e: e.slice(1, 5), dx: s.x - x0, dz: s.z - z0 };
    });
    assert.deepEqual(r.e, [.71, -.71, 0, 0], 'up and left go out as throttle and steering');
    assert.ok(r.dx < -5 && r.dz < -5, `the crosshair goes up and left on the shared screen (${r.dx.toFixed(1)}, ${r.dz.toFixed(1)})`);
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  test('CPU drivers that are out use the Airstrike, and nobody gets one in practice or a timed battle', async () => {
    const run = async (mode, store) => {
      const page = await race('switchback', [0, 1, 2, 3], mode, { 'lr2-cpu': 'hard', ...store });
      // two and a half minutes, with a rematch when a match is over: one short match can go by without a bomb falling
      const r = await page.evaluate(() => { let bombs = 0, seen = 0, t = 0;
        for (; t < 150; t += 1 / 60) { if (state === 'matchover') startMatch(true); __game.sim(1 / 60); for (const c of cars) if (c.strike) { seen++; if (c.strike.bomb && c.strike.bomb.t <= 1 / 60 + 1e-6) bombs++; } }
        return { bombs, seen }; });
      assert.deepEqual(page.errors, []); await page.close(); return r;
    };
    const classic = await run('race', {});
    assert.ok(classic.seen > 0 && classic.bombs > 0, `classic: ${JSON.stringify(classic)}`);
    assert.equal((await run('practice', {})).seen, 0);
    assert.equal((await run('battle', { 'lr2-battle': 120 })).seen, 0);
  });

  for (const track of ['classic', 'pretzel']) {
    test(`on ${track}, a blast on the road under a bridge leaves the car on the bridge alone, and rounds stay on their own level`, async () => {
      const page = await armory(track);
      const r = await page.evaluate(() => {
        const [a, b] = cars, cx = CROSSINGS.find(q => q.bridge);
        park(b, cx.ci); park(a, cx.cj); a.x = b.x; a.z = b.z; a.y = a.gy = surfY(cx.cj, a.x, a.z); // a under b
        const gap = b.y - a.y;
        blast(a.x, a.y, a.z, MORTAR_R, 1, null); const below = Math.hypot(a.vx, a.vz), above = Math.hypot(b.vx, b.vz);
        // a gun under the bridge, fired along the lower road, passes under the car on the deck
        park(a, cx.cj - Math.round(16 / SPACING)); park(b, cx.ci); b.x = PX[cx.cj]; b.z = PZ[cx.cj]; b.y = b.gy = surfY(cx.ci, b.x, b.z);
        fire(a, 'gun'); stepItems(1);
        return { gap, below, above, deck: Math.hypot(b.vx, b.vz) };
      });
      assert.ok(r.gap > 7, `the bridge is ${r.gap.toFixed(1)} above`);
      assert.ok(r.below > 7, `the car below is thrown (${r.below.toFixed(1)} m/s)`);
      assert.equal(r.above, 0, 'the car on the bridge is not');
      assert.equal(r.deck, 0, 'rounds under the bridge miss the car on it');
      assert.deepEqual(page.errors, []);
      await page.close();
    });
  }

  test('on leap, Rattler rounds fly straight on over the canyon instead of dropping into it', async () => {
    const page = await armory('leap');
    const r = await page.evaluate(() => {
      // the biggest drop in road height over a short stretch: the hump before the canyon
      let best = 0, k = 0; for (let i = 0; i < N; i++) { const d = PY[i] - PY[wrapI(i + 6)]; if (d > best) { best = d; k = i; } }
      const [a] = cars; park(a, k - 2); const y0 = a.gy; fire(a, 'gun'); let lowest = 1e9;
      for (let t = 0; t < .3; t += STEP) { updateItems(STEP); for (const s of shots) lowest = Math.min(lowest, s.y - y0); }
      return { drop: best, lowest };
    });
    assert.ok(r.drop > 2, `found a drop of ${r.drop.toFixed(1)}`);
    assert.ok(r.lowest > -3, `rounds stay level (lowest ${r.lowest.toFixed(2)} below the launch)`);
    await page.close();
  });

  test('a network guest draws the host\'s missiles, rounds, mortar shells and rings, oil, mines, barrels, fire and flashes', async () => {
    const host = await armory('classic', 'race');
    const snap = await host.evaluate(() => {
      const [a, b] = cars, i = straight(); park(a, i); park(b, i + 40); leader = b;
      fire(a, 'missile'); fire(a, 'gun'); stepItems(.2); fire(a, 'mortar'); releaseItem(a); fire(a, 'oil'); fire(b, 'mine'); fire(b, 'drum'); stepItems(.1); a.flameT = 1; b.blindT = 2;
      return JSON.parse(JSON.stringify(netSnapshot()));
    });
    const guest = await armory('classic', 'race');
    const r = await guest.evaluate(m => {
      net.role = 'guest'; net.mid = m.mid; net.lastSeq = 0; netSnap(m);
      const n = { ms: missiles.length, sh: shots.length, mo: mortars.length, hz: [...new Set(hazards.map(h => h.k))].sort().join(), ammo: cars[0].ammo, br: barrels.length, fire: cars[0].flameT, blind: cars[1].blindT };
      netGuestUpdate(1 / 30); sync(1 / 60); m.n++; m.ms = []; m.sh = []; m.mo = []; m.br = []; netSnap(m);
      return { n, want: { ms: m.ms.length, sh: m.sh.length, mo: m.mo.length }, after: [missiles.length, shots.length, mortars.length], ok: missiles.length + shots.length + mortars.length + barrels.length === 0 };
    }, snap);
    assert.deepEqual(r.n, { ms: snap.ms.length, sh: snap.sh.length, mo: snap.mo.length, hz: '0,1', ammo: snap.c[0][21], br: snap.br.length, fire: 1, blind: 2 });
    assert.equal(snap.c[0][21], 9, 'the guest is told what a car has left: nine pools of oil');
    assert.ok(snap.ms.length === 1 && snap.sh.length > 0 && snap.mo.length === 1 && snap.br.length === 1);
    assert.ok(r.ok, 'they go when the host drops them');
    assert.deepEqual(host.errors, []); assert.deepEqual(guest.errors, []);
    await host.close(); await guest.close();
  });

  test('saved power-up use from before the weapons carries over, so Full toolbox progress is kept', async () => {
    const page = await openGame(browser, server.url + '/', { store: { 'lr2-stats': { v: 1, tot: {}, used: { ink: 1, plane: 1, eraser: 1, swap: 1, ramp: 1, boost: 1, shock: 1 } } } });
    const r = await page.evaluate(() => ({ used: Object.keys(SD.used).filter(k => ITEMS[k]).sort(), have: ACHBY.toolbox.of(SD), goal: ACHBY.toolbox.goal }));
    assert.deepEqual(r.used, ['gun', 'hook', 'missile', 'oil', 'scatter']);
    assert.equal(r.have, 5); assert.equal(r.goal, 12);
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  test('a CPU driver with empty hands moves over for a pickup in the row ahead, one that holds something drives on, and what goes out of the back waits for a bend with a rival close behind', async () => {
    const page = await race('pier', [0, 0], 'race', { 'lr2-cpu': 'hard', 'lr2-theme': 'day' });
    const r = await page.evaluate(() => {
      __game.sim(3.2); const [a, b] = cars, out = {};
      // a row with straight road before it
      const row = pickups.filter(p => p.row === pickups.find(q => { for (let d = -60; d <= 5; d++) if (Math.abs(TX[wrapI(q.i + d)] - TX[q.i]) > .01) return false; return true; }).row), i = row[0].i;
      const run = held => { for (const p of pickups) { p.t = 0; p.bumpT = 0; } place(a, i - 45, .1, 0); a.vx = TX[a.idx] * 30; a.vz = TZ[a.idx] * 30; a.item = null; if (held) giveItem(a, held); a.botItemT = 99; place(b, i + 60, 0, 0);
        let lat = 0; for (let t = 0; t < 2.2 && a.idx !== i; t += STEP) { update(STEP); if (wrapI(i - a.idx) < 4) lat = (a.x - PX[a.idx]) * NX[a.idx] + (a.z - PZ[a.idx]) * NZ[a.idx]; }
        for (let t = 0; t < .4; t += STEP) update(STEP);
        return { lat, item: a.item, taken: row.filter(p => p.t > 0).map(p => +p.lat.toFixed(1)) }; };
      out.lats = row.map(p => +p.lat.toFixed(1)); out.empty = run(null); out.full = run('mine');
      // mines in hand, a rival ten metres behind: on a straight it waits, before a bend it drops one
      const P = planNow(), L = BOTLEVEL.hard, V = speedsFor(P, a.spec, L), fast = k => V[wrapI(k)] >= a.spec.maxV * SURF.top * .92;
      let st = -1, bend = -1; for (let k = 0; k < N && (st < 0 || bend < 0); k++) { let all = true; for (let d = 0; d < 30; d += 2) if (!fast(k + d)) all = false; if (all && st < 0) st = k; if (fast(k) && fast(k + 2) && !fast(k + 10) && bend < 0) bend = k; }
      const rnd = Math.random; Math.random = () => 0;
      const wants = (k, item, held) => { place(a, k, 0, 0); place(b, k - Math.round(10 / SPACING), 0, 0); a.item = item; a.ammo = 2; a.used = false; a.botItemT = -held; return botWantsItem(a, P, L, V); };
      out.rear = { found: st >= 0 && bend >= 0, straight: ['mine', 'oil', 'drum'].map(k => wants(st, k, 1)), bend: ['mine', 'oil', 'drum'].map(k => wants(bend, k, 1)), late: wants(st, 'mine', 9.5) };
      Math.random = rnd;
      return out;
    });
    assert.deepEqual(page.errors, []);
    assert.ok(r.empty.item && r.empty.taken.length === 1, `with empty hands it takes one of the row (${JSON.stringify(r.empty)}, row at ${r.lats})`);
    assert.ok(Math.abs(r.empty.lat - r.empty.taken[0]) < 1.6, `it drove across to the one it took (${JSON.stringify(r.empty)}, row at ${r.lats})`);
    assert.ok(r.full.item === 'mine' && r.full.taken.length === 0, 'with its hands full it takes none');
    assert.ok(r.rear.found, 'the pier has a straight and a bend');
    assert.deepEqual(r.rear.straight, [false, false, false], 'on a straight, mines, oil and barrels wait');
    assert.deepEqual(r.rear.bend, [true, true, true], 'before a bend, with a rival close behind, they go');
    assert.equal(r.rear.late, true, 'and after long enough they go anyway');
    await page.close();
  });

  test('CPU drivers use every weapon in a battle, and nothing breaks', async () => {
    const page = await race('switchback', [0, 1, 2, 3], 'battle', { 'lr2-battle': 120, 'lr2-cpu': 'hard' });
    const r = await page.evaluate(() => {
      const used = {}, orig = useItem; useItem = c => { if (c.item) used[c.item] = (used[c.item] || 0) + 1; orig(c); };
      const keys = Object.keys(ITEMS).filter(k => k !== 'strike'); let n = 0;
      __game.sim(4);
      for (let t = 0; t < 90 && state !== 'matchover'; t += .5) { __game.sim(.5);
        for (const c of cars) if (c.alive && !c.falling && !c.item) giveItem(c, keys[n++ % keys.length]); }
      return { used, finite: cars.every(c => [c.x, c.z, c.y].every(Number.isFinite)) };
    });
    assert.deepEqual(page.errors, []);
    assert.ok(r.finite);
    for (const k of ['hook', 'gun', 'missile', 'mortar', 'scatter', 'mine', 'oil', 'shield', 'flame', 'drum', 'flash']) assert.ok(r.used[k] > 0, `${k} used (${JSON.stringify(r.used)})`);
    await page.close();
  });

  // ---------- sound ----------
  test('sound starts after a key press, plays the race through, and stays quiet until then', async () => {
    const page = await race('classic', [0, 1, 2, 3], 'race');
    const before = await page.evaluate(() => { __game.sim(1); __audio.tick(1 / 60); return { ctx: !!__audio.ctx, counts: { ...__audio.counts } }; });
    assert.equal(before.ctx, false, 'no AudioContext before a user gesture');
    await page.keyboard.press('Shift');
    const r = await page.evaluate(() => {
      let t = 0, kick = 0, rounds = 0, was = __game.state;
      while (t < 900 && __game.state !== 'matchover') { __game.sim(1 / 30); __audio.tick(1 / 30); t += 1 / 30; if (__game.state === 'roundover' && was === 'race') rounds++; was = __game.state;
        if (!kick && __game.state === 'race') { const c = __game.cars.find(c => c.alive && !c.falling); if (c) { c.boostT = 1; kick = 1; } } } // a drift boost, which CPUs rarely build up
      __audio.tick(1 / 30);
      return { state: __game.state, ctx: __audio.ctx.state, voices: __audio.voices, counts: __audio.counts, rounds };
    });
    assert.deepEqual(page.errors, []);
    assert.equal(r.state, 'matchover');
    assert.equal(r.ctx, 'running');
    assert.equal(r.voices, 4, 'one engine voice per car');
    const c = r.counts, uses = Object.keys(c).filter(k => k.startsWith('use:'));
    assert.ok(c.count >= 4, 'countdown beeps and GO');
    // a four-car match takes three rounds at the least (6 points to 12, two at a time) and about eight on average
    assert.ok(r.rounds >= 3 && (c.win || 0) + (c.nobody || 0) === r.rounds, `a sting for every round (${(c.win || 0) + (c.nobody || 0)} in ${r.rounds} rounds)`);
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

  test('every engine has a beat of its own, pops when its driver lifts off at high revs, and the sounds have a little room around them', async () => {
    const page = await race('classic', [0, 1, 2, 3], 'race');
    await page.keyboard.press('Shift'); // sound on
    const r = await page.evaluate(() => {
      while (state !== 'race') update(STEP);
      __audio.tick(1 / 60); const E = AU.eng, c = cars[0], C = ENGINE.crackle, out = { C, rev: !!AU.rev && AU.rev.gain.value };
      out.voices = E.map(e => ({ id: e.c.spec.id, detune: e.b.detune.value, beat: !!e.lfo2 }));
      // the car pulls for `pull` seconds and then slows at `dec` m/s2 for half a second, starting at v m/s
      const run = (v, dec, pull = .4) => { const n0 = __audio.counts.crackle || 0, go = (acc, sec) => { for (let t = 0; t < sec; t += 1 / 60) { v += acc / 60; c.vf = v; c.vx = TX[c.idx] * v; c.vz = TZ[c.idx] * v; __audio.tick(1 / 60); } };
        go(12, pull); go(dec, .5); return (__audio.counts.crackle || 0) - n0; };
      const wait = sec => { for (let t = 0; t < sec; t += 1 / 60) __audio.tick(1 / 60); };
      out.lift = run(36, -14); out.again = run(36, -14); wait(C.every); out.later = run(36, -14);
      wait(C.every); out.coast = run(36, -2); wait(C.every); out.slow = run(8, -14);
      return out;
    });
    assert.deepEqual(page.errors, []);
    assert.ok(r.rev > 0 && r.rev < .4, 'a little of every sound goes through the room');
    assert.equal(r.voices.length, 4); assert.ok(r.voices.every(v => v.beat), 'a second, slower beat in every engine');
    assert.equal(new Set(r.voices.map(v => v.detune)).size, 4, 'no two seats are tuned alike');
    assert.equal(r.lift, 1, 'lifting off at speed pops once'); assert.equal(r.again, 0, `and not again within ${r.C.every} s`); assert.equal(r.later, 1);
    assert.equal(r.coast, 0, 'easing off gently does not'); assert.equal(r.slow, 0, 'nor does lifting off at low revs');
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
      place(a, low, 0); place(b, low - 30, 0); leader = a; camT.set(a.x, a.gy, a.z); camD = 50;
      update(STEP); sync(1 / 60);
      const sil = a.mesh.sil.length, on = a.mesh.silOn, gl = renderer.getContext(), px = new Uint8Array(4);
      const pixel = show => { a.mesh.sil.forEach(g => g.visible = show); renderer.render(scene, camera);
        const v = new THREE.Vector3(a.x, a.y + .8, a.z).project(camera);
        gl.readPixels(Math.round((v.x * .5 + .5) * gl.drawingBufferWidth), Math.round((v.y * .5 + .5) * gl.drawingBufferHeight), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        return [...px] };
      return { sil, on, under: pixel(true), hidden: pixel(false), deck: deckAt(a.x, a.z, a.gy + 2, a.gy + 60) >= 0 };
    });
    assert.ok(r.sil >= 3 && r.sil <= 10 && r.on, `the large shapes of a racing car's body have a silhouette, switched on (${r.sil})`);
    assert.ok(r.deck, 'the car is under the bridge');
    assert.ok(r.under[0] > r.hidden[0] + 40, 'under the deck the car shows up red: ' + JSON.stringify(r));
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  test('a car in the open looks the same with its silhouette on', async () => {
    const page = await race('classic', [0, 1], 'race');
    const r = await page.evaluate(() => {
      __game.sim(3.5); const a = cars[0]; place(a, 200, 0); leader = a; camT.set(a.x, a.gy, a.z); camD = 50; update(STEP); sync(1 / 60);
      for (const c of cars) if (c !== a) c.mesh.root.visible = false;
      const gl = renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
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
      const [a, b] = cars; __game.drop(b); // b is out: a wins the round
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
  // ---------- readability ----------
  test('every seat has a shape on its card and chip, people get a shape pin over their car, and slips wait for the end of a round', async () => {
    const page = await openGame(browser, server.url + '/', { store: { 'lr2-mode': 'race' } });
    const r = await page.evaluate(() => {
      join('kb0'); join('cpu0'); join('cpu1');
      const cards = document.querySelectorAll('#slots .slot:not(.empty) svg.shape').length;
      startMatch(); __game.sim(4); sync(1 / 60); // a second after GO, while the idle person's car is still in view
      const chips = document.querySelectorAll('#chips svg.shape').length;
      const pins = cars.map(c => c.pin.style.display === 'flex');
      notice('Achievement unlocked', 'Test', 'held'); noteTick();
      const during = document.querySelectorAll('#notes .ncard').length;
      state = 'roundover'; noteTick();
      const after = document.querySelectorAll('#notes .ncard').length;
      const c = cars[0]; giveItem(c, 'mine'); state = 'race'; sync(1 / 60); c.tag.classList.remove('open');
      for (let k = 0; k < 11 * 60; k++) placeTags(1 / 60, Object.assign([c], { multi: false }));
      return { cards, chips, pins, during, after, again: c.tag.classList.contains('open') };
    });
    assert.deepEqual(page.errors, []);
    assert.equal(r.cards, 3); assert.equal(r.chips, 3);
    assert.deepEqual(r.pins, [true, false, false]);
    assert.equal(r.during, 0); assert.equal(r.after, 1);
    assert.ok(r.again, 'an item held for 10 seconds names itself again');
    await page.close();
  });

  test('Assist eases a person away from an open edge and bounces them back once if they slide off', async () => {
    const page = await openGame(browser, server.url + '/', { store: { 'lr2-mode': 'practice', 'lr2-track': 'classic' } });
    const r = await page.evaluate(() => {
      join('kb0'); join('kb1'); slotAction(0, 'assist');
      const card = document.querySelector('#slots .slot button.assist.on') !== null;
      startMatch(); __game.sim(3.5);
      let i = 0; // a fairly level stretch with a drop on its right (at the road, or beyond the rough ground of a shore) and nothing below it
      const D = k => dropEdge(k, 1);
      for (let k = 60; k < N; k++) if (D(k) > 0 && [5, 10, 15, 20, 25].every(d => Math.abs(D((k + d) % N) - D(k)) < .5) && Math.abs(slopeAt(k)) < .06 && deckAt(PX[k] + NX[k] * (D(k) + 3), PZ[k] + NZ[k] * (D(k) + 3), FLOOR + 1, PY[k] - 1) < 0) { i = k; break; }
      readInput = c => ({ thr: 0, steer: 0, hb: false, item: false });
      const slide = c => { // a car rolling toward the edge at an angle, nobody steering
        for (const o of cars) place(o, o === c ? i : i + 200, o === c ? (D(i) - .45 * HW[i]) / HW[i] : .55); // as far from the drop as .55 of the way out is on a road with the drop at its edge
        const h = Math.atan2(TX[i] + NX[i] * .45, TZ[i] + NZ[i] * .45); c.h = h; c.vx = Math.sin(h) * 22; c.vz = Math.cos(h) * 22;
        let fell = false; for (let k = 0; k < 240 * 1.5; k++) { update(STEP); fell = fell || c.falling || c.crashed; } return fell;
      };
      const [a, b] = cars, kept = !slide(a), plain = slide(b);
      // sliding off anyway: bounced back, then not again until the cool-down is over
      place(a, i, 0); a.assistT = 0; a.falling = true; a.fallT = .1; a.x += NX[i] * (HW[i] + 2); a.z += NZ[i] * (HW[i] + 2); a.y = PY[i] - .5;
      const save1 = assistSave(a); a.falling = true; a.fallT = .1; const save2 = assistSave(a);
      return { card, i, kept, plain, save1, save2, room: outAt(a) / outAt(b) };
    });
    assert.deepEqual(page.errors, []);
    assert.ok(r.card, 'the card shows Assist on');
    assert.ok(r.i > 0);
    assert.ok(r.kept, 'the assisted car stays on the road');
    assert.ok(r.plain, 'the same slide without Assist goes over the edge');
    assert.equal(r.save1, true); assert.equal(r.save2, false);
    assert.equal(r.room, 1.2, 'an assisted car may fall a fifth further behind');
    await page.close();
  });

  test('with the system set to reduce motion, the camera does not shake and boosting cars leave no speed lines', async () => {
    const page = await openGame(browser, server.url + '/', { store: { 'lr2-mode': 'practice' } });
    const run = () => page.evaluate(() => { calmView = matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (state === 'lobby') { join('kb0'); startMatch(); __game.sim(3.5); }
      const c = cars[0]; c.boostT = 1; c.vx = TX[c.idx] * 30; c.vz = TZ[c.idx] * 30; shake = 1; aimCamera(1 / 60); const a = camera.position.clone(); shake = 1; aimCamera(1 / 60);
      const before = lines.filter(l => l.life > 0).length; sync(1 / 30);
      return { moved: camera.position.distanceTo(a), lines: lines.filter(l => l.life > 0).length - before };
    });
    const normal = await run();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const calm = await run();
    assert.ok(normal.moved > 0 && normal.lines > 0, JSON.stringify(normal));
    assert.equal(calm.moved, 0); assert.equal(calm.lines, 0);
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  // Jan's report: the Mashed-style camera kept starting side-on. A "point the way" player's battle view was pinned to
  // face north, so it only started behind the car on tracks whose start line happens to run north.
  test('every round starts with the camera behind the cars: classic and battle, both steering styles, every track', async () => {
    const bad = [];
    for (const mode of ['race', 'battle']) {
      const page = await openGame(browser, server.url + '/', { store: { 'lr2-mode': mode } });
      bad.push(...await page.evaluate(() => {
        const out = [], look = new THREE.Vector3();
        for (const tr of Object.keys(TRACKS)) for (const steer of ['turn', 'point']) {
          if (state !== 'lobby') toLobby();
          trackMode = tr; rollTrack();
          slots = [{ src: 'kb0', car: 0, mode: steer }, { src: 'cpu1', car: 1, mode: 'turn' }]; startMatch();
          for (const t of [0, 1.5, 3.2]) { // the start of the countdown, half way, and just after GO
            __game.sim(t ? (t === 1.5 ? 1.5 : 1.7) : STEP);
            const me = cars.find(c => c.src === 'kb0');
            aimCamera(1 / 60, battle ? views.find(v => v.car === me) : undefined); camera.getWorldDirection(look);
            // the shared camera faces along the road, a battle view along its own car
            const want = battle ? me.h : Math.atan2(TX[me.idx], TZ[me.idx]);
            const off = Math.abs(wrapA(Math.atan2(look.x, look.z) - want)) * 180 / Math.PI;
            if (off > 30) out.push(`${gameMode}/${tr}/${steer} at ${t}s: ${off.toFixed(0)} degrees off`);
            // a battle view sits close and low behind its car, whichever way the player steers
            if (battle) { const v = views.find(v => v.car === me); if (v.D !== CAM.chase.dist) out.push(`${gameMode}/${tr}/${steer}: view ${v.D} away, not ${CAM.chase.dist}`); }
            // and "up the screen" for point-the-way steering and the airstrike crosshair is where the camera looks
            if (Math.abs(wrapA(strikeYaw(me) - Math.atan2(look.x, look.z))) > .35) out.push(`${gameMode}/${tr}/${steer}: stick is not lined up with the screen`);
          }
        }
        return out;
      }));
      assert.deepEqual(page.errors, []);
      await page.close();
    }
    assert.deepEqual(bad, []);
  });

  test('in battle a point-the-way view turns with the road, so it stays behind a car going round the track', async () => {
    const page = await openGame(browser, server.url + '/', { store: { 'lr2-mode': 'battle', 'lr2-battle': 120 } });
    const r = await page.evaluate(() => {
      const out = {};
      for (const tr of Object.keys(TRACKS)) {
        if (state !== 'lobby') toLobby();
        trackMode = tr; rollTrack();
        slots = [{ src: 'cpu0', car: 0, mode: 'point' }, { src: 'cpu1', car: 1, mode: 'turn' }]; startMatch();
        cars[0].mine = true; setViews(); for (const w of views) if (w.car) w.yaw = w.car.h; // a CPU driver stands in for the player
        const v = views.find(w => w.car === cars[0]); __game.sim(3.3); let ok = 0, n = 0;
        for (let k = 0; k < 120; k++) {
          __game.sim(.25); const c = v.car;
          if (!c.alive || c.falling || c.crashed || Math.hypot(c.vx, c.vz) < 8) continue;
          n++; if (Math.abs(wrapA(Math.atan2(c.vx, c.vz) - v.yaw)) < Math.PI / 3) ok++;
        }
        out[tr] = ok / n;
      }
      return out;
    });
    // a view that held one heading for the whole match managed 18 to 61% here. On the ice of Frost Pier the cars
    // slide most, and how much depends on the draw: 77 to 100% over a few seeds
    for (const [tr, share] of Object.entries(r)) assert.ok(share > .7, `${tr}: the view faces within 60 degrees of the car ${(share * 100).toFixed(0)}% of the time`);
    assert.deepEqual(page.errors, []);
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
      camYaw = Math.PI; c.h = 0; TOUCH.x = 0; TOUCH.y = 1; out.ahead = readInput(c); // view facing north: screen down is +z, the way the car faces
      camYaw = Math.PI / 2; c.h = Math.PI / 2; TOUCH.x = 0; TOUCH.y = -1; out.turned = readInput(c); // the view turned to face +x: screen up is +x
      TOUCH.x = 0; TOUCH.y = 0; out.idle = readInput(c);
      TOUCH.btn.drift.add(1); TOUCH.btn.item.add(2); TOUCH.btn.drop.add(4); out.btns = readInput(c); touchRelease(); out.released = readInput(c);
      out.dropBtn = !!document.querySelector('#touch .tb.drop');
      c.mode = 'turn'; TOUCH.x = 1; TOUCH.btn.gas.add(3); out.classic = readInput(c); touchRelease(); out.from = STEER.from;
      return out;
    });
    assert.equal(r.mode, 'point'); assert.equal(r.ctl, 'Touch');
    assert.ok(r.ahead.thr > .9 && Math.abs(r.ahead.steer) < .01, JSON.stringify(r.ahead));
    assert.ok(r.turned.thr > .9 && Math.abs(r.turned.steer) < .01, JSON.stringify(r.turned));
    assert.equal(r.idle.thr, 0);
    assert.ok(r.btns.hb && r.btns.item && r.btns.drop && r.dropBtn); assert.ok(!r.released.hb && !r.released.item && !r.released.drop);
    assert.equal(r.classic.thr, 1); assert.equal(r.classic.steer, r.from, 'a classic stick starts at two thirds of full lock and builds up from there');
    assert.deepEqual(page.errors, []);
    await page.close();
  });
});
