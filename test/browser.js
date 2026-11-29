// Shared set-up for the browser checks: starts server.js on a free port, opens headless Chromium
// and serves three.js r128 from npm in place of cdnjs, so the checks run offline.
// Playwright is not a dependency of the game. When it is missing the browser checks are skipped:
//   npm i --no-save playwright && npx playwright install chromium
const { spawn } = require('child_process');
const fs = require('fs');
const net = require('net');
const path = require('path');

const ROOT = path.join(__dirname, '..');
let playwright = null;
try { playwright = require('playwright'); } catch (e) { /* skipped below */ }

const THREE_JS = fs.readFileSync(require.resolve('three/build/three.min.js'));

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); });
    s.on('error', reject);
  });
}

async function startServer(env = {}) {
  const port = await freePort();
  const proc = spawn(process.execPath, [path.join(ROOT, 'server.js')], { env: { ...process.env, ...env, PORT: String(port) }, stdio: 'ignore' });
  const url = `http://127.0.0.1:${port}`;
  for (let k = 0; k < 100; k++) {
    try { if ((await fetch(url + '/healthz')).ok) return { url, stop: () => proc.kill() }; } catch (e) { /* not up yet */ }
    await new Promise(r => setTimeout(r, 50));
  }
  proc.kill();
  throw new Error('server.js did not start');
}

async function launch() {
  // WebRtcHideLocalIpsWithMdns off: two pages on this machine can then reach each other directly without a STUN server
  const opts = { args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-features=WebRtcHideLocalIpsWithMdns'] };
  if (process.env.CHROMIUM_PATH) opts.executablePath = process.env.CHROMIUM_PATH;
  return playwright.chromium.launch(opts);
}

// Opens the game at url. Math.random is seeded and the frame loop is held, so the simulation only moves when
// a check steps it (window.__game.sim, or update(STEP)) and every run is the same.
// localStorage entries can be passed in `store`, e.g. {'lr2-mode': 'practice', 'lr2-track': 'ridge'}.
// With `live: true` the frame loop runs for real (network play needs it), and `size` sets the window.
async function openGame(browser, url, { store = {}, seed = 12345, live = false, size = { width: 1000, height: 640 } } = {}) {
  const page = await browser.newPage({ viewport: size });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.route('**/*', route => {
    const u = route.request().url();
    if (/three(\.min)?\.js$/.test(u)) return route.fulfill({ body: THREE_JS, contentType: 'application/javascript' });
    if (u.startsWith('file:') || u.startsWith('http://127.0.0.1')) return route.continue();
    return route.abort(); // web fonts and anything else on the internet
  });
  await page.addInitScript(([store, seed, live]) => {
    let a = seed;
    Math.random = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    if (!live) window.requestAnimationFrame = () => 0;
    for (const k in store) localStorage.setItem(k, JSON.stringify(store[k]));
  }, [store, seed, live]);
  await page.goto(url);
  await page.waitForFunction(() => window.__game, null, { timeout: 15000 });
  page.errors = errors;
  return page;
}

module.exports = { ROOT, playwright, startServer, launch, openGame };
