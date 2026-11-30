// Persona play sessions: drives the real game in headless Chromium as a list of simulated players.
// Each persona sets the device (viewport, touch, pixel ratio), how they join (a key, a tap, a gamepad),
// the mode, track, theme and CPU level, and a simple human driver model for their car: a skill level for
// the line it drives, reaction lag, steering wander, whether they drift, and how they use items.
// It writes screenshots and a JSON log per persona. This is a design-review tool, not playtest data.
//   node tools/persona-play.js [outDir] [--only id,id]
const fs = require('fs');
const path = require('path');
const { startServer, launch } = require('../test/browser');
const THREE_JS = fs.readFileSync(require.resolve('three/build/three.min.js'));
// like openGame in test/browser.js, plus device settings: viewport, touch, pixel ratio
async function openGame(browser, url, { store = {}, seed = 12345, device = {} } = {}) {
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 1366, height: 768 } }, device));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.route('**/*', route => {
    const u = route.request().url();
    if (/three(\.min)?\.js$/.test(u)) return route.fulfill({ body: THREE_JS, contentType: 'application/javascript' });
    if (u.startsWith('http://127.0.0.1')) return route.continue();
    return route.abort();
  });
  await page.addInitScript(([store, seed]) => {
    let a = seed;
    Math.random = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    window.requestAnimationFrame = () => 0;
    for (const k in store) localStorage.setItem(k, JSON.stringify(store[k]));
  }, [store, seed]);
  await page.goto(url);
  await page.waitForFunction(() => window.__game, null, { timeout: 15000 });
  page.errors = errors;
  return page;
}

const OUT = path.resolve(process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'persona-out');
const onlyArg = process.argv.indexOf('--only');
const ONLY = onlyArg > 0 ? process.argv[onlyArg + 1].split(',') : null;
const PERSONAS = require('./personas.json');

// colour vision filters (Machado et al. 2009, severity 1), applied to the whole page including the WebGL canvas
const CB = {
  deutan: '0.367 0.861 -0.228 0 0  0.280 0.673 0.047 0 0  -0.012 0.043 0.969 0 0  0 0 0 1 0',
  protan: '0.152 1.053 -0.205 0 0  0.115 0.786 0.099 0 0  -0.004 -0.048 1.052 0 0  0 0 0 1 0',
  tritan: '1.256 -0.077 -0.179 0 0  -0.078 0.931 0.148 0 0  0.005 0.691 0.304 0 0  0 0 0 1 0',
};

async function run(browser, url, P) {
  const dir = path.join(OUT, P.id);
  fs.mkdirSync(dir, { recursive: true });
  const store = Object.assign({ 'lr2-mode': P.mode || 'race', 'lr2-track': P.track || 'classic', 'lr2-cpu': P.cpu || 'normal', 'lr2-look': P.look || 'ps1' }, P.store || {});
  if (P.theme) store['lr2-theme'] = P.theme;
  const device = { viewport: P.viewport || { width: 1366, height: 768 }, deviceScaleFactor: P.dpr || 1, hasTouch: !!P.touch, isMobile: !!P.mobile };
  if (P.reducedMotion) device.reducedMotion = 'reduce';
  const page = await openGame(browser, url, { store, seed: P.seed || 777, device });
  if (P.touch) await page.evaluate(() => touchMode(true));
  if (P.cb) await page.evaluate(m => {
    document.body.insertAdjacentHTML('beforeend', `<svg width="0" height="0" style="position:absolute"><filter id="cbf"><feColorMatrix type="matrix" values="${m}"/></filter></svg>`);
    document.documentElement.style.filter = 'url(#cbf)';
  }, CB[P.cb]);
  await page.evaluate(() => { resize(); for (let k = 0; k < 3; k++) sync(1 / 60); });
  const log = { id: P.id, notes: [], rounds: [], dom: {} };
  const shot = async name => { await page.evaluate(() => { if (state === 'lobby') pvTick(1 / 60); sync(1 / 60); }); await page.screenshot({ path: path.join(dir, name + '.png') }); };
  await shot('01-lobby');

  // ---- what the lobby looks like on this device ----
  log.dom.lobby = await page.evaluate(() => {
    const r = e => e && e.getBoundingClientRect();
    const fs = e => e ? parseFloat(getComputedStyle(e).fontSize) : 0;
    const btns = [...document.querySelectorAll('#lobby button')].filter(b => b.offsetParent).map(b => { const q = r(b); return { t: b.textContent.trim().slice(0, 24), w: Math.round(q.width), h: Math.round(q.height) }; });
    const L = document.querySelector('#lobby .panel');
    return { panel: L && { h: Math.round(L.scrollHeight), view: innerHeight, scrolls: L.scrollHeight > innerHeight + 2 }, note: $('lobbyNote').textContent, noteFont: fs($('lobbyNote')),
      smallButtons: btns.filter(b => b.h < 40 || b.w < 40), buttons: btns.length, turnShown: getComputedStyle($('turn')).display !== 'none', focusShown: getComputedStyle($('focus')).display !== 'none' };
  });

  // ---- join the way this person would ----
  for (const h of P.humans) {
    if (h.via === 'key') await page.keyboard.press(h.key);
    else if (h.via === 'tap') await page.tap('.tjoin');
    else if (h.via === 'pad') {
      await page.evaluate(i => {
        window.__pads = window.__pads || [];
        const pad = { index: i, connected: true, id: 'Pad', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
        window.__pads[i] = pad; navigator.getGamepads = () => window.__pads;
        pad.buttons[0] = { pressed: true, value: 1 }; pollPadList(); pollPads(); pad.buttons[0] = { pressed: false, value: 0 }; pollPadList(); pollPads();
      }, h.pad);
    }
    if (h.car) for (let k = 0; k < h.car; k++) await page.evaluate(src => { const i = slots.findIndex(s => s.src === src); if (i >= 0) slotAction(i, 'next'); }, h.src);
    if (h.assist) await page.evaluate(src => { const i = slots.findIndex(s => s.src === src); if (i >= 0 && !slots[i].assist) slotAction(i, 'assist'); }, h.src);
    if (h.mode) await page.evaluate(([src, m]) => { const s = slots.find(s => s.src === src); if (s && s.mode !== m) slotAction(slots.indexOf(s), 'mode'); }, [h.src, h.mode]);
  }
  for (let k = 0; k < (P.cpus || 0); k++) await page.evaluate(() => join('cpu' + cpuN++));
  await shot('02-seated');
  log.dom.seated = await page.evaluate(() => [...document.querySelectorAll('#slots .slot')].map(s => s.textContent.replace(/\s+/g, ' ').trim().slice(0, 90)));
  if (P.openHelp) {
    await page.click('#ctrl');
    await shot('02b-help');
    log.dom.help = await page.evaluate(() => { const d = document.querySelector('#dlg .panel'); return { words: d.innerText.split(/\s+/).length, h: d.scrollHeight, view: innerHeight }; });
    await page.click('#dlgClose');
  }
  if (P.openRecords) {
    await page.click('#recs'); await shot('02c-records');
    log.dom.records = await page.evaluate(() => document.querySelector('#sdlg .panel').innerText.split(/\s+/).length);
    await page.click('#rclose');
  }

  // ---- start ----
  if (P.touch) await page.tap('#start'); else await page.keyboard.press('Enter');
  const started = await page.evaluate(() => state);
  if (started === 'lobby') { log.notes.push('Start did nothing'); }

  // ---- hand each person's car to the driver model ----
  await page.evaluate(models => {
    const orig = readInput;
    window.__pm = models;
    readInput = function (c) {
      const m = !c.bot && window.__pm[c.src];
      if (!m) return orig(c);
      // on the grid a person holds the gas all the way and bogs down, waits for GO, or times a turbo start: `start`
      // is how often the first and the last ([bog, turbo]; the rest wait). An assumption, not playtest data
      if (state === 'countdown') {
        if (timer > (m.cd || 0)) { const r = Math.random(), [bog, turbo] = m.start || [.4, .2]; m.go = r < bog ? 9 : r < bog + turbo ? TURBO.window * (.3 + .6 * Math.random()) : 0; }
        m.cd = timer; return { thr: m.go && timer <= m.go ? 1 : 0, steer: 0, hb: false, item: false, drop: false };
      }
      m.cd = 0;
      const saved = cpuLevel; cpuLevel = m.level;
      const real = c.bot; c.bot = true; let inp = botInput(c); c.bot = real; cpuLevel = saved;
      // a person is slower on the wheel than the plan (lag: seconds to follow it) and wanders a little (noise)
      const k = Math.min(1, STEP / Math.max(STEP, (m.lag || 0) * .5));
      m.st = (m.st || 0) + (inp.steer - (m.st || 0)) * k;
      m.wn = (m.wn || 0) * .995 + (Math.random() - .5) * (m.noise || 0) * .06;
      const out = { thr: inp.thr * (m.gas || 1), steer: c.mode === 'point' ? clamp(m.st + m.wn, -1, 1) : heldSteer(c, clamp(m.st + m.wn, -1, 1), inp.thr < 0), hb: m.drift === false ? false : inp.hb, item: inp.item }; // classic steering builds up as it is held
      if (m.item === 'never') out.item = false;
      else if (m.item === 'instant') { m.t = (m.t || 0) + STEP; out.item = !!c.item && m.t % .6 < .1; }
      else if (m.item === 'slow') { if (c.item) { m.held = (m.held || 0) + STEP; out.item = m.held > 4 && m.held % 1.2 < .6; } else m.held = 0; } // after a while: the key down for .6 s, up for .6 s, until the item is used up
      return out;
    };
    for (const c of cars) if (window.__pm[c.src]) c.pmName = window.__pm[c.src].name;
    if (typeof assistSave === 'function') { const o = assistSave; window.__saves = {}; assistSave = c => { const r = o(c); if (r) window.__saves[c.src] = (window.__saves[c.src] || 0) + 1; return r; }; }
  }, Object.fromEntries(P.humans.map(h => [h.src, Object.assign({ name: h.name }, h.model)])));

  // ---- play ----
  const sim = async sec => page.evaluate(s => __game.sim(s), sec);
  await sim(1.4); await shot('03-countdown');
  const cd = await page.evaluate(() => ({ big: $('big').textContent, small: $('small').textContent, hint: $('hint').textContent }));
  log.dom.countdown = cd;
  const total = P.seconds || 60;
  let t = 0, shotMid = false, shotItem = false, shotOut = false, lastState = '', roundsSeen = 0;
  const prev = {};
  const human = P.humans.map(h => h.src);
  let roundStart = 0;
  while (t < total) {
    await sim(.25); t += .25;
    const s = await page.evaluate(h => ({ state, rt: roundTime, mesg: $('big').textContent + ' | ' + $('small').textContent,
      cars: cars.map(c => ({ src: c.src, name: NAMES[c.slot], spec: c.spec.name, alive: c.alive, falling: c.falling, crashed: c.crashed, off: c.off, left: c.left, item: c.item, lap: c.lap, prog: c.prog, sp: Math.hypot(c.vx, c.vz), points: c.points, score: c.score, crashes: c.crashes, kos: c.kos, water: !!c.inWater, hitBy: c.hitBy ? NAMES[c.hitBy.slot] : null, hitAt: c.hitAt, idx: c.idx, safe: c.safe, y: +c.y.toFixed(1), gy: +c.gy.toFixed(1) })),
      hunted: missiles.filter(p => !p.missed).map(p => NAMES[p.t.slot]), rings: mortars.length, tag: [...document.querySelectorAll('#tags .tag.open')].map(e => e.innerText).join(' / ') }), human);
    for (const c of s.cars) {
      const p = prev[c.src] || {}; const me = human.includes(c.src);
      if (me) {
        const L = (log.h = log.h || {})[c.src] = (log.h || {})[c.src] || { picked: {}, used: 0, held: 0, deaths: [], speed: 0, n: 0, hunted: 0, top: 0 };
        if (c.item && !p.item) L.picked[c.item] = (L.picked[c.item] || 0) + 1;
        if (!c.item && p.item && c.alive) L.used++;
        if (c.item) L.held += .25;
        if (c.alive && !c.falling && s.state === 'race') { L.speed += c.sp; L.n++; L.top = Math.max(L.top, c.sp); }
        if (s.hunted.includes(c.name)) L.hunted += .25;
        if (p.alive && !c.alive) L.deaths.push({ at: +s.rt.toFixed(1), how: c.crashed || p.falling ? (c.water ? 'river' : 'fell') : 'off screen', by: c.hitBy && s.rt - c.hitAt < 3.5 ? c.hitBy : null });
        if (p.crashes !== undefined && c.crashes > p.crashes) L.deaths.push({ at: +s.rt.toFixed(1), how: 'crash (respawned)', at2: [p.idx, p.safe, p.y, p.gy, c.idx], by: c.hitBy && s.rt - c.hitAt < 3.5 ? c.hitBy : null });
        if (c.item && !p.item && !shotItem) { shotItem = true; await page.evaluate(() => __game.sim(.3)); await shot('05-item'); log.dom.itemTag = await page.evaluate(() => [...document.querySelectorAll('#tags .tag.open')].map(e => e.innerText)); }
        if (p.alive && !c.alive && !shotOut) { shotOut = true; await shot('06-out'); }
      }
      prev[c.src] = c;
    }
    if (!shotMid && t >= 9) { shotMid = true; await shot('04-race'); log.dom.chips = await page.evaluate(() => $('chips').innerText.replace(/\s+/g, ' ')); }
    if (s.state === 'roundover' && lastState !== 'roundover') {
      roundsSeen++;
      log.rounds.push({ n: roundsSeen, len: +(s.rt).toFixed(1), msg: s.mesg, alive: s.cars.filter(c => c.alive).map(c => c.name) });
      if (roundsSeen === 1) await shot('07-roundover');
    }
    if (s.state === 'cuptable' && lastState !== 'cuptable') { await shot('08-cuptable'); await page.evaluate(() => cupNext()); }
    if (s.state === 'matchover' || s.state === 'podium') {
      await sim(1.5); await shot('09-end');
      log.result = s.mesg; log.endState = s.state;
      log.final = s.cars.map(c => ({ name: c.name, src: c.src, points: c.points, score: c.score, crashes: c.crashes, kos: c.kos }));
      break;
    }
    lastState = s.state;
  }
  log.played = t;
  if (!log.final) { const f = await page.evaluate(() => cars.map(c => ({ name: NAMES[c.slot], src: c.src, points: c.points, score: c.score, crashes: c.crashes, kos: c.kos, lap: c.lap }))); log.final = f; await shot('09-end'); }
  if (P.mode === 'trial') log.trial = await page.evaluate(() => ({ chips: $('chips').innerText, laps: cars[0] && cars[0].lap }));
  for (const k in log.h || {}) { const L = log.h[k]; L.avgSpeed = +(L.speed / Math.max(1, L.n)).toFixed(1); L.top = +L.top.toFixed(1); delete L.speed; delete L.n; }
  log.assistSaves = await page.evaluate(() => window.__saves || {});
  log.errors = page.errors;
  fs.writeFileSync(path.join(dir, 'log.json'), JSON.stringify(log, null, 1));
  await page.context().close();
  return log;
}

(async () => {
  const server = await startServer();
  const browser = await launch();
  try {
    for (const P of PERSONAS) {
      if (ONLY && !ONLY.includes(P.id)) continue;
      const t0 = Date.now();
      try {
        const log = await run(browser, server.url + '/', P);
        console.log(P.id, ((Date.now() - t0) / 1000).toFixed(0) + 's', log.result || '', JSON.stringify(log.h || {}).slice(0, 300));
      } catch (e) { console.log(P.id, 'FAILED', e.message.split('\n')[0]); }
    }
  } finally { await browser.close(); server.stop(); }
})();
