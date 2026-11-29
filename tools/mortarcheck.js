// Mortar self-hits: every CPU car is handed a Mortar again and again, and each shell's blast is checked for
// whether it caught the car that fired it, and whether it caught anyone else.
//   node tools/mortarcheck.js [--secs 240] [--tracks classic,ridge,...] [--set '{"MOR":{"T":.7}}']
// Needs Playwright (npm i --no-save playwright).
const { startServer, launch, openGame } = require('../test/browser');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const SECS = +arg('secs', 240), SET = arg('set', '');
const TRACKS = arg('tracks', 'classic,ridge,corkscrew,pretzel,leap,switchback,pier').split(',');

(async () => {
  const server = await startServer(), browser = await launch();
  const tot = { shells: 0, self: 0, other: 0, fast: 0, fastSelf: 0, aimed: 0, aimedSelf: 0 };
  for (const [n, track] of TRACKS.entries()) {
    const page = await openGame(browser, server.url + '/', { store: { 'lr2-mode': 'race', 'lr2-track': track, 'lr2-cpu': 'normal' }, seed: 500 + n * 31 });
    const r = await page.evaluate(([SECS, SET]) => {
      if (SET) { const o = JSON.parse(SET); for (const k in o) Object.assign(eval(k), o[k]); }
      const res = { shells: 0, self: 0, other: 0, fast: 0, fastSelf: 0, aimed: 0, aimedSelf: 0 };
      const of = fireShell; fireShell = function (c, k) {
        const aimed = !!rivalAhead(c, 10, 85); of(c, k); const m = mortars[mortars.length - 1];
        m.v0 = Math.hypot(c.vx, c.vz); m.aimed = aimed;
      };
      const ob = blast; blast = function (x, y, z, R, pow, owner, kind) {
        if (kind === 'mortar' && state === 'race') {
          const m = mortars.find(q => q.tx === x && q.tz === z) || {};
          const near = b => b.alive && !b.falling && Math.abs(b.y - y) < 4 && Math.hypot(b.x - x, b.z - z) < R;
          const self = near(owner), other = cars.some(b => b !== owner && near(b)), fast = m.v0 > 30;
          res.shells++; res.self += self; res.other += other; res.fast += fast; res.fastSelf += fast && self;
          res.aimed += !!m.aimed; res.aimedSelf += !!m.aimed && self;
        }
        return ob(x, y, z, R, pow, owner, kind);
      };
      slots = [0, 1, 2, 3].map(k => ({ src: 'cpu' + k, car: k, mode: 'turn' }));
      startMatch();
      let t = 0, k = 0;
      while (t < SECS) {
        if (state === 'race') for (const c of cars) if (c.alive && !c.item && !(c.morN > 0)) giveItem(c, 'mortar');
        update(STEP); if (k++ % 2) aimCamera(STEP * 2); t += STEP;
        if (state === 'matchover') { toLobby(); startMatch(); }
      }
      return res;
    }, [SECS, SET]);
    if (page.errors.length) console.error(track, page.errors.slice(0, 3));
    await page.close();
    for (const k in tot) tot[k] += r[k];
    console.log(track.padEnd(11), `shells ${r.shells}  hit own car ${r.self} (${Math.round(100 * r.self / r.shells)}%)  hit a rival ${r.other} (${Math.round(100 * r.other / r.shells)}%)`);
  }
  await browser.close(); server.stop();
  const p = (a, b) => b ? Math.round(100 * a / b) + '%' : '-';
  console.log(`\nall: ${tot.shells} shells, hit own car ${p(tot.self, tot.shells)}, hit a rival ${p(tot.other, tot.shells)}`);
  console.log(`  aimed at a rival: ${tot.aimed} shells, own car ${p(tot.aimedSelf, tot.aimed)}; down the road: ${tot.shells - tot.aimed}, own car ${p(tot.self - tot.aimedSelf, tot.shells - tot.aimed)}`);
  console.log(`  fired above 30 m/s: ${tot.fast} shells, own car ${p(tot.fastSelf, tot.fast)}`);
})();
