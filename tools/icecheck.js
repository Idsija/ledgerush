// Surface feel check: drives one car on each road surface with fixed inputs and prints how it behaves, for a person
// and for a CPU car (SURFACES in js/core.js). The car stands still on the road while only its speeds are worked out,
// so the shape of the track does not come into it.
//   node tools/icecheck.js [--surfaces dry,wet,snow,ice]
//   shove   a car at 35 m/s knocked sideways at 8 m/s, on the gas, steering straight: how long the slide lasts (s)
//           and how far it carries the car sideways (m)
//   bend    full lock at 30 m/s on the gas for 0.6 s: the slip angle at the end (degrees) and the speed left (m/s)
//   coast   off the gas from 40 m/s for 3 s: the speed left (m/s)
//   pull    on the gas at 25 m/s while sliding at 30 degrees, steering straight, for 1 s: the speed gained (m/s)
// Needs Playwright (npm i --no-save playwright).
const { startServer, launch, openGame } = require('../test/browser');

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const SURFS = arg('surfaces', 'dry,wet,snow,ice').split(',');

(async () => {
  const srv = await startServer(), browser = await launch();
  try {
    const page = await openGame(browser, srv.url, { store: { 'lr2-mode': 'practice', 'lr2-track': 'classic' } });
    const rows = await page.evaluate(SURFS => {
      slots = [{ src: 'cpu0', car: 0, mode: 'turn' }]; startMatch();
      for (let k = 0; k < 4000 && state !== 'race'; k++) update(STEP);
      const c = cars[0], out = [];
      const run = (bot, setup, inp, secs, each) => {
        Object.assign(c, { bot, steer: inp.steer, load: 0, charge: 0, boostT: 0, kickT: 0, slickT: 0, knockT: 0, flameT: 0, w: 0, h: 0, y: c.gy });
        setup();
        for (let t = 0; t < secs; t += STEP) { drive(c, inp, STEP); if (each && each(t) === false) break; }
      };
      const set = (vf, vr) => { const fx = Math.sin(c.h), fz = Math.cos(c.h); c.vx = fx * vf - fz * vr; c.vz = fz * vf + fx * vr; };
      for (const id of SURFS) for (const bot of [false, true]) {
        setSurface(id, null);
        const r = { surface: id, driver: bot ? 'cpu' : 'person' };
        let side = 0, dur = 0;
        run(bot, () => set(35, 8), { thr: 1, steer: 0, hb: false }, 6, t => { side += Math.abs(c.vr) * STEP; dur = t; return Math.abs(c.vr) > 1 });
        r.shove = dur.toFixed(2) + ' s ' + side.toFixed(1) + ' m';
        run(bot, () => set(30, 0), { thr: 1, steer: 1, hb: false }, .6);
        r.bend = (Math.atan2(Math.abs(c.vr), Math.abs(c.vf)) * 57.3).toFixed(0) + ' deg ' + Math.hypot(c.vf, c.vr).toFixed(1) + ' m/s';
        run(bot, () => set(40, 0), { thr: 0, steer: 0, hb: false }, 3);
        r.coast = c.vf.toFixed(1);
        run(bot, () => set(25 * Math.cos(.5236), 25 * Math.sin(.5236)), { thr: 1, steer: 0, hb: false }, 1);
        r.pull = (Math.hypot(c.vf, c.vr) - 25).toFixed(1);
        out.push(r);
      }
      return out;
    }, SURFS);
    console.table(rows);
  } finally { await browser.close(); srv.stop(); }
})().catch(e => { console.error(e); process.exit(1); });
