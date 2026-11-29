// Network play with two and three browsers at once: every page is its own browser context (its own storage),
// with the frame loop running for real. Pairing goes through server.js, or, for static hosting, through a stand-in
// for the public PeerJS pairing service (the real one cannot be reached from a test). Game data goes over WebRTC
// between the pages, or through the game server's relay when NETCFG.direct is false.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
const path = require('path');
const { WebSocketServer } = require('ws');
const { ROOT, playwright, startServer, launch, openGame } = require('./browser');
const { bundle } = require('../tools/bundle');

const skip = playwright ? false : 'playwright is not installed (npm i --no-save playwright)';
const SMALL = { width: 480, height: 300 }; // several live pages at once: keep the drawing cheap
let server, browser, statics, broker;

// a plain static host: the game files and the single-file build, and no /ws behind them
function staticHost() {
  const files = { '/': 'index.html', '/index.html': 'index.html', '/style.css': 'style.css' };
  const built = bundle();
  const srv = http.createServer((req, res) => {
    const u = req.url.split('?')[0];
    if (u === '/bundle.html') { res.writeHead(200, { 'content-type': 'text/html' }); res.end(built); return; }
    const f = files[u] || (/^\/js\/[a-z0-9-]+\.js$/.test(u) ? u.slice(1) : null);
    if (!f) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : f.endsWith('.css') ? 'text/css' : 'application/javascript' });
    res.end(fs.readFileSync(path.join(ROOT, f)));
  });
  return new Promise(ok => srv.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${srv.address().port}`, stop: () => srv.close() })));
}

// Behaves like the PeerJS server for what the game uses: OPEN on connect, ID-TAKEN for a taken id with another
// token (the same token takes the id back), OFFER/ANSWER/CANDIDATE passed on with src filled in, and EXPIRE back to
// the sender when nobody has that id.
function fakeBroker() {
  const clients = new Map();
  const wss = new WebSocketServer({ port: 0, host: '127.0.0.1', path: '/peerjs' });
  wss.on('connection', (ws, req) => {
    const q = new URL(req.url, 'http://x').searchParams, id = q.get('id'), token = q.get('token');
    const had = clients.get(id);
    if (had && had.token !== token && had.ws.readyState === 1) { ws.send(JSON.stringify({ type: 'ID-TAKEN' })); ws.close(); return; }
    clients.set(id, { ws, token });
    ws.send(JSON.stringify({ type: 'OPEN' }));
    ws.on('message', data => {
      let m; try { m = JSON.parse(String(data)); } catch (e) { return; }
      if (m.type === 'HEARTBEAT' || !m.dst) return;
      const to = clients.get(m.dst);
      if (to && to.ws.readyState === 1) to.ws.send(JSON.stringify({ type: m.type, src: id, dst: m.dst, payload: m.payload }));
      else setTimeout(() => { if (ws.readyState === 1) ws.send(JSON.stringify({ type: 'EXPIRE', src: m.dst, dst: id })); }, 300);
    });
    ws.on('close', () => { if (clients.get(id) && clients.get(id).ws === ws) clients.delete(id); });
  });
  return new Promise(ok => wss.on('listening', () => ok({
    url: `ws://127.0.0.1:${wss.address().port}/peerjs?key=peerjs`,
    has: id => clients.has(id),
    kill: id => { const c = clients.get(id); if (c) c.ws.terminate(); },
    stop: () => wss.close(),
  })));
}

let seed = 100;
async function open(url, opts = {}) {
  const page = await openGame(browser, url, { live: true, seed: seed++, size: SMALL, store: { 'lr2-look': 'clean', ...opts.store } });
  await page.evaluate(() => { NETCFG.lost = 2500; NETCFG.drop = 5000; NETCFG.retry = 8000; });
  return page;
}
const wait = (page, fn, arg, timeout = 20000) => page.waitForFunction(fn, arg, { timeout, polling: 50 });
async function hostGame(page, { direct = true, broker: b, kind = 'open', pw = '', name = 'Test game' } = {}) {
  await page.evaluate(([d, b]) => { NETCFG.direct = d; if (b) NETCFG.broker = b; }, [direct, b]);
  await page.$eval('#nopen', b => b.click()); // (in a small window other buttons overlap these; a person would scroll)
  await page.$eval('#nhost', b => b.click()); // opens the form: name, who can join, password
  await page.fill('#nname', name);
  await page.$eval(`#nkind button[data-kind="${kind}"]`, b => b.click());
  if (pw) await page.fill('#npw', pw);
  await page.$eval('#nstart', b => b.click());
  await wait(page, () => net.role === 'host' && net.code.length > 0);
  return page.evaluate(() => net.code);
}
async function joinGame(page, code, { direct = true, broker: b, pw = '' } = {}) {
  await page.evaluate(([d, b]) => { NETCFG.direct = d; if (b) NETCFG.broker = b; }, [direct, b]);
  await page.evaluate(([code, pw]) => netJoinRoom(code, pw), [code, pw]);
  await wait(page, () => net.lobbyOk);
}
// a guest takes a seat with its W A S D keys and waits until the host has it
async function takeSeat(guest, host, seats) {
  await guest.keyboard.press('KeyW');
  await wait(host, n => slots.length === n, seats);
}
async function startOn(host, guests, mode) {
  await host.evaluate(mode => { gameMode = mode; startMatch(false); }, mode);
  for (const g of guests) await wait(g, () => state === 'race' && cars.length > 1, null, 30000);
}
const mineOf = page => page.evaluate(() => cars.findIndex(c => c.mine));
const carAt = (page, i) => page.evaluate(i => { const c = cars[i]; return { x: c.x, z: c.z, v: Math.hypot(c.vx, c.vz), bot: c.bot, net: c.net, points: c.points, score: c.score, crashes: c.crashes, alive: c.alive }; }, i);
// a static host has no /ws: the browser logs the one failed try before the game falls back to the pairing service
const errorsOf = page => page.errors.filter(e => !/WebSocket connection to '.*\/ws' failed/.test(e));
async function closeAll(...pages) { for (const p of pages) if (p && !p.isClosed()) await p.close(); }

test.describe('network play', { skip }, () => {
  test.before(async () => {
    server = await startServer({ HOST_GRACE_MS: '2500' });
    browser = await launch();
    statics = await staticHost();
    broker = await fakeBroker();
  });
  test.after(async () => {
    if (browser) await browser.close();
    for (const s of [server, statics, broker]) if (s) s.stop();
  });

  test('every way of loading the game reports the same game version', async () => {
    const pages = [];
    for (const u of [server.url + '/', statics.url + '/', statics.url + '/bundle.html']) pages.push(await openGame(browser, u));
    const vs = [];
    for (const p of pages) vs.push(await p.evaluate(() => gameVersion()));
    assert.match(vs[0], /^[0-9a-f]{8}$/);
    assert.deepEqual(vs, [vs[0], vs[0], vs[0]]);
    await closeAll(...pages);
  });

  test('Classic through the game server: the guest drives at once, others move smoothly, and a dropped guest gets its car back', async () => {
    const H = await open(server.url + '/', { store: { 'lr2-track': 'classic' } }), G = await open(server.url + '/');
    const code = await hostGame(H);
    // the Join button finds the one game on this network by itself
    await G.$eval('#nopen', b => b.click());
    await G.$eval('#njoin', b => b.click());
    await wait(G, () => net.lobbyOk);
    assert.match(await G.textContent('#nstat'), /Joined Test game/);
    await takeSeat(G, H, 1);
    await H.evaluate(() => join('kb1'));
    await startOn(H, [G], 'race');
    await wait(G, () => net.host && net.host.u && net.host.u.readyState === 'open'); // a direct connection
    const mine = await mineOf(G), other = 1 - mine;

    // Uneven arrival, as on a busy wifi: each host message reaches the guest 0 to 40 ms late, some out of order
    await G.evaluate(() => { const real = netMsg; window.netMsg = (p, m) => { if (m && m.t === 's') setTimeout(() => real(p, m), Math.random() * 40); else real(p, m); }; });

    // the guest's own car moves before the host has even seen the key press
    const first = await G.evaluate(i => new Promise(done => {
      const c = cars[i], x0 = c.x, z0 = c.z, k0 = net.step + 1, t0 = performance.now();
      document.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', key: 'w' }));
      const look = () => { if (Math.hypot(c.x - x0, c.z - z0) > .01) done({ ms: performance.now() - t0, ack: c.ack, k0 }); else requestAnimationFrame(look); };
      requestAnimationFrame(look);
    }), mine);
    assert.ok(first.ack < first.k0, `the car moved on the guest before the host used the input (${JSON.stringify(first)})`);

    // both drive; the guest draws the host's car every frame: it should move evenly, not stop and jump
    await H.keyboard.down('ArrowUp');
    // (sampled every 16 ms as a 60 fps screen would, whatever this test machine manages to draw)
    const track = await G.evaluate(i => new Promise(done => {
      const out = [], t0 = performance.now();
      const look = () => { const now = performance.now(); netPose(); const c = cars[i], raw = net.buf.length ? net.buf[net.buf.length - 1].c[i] : null;
        out.push([now, c.x, c.z, raw ? raw[0] : c.x, raw ? raw[2] : c.z]);
        if (now - t0 < 2500) setTimeout(look, 16); else done(out); };
      look();
    }), other);
    const jerks = (k) => { // frames where the speed on screen is far from the usual speed
      const sp = [];
      for (let j = 1; j < track.length; j++) { const dt = (track[j][0] - track[j - 1][0]) / 1000; if (dt > 0) sp.push(Math.hypot(track[j][k] - track[j - 1][k], track[j][k + 1] - track[j - 1][k + 1]) / dt); }
      const moving = sp.slice(Math.floor(sp.length / 3)), med = [...moving].sort((a, b) => a - b)[moving.length >> 1];
      return { bad: moving.filter(s => s < med * .3 || s > med * 2.5).length / moving.length, med, frames: moving.length };
    };
    const smooth = jerks(1), raw = jerks(3);
    assert.ok(smooth.med > 5, 'the host car was moving on the guest');
    assert.ok(smooth.bad <= .12, `interpolated: ${JSON.stringify(smooth)}, newest message only: ${JSON.stringify(raw)}`);
    assert.ok(smooth.bad <= raw.bad, `interpolated: ${JSON.stringify(smooth)}, newest message only: ${JSON.stringify(raw)}`);
    await H.keyboard.up('ArrowUp');
    await G.evaluate(() => document.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW', key: 'w' })));
    // once the key is up both devices put the guest's car in the same spot (give or take a trip's worth of rolling)
    await H.waitForTimeout(2500);
    const [gv, hv] = [await carAt(G, mine), await carAt(H, mine)];
    assert.ok(Math.hypot(gv.x - hv.x, gv.z - hv.z) < .5 + hv.v * .15, `guest ${JSON.stringify(gv)} host ${JSON.stringify(hv)}`);
    assert.equal(hv.net, 1);

    // the guest's connection drops (no goodbye): a CPU takes over on the host, then the guest gets back in
    const mid = await H.evaluate(() => net.mid);
    await G.evaluate(() => { const n = net; n.sig.ws.close(); if (n.host.pc) n.host.pc.close(); });
    await wait(H, i => cars[i].bot, mine);
    await wait(G, () => net.recon !== null, null, 5000);
    await wait(G, () => net.lobbyOk && !net.recon && state !== 'lobby' && net.mid > 0, null, 20000);
    await wait(H, i => !cars[i].bot && cars[i].net > 0, mine);
    assert.equal(await H.evaluate(() => net.mid), mid, 'still the same match');
    assert.equal(await G.evaluate(() => net.mid), mid);
    // and its keys drive that car again
    const before = await carAt(H, mine);
    await G.keyboard.down('KeyA');
    await G.keyboard.down('KeyW');
    await wait(H, ([i, x, z]) => Math.hypot(cars[i].x - x, cars[i].z - z) > 2, [mine, before.x, before.z], 10000);
    await G.keyboard.up('KeyW');
    await G.keyboard.up('KeyA');
    assert.deepEqual(G.errors, []);
    assert.deepEqual(H.errors, []);
    await closeAll(G, H);
  });

  test('Battle with three devices through the relay, and the host getting its game-server link back', async () => {
    const H = await open(server.url + '/'), A = await open(server.url + '/'), B = await open(server.url + '/');
    const code = await hostGame(H, { direct: false });
    await joinGame(A, code, { direct: false });
    await joinGame(B, code, { direct: false });
    assert.match(await A.textContent('#nstat'), /through the game server/);
    await takeSeat(A, H, 1);
    await takeSeat(B, H, 2);
    await H.evaluate(() => join('kb1'));
    await startOn(H, [A, B], 'battle');
    const ia = await mineOf(A), ib = await mineOf(B);
    assert.notEqual(ia, ib);
    assert.equal(await A.evaluate(() => views.length), 1, 'a guest draws a view for its own player only');
    const a0 = await carAt(H, ia), b0 = await carAt(H, ib);
    await A.keyboard.down('KeyW');
    await B.keyboard.down('KeyW');
    await wait(H, ([i, j, a, b]) => Math.hypot(cars[i].x - a.x, cars[i].z - a.z) > 3 && Math.hypot(cars[j].x - b.x, cars[j].z - b.z) > 3, [ia, ib, a0, b0], 15000);
    await A.keyboard.up('KeyW');
    await B.keyboard.up('KeyW');
    // each guest sees the other guest's car where the host has it (a little behind, for smoothness)
    await H.waitForTimeout(1500);
    const onA = await carAt(A, ib), onH = await carAt(H, ib);
    assert.ok(Math.hypot(onA.x - onH.x, onA.z - onH.z) < 3, `B's car on A ${JSON.stringify(onA)}, on the host ${JSON.stringify(onH)}`);

    // the host's link to the game server drops: it takes its room back, and the battle goes on for everyone
    await H.evaluate(() => net.sig.ws.close());
    await wait(H, () => net.hostRecon, null, 5000);
    await wait(H, () => !net.hostRecon && net.role === 'host', null, 15000);
    assert.equal(await H.evaluate(() => net.code), code);
    for (const g of [A, B]) await wait(g, () => !net.hostAway && performance.now() - net.snapT < 500 && state !== 'lobby', null, 10000);
    assert.equal(await H.evaluate(() => [...net.peers.values()].filter(p => p.ready).length), 2);
    const s1 = await carAt(H, ia);
    await A.keyboard.down('KeyD');
    await A.keyboard.down('KeyW');
    await wait(H, ([i, x, z]) => Math.hypot(cars[i].x - x, cars[i].z - z) > 2, [ia, s1.x, s1.z], 10000);
    await A.keyboard.up('KeyW');
    await A.keyboard.up('KeyD');
    // scores and crashes agree on every device
    await H.waitForTimeout(500);
    for (const g of [A, B]) for (const i of [0, 1, 2]) {
      const [x, y] = [await carAt(g, i), await carAt(H, i)];
      assert.deepEqual([x.score, x.crashes, x.alive], [y.score, y.crashes, y.alive]);
    }
    for (const p of [H, A, B]) assert.deepEqual(p.errors, []);
    await closeAll(A, B, H);
  });

  test('guests are told when the host leaves, closes the page or disappears', async () => {
    // closing the host page says goodbye at once
    let H = await open(server.url + '/'), G = await open(server.url + '/');
    let code = await hostGame(H);
    await joinGame(G, code);
    await H.goto('about:blank'); // leaving the page, as when a person closes the tab or goes elsewhere
    await wait(G, () => net.role === null, null, 5000);
    assert.match(await G.textContent('#nstat'), /The host ended the network game/);
    assert.equal(await G.evaluate(() => [document.getElementById('netbox').hidden, document.getElementById('nstat').classList.contains('warn')].join()), 'false,true');

    // the host goes quiet in the middle of a match without a word: after the server's grace time the guest is told
    H = await open(server.url + '/');
    code = await hostGame(H);
    await joinGame(G, code);
    await takeSeat(G, H, 1);
    await H.evaluate(() => join('kb1'));
    await startOn(H, [G], 'race');
    await H.evaluate(() => { window.netSend = () => {}; window.netTick = () => {}; net.sig.dead = true; net.sig.ws.close(); for (const p of net.peers.values()) if (p.pc) p.pc.close(); });
    await wait(G, () => net.role === null, null, 20000);
    assert.equal(await G.evaluate(() => state), 'lobby');
    assert.match(await G.textContent('#nstat'), /The host lost its connection and did not come back|could not get back in/);
    assert.deepEqual(G.errors, []);
    await closeAll(G, H);
  });

  test('the game list: open, password and local games, and joining a password game from the list', async () => {
    const A = await open(server.url + '/'), B = await open(server.url + '/'), G = await open(server.url + '/');
    await hostGame(A, { name: 'Open one' });
    await hostGame(B, { name: 'Secret <b>one</b>', kind: 'password', pw: 'hunter2' });
    await G.$eval('#nopen', b => b.click());
    await G.$eval('#njoin', b => b.click());
    // two games: no joining by itself, the list shows both (names as text, not markup)
    await wait(G, () => !document.getElementById('npick').hidden && document.querySelectorAll('#nrooms button').length === 2);
    const list = await G.$$eval('#nrooms button', bs => bs.map(b => b.textContent));
    assert.ok(list.some(t => /^Open one.*Open/.test(t)), list.join(' | '));
    assert.ok(list.some(t => /^🔒 Secret <b>one<\/b>.*Password/.test(t)), list.join(' | '));
    assert.equal(await G.evaluate(() => document.getElementById('ncodebox').hidden), true, 'no code to type with a game server');
    // the password game asks for its password; a wrong one is turned down, the right one gets in
    await G.evaluate(() => { const b = [...document.querySelectorAll('#nrooms button')].find(b => /Secret/.test(b.textContent)); if (b) b.click(); });
    await wait(G, () => !document.getElementById('npassbox').hidden);
    await G.fill('#npass', 'nope');
    await G.$eval('#npgo', b => b.click());
    await wait(G, () => /Wrong password/.test(net.status) && !net.busy, null, 10000);
    assert.equal(await G.evaluate(() => net.role), null);
    assert.equal(await B.evaluate(() => net.peers.size), 0);
    await G.fill('#npass', 'hunter2');
    await G.$eval('#npgo', b => b.click());
    await wait(G, () => net.lobbyOk);
    assert.match(await G.textContent('#nstat'), /Joined Secret <b>one<\/b>/);
    assert.match(await B.textContent('#nstat'), /Password protected.*1 other device connected/);
    assert.deepEqual(A.errors, []); assert.deepEqual(B.errors, []); assert.deepEqual(G.errors, []);
    await closeAll(A, B, G);
  });

  test('a device with a different version of the game is turned away with a clear message', async () => {
    const H = await open(server.url + '/'), G = await open(server.url + '/');
    const code = await hostGame(H);
    await G.evaluate(() => { net.gv = '0badc0de'; net.gvP = Promise.resolve(net.gv); });
    await G.evaluate(code => netJoinRoom(code), code);
    await wait(G, () => net.role === null && /different version/.test(net.status), null, 10000);
    assert.match(await G.textContent('#nstat'), /Reload the page on every device/);
    assert.match(await H.textContent('#toast'), /different version/);
    await wait(H, () => net.peers.size === 0, null, 5000);
    await closeAll(G, H);
  });

  test('static hosting: pairing by room code through the public pairing service, getting back in, and losing the host', async () => {
    const H = await open(statics.url + '/', { store: { 'lr2-track': 'classic' } }), G = await open(statics.url + '/');
    const opts = { broker: broker.url };
    const code = await hostGame(H, { ...opts, kind: 'password', pw: 'pass1' });
    assert.equal(await H.evaluate(() => net.kind), 'broker');
    assert.match(await H.textContent('#nstat'), new RegExp('type the code ' + code + ' and the password'));
    assert.match(code, /^[A-Z]{4}$/);
    assert.ok(broker.has('ledgerush-' + code));
    // a wrong code
    await G.evaluate(b => { NETCFG.broker = b; }, broker.url);
    await G.$eval('#nopen', b => b.click());
    await G.$eval('#njoin', b => b.click());
    await wait(G, () => !document.getElementById('npick').hidden);
    await G.fill('#ncode', code === 'ZZZZ' ? 'YYYY' : 'ZZZZ');
    await G.$eval('#ngo', b => b.click());
    await wait(G, () => net.role === null && /No game with the code/.test(net.status), null, 10000);
    // the right code without the password: the host asks for it, then a wrong one, then the right one
    await G.fill('#ncode', code.toLowerCase());
    await G.$eval('#ngo', b => b.click());
    await wait(G, () => net.role === null && /needs a password/.test(net.status) && !document.getElementById('npassbox').hidden, null, 10000);
    await G.fill('#npass', 'wrong');
    await G.$eval('#npgo', b => b.click());
    await wait(G, () => net.role === null && /Wrong password/.test(net.status), null, 10000);
    // the right one
    await joinGame(G, code, { ...opts, pw: 'pass1' });
    assert.equal(await G.evaluate(() => net.kind), 'broker');
    await takeSeat(G, H, 1);
    await H.evaluate(() => join('kb1'));
    await startOn(H, [G], 'practice');
    const mine = await mineOf(G), h0 = await carAt(H, mine);
    await G.keyboard.down('KeyW');
    await wait(H, ([i, x, z]) => Math.hypot(cars[i].x - x, cars[i].z - z) > 3, [mine, h0.x, h0.z], 10000);
    await G.keyboard.up('KeyW');

    // the host loses the pairing service: it registers its room again, the match carries on
    broker.kill('ledgerush-' + code);
    await wait(H, () => net.hostRecon, null, 5000);
    await wait(H, () => !net.hostRecon && net.status === '', null, 15000);
    assert.ok(broker.has('ledgerush-' + code));
    assert.ok(await G.evaluate(() => state !== 'lobby' && performance.now() - net.snapT < 500));

    // the guest's direct connection drops: it pairs again under the same code and gets its car back
    await G.evaluate(() => net.host.r.close());
    await wait(H, i => cars[i].bot, mine, 10000);
    await wait(G, () => net.lobbyOk && !net.recon && state !== 'lobby', null, 20000);
    await wait(H, i => !cars[i].bot, mine, 10000);

    // the host disappears without a word, and is gone from the pairing service too
    await H.evaluate(() => { window.netSend = () => {}; window.netTick = () => {}; net.sig.dead = true; });
    broker.kill('ledgerush-' + code);
    await wait(G, () => net.recon !== null, null, 10000);
    await wait(G, () => net.role === null, null, 20000);
    assert.match(await G.textContent('#nstat'), /could not get back in/);
    assert.equal(await G.evaluate(() => state), 'lobby');
    assert.deepEqual(errorsOf(G), []);
    assert.deepEqual(errorsOf(H), []);
    await closeAll(G, H);
  });
});

// The game server on its own, with devices on different networks (as the hosting provider's proxy reports them):
// who sees which game, and who may join it.
test.describe('the game server: open, password and local games', () => {
  let srv;
  test.before(async () => { srv = await startServer(); });
  test.after(() => { if (srv) srv.stop(); });
  const WebSocket = require('ws');
  function device(ip) {
    return new Promise((ok, no) => {
      const ws = new WebSocket(srv.url.replace('http', 'ws') + '/ws', { headers: { 'x-forwarded-for': ip } });
      const inbox = [], waits = [];
      ws.on('message', d => { const m = JSON.parse(String(d)); const i = waits.findIndex(w => w.types.includes(m.t)); if (i >= 0) waits.splice(i, 1)[0].ok(m); else inbox.push(m); });
      const ask = (m, types) => new Promise(ok => { const j = inbox.findIndex(x => types.includes(x.t)); if (j >= 0) { ok(inbox.splice(j, 1)[0]); return; } waits.push({ types, ok }); if (m) ws.send(JSON.stringify(m)); });
      ws.on('open', () => ask(null, ['hi']).then(() => ok({ ws, ask, close: () => ws.close() })));
      ws.on('error', no);
    });
  }
  test('local games stay on their network, password games need the password, open games are for everyone', async () => {
    const home = await device('203.0.113.5'), away = await device('198.51.100.7'), homeGuest = await device('203.0.113.5');
    const hosts = {};
    for (const [kind, pw] of [['open', ''], ['password', 'pw1'], ['local', '']]) {
      const h = await device('203.0.113.5');
      const m = await h.ask({ t: 'host', kind, pw, name: kind + ' game' }, ['hosted', 'err']);
      assert.equal(m.t, 'hosted'); assert.match(m.code, /^[0-9a-f]{12}$/);
      h.ask({ t: 'info', open: true, players: 1, mode: 'battle' }, []);
      hosts[kind] = { h, code: m.code };
    }
    assert.equal((await home.ask({ t: 'host', kind: 'password', name: 'x' }, ['hosted', 'err'])).why, 'nopw');
    const names = async d => (await d.ask({ t: 'list' }, ['rooms'])).rooms.map(r => r.name + ':' + r.kind + ':' + r.here).sort();
    assert.deepEqual(await names(homeGuest), ['local game:local:true', 'open game:open:true', 'password game:password:true']);
    assert.deepEqual(await names(away), ['open game:open:false', 'password game:password:false']);
    assert.equal((await away.ask({ t: 'list' }, ['rooms'])).rooms[0].mode, 'battle');
    // joining
    assert.equal((await away.ask({ t: 'join', code: hosts.local.code }, ['joined', 'err'])).why, 'nogame', 'a local game cannot be joined from elsewhere');
    assert.equal((await away.ask({ t: 'join', code: hosts.password.code }, ['joined', 'err'])).why, 'needpw');
    assert.equal((await away.ask({ t: 'join', code: hosts.password.code, pw: 'nope' }, ['joined', 'err'])).why, 'badpw');
    assert.equal((await away.ask({ t: 'join', code: hosts.password.code, pw: 'pw1' }, ['joined', 'err'])).t, 'joined');
    assert.equal((await homeGuest.ask({ t: 'join', code: hosts.local.code }, ['joined', 'err'])).t, 'joined');
    const other = await device('198.51.100.9');
    assert.equal((await other.ask({ t: 'join', code: hosts.open.code }, ['joined', 'err'])).t, 'joined');
    for (const d of [home, away, homeGuest, other, ...Object.values(hosts).map(x => x.h)]) d.close();
  });
});
