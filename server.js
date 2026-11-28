// Ledge Rush server: serves the game and pairs up devices for network play.
//
//   npm install
//   npm start            (then open http://localhost:3000, or http://<this computer's address>:3000 from other devices)
//
// The race itself runs in the host's browser. This server only introduces devices to each other:
// it hands out room codes, lists the open rooms on your own network, and passes messages between
// the host and the other devices until they have a direct connection (or for the whole game, if
// their network does not allow one). It keeps nothing on disk.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

const PORT = +process.env.PORT || 3000;
const MAX_ROOMS = 500;       // open rooms on this server
const MAX_GUESTS = 3;        // devices per room besides the host (the game has 4 cars)
const MAX_MESSAGE = 64 * 1024;
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // no I or O, they read like 1 and 0

// ---------- the page & static PNG tile assets ----------
const PAGE = path.join(__dirname, 'index.html');
const ASSETS = path.join(__dirname, 'assets');
const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.js': 'application/javascript; charset=utf-8' };
const server = http.createServer((req, res) => {
  const url = (req.url || '/').split('?')[0];
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); res.end(); return; }
  if (url === '/healthz') { res.writeHead(200, { 'content-type': 'text/plain' }); res.end('ok'); return; }
  if (url.startsWith('/assets/')) {
    const name = path.basename(url.slice(8)), ext = path.extname(name).toLowerCase();
    if (!MIME[ext] || '/assets/' + name !== url) { res.writeHead(404, { 'content-type': 'text/plain' }); res.end('Not found'); return; }
    fs.readFile(path.join(ASSETS, name), (err, data) => {
      if (err) { res.writeHead(404, { 'content-type': 'text/plain' }); res.end('Not found'); return; }
      res.writeHead(200, { 'content-type': MIME[ext], 'cache-control': 'public, max-age=60' });
      res.end(req.method === 'HEAD' ? undefined : data);
    });
    return;
  }
  if (url !== '/' && url !== '/index.html') { res.writeHead(404, { 'content-type': 'text/plain' }); res.end('Not found'); return; }
  fs.readFile(PAGE, (err, data) => {
    if (err) { res.writeHead(500, { 'content-type': 'text/plain' }); res.end('index.html is missing next to server.js'); return; }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' });
    res.end(req.method === 'HEAD' ? undefined : data);
  });
});

// ---------- which network is a device on ----------
// Devices behind the same router share one public address, so rooms are listed per address.
// When the server itself runs on the home network, every device shows up with a private
// address and they all count as one network.
function isPrivate(ip) {
  return ip === '::1' || ip.startsWith('127.') || ip.startsWith('10.') || ip.startsWith('192.168.') || ip.startsWith('169.254.') ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(ip) || /^f[cd]/i.test(ip) || /^fe80:/i.test(ip);
}
function clean(ip) { ip = String(ip || '').trim(); return ip.startsWith('::ffff:') ? ip.slice(7) : ip; }
function networkOf(req) {
  let ip = clean(req.socket.remoteAddress);
  // a private peer that sends X-Forwarded-For is the hosting provider's proxy: use the address it reports
  const fwd = req.headers['x-forwarded-for'];
  if (isPrivate(ip) && typeof fwd === 'string' && fwd) ip = clean(fwd.split(',')[0]);
  if (isPrivate(ip)) return 'lan';
  return ip.includes(':') ? ip.toLowerCase().split(':').slice(0, 4).join(':') : ip; // IPv6: same /64
}

// ---------- rooms ----------
const rooms = new Map(); // code -> {code, net, host, guests: Map(id -> ws), open, players}
let nextId = 1;
function newCode() {
  for (let tries = 0; tries < 50; tries++) {
    let c = '';
    for (let k = 0; k < 4; k++) c += LETTERS[Math.floor(Math.random() * LETTERS.length)];
    if (!rooms.has(c)) return c;
  }
  return null;
}
const send = (ws, msg) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg)); };
function leave(ws) {
  const room = ws.room;
  if (!room) return;
  ws.room = null;
  if (room.host === ws) {
    rooms.delete(room.code);
    for (const g of room.guests.values()) { g.room = null; send(g, { t: 'closed' }); }
  } else {
    room.guests.delete(ws.id);
    send(room.host, { t: 'gone', id: ws.id });
  }
}

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: MAX_MESSAGE });
wss.on('connection', (ws, req) => {
  ws.id = 'd' + nextId++;
  ws.net = networkOf(req);
  ws.room = null;
  ws.alive = true;
  ws.on('pong', () => { ws.alive = true; });
  send(ws, { t: 'hi', app: 'ledgerush', v: 1, id: ws.id });

  ws.on('message', (data, isBinary) => {
    if (isBinary) return;
    let m;
    try { m = JSON.parse(data.toString()); } catch (e) { return; }
    if (!m || typeof m !== 'object') return;
    switch (m.t) {
      case 'host': {
        if (ws.room) leave(ws);
        const code = rooms.size < MAX_ROOMS ? newCode() : null;
        if (!code) { send(ws, { t: 'err', why: 'busy' }); return; }
        ws.room = { code, net: ws.net, host: ws, guests: new Map(), open: true, players: 0 };
        rooms.set(code, ws.room);
        send(ws, { t: 'hosted', code });
        break;
      }
      case 'info': // the host says whether it is in the lobby or racing, and how many players it has
        if (ws.room && ws.room.host === ws) { ws.room.open = !!m.open; ws.room.players = Math.max(0, Math.min(4, m.players | 0)); }
        break;
      case 'list': {
        const list = [];
        for (const r of rooms.values()) if (r.net === ws.net) list.push({ code: r.code, players: r.players, devices: r.guests.size + 1, racing: !r.open });
        send(ws, { t: 'rooms', rooms: list.slice(0, 20) });
        break;
      }
      case 'join': {
        if (ws.room) leave(ws);
        const room = rooms.get(String(m.code || '').toUpperCase().slice(0, 8));
        if (!room) { send(ws, { t: 'err', why: 'nogame' }); return; }
        if (room.guests.size >= MAX_GUESTS) { send(ws, { t: 'err', why: 'full' }); return; }
        ws.room = room;
        room.guests.set(ws.id, ws);
        send(ws, { t: 'joined', code: room.code, host: room.host.id });
        send(room.host, { t: 'peer', id: ws.id });
        break;
      }
      case 'to': { // pass a message along inside the room: guests reach only the host, the host reaches its guests
        const room = ws.room;
        if (!room) return;
        const target = room.host === ws ? room.guests.get(String(m.to)) : room.host;
        if (target && target.bufferedAmount < 1024 * 1024) send(target, { t: 'from', from: ws.id, d: m.d });
        break;
      }
      case 'leave':
        leave(ws);
        break;
    }
  });
  ws.on('close', () => leave(ws));
  ws.on('error', () => {});
});

// drop connections that went away without saying so; the ping also keeps proxies from closing idle ones
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.alive) { ws.terminate(); continue; }
    ws.alive = false;
    try { ws.ping(); } catch (e) {}
  }
}, 25000).unref();

server.listen(PORT, () => {
  console.log('Ledge Rush is running on port ' + PORT);
  const nets = require('os').networkInterfaces();
  for (const name of Object.keys(nets)) for (const n of nets[name] || []) {
    if (n.family === 'IPv4' && !n.internal) console.log('  other devices on this network: http://' + n.address + ':' + PORT);
  }
});
