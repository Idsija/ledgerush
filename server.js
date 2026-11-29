// Ledge Rush server: serves the game and pairs up devices for network play.
//
//   npm install
//   npm start            (then open http://localhost:3000, or http://<this computer's address>:3000 from other devices)
//
// The race itself runs in the host's browser. This server only introduces devices to each other:
// it lists the games that are open (to everyone, behind a password, or only to devices on the host's own
// network), and passes messages between
// the host and the other devices until they have a direct connection (or for the whole game, if
// their network does not allow one). It keeps nothing on disk.
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');

const PORT = +process.env.PORT || 3000;
const MAX_ROOMS = 500;       // open rooms on this server
const MAX_GUESTS = 3;        // devices per room besides the host (the game has 4 cars)
const MAX_MESSAGE = 64 * 1024;
const MAX_LISTED = 30;       // games in one list
const HOST_GRACE = +process.env.HOST_GRACE_MS || 20000; // a host that drops out keeps its room this long to come back

// ---------- the page, its stylesheet and its scripts ----------
// Only these paths are served: / (index.html), /style.css and /js/<name>.js. Nothing else in the folder is reachable.
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8' };
function fileFor(url) {
  if (url === '/' || url === '/index.html') return 'index.html';
  if (url === '/style.css') return 'style.css';
  const m = /^\/js\/([a-z0-9-]+\.js)$/.exec(url);
  return m ? path.join('js', m[1]) : null;
}
const server = http.createServer((req, res) => {
  const url = (req.url || '/').split('?')[0];
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); res.end(); return; }
  if (url === '/healthz') { res.writeHead(200, { 'content-type': 'text/plain' }); res.end('ok'); return; }
  const file = fileFor(url);
  if (!file) { res.writeHead(404, { 'content-type': 'text/plain' }); res.end('Not found'); return; }
  fs.readFile(path.join(__dirname, file), (err, data) => {
    if (err) {
      const missing = file === 'index.html';
      res.writeHead(missing ? 500 : 404, { 'content-type': 'text/plain' });
      res.end(missing ? 'index.html is missing next to server.js' : 'Not found');
      return;
    }
    res.writeHead(200, { 'content-type': MIME[path.extname(file)], 'cache-control': 'no-cache' });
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
// A room has one of three kinds:
//   open      listed for everyone who uses this server, anyone can join
//   password  listed for everyone, joining needs the host's password
//   local     listed (and joinable) only from the host's own network
// Its id is an internal handle that devices pick from the list; nobody types it.
const KINDS = ['open', 'password', 'local'];
const rooms = new Map(); // id -> {code, kind, name, pw, net, host, guests: Map(id -> ws), open, players, mode}
let nextId = 1;
function newCode() {
  for (let tries = 0; tries < 50; tries++) {
    const c = crypto.randomBytes(6).toString('hex');
    if (!rooms.has(c)) return c;
  }
  return null;
}
const send = (ws, msg) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg)); };
const cleanCode = c => String(c || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 16);
const cleanName = n => String(n || '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 24); // the game shows it as text
// passwords are kept only as a salted hash, and compared in constant time
const hashPw = (pw, salt) => crypto.scryptSync(String(pw).slice(0, 64), salt, 32);
function pwOk(room, pw) {
  if (room.kind !== 'password') return true;
  if (typeof pw !== 'string' || !pw) return false;
  return crypto.timingSafeEqual(hashPw(pw, room.salt), room.pw);
}
// who may see (and join) a room from where
const visible = (room, ws) => room.kind !== 'local' || room.net === ws.net;
function closeRoom(room) {
  clearTimeout(room.away);
  if (rooms.get(room.code) === room) rooms.delete(room.code);
  for (const g of room.guests.values()) { g.room = null; send(g, { t: 'closed', why: room.quit ? 'quit' : 'lost' }); }
  room.guests.clear();
}
// quit: the device asked to leave. Otherwise its connection dropped, and a host with guests
// keeps its room for HOST_GRACE so it can come back (see 'rehost') without ending the game.
function leave(ws, quit) {
  const room = ws.room;
  if (!room) return;
  ws.room = null;
  if (room.host === ws) {
    if (!quit && room.guests.size) {
      room.host = null;
      room.away = setTimeout(() => closeRoom(room), HOST_GRACE);
      for (const g of room.guests.values()) send(g, { t: 'hostaway' });
      return;
    }
    room.quit = quit;
    closeRoom(room);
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
        if (ws.room) leave(ws, true);
        const kind = KINDS.includes(m.kind) ? m.kind : 'local';
        if (kind === 'password' && (typeof m.pw !== 'string' || !m.pw)) { send(ws, { t: 'err', why: 'nopw' }); return; }
        const code = rooms.size < MAX_ROOMS ? newCode() : null;
        if (!code) { send(ws, { t: 'err', why: 'busy' }); return; }
        const key = crypto.randomBytes(12).toString('hex'); // only the host knows it, so only the host can take the room back
        const salt = crypto.randomBytes(8);
        ws.room = { code, key, kind, name: cleanName(m.name) || 'Ledge Rush game', salt, pw: kind === 'password' ? hashPw(m.pw, salt) : null,
          net: ws.net, host: ws, guests: new Map(), open: true, players: 0, mode: '', away: null };
        rooms.set(code, ws.room);
        send(ws, { t: 'hosted', code, key });
        break;
      }
      case 'rehost': { // a host whose connection dropped takes its room back
        const room = rooms.get(cleanCode(m.code));
        if (!room || room.host || typeof m.key !== 'string' || m.key !== room.key) { send(ws, { t: 'err', why: 'gone' }); return; }
        if (ws.room) leave(ws, true);
        clearTimeout(room.away); room.away = null;
        room.host = ws; ws.room = room;
        send(ws, { t: 'hosted', code: room.code, key: room.key });
        for (const g of room.guests.values()) { send(g, { t: 'hostback' }); send(ws, { t: 'peer', id: g.id }); }
        break;
      }
      case 'info': // the host says whether it is in the lobby or racing, and how many players it has
        if (ws.room && ws.room.host === ws) {
          ws.room.open = !!m.open; ws.room.players = Math.max(0, Math.min(4, m.players | 0));
          ws.room.mode = typeof m.mode === 'string' && /^[a-z]{1,12}$/.test(m.mode) ? m.mode : '';
        }
        break;
      case 'list': { // games on this device's own network first, then games with room for another device
        const list = [];
        for (const r of rooms.values()) if (r.host && visible(r, ws)) list.push({ code: r.code, name: r.name, kind: r.kind, here: r.net === ws.net,
          players: r.players, devices: r.guests.size + 1, full: r.guests.size >= MAX_GUESTS, racing: !r.open, mode: r.mode });
        list.sort((a, b) => (b.here - a.here) || (a.full - b.full));
        send(ws, { t: 'rooms', rooms: list.slice(0, MAX_LISTED) });
        break;
      }
      case 'join': {
        if (ws.room) leave(ws, true);
        const room = rooms.get(cleanCode(m.code));
        if (!room || !visible(room, ws)) { send(ws, { t: 'err', why: 'nogame' }); return; }
        if (!pwOk(room, m.pw)) { // a little wait on a wrong password, so guessing is slow
          const why = m.pw ? 'badpw' : 'needpw';
          setTimeout(() => send(ws, { t: 'err', why }), why === 'badpw' ? 600 : 0);
          return;
        }
        if (!room.host) { send(ws, { t: 'err', why: 'away' }); return; }
        // the same device coming back on a new connection: its old connection goes
        const tok = typeof m.tok === 'string' && /^[a-z0-9]{6,40}$/.test(m.tok) ? m.tok : '';
        if (tok) for (const g of [...room.guests.values()]) if (g.tok === tok) { leave(g, true); try { g.close(); } catch (e) {} }
        if (room.guests.size >= MAX_GUESTS) { send(ws, { t: 'err', why: 'full' }); return; }
        ws.tok = tok;
        ws.room = room;
        room.guests.set(ws.id, ws);
        send(ws, { t: 'joined', code: room.code, host: room.host.id });
        send(room.host, { t: 'peer', id: ws.id });
        break;
      }
      case 'to': { // pass a message along inside the room: guests reach only the host, the host reaches its guests
        const room = ws.room;
        if (!room) return;
        const target = room.host === ws ? room.guests.get(String(m.to)) : room.host; // no host while it is away
        if (target && target.bufferedAmount < 1024 * 1024) send(target, { t: 'from', from: ws.id, d: m.d });
        break;
      }
      case 'leave':
        leave(ws, true);
        break;
    }
  });
  ws.on('close', () => leave(ws, false));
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
