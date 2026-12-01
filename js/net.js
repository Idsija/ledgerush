// Ledge Rush · Network play: pairing (own server or PeerJS broker), connections, hosting, joining and messages.
// ================= network play =================
// One device hosts and runs the race. The others send their inputs and draw what the host sends back.
// Devices find each other through the game's own server (server.js) when the page comes from it: the host
// picks who can join (open: anyone on the server, password: anyone who has the password, local: only devices
// on the host's own network) and the others pick the game from a list. Without a game server (static hosting)
// they use a public PeerJS pairing server and a 4-letter game code instead, since nothing can list games. Once paired,
// game data goes straight between the devices over WebRTC; with the game's own server it can also
// pass through that server when a direct connection is not possible.
const NETCFG={
  server:'',                                     // '' = the server this page came from, or e.g. 'wss://example.com/ws'
  broker:'wss://0.peerjs.com/peerjs?key=peerjs', // public pairing server, used when there is no game server
  ice:[{urls:'stun:stun.l.google.com:19302'}],   // helps two devices find a direct route; [] to use none
  prefix:'ledgerush-',                           // room names on the public pairing server
  direct:true,                                   // false: never connect directly, always go through the game server
  lost:5000,                                     // a guest that hears nothing from the host this long (ms) starts getting back in
  drop:10000,                                    // the host hands the cars of a device it has not heard from this long to CPU drivers
  retry:30000};                                  // how long a guest keeps trying to get back into the game
const NETV=18,ITEMKEYS=Object.keys(ITEMS),STATES=['countdown','race','roundover','matchover','cuptable','podium'];
const LOBBYKINDS=['open','password','local'];
const net={role:null,kind:'',sig:null,pending:null,pick:null,form:false,code:'',name:'',lk:'open',pw:'',status:'',warn:false,busy:false,peers:new Map(),host:null,
  me:0,mid:0,seq:0,lastSeq:0,sendT:0,snapT:0,fxq:[],fresh:false,lobbyOk:false,joinT:0,ui:['','',''],
  gv:'',gvP:null,tok:'',key:'',btok:'',recon:null,away:new Map(),hostAway:false,hostRecon:false,trackKey:'',quiet:false,
  step:0,hist:new Map(),buf:[],clk:null,jit:0,gap:17,delay:40,lastHt:0};
const r1=v=>Math.round(v*10)/10,r2=v=>Math.round(v*100)/100,r3=v=>Math.round(v*1000)/1000;
const chOpen=ch=>!!ch&&ch.readyState==='open';
const spinOf=()=>[(Math.random()-.5)*5,(Math.random()-.5)*3,(Math.random()-.5)*5];
const sleep=ms=>new Promise(ok=>setTimeout(ok,ms));
// ids and tokens come from the browser's crypto so that two devices never pick the same one (Math.random can be seeded in tests)
const rid=()=>{const a=new Uint32Array(3);try{crypto.getRandomValues(a)}catch(e){for(let k=0;k<3;k++)a[k]=Math.random()*4294967296}return[...a].map(v=>v.toString(36)).join('').slice(0,20)};
net.tok=rid(); // this page's own token: the host gives a device that comes back with it its old seats
// Every device must run the same game. The version is a hash of the game's own code (the js/ files, or the inline
// scripts of the single-file build, which hold the same text), so any change to the game changes it.
function fnv(s){let h=0x811c9dc5;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return(h>>>0).toString(16).padStart(8,'0')}
function gameVersion(){
  return net.gvP||(net.gvP=(async()=>{
    try{const parts=[],file=location.protocol==='file:';
      for(const s of document.querySelectorAll('script')){const src=s.getAttribute('src');
        if(src){if(!/^js\/[a-z0-9-]+\.js$/.test(src))continue;if(file)return'';const r=await fetch(src,{cache:'no-cache'});if(!r.ok)return'';parts.push(await r.text())}
        else parts.push(s.textContent.replace(/^\n/,'').split('<\\/script').join('<'+'/script'))} // undo what tools/bundle.js does
      net.gv=fnv(parts.join('\n'))}catch(e){net.gv=''} // a page opened as a local file cannot read its own scripts: no check
    return net.gv})());
}
addEventListener('load',()=>gameVersion());

// ---------- effects: the host plays them and passes them on ----------
// effect heights from -3 to 3 are above the road at that spot (see baseY); anything else is a world height (wrecks on the ground)
const fxY=(x,z,y)=>y>-3&&y<3?y+baseY(x,z):y;
const FX={
  tree:(k,dx,dz)=>{fellTree(k,dx,dz)},       // a car knocked tree k over, that way (js/scene.js)
  pop:(x,z,R)=>obstPop(x,z,R),             // a blast broke the scenery in its reach
  burst:(x,z,col,n,sp,y)=>burst(x,z,col,Math.min(n,40),sp,fxY(x,z,y===undefined?1:y)),
  ring:(x,z,max,col,y=.5)=>ring(x,z,max,col,fxY(x,z,y)),
  sparks:(x,z)=>{const y=fxY(x,z,1);for(let k=0;k<6;k++)puff(x,y,z,0xffd75e,(Math.random()-.5)*14,4+Math.random()*5,(Math.random()-.5)*14,.45,.25,25)},
  splat:(x,z)=>{const y=fxY(x,z,.6);for(let k=0;k<8;k++)puff(x,y,z,k%3?0x120f14:0x5b4f8a,(Math.random()-.5)*10,3+Math.random()*4,(Math.random()-.5)*10,.5,.3,25)},
  mine:(x,z,R=11)=>{const y=fxY(x,z,0);ring(x,z,R,0xff5a22,y+.5);ring(x,z,R*.6,0xffe033,y+.5);burst(x,z,0xff6a1f,18,18+R*.5,y+1.2);burst(x,z,0x2b2622,10,12,y+1)}, // a blast R metres across
  got:(x,z,ki)=>callOut(x,fxY(x,z,0),z,ITEMKEYS[ki]),             // a car took the pickup there: its name, for everyone
  start:(slot,good)=>{const c=cars.find(c=>c.slot===slot);if(c)callOut(c.x,fxY(c.x,c.z,0),c.z,good?'turbo':'bog',.36,c)}, // a turbo start, or an engine that bogged down on the line
  bump:n=>{if(pickups[n])pickups[n].bumpT=GEM.bump},                // a car that already holds something ran into pickup n: it hops
  cable:(x1,z1,x2,z2)=>cable(x1,fxY(x1,z1,1),z1,x2,fxY(x2,z2,1),z2),
  hop:(x,z,y=.3)=>{y=fxY(x,z,y);ring(x,z,5,0x2ec49c,y);burst(x,z,0x2ec49c,8,9,y+.4)},
  tink:(x,z)=>{const y=fxY(x,z,1);for(let k=0;k<3;k++)puff(x,y,z,k?0xffd75e:0xffffff,(Math.random()-.5)*10,3+Math.random()*4,(Math.random()-.5)*10,.25,.18,25)},
  out:(slot,why,by)=>koCall(slot,why,by),                            // out of the round: the big call-out (js/game.js)
  ko:(a,b)=>{if(NAMES[a]&&NAMES[b])toast(NAMES[a]+' knocked '+NAMES[b]+' off!',CSS[a])},
  fell:slot=>{if(NAMES[slot])toast(NAMES[slot]+' fell off',CSS[slot])},
  saved:slot=>{if(NAMES[slot])toast(NAMES[slot]+' saved it!',CSS[slot])},
  rumble:(slot,s,ms)=>rumble(cars[slot],s,ms),
  st:(slot,type,v)=>{const c=cars[slot];if(c&&c.mine&&EV[type])applyEv(c,EV[type],Math.round(v))}}; // a stat event for a player on this device
function emit(name,...a){
  if(net.quiet)return; // a guest working out where its own car is going: the host plays the real effects
  a=a.map(r1);FX[name](...a);
  if(net.role==='host'&&net.peers.size&&net.fxq.length<80)net.fxq.push([name,...a]);
}
function netRumble(c,strength,ms){if(net.role==='host'&&net.fxq.length<80)net.fxq.push(['rumble',c.slot,r2(strength),ms])}


// ---------- pairing ----------
function wsOpen(url,ms){return new Promise((ok,no)=>{let ws;try{ws=new WebSocket(url)}catch(e){no(e);return}
  const t=setTimeout(()=>{ws.onopen=ws.onerror=ws.onclose=null;try{ws.close()}catch(e){}no(new Error('timeout'))},ms);
  ws.onopen=()=>{clearTimeout(t);ws.onerror=ws.onclose=null;ok(ws)};
  ws.onerror=ws.onclose=()=>{clearTimeout(t);no(new Error('unreachable'))}})}
// the game's own server: the list of games, passwords and a relay
let noServer=-1e9; // when this page's site last turned out to have no game server (static hosting): skip asking for a while
async function sigServer(){
  const url=NETCFG.server||(/^https?:$/.test(location.protocol)?(location.protocol==='https:'?'wss://':'ws://')+location.host+'/ws':'');
  if(!url||performance.now()-noServer<30000)throw new Error('none');
  let ws;try{ws=await wsOpen(url,2500)}catch(e){if(e.message==='unreachable'&&!net.role)noServer=performance.now();throw e}
  const waits=[];
  const sig={kind:'server',ws,
    raw(m){if(ws.readyState===1)ws.send(JSON.stringify(m))},
    send(to,d){if(ws.readyState===1&&ws.bufferedAmount<262144)ws.send(JSON.stringify({t:'to',to,d}))},
    ask(m,types,ms=4000){return new Promise((ok,no)=>{const w={types,ok,t:setTimeout(()=>{waits.splice(waits.indexOf(w),1);no(new Error('timeout'))},ms)};waits.push(w);if(m)sig.raw(m)})},
    close(){sig.dead=true;try{ws.close()}catch(e){}}};
  ws.onmessage=e=>{let m;try{m=JSON.parse(e.data)}catch(err){return}
    if(!m||typeof m!=='object')return;
    const i=waits.findIndex(w=>w.types.includes(m.t));
    if(i>=0){const w=waits.splice(i,1)[0];clearTimeout(w.t);w.ok(m)}
    else if(m.t==='from'&&m.d&&typeof m.d==='object'){if(sig.onmsg)sig.onmsg(String(m.from),m.d)}
    else if(m.t==='peer'){if(sig.onpeer)sig.onpeer(String(m.id))}
    else if(m.t==='gone'){if(sig.ongone)sig.ongone(String(m.id))}
    else if(m.t==='hostaway'||m.t==='hostback'){if(sig.onhost)sig.onhost(m.t==='hostaway')}
    else if(m.t==='closed'){if(!sig.dead&&sig.onend)sig.onend(m.why==='quit')}};
  ws.onclose=()=>{if(!sig.dead&&sig.onclosed)sig.onclosed()};
  try{const hi=await sig.ask(null,['hi'],2000);if(hi.app!=='ledgerush')throw new Error('none')}catch(e){sig.close();if(e.message==='none')noServer=performance.now();throw e}
  return sig;
}
// a public PeerJS server: it only passes the connection offers along, under a room name.
// The same id and token register again after a drop, so a host keeps its game code.
async function sigBroker(id,token){
  const ws=await wsOpen(NETCFG.broker+'&id='+encodeURIComponent(id)+'&token='+encodeURIComponent(token||rid())+'&version=1.5.4',6000);
  const sig={kind:'broker',ws,
    send(to,d){if(ws.readyState===1)ws.send(JSON.stringify({type:d.k==='answer'?'ANSWER':d.k==='ice'?'CANDIDATE':'OFFER',dst:to,payload:d}))},
    close(){sig.dead=true;clearInterval(beat);try{ws.close()}catch(e){}}};
  const beat=setInterval(()=>{if(ws.readyState===1)ws.send('{"type":"HEARTBEAT"}')},5000);
  const opened=new Promise((ok,no)=>{const t=setTimeout(()=>no(new Error('timeout')),6000);
    ws.onmessage=e=>{let m;try{m=JSON.parse(e.data)}catch(err){return}
      if(!m||typeof m!=='object')return;
      if(m.type==='OPEN'){clearTimeout(t);ok()}
      else if(m.type==='ID-TAKEN'){clearTimeout(t);no(new Error('taken'))}
      else if(m.type==='ERROR'||m.type==='INVALID-KEY'){clearTimeout(t);no(new Error('unreachable'))}
      else if(m.type==='EXPIRE'){if(sig.onexpire)sig.onexpire(String(m.src))}
      else if((m.type==='OFFER'||m.type==='ANSWER'||m.type==='CANDIDATE')&&m.payload&&typeof m.payload==='object'&&typeof m.src==='string'){if(sig.onmsg)sig.onmsg(m.src,m.payload)}}});
  ws.onclose=()=>{clearInterval(beat);if(!sig.dead&&sig.onclosed)sig.onclosed()};
  try{await opened}catch(e){sig.close();throw e}
  return sig;
}
// Only static hosting shows a code (4 letters, typed on the other devices). The game server's ids are internal.
const netCode=()=>{let c='';const a=new Uint8Array(4);try{crypto.getRandomValues(a)}catch(e){for(let k=0;k<4;k++)a[k]=Math.random()*256}for(let k=0;k<4;k++)c+='ABCDEFGHJKLMNPQRSTUVWXYZ'[a[k]%24];return c};
const cleanCode=c=>String(c||'').replace(/[^A-Za-z0-9]/g,'').slice(0,16);
const typedCode=c=>String(c||'').toUpperCase().replace(/[^A-Z]/g,'').slice(0,4);
const escHtml=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');

// ---------- one connection to another device ----------
function mkPeer(id,initiator){
  const p={id,no:0,pc:null,r:null,u:null,ready:false,cand:[],remote:false,tok:'',seen:performance.now(),rtt:0};
  if(!NETCFG.direct&&net.kind==='server')return p;
  let pc;try{pc=p.pc=new RTCPeerConnection({iceServers:NETCFG.ice})}catch(e){return p}
  const sig=net.sig; // the pairing link this connection was made through
  pc.onicecandidate=e=>{if(e.candidate&&sig&&!sig.dead)sig.send(id,{k:'ice',c:e.candidate.toJSON()})};
  const hook=ch=>{ // 'r' is reliable (lobby, effects), 'u' drops late packets (positions, inputs)
    if(ch.label==='r')p.r=ch;else if(ch.label==='u')p.u=ch;else return;
    ch.onopen=ch.onclose=()=>netChan(p,ch);
    ch.onmessage=e=>{let m;try{m=JSON.parse(e.data)}catch(err){return}netMsg(p,m)}};
  if(initiator){hook(pc.createDataChannel('r'));hook(pc.createDataChannel('u',{ordered:false,maxRetransmits:0}));
    pc.createOffer().then(o=>pc.setLocalDescription(o)).then(()=>{if(sig&&!sig.dead)sig.send(id,{k:'offer',sdp:pc.localDescription.sdp})}).catch(()=>{})}
  else pc.ondatachannel=e=>hook(e.channel);
  pc.onconnectionstatechange=()=>{if(pc.connectionState==='failed'||pc.connectionState==='closed')netRtcLost(p)};
  return p;
}
async function netSignal(p,d){ // the other side's offer, answer and routes
  const pc=p.pc;if(!pc)return;
  try{
    if(d.k==='offer'){await pc.setRemoteDescription({type:'offer',sdp:String(d.sdp)});p.remote=true;
      await pc.setLocalDescription(await pc.createAnswer());if(net.sig)net.sig.send(p.id,{k:'answer',sdp:pc.localDescription.sdp})}
    else if(d.k==='answer'){await pc.setRemoteDescription({type:'answer',sdp:String(d.sdp)});p.remote=true}
    else if(d.k==='ice'){if(!p.remote){p.cand.push(d.c);return}await pc.addIceCandidate(d.c);return}
    for(const c of p.cand.splice(0))await pc.addIceCandidate(c);
  }catch(e){}
}
function netChan(p,ch){
  if(ch.readyState==='open'){if(ch.label==='r'&&net.kind==='broker'&&net.role==='guest'&&net.host===p)netHello(p)}
  else if(ch.label==='r'&&net.kind==='broker')netRtcLost(p);
  if(state==='lobby')netBar();
}
function netRtcLost(p){
  if(net.kind==='server'){p.u=p.r=null;return} // the game server keeps passing messages along
  if(net.role==='host')netDropPeer(p.id,true);
  else if(net.role==='guest'&&net.host===p)netLost('Could not connect to the host. Check that both devices are on the same network.');
}
function netSend(p,m,reliable){
  if(!p||!net.sig)return;
  if(!reliable&&chOpen(p.u)){if(p.u.bufferedAmount<65536)try{p.u.send(JSON.stringify(m))}catch(e){}return}
  if(chOpen(p.r)){try{p.r.send(JSON.stringify(m))}catch(e){}return}
  if(net.kind==='server')net.sig.send(p.id,{k:'d',d:m});
}
function netHello(p){netSend(p,{t:'hello',v:NETV,gv:net.gv,tok:net.tok,pw:net.pw},true)}

// ---------- hosting ----------
// the Host button opens a small form: the game's name and who can join it
const netName=n=>String(n||'').replace(/[\u0000-\u001f\u007f]/g,'').trim().slice(0,24); // shown through escHtml
function netHostForm(){
  if(net.role||net.busy)return;
  const saved=store.get('lr2-host',{})||{};
  if(net.pending)net.pending.close();net.pending=null;net.pick=null;
  net.form=true;net.status='';net.warn=false;
  $('nname').value=netName(saved.name)||'Ledge Rush game';
  netKind(LOBBYKINDS.includes(saved.kind)?saved.kind:'open');
  netBar();
  try{$('nname').focus()}catch(e){}
}
function netKind(k){
  net.lk=k;
  for(const b of $('nkind').querySelectorAll('button'))b.setAttribute('aria-checked',String(b.dataset.kind===k));
  $('npwbox').hidden=k!=='password';
  $('nkindnote').textContent=k==='open'?'Open: listed for everyone who plays on this site, and anyone can join.':
    k==='password'?'Password: listed for everyone, but joining needs the password. Tell it to your friends.':
    'Local: only devices on your own network (the same wifi) see the game and can join.';
  if(k==='password')try{$('npw').focus()}catch(e){}
}
// opts: {name, kind, pw}; without them, what the form says
async function netHost(opts){
  if(net.role||net.busy)return;
  opts=opts&&typeof opts==='object'?opts:{name:$('nname').value,kind:net.lk,pw:$('npw').value};
  const kind=LOBBYKINDS.includes(opts.kind)?opts.kind:'open',name=netName(opts.name)||'Ledge Rush game',pw=kind==='password'?String(opts.pw||'').slice(0,32):'';
  if(kind==='password'&&!pw){net.status='Type a password for the game, or pick Open or Local.';net.warn=true;netBar();try{$('npw').focus()}catch(e){}return}
  store.set('lr2-host',{name,kind});
  net.busy=true;net.status='Connecting…';net.warn=false;net.pick=null;netBar();
  await gameVersion();
  try{
    let sig=null;
    try{sig=await sigServer()}catch(e){}
    if(sig){const m=await sig.ask({t:'host',kind,name,pw},['hosted','err']);if(m.t!=='hosted'||!cleanCode(m.code)){sig.close();throw new Error(m.why==='nopw'?'nopw':'busy')}net.code=cleanCode(m.code);net.key=String(m.key||'')}
    else for(let tries=0;tries<4&&!sig;tries++){const code=netCode(),token=rid();
      try{sig=await sigBroker(NETCFG.prefix+code,token);net.code=code;net.btok=token}catch(e){if(e.message!=='taken'||tries===3)throw e}}
    Object.assign(net,{name,lk:kind,pw,form:false});
    net.sig=sig;net.kind=sig.kind;net.role='host';net.status='';net.peers.clear();net.away.clear();net.fxq.length=0;net.hostRecon=false;
    netHostWire(sig);
  }catch(e){net.status=netWhy(e);net.warn=true}
  net.busy=false;renderSlots();
}
function netHostWire(sig){
  sig.onpeer=id=>{if(net.sig===sig)netAddPeer(id)};
  sig.ongone=id=>{if(net.sig===sig)netDropPeer(id,true)};
  sig.onmsg=(from,d)=>{if(net.sig!==sig)return;let p=net.peers.get(from);
    if(!p){if(net.kind!=='broker'||d.k!=='offer')return;
      // full: three other devices that are still talking (one that went quiet may be coming back on this new connection)
      if([...net.peers.values()].filter(q=>performance.now()-q.seen<3000).length>=3){sig.send(from,{k:'full'});return}
      p=netAddPeer(from)}
    if(d.k==='d')netMsg(p,d.d);else netSignal(p,d)};
  sig.onclosed=()=>{if(net.sig===sig&&net.role==='host')netHostRecon()};
  sig.onend=()=>{if(net.sig===sig&&net.role==='host')netLeave('The game server closed this room.')};
}
// the host lost its pairing link: get it back, while devices with a direct connection keep playing
async function netHostRecon(){
  if(net.hostRecon)return;
  net.hostRecon=true;
  const kind=net.kind,until=performance.now()+NETCFG.retry;
  net.status=kind==='server'?'Lost the connection to the game server. Getting it back…':'The pairing service dropped out. Devices that are already connected keep playing. Reconnecting…';
  net.warn=true;netBar();
  while(net.role==='host'&&net.hostRecon&&performance.now()<until){
    await sleep(800);
    if(net.role!=='host'||!net.hostRecon)return;
    let s=null;
    try{
      if(kind==='server'){s=await sigServer();const m=await s.ask({t:'rehost',code:net.code,key:net.key},['hosted','err']);
        if(m.t!=='hosted'){s.close();s=null;break}} // the server no longer holds the room
      else s=await sigBroker(NETCFG.prefix+net.code,net.btok);
    }catch(e){if(s)s.close();continue}
    if(net.role!=='host'){s.close();return}
    net.sig=s;netHostWire(s);net.hostRecon=false;net.status='';net.warn=false;
    for(const p of net.peers.values())p.seen=performance.now();
    netLobbyChanged();netBar();toast('Back online','#f7f0df');
    return;
  }
  if(net.role!=='host'||!net.hostRecon)return;
  net.hostRecon=false;
  if(kind==='server')netLeave('Lost the connection to the game server, so the network game ended.');
  else{net.status='The pairing service cannot be reached. Devices that are already connected keep playing, but no new ones can join.';netBar()}
}
function netAddPeer(id){
  let p=net.peers.get(id);if(p)return p;
  p=mkPeer(id,false);
  // device numbers stay with a device: skip the numbers of devices that dropped out and may come back
  const taken=(n,away)=>[...net.peers.values()].some(q=>q.no===n)||away&&[...net.away.values()].some(a=>a.no===n);
  for(p.no=1;taken(p.no,true);p.no++);
  if(p.no>3)for(p.no=1;taken(p.no,false);p.no++);
  net.peers.set(id,p);
  setTimeout(()=>{if(net.peers.get(id)===p&&!p.ready)netDropPeer(id,false)},20000); // never finished connecting
  return p;
}
// lost: the connection dropped (the device may come back), as opposed to the device saying goodbye
function netDropPeer(id,lost){
  const p=net.peers.get(id);if(!p)return;
  net.peers.delete(id);const was=p.ready;p.ready=false;
  if(p.pc)setTimeout(()=>{try{p.pc.close()}catch(e){}},300);
  const rec={no:p.no,at:performance.now(),seats:[],lobby:[]},ls=src=>src.slice(src.indexOf(':')+1);
  if(state==='lobby'){
    rec.lobby=slots.filter(s=>s.src[0]==='n'&&netNo(s.src)===p.no).map(s=>({ls:ls(s.src),car:s.car,mode:s.mode}));
    slots=slots.filter(s=>!(s.src[0]==='n'&&netNo(s.src)===p.no))}
  else{ // a CPU driver takes over the cars of a device that left, and hands them back if it comes back
    for(const c of cars)if(c.net===p.no){rec.seats.push({slot:c.slot,ls:ls(c.src)});c.net=0;c.bot=true;c.netIn=null;c.src=slots[c.slot].src='cpu'+cpuN++}
    renderChips()}
  if(was&&lost&&p.tok)net.away.set(p.tok,rec);
  if(was)toast(lost?'Device '+(p.no+1)+' lost its connection'+(rec.seats.length?'. A CPU drives until it is back':''):'Device '+(p.no+1)+' left','#f7f0df');
  renderSlots();
}
// a device that dropped out is back: give it its seats (or its cars, if a CPU is still driving them)
function netRestore(p,rec){
  const ok=ls=>/^(kb|gp|tc)\d$/.test(ls);
  if(state==='lobby'){
    for(const s of rec.lobby)if(ok(s.ls))join('n'+p.no+':'+s.ls,{car:s.car,mode:s.mode});
    for(const st of rec.seats){const s=slots[st.slot];if(s&&isCpu(s.src)&&ok(st.ls))s.src='n'+p.no+':'+st.ls}
    renderSlots();
  }else{
    for(const st of rec.seats){const c=cars[st.slot];if(!c||!c.bot||!ok(st.ls))continue;
      c.net=p.no;c.bot=false;c.netIn=null;c.src=slots[c.slot].src='n'+p.no+':'+st.ls}
    renderChips();
  }
  toast('Device '+(p.no+1)+' is back','#f7f0df');
}
const netSeat=s=>({o:isCpu(s.src)?-1:netNo(s.src),ls:s.src[0]==='n'?s.src.slice(s.src.indexOf(':')+1):'',car:s.car,mode:s.mode,as:s.assist?1:0});
const netLobbyMsg=p=>({t:'lobby',v:NETV,gv:net.gv,you:p.no,gm:gameMode,bw:battleWin,hd:handId,jp:jumpId,ex:extraId,tm:trackMode,cu:cupId,seed:trackSeed,th:themeId,open:state==='lobby',slots:slots.map(netSeat)});
const netTrackMsg=()=>({t:'track',cp:curTrack.cp,shift:curTrack.shift,seed:curTrack.seed|0,id:trackId,meta:curTrack.meta||null});
const netStartMsg=p=>Object.assign(netLobbyMsg(p),{t:'start',mid:net.mid,practice,cr:cupOn&&cup?cup.race:0}); // cr: the track of a grand prix
function netAll(make,reliable){for(const p of net.peers.values())if(p.ready)netSend(p,make(p),reliable)}
function netLobbyChanged(){
  if(net.role!=='host')return;
  netAll(netLobbyMsg,true);
  if(net.kind==='server'&&net.sig)net.sig.raw({t:'info',open:state==='lobby',players:slots.length,mode:gameMode});
}
function netTrackChanged(){if(net.role==='host'&&curTrack)netAll(netTrackMsg,true)}
function netStarted(){if(net.role!=='host')return;net.mid++;net.seq=0;netAll(netStartMsg,true);netLobbyChanged()}
// the host drives a guest's car with the newest input from that device. used counts the steps it was used for,
// so the guest knows how far the host got and can replay only the rest (see netRebase)
function netInput(c){
  const n=c.netIn;if(!n||performance.now()-n.at>700)return NOINPUT;
  const item=n.item||n.latch,drop=n.drop||n.dlatch;n.latch=n.dlatch=false;n.used++;return{thr:n.thr,steer:n.steer,hb:n.hb,item,drop};
}
function netSnapshot(){
  return{t:'s',mid:net.mid,n:++net.seq,ht:Math.round(performance.now()),st:state,tm:r2(timer),rt:r2(roundTime),lb:lastBase,ld:leader?leader.slot:0,sh:r2(shake),
    ui:[$('big').textContent,$('small').textContent,$('big').style.color],
    c:cars.map(c=>[r2(c.x),r2(c.y),r2(c.z),r3(c.h),r1(c.vx),r1(c.vz),r2(c.w),(c.alive?1:0)|(c.falling?2:0)|(c.off?4:0)|(c.crashed?8:0)|(c.mesh.root.visible?16:0)|(c.overRoad?32:0),r2(c.steer||0),r1(c.vr||0),r1(c.vf||0),
      r2(c.charge||0),r2(c.boostT||0),r2(c.shieldT||0),r2(c.slickT||0),c.item?ITEMKEYS.indexOf(c.item)+1:0,c.points,r1(c.left||0),c.idx,c.crashes,c.score,r1(c.ammo||0),r2(c.springT||0),r1(c.vy||0),r2(c.hitA||0),r2(c.hitK||0),c.hits|0,
      c.netIn&&c.netIn.q>=0?c.netIn.q+c.netIn.used-1:-1,r3(c.knockT||0),r2(c.flameT||0),r2(c.blindT||0),r2(c.leanR||0),r2(c.leanF||0),r3(c.kickT||0),c.kickRear?1:0]),
    b:crates.map(b=>[r2(b.x),r2(b.y),r2(b.z),r2(b.h),(b.alive?1:0)|(b.falling?2:0)|(b.crashed?8:0)|(b.mesh.root.visible?16:0)]),
    p:pickups.map(p=>p.t>0?0:(ITEMKEYS.indexOf(p.k)+1).toString(36)).join(''), // 0: taken, else which power-up it holds
    hz:hazards.map(h=>[h.id,h.k,r1(h.x),r1(h.z),r2(h.rot),h.arm<=0?1:0,r2(h.y),r2(h.sc||1)]),
    ms:missiles.map(p=>[p.id,r2(p.x),r2(p.z),r2(p.h),p.missed?-1:p.t.slot,r2(p.y)]),
    sh:shots.map(s=>[s.id,r2(s.x),r2(s.z),r1(s.vx),r1(s.vz),r2(s.y)]),
    mo:mortars.map(m=>[m.id,r2(m.x),r2(m.y),r2(m.z),r1(m.tx),r2(m.ty),r1(m.tz),r2(m.t/m.T)]),
    br:barrels.map(b=>[b.id,r2(b.x),r2(b.y),r2(b.z),r2(b.rot),r2(Math.atan2(b.vx,b.vz))]),
    as:cars.filter(c=>c.strike).map(c=>{const s=c.strike,b=s.bomb;return[c.slot,r1(s.x),r1(s.z),r2(s.y),r2(s.cd),b?r1(b.x):0,b?r1(b.z):0,b?r2(b.y):0,b?r2(b.t):-1,s.lock?1:0]}),
    gp:cupOn&&cupInfo?cupInfo:0};
}

// ---------- joining ----------
async function netJoin(){ // the Join button: look for games on this network first
  if(net.role||net.busy)return;
  net.busy=true;net.status='Looking for games on this network…';net.warn=false;netBar();
  try{
    let sig=null;
    try{sig=await sigServer()}catch(e){}
    if(sig){net.pending=sig;
      const m=await sig.ask({t:'list'},['rooms']),rooms=(Array.isArray(m.rooms)?m.rooms:[]).map(r=>(r=r||{},{code:cleanCode(r.code),name:netName(r.name)||'Ledge Rush game',
        kind:LOBBYKINDS.includes(r.kind)?r.kind:'open',here:!!r.here,full:!!r.full,players:r.players|0,racing:!!r.racing,mode:MODES.includes(r.mode)?r.mode:''})).filter(r=>r.code);
      // one game on this network that anyone may join: that is the one
      if(rooms.length===1&&rooms[0].here&&rooms[0].kind!=='password'&&!rooms[0].full){net.busy=false;await netJoinRoom(rooms[0].code,'',rooms[0].name);return}
      net.pick={kind:'server',rooms,pw:null};net.status=rooms.length?'Pick a game to join.':'No games are open right now. Ask the host to press Host network game, then look again.'}
    else{ // no game server behind this page: pair through the public service, which needs the game code
      net.pending=await sigBroker(NETCFG.prefix+'g-'+rid());
      net.pick={kind:'broker',rooms:[],pw:null};net.status='This site has no game server, so games cannot be listed. Type the game code shown on the host\'s screen.'}
  }catch(e){net.status=netWhy(e);net.warn=true}
  net.busy=false;renderSlots();
  if(net.pick&&net.pick.kind==='broker')try{$('ncode').focus()}catch(e){}
}
function netJoinCode(){netJoinRoom(typedCode($('ncode').value))}
function netPickRoom(code){ // a game from the list: a password game asks for its password first
  const r=net.pick&&net.pick.rooms.find(q=>q.code===code);if(!r)return;
  if(r.kind==='password'){net.pick.pw={code,name:r.name};$('npass').value='';net.status='';net.warn=false;netBar();try{$('npass').focus()}catch(e){}return}
  netJoinRoom(code,'',r.name);
}
function netJoinPw(){const w=net.pick&&net.pick.pw;if(w)netJoinRoom(w.code||typedCode($('ncode').value),$('npass').value,w.name)}
async function netJoinRoom(code,pw,name){
  if(net.role||net.busy)return;
  code=cleanCode(code);pw=String(pw||'').slice(0,32);name=netName(name);
  if(!code){net.status='Type the 4-letter game code from the host\'s screen.';net.warn=true;netBar();return}
  net.busy=true;net.status='Joining '+(name?escHtml(name):'the game')+'…';net.warn=false;netBar();
  await gameVersion();
  const sig=net.pending,pick=net.pick;net.pending=null;
  try{
    Object.assign(net,{code,name,pw,pick:null,status:'',lobbyOk:false,mid:0,me:0,recon:null,hostAway:false,trackKey:''});
    await netLink(code,sig);
    slots=[];
    clearTimeout(net.joinT);
    net.joinT=setTimeout(()=>{if(net.role==='guest'&&!net.lobbyOk&&!net.recon)netLeave(net.kind==='broker'?'No game answered to the code '+code+'. Check the code and that both devices are on the same network.':'The host did not answer.')},15000);
  }catch(e){if(e.sig)net.pending=e.sig;net.status=netWhy(e);net.warn=true;
    if(e.message==='needpw'||e.message==='badpw'){ // ask for the password (again), with the list still there
      net.pick=pick||{kind:'server',rooms:[]};net.pick.pw={code,name};net.busy=false;renderSlots();try{$('npass').select();$('npass').focus()}catch(err){}return}}
  net.busy=false;renderSlots();
}
// Pairs this device with the host of room `code` and says hello; the host answers with the lobby.
async function netLink(code,sig){
  if(sig&&(sig.dead||sig.ws.readyState!==1)){sig.close();sig=null}
  if(!sig)try{sig=await sigServer()}catch(e){}
  if(!sig)sig=await sigBroker(NETCFG.prefix+'g-'+rid());
  let hostId=NETCFG.prefix+code;
  if(sig.kind==='server'){let m;
    try{m=await sig.ask({t:'join',code,tok:net.tok,pw:net.pw},['joined','err'])}catch(e){sig.close();throw e}
    if(m.t!=='joined'){const e=new Error(['full','away','needpw','badpw'].includes(m.why)?m.why:'nogame');e.sig=sig;throw e}
    hostId=String(m.host)}
  net.sig=sig;net.kind=sig.kind;net.role='guest';
  const host=net.host=mkPeer(hostId,true);
  sig.onmsg=(from,d)=>{if(net.sig!==sig||net.role!=='guest'||net.host!==host||from!==host.id)return;
    if(d.k==='d')netMsg(host,d.d);else if(d.k==='full')netLeave('That game is full.');else netSignal(host,d)};
  // the game server dropped out: get back in. The public pairing service dropping out does not matter once connected.
  sig.onclosed=()=>{if(net.sig!==sig||net.role!=='guest')return;if(net.kind==='server'||!chOpen(host.r))netLost('Lost the pairing service before the host answered.')};
  sig.onend=quit=>{if(net.sig===sig&&net.role==='guest')netLeave(quit?'The host ended the network game.':'The host lost its connection and did not come back, so the game ended.')};
  sig.onhost=away=>{if(net.sig!==sig||net.role!=='guest')return;net.hostAway=away;host.seen=performance.now();
    net.status=away?'The host lost its connection to the game server. Waiting for it to come back…':'';net.warn=away;
    toast(away?'The host lost its connection':'The host is back','#f7f0df');netBar()};
  sig.onexpire=src=>{if(net.sig!==sig||src!==hostId)return; // the pairing service has nobody under that name
    if(net.recon){if(net.recon.ok)net.recon.ok(false)}else if(!net.lobbyOk){netLeave('No game with the code '+code+'. Check the code on the host\'s screen.');net.pick={kind:'broker',rooms:[],pw:null};netBar()}}; // the code box stays, to try again
  if(sig.kind==='server')netHello(host);
  return sig;
}
function netWhy(e){
  const w=e&&e.message;
  return w==='nogame'?'That game is not open any more. Look again for open games.':w==='full'?'That game is full.':
    w==='needpw'?'That game needs a password.':w==='badpw'?'Wrong password. Try again.':w==='nopw'?'Type a password for the game, or pick Open or Local.':w==='busy'?'The game server is full right now. Try again in a minute.':
    w==='away'?'The host of that game is reconnecting. Try again in a moment.':
    w==='taken'?'Could not get a free game code. Try again.':'Network play is not available from this page. It needs the deployed site, see the readme.';
}
// drop the link to the host without a goodbye, so the host keeps this device's seats for it
function netUnlink(){
  const h=net.host,s=net.sig;net.host=null;net.sig=null;
  if(s)s.dead=true;
  setTimeout(()=>{if(s)s.close();if(h&&h.pc)try{h.pc.close()}catch(e){}},50);
}
// a guest lost the host: get back into the same game if it was already in one
function netLost(why){
  if(net.role!=='guest')return;
  if(net.recon){if(net.host)netUnlink();return} // this try failed; netReconnect tries again
  if(!net.lobbyOk){netLeave(why||'Lost the connection to the host.');return}
  netReconnect();
}
async function netReconnect(){
  const code=net.code,until=performance.now()+NETCFG.retry;
  net.recon={until,n:0,ok:null};
  netUnlink();
  if(state!=='lobby'){say('Reconnecting…','Lost the connection to the host. Getting back in.');$('big').style.color='';net.ui=['','','']}
  net.warn=true;netBar();
  for(let n=0;net.role==='guest'&&net.recon&&performance.now()<until;n++){
    if(n)await sleep(Math.min(3000,600*n));
    if(net.role!=='guest'||!net.recon)return;
    net.recon.n=n+1;netBar();
    const back=new Promise(ok=>{net.recon.ok=ok;setTimeout(()=>ok(false),clamp(until-performance.now(),1000,8000))});
    try{
      await netLink(code,null);
      if(await back)return; // the host answered: see 'lobby' in netMsg
    }catch(e){
      if(e.sig)e.sig.close();
      if(e.message==='nogame'){netLeave('The host left the game.');return} // the game server has no such room any more
    }
    if(net.role!=='guest'||!net.recon)return;
    netUnlink();
  }
  if(net.role==='guest'&&net.recon)netLeave('Lost the connection to the host and could not get back in. The host may have left or lost its connection.');
}
function netLeave(why){
  const role=net.role;
  clearTimeout(net.joinT);
  if(role==='host')netAll(()=>({t:'bye'}),true);else if(role==='guest'&&net.host)netSend(net.host,{t:'bye'},true);
  const pcs=[...net.peers.values(),net.host].filter(p=>p&&p.pc).map(p=>p.pc),sigs=[net.sig,net.pending];
  for(const s of sigs)if(s)s.dead=true;
  Object.assign(net,{role:null,kind:'',sig:null,pending:null,pick:null,form:false,code:'',name:'',pw:'',host:null,busy:false,lobbyOk:false,mid:0,recon:null,hostAway:false,hostRecon:false,key:'',btok:'',trackKey:'',
    status:typeof why==='string'?why:'',warn:typeof why==='string'&&!!why&&!/^You left/.test(why)});
  net.peers.clear();net.away.clear();net.fxq.length=0;net.hist.clear();net.buf.length=0;
  setTimeout(()=>{for(const s of sigs)if(s)s.close();for(const pc of pcs)try{pc.close()}catch(e){}},300);
  if(role==='guest'){ // back to this device's own lobby and settings
    slots=[];gameMode=savedMode();cupId=store.get('lr2-cup','meadow');if(!CUPS.some(k=>k.id===cupId))cupId='meadow';battleWin=store.get('lr2-battle','lives');if(!WINS.includes(battleWin))battleWin='lives';trackMode=savedTrack();
    applyTheme(store.get('lr2-theme','day'));
    if(state!=='lobby')toLobby();
    rollTrack();
  }else if(role==='host'){
    if(state==='lobby')slots=slots.filter(s=>!isNet(s.src));
    else{for(const c of cars)if(c.net){c.net=0;c.bot=true;c.src=slots[c.slot].src='cpu'+cpuN++}renderChips()}
  }
  if(net.status){$('netbox').hidden=false;$('nopen').setAttribute('aria-expanded','true');if(role&&net.warn)toast(net.status.length>60?net.status.split('.')[0]:net.status,'#ff9a8a')}
  renderSlots();
}
// closing the page says goodbye, so the others know at once instead of waiting for the connection to time out
addEventListener('pagehide',()=>{
  if(net.role==='host')netAll(()=>({t:'bye'}),true);else if(net.role==='guest'&&net.host)netSend(net.host,{t:'bye'},true);
  if(net.sig&&net.kind==='server'){net.sig.dead=true;net.sig.raw({t:'leave'})}}); // the game server passes it on even if the direct link closes first

// ---------- messages ----------
function netMsg(p,m){
  if(!m||typeof m!=='object')return;
  if(net.role==='host'?net.peers.get(p.id)!==p:net.role!=='guest'||p!==net.host)return;
  const now=performance.now();p.seen=now;
  if(m.t==='pg'){netSend(p,{t:'po',a:m.a},false);return}
  if(m.t==='po'){const r=now-m.a;if(r>=0&&r<20000)p.rtt=p.rtt?p.rtt*.8+r*.2:r;return}
  if(net.role==='host'){
    switch(m.t){
      case'hello':{
        if(p.ready)break;
        if(m.v!==NETV||(typeof m.gv==='string'&&m.gv&&net.gv&&m.gv!==net.gv)){ // all devices must run the same game
          netSend(p,{t:'old',v:NETV,gv:net.gv},true);
          toast('A device with a different version of the game tried to join. Reload the page on every device.','#ff9a8a');
          setTimeout(()=>netDropPeer(p.id,false),1500);break}
        if(net.pw&&m.pw!==net.pw){ // a password game: the game server checks it too, the public pairing service cannot
          setTimeout(()=>{if(net.peers.get(p.id)===p){netSend(p,{t:'pw',bad:!!m.pw},true);setTimeout(()=>netDropPeer(p.id,false),1500)}},m.pw?600:0);break}
        p.tok=typeof m.tok==='string'&&/^[a-z0-9]{6,40}$/.test(m.tok)?m.tok:'';
        if(p.tok)for(const q of [...net.peers.values()])if(q!==p&&q.tok===p.tok)netDropPeer(q.id,true); // the same device on a new connection
        const rec=p.tok&&net.away.get(p.tok);
        if(rec){net.away.delete(p.tok);if(![...net.peers.values()].some(q=>q!==p&&q.no===rec.no))p.no=rec.no;else rec.seats=rec.lobby=[]}
        p.ready=true;
        if(rec)netRestore(p,rec);
        netSend(p,netTrackMsg(),true);netSend(p,netLobbyMsg(p),true);
        if(state!=='lobby')netSend(p,netStartMsg(p),true); // a match is running: join it (or watch it)
        renderSlots();break}
      case'join':if(state==='lobby'&&p.ready&&typeof m.src==='string'&&/^(kb|gp|tc)\d$/.test(m.src))join('n'+p.no+':'+m.src,{car:m.car|0,mode:m.mode,assist:!!m.as});break;
      case'slot':{const k=slots.findIndex(s=>s.src==='n'+p.no+':'+m.src);if(k>=0&&['leave','prev','next','mode','assist'].includes(m.a))slotAction(k,m.a);break}
      case'in':
        if(Array.isArray(m.i))for(const a of m.i.slice(0,4)){if(!Array.isArray(a))continue;
          const c=cars[a[0]|0];if(!c||c.net!==p.no)continue;
          const n=c.netIn||(c.netIn={latch:false,q:-1,used:0,at:0}),q=Number.isFinite(a[5])?a[5]:-1;
          if(a[4])n.latch=true;if(a[6])n.dlatch=true;
          if(q>=0&&q<=n.q)continue; // an older input that arrived late
          n.thr=clamp(+a[1]||0,-1,1);n.steer=clamp(+a[2]||0,-STEER.from*2,STEER.from*2);n.hb=!!a[3];n.item=!!a[4];n.drop=!!a[6];n.at=now;n.q=q;n.used=0}
        break;
      case'bye':netDropPeer(p.id,false);break;
    }
  }else{
    switch(m.t){
      case'track':{const cp=m.cp;
        if(!Array.isArray(cp)||cp.length<4||cp.length>40||!cp.every(q=>Array.isArray(q)&&q.length>=4&&q.length<=8&&q.slice(0,6).every(Number.isFinite)&&(q[6]===undefined||q[6]===0||/^[owls-]{2}$/.test(q[6]))&&(q[7]===undefined||SURFKEYS.includes(q[7]))&&Math.abs(q[0])<1000&&Math.abs(q[1])<1000))return;
        const key=JSON.stringify([cp,m.shift|0,m.seed|0,m.id,m.meta||null]);if(key===net.trackKey&&curTrack)return; // same track as before (after getting back in)
        const T=sampleLoop(cp.map(q=>[q[0],q[1],clamp(q[2],3,14),q[3]?1:0,clamp(q[4]||0,-12,30),clamp(q[5]||0,0,6),...(q[7]?[q[6]||0,q[7]]:q[6]?[q[6]]:[])]));
        if(T.n<50||T.n>4000)return;
        if(m.meta&&typeof m.meta==='object')T.meta={solid:!!m.meta.solid,...(Number.isFinite(m.meta.sea)?{sea:clamp(m.meta.sea,-30,10)}:{})}; // a low random track: its sea level and quay
        shiftLoop(T,((m.shift|0)%T.n+T.n)%T.n);T.seed=trackSeed=m.seed|0;trackId=TRACKMODES.includes(m.id)?m.id:trackMode;setTrack(T);net.trackKey=key;break}
      case'pw':{const code=net.code;netLeave(m.bad?'Wrong password.':'That game needs a password.');
        net.pick={kind:'broker',rooms:[],pw:{code,name:''}};netBar();try{$('npass').focus()}catch(e){}return}
      case'old':netLeave('This device runs a different version of Ledge Rush than the host'+(m.gv&&net.gv?' ('+net.gv.slice(0,6)+' here, '+String(m.gv).slice(0,6)+' on the host)':'')+'. Reload the page on every device so they all run the same version, then join again.');return;
      case'lobby':case'start':
        if(m.v!==NETV||(typeof m.gv==='string'&&m.gv&&net.gv&&m.gv!==net.gv)){netLeave('This device runs a different version of Ledge Rush than the host. Reload the page on every device so they all run the same version, then join again.');return}
        net.lobbyOk=true;clearTimeout(net.joinT);net.me=m.you|0;
        if(net.recon){const ok=net.recon.ok;net.recon=null;net.status='';net.warn=false;toast('Back in the game','#f7f0df');if(ok)ok(true)}
        gameMode=MODES.includes(m.gm)?m.gm:'race';battleWin=WINS.includes(m.bw)?m.bw:'lives';handId=HANDLINGS[m.hd]?m.hd:'grip';jumpId=JUMPSETS[m.jp]?m.jp:'normal';extraId=EXTRASETS[m.ex]?m.ex:'off';applyRules(false);arenaSync(); // the host's house rules, not saved as this device's own
        trackMode=TRACKMODES.includes(m.tm)?m.tm:'classic';trackSeed=m.seed|0;
        if(lookKnown(m.th)&&m.th!==themeId)applyTheme(m.th); // the host's look, not saved as this device's own choice
        if(CUPS.some(k=>k.id===m.cu))cupId=m.cu;
        slots=(Array.isArray(m.slots)?m.slots:[]).slice(0,4).map((s,k)=>{s=s||{};const own=s.o===net.me&&/^(kb|gp|tc)\d$/.test(s.ls);
          return{src:own?s.ls:s.o<0?'cpu'+k:'x'+(s.o|0),own,car:clamp(s.car|0,0,SPECS.length-1),mode:s.mode==='point'?'point':'turn',assist:!!s.as}});
        for(const s of slots)if(s.own)prefs[s.src]={car:s.car,mode:s.mode,assist:s.assist};
        store.set('lr2-prefs',prefs);
        if(m.t==='start'){if(!slots.length)return;
          practice=gameMode==='practice';battle=gameMode==='battle';trial=false;cupOn=gameMode==='cup';arenaSync();net.mid=m.mid|0;net.lastSeq=0;net.fresh=true;net.ui=['','',''];
          net.buf.length=0;net.clk=null;net.jit=0;net.lastHt=0;net.hist.clear();net.snapT=performance.now();
          cupClear();clearItems();makeCars(cupOn&&(m.cr|0)>0);for(const c of cars)Object.assign(c,{ox:0,oz:0,oh:0,steer:0,slip:0,vf:0,vr:0,charge:0,chargeHold:0,boostT:0,slickT:0,left:0}); // the host's first message fills in the rest
          state='countdown';timer=3;roundTime=0;leader=cars[0];say('','');renderChips()}
        else if(m.open&&state!=='lobby'){net.mid=0;toLobby()}
        else if(state==='lobby')renderSlots();
        break;
      case's':netSnap(m);break;
      case'cup':netCupMsg(m);break;
      case'fx':
        if(state!=='lobby'&&m.mid===net.mid&&Array.isArray(m.e))for(const e of m.e.slice(0,80))
          if(Array.isArray(e)&&Object.prototype.hasOwnProperty.call(FX,e[0])&&e.slice(1).every(Number.isFinite))FX[e[0]](...e.slice(1,7));
        break;
      case'bye':netLeave('The host ended the network game.');break;
    }
  }
}

// ---------- what a guest shows ----------
// Other cars and things on the road are drawn a little in the past (net.delay), between two messages from the host,
// so they move smoothly however unevenly the messages arrive. This device's own cars are not delayed: they drive at
// once on this device's input (the same drive() the host uses), and each message from the host puts them back where
// the host has them, plus the input the host had not used yet. Any difference is eased out over a few frames.
function netSnap(m){
  if(state==='lobby'||m.mid!==net.mid||!(m.n>net.lastSeq)||!Array.isArray(m.c)||m.c.length!==cars.length)return;
  const now=performance.now();
  net.lastSeq=m.n;net.snapT=now;
  const was=state;state=STATES.includes(m.st)?m.st:state;if(was==='race'&&(state==='roundover'||state==='matchover'))slowMo(); // the host slowed down too
  timer=+m.tm||0;roundTime=+m.rt||0;if(Number.isFinite(m.lb))lastBase=wrapI(m.lb);shake=clamp(+m.sh||0,0,1);
  let dirty=false;
  const shown=cars.map(c=>[c.x,c.z,c.h]);
  m.c.forEach((a,i)=>{const c=cars[i];if(!Array.isArray(a)||a.length<24||!a.every(Number.isFinite))return;
    const ox=c.x,oz=c.z,fell=c.falling,wreck=c.crashed,item=ITEMKEYS[a[15]-1]||null,alive=!!(a[7]&1);
    c.x=a[0];c.y=a[1];c.z=a[2];c.h=a[3];c.vx=a[4];c.vz=a[5];c.w=a[6];c.falling=!!(a[7]&2);c.off=!!(a[7]&4);c.crashed=!!(a[7]&8);c.overRoad=!!(a[7]&32);
    c.steer=a[8];c.vr=a[9];c.vf=a[10];c.slip=Math.abs(a[9]);c.charge=a[11];c.boostT=a[12];c.shieldT=a[13];c.slickT=a[14];c.left=a[17];c.idx=wrapI(a[18]);if(!c.falling&&!c.crashed)c.gy=surfY(c.idx,c.x,c.z);
    c.ammo=a[21];c.springT=a[22];c.vy=a[23];if(a.length>=27){const h0=c.hits|0;c.hitA=a[24];c.hitK=a[25];c.hits=a[26];if((c.hits|0)>h0)hurtAdd(c,c.hitA,c.hitK)}
    if(a.length>=29)c.knockT=a[28];
    if(a.length>=31){c.flameT=a[29];c.blindT=a[30]}
    if(a.length>=33){c.leanR=a[31];c.leanF=a[32]}
    if(a.length>=35){c.kickT=a[33];c.kickRear=!!a[34]} // the start, for the guest's own driving
    if(c.falling&&!fell){c.spin=spinOf();if(c.mesh.contact)c.mesh.contact.visible=false}
    if(c.crashed&&!wreck){c.crashT=0;wreckLook(c)}
    if((wreck&&!c.crashed)||(fell&&!c.falling))resetLook(c); // back on the road
    if(Math.hypot(c.x-ox,c.z-oz)>8)c.skL=c.skR=null; // moved to a new spot: no tyre mark across the map
    if(item!==c.item){c.item=item;if(item)showItem(c,item);dirty=true}
    if(alive!==c.alive||a[16]!==c.points||a[19]!==c.crashes||a[20]!==c.score){c.alive=alive;c.points=clamp(a[16]|0,0,tugWin());c.crashes=a[19]|0;c.score=a[20]|0;dirty=true}
    c.mesh.root.visible=!!(a[7]&16);
    if(c.mine)netRebase(c,a.length>=28?a[27]:-1,shown[i])});
  leader=cars[clamp(m.ld|0,0,cars.length-1)];
  if(Array.isArray(m.gp)&&m.gp.length===3&&m.gp.every(Number.isFinite)&&(!cupInfo||m.gp.some((v,i)=>v!==cupInfo[i]))){cupInfo=m.gp.map(v=>v|0);dirty=true}
  if(Array.isArray(m.b))m.b.forEach((a,i)=>{const b=crates[i];if(!b||!Array.isArray(a)||a.length<5||!a.every(Number.isFinite))return;
    const fell=b.falling,wreck=b.crashed;b.x=a[0];b.y=a[1];b.z=a[2];b.h=a[3];b.alive=!!(a[4]&1);b.falling=!!(a[4]&2);b.crashed=!!(a[4]&8);b.mesh.root.visible=!!(a[4]&16);
    if(b.falling&&!fell)b.spin=spinOf();
    if(b.crashed&&!wreck)b.crashT=0;
    if((wreck&&!b.crashed)||(fell&&!b.falling))resetLook(b)});
  if(typeof m.p==='string')pickups.forEach((p,i)=>{const k=ITEMKEYS[parseInt(m.p[i]||'0',36)-1];p.t=k?0:1;if(k)setPickup(p,k)});
  const hz=(Array.isArray(m.hz)?m.hz:[]).filter(a=>Array.isArray(a)&&a.length>=6&&a.every(Number.isFinite)).slice(0,90);
  hazards=hazards.filter(h=>{if(hz.some(a=>a[0]===h.id))return true;scene.remove(h.mesh);return false});
  for(const a of hz){let h=hazards.find(k=>k.id===a[0]);
    if(!h){const k=a[1]|0,mesh=hazMesh(k),y=+a[6]||0;mesh.position.set(a[2],y+.08,a[3]);mesh.rotation.y=a[4];if(a[7]>0)mesh.scale.setScalar(clamp(a[7],.2,2));h={id:a[0],k,x:a[2],y,z:a[3],rot:a[4],armed:!!a[5],mesh};hazards.push(h)}
    else h.armed=!!a[5]}
  // things in the air: one list each, matched by id; new ones get a mesh, gone ones lose it
  const list=(v,len,max)=>(Array.isArray(v)?v:[]).filter(a=>Array.isArray(a)&&a.length>=len&&a.every(Number.isFinite)).slice(0,max);
  const ms=list(m.ms,6,12);
  missiles=missiles.filter(q=>{if(ms.some(a=>a[0]===q.id))return true;scene.remove(q.mesh);return false});
  for(const a of ms){let q=missiles.find(k=>k.id===a[0]);
    if(!q){q={id:a[0],mesh:missileMesh()};missiles.push(q)}
    q.x=a[1];q.z=a[2];q.h=a[3];q.missed=a[4]<0;q.t=cars[a[4]]||null;q.y=a[5];q.mesh.position.set(q.x,q.y,q.z);q.mesh.rotation.y=q.h}
  const sh=list(m.sh,6,60);
  shots=shots.filter(s=>{if(sh.some(a=>a[0]===s.id))return true;scene.remove(s.mesh);return false});
  for(const a of sh){let s=shots.find(k=>k.id===a[0]);
    if(!s){s={id:a[0],mesh:shotMesh()};shots.push(s)}
    s.x=a[1];s.z=a[2];s.vx=a[3];s.vz=a[4];s.y=a[5];s.mesh.position.set(s.x,s.y,s.z);s.mesh.rotation.y=Math.atan2(s.vx,s.vz)}
  const mo=list(m.mo,8,12);
  mortars=mortars.filter(q=>{if(mo.some(a=>a[0]===q.id))return true;scene.remove(q.mesh);scene.remove(q.mark);return false});
  for(const a of mo){let q=mortars.find(k=>k.id===a[0]);
    if(!q){q={id:a[0],mesh:shellMesh(),mark:markMesh(),T:1};mortars.push(q)}
    q.x=a[1];q.y=a[2];q.z=a[3];q.tx=a[4];q.ty=a[5];q.tz=a[6];q.t=a[7];q.mesh.position.set(q.x,q.y,q.z);q.mark.position.set(q.tx,q.ty+.12,q.tz)}
  const br=list(m.br,6,16);
  barrels=barrels.filter(q=>{if(br.some(a=>a[0]===q.id))return true;scene.remove(q.mesh);return false});
  for(const a of br){let q=barrels.find(k=>k.id===a[0]);
    if(!q){q={id:a[0],mesh:barrelMesh()};barrels.push(q)}
    q.x=a[1];q.y=a[2];q.z=a[3];q.mesh.position.set(q.x,q.y,q.z);q.mesh.rotation.set(a[4],a[5],0)}
  // airstrike crosshairs of the cars that are out, and their bombs
  const as=list(m.as,9,4);
  for(const c of cars){const a=as.find(a=>a[0]===c.slot);
    if(!a){if(c.strike){c.strike=null;dirty=true}continue}
    if(!c.strike){c.strike={};dirty=true}
    Object.assign(c.strike,{x:a[1],z:a[2],y:a[3],cd:a[4],bomb:a[8]>=0?{x:a[5],z:a[6],y:a[7],t:a[8]}:null,lock:a[9]?{}:null})}
  if(Array.isArray(m.ui)){
    const big=String(m.ui[0]||'').slice(0,60),col=/^(rgb\(\d+, ?\d+, ?\d+\)|#[0-9a-f]{3,8})$/i.test(m.ui[2])?m.ui[2]:'';
    // the countdown names this device's own players and keys; the rest is the host's wording
    const small=state==='countdown'?cars.filter(c=>c.mine).map(c=>NAMES[c.slot]+': '+ctl(c)).join('   '):state==='matchover'?'The host can start a rematch · Esc leaves the game':String(m.ui[1]||'').slice(0,120);
    if(big!==net.ui[0]||small!==net.ui[1]||col!==net.ui[2]){say(big,small);$('big').style.color=col;net.ui=[big,small,col]}}
  if(dirty)renderChips();
  // keep the positions for drawing between messages, on the host's clock
  const ht=+m.ht;
  if(Number.isFinite(ht)&&ht>net.lastHt){
    const s=ht-now; // host clock minus this clock, less the trip: the largest value is the quickest trip
    if(net.clk===null||s>net.clk)net.clk=s;else net.clk+=(s-net.clk)*.002;
    net.jit+=((net.clk-s)-net.jit)*.05;
    if(net.lastHt)net.gap+=(clamp(ht-net.lastHt,1,250)-net.gap)*.1;net.lastHt=ht;
    net.delay=clamp(net.gap*1.25+net.jit*2.5+4,18,160);
    const pose=b=>[b.x,b.y,b.z,b.h],o={};
    for(const q of missiles)o['m'+q.id]=pose(q);
    net.buf.push({t:ht,c:cars.map(c=>c.mine?null:[c.x,c.y,c.z,c.h,c.vx,c.vz]),b:crates.map(pose),o});
    while(net.buf.length>48||net.buf.length>2&&ht-net.buf[0].t>1500)net.buf.shift();
  }
  if(net.fresh){net.fresh=false;netPose();if(battle)frameViews(1);else frameCamera(1)}
}
// where the other cars and things were net.delay ago, between the two messages around that moment
function netPose(){
  const B=net.buf;if(!B.length||net.clk===null)return;
  const t=performance.now()+net.clk-net.delay;
  let i=B.length-1;while(i>0&&B[i].t>t)i--;
  const a=B[i],b=B[i+1],k=b?clamp((t-a.t)/((b.t-a.t)||1),0,1):0,ext=b?0:clamp(t-a.t,0,100)/1000;
  const mix=(p,q,body,move)=>{ // a jump of more than 10 (a swap, a respawn) is not slid across the map
    if(q&&(q[0]-p[0])**2+(q[2]-p[2])**2<100){body.x=p[0]+(q[0]-p[0])*k;body.y=p[1]+(q[1]-p[1])*k;body.z=p[2]+(q[2]-p[2])*k;body.h=p[3]+wrapA(q[3]-p[3])*k}
    else{const r=q&&k>=.5?q:p;body.x=r[0];body.y=r[1];body.z=r[2];body.h=r[3];if(!q&&move){body.x+=r[4]*ext;body.z+=r[5]*ext}}};
  cars.forEach((c,j)=>{const p=a.c[j];if(c.mine||!p)return;
    mix(p,b&&b.c[j],c,c.alive&&!c.crashed);
    if(!c.falling&&!c.crashed){c.idx=nearest(c.x,c.z,c.idx,6);c.gy=surfY(c.idx,c.x,c.z)}});
  crates.forEach((c,j)=>{const p=a.b[j];if(p)mix(p,b&&b.b[j],c,false)});
  for(const q of missiles){const p=a.o['m'+q.id];if(p){mix(p,b&&b.o['m'+q.id],q,false);q.mesh.position.set(q.x,q.y,q.z);q.mesh.rotation.y=q.h}}
}
// this device's own car can be driven here: on the road and in the race
const netCanPredict=c=>c.mine&&c.alive&&!c.falling&&!c.crashed&&(state==='race'||state==='roundover');
// like track() in physics.js, for this device's own car only: along the road and against the rails. Off the edge it
// stops (returns false) and the host decides what happens.
function netGlide(c,dt){
  const y0=c.y,air=y0>c.gy+.02;
  c.x+=c.vx*dt;c.z+=c.vz*dt;
  const i=nearest(c.x,c.z,c.idx,25),lat=(c.x-PX[i])*NX[i]+(c.z-PZ[i])*NZ[i],hw=HW[i];
  const bar=barrierAt(i,lat),lim=bar-.35-c.rr-(bar>hw?.9:0);let sy=surfY(i,c.x,c.z);
  if(Math.abs(lat)>extOf(i,lat)+.2){const h=bar?null:landUnder(i,lat,c.x,c.z,y0,air);if(h===null)return false;sy=h;c.land=true}else c.land=false; // on the open land beside the road, as in track()
  c.idx=i;
  c.rough=Math.abs(lat)>hw+.3;
  if(bar&&Math.abs(lat)>lim&&y0-sy<2){const sg=Math.sign(lat),push=Math.abs(lat)-lim;
    c.x-=NX[i]*sg*push;c.z-=NZ[i]*sg*push;
    const vn=(c.vx*NX[i]+c.vz*NZ[i])*sg;if(vn>0){c.vx-=NX[i]*sg*vn*1.35;c.vz-=NZ[i]*sg*vn*1.35}}
  if(!air&&c.rough)obstHit(c,1);
  const g=airG();
  if(!air){const vr=clamp((sy-y0)/dt,-40,40);if(sy<y0-1e-4&&vr<c.vy-g*dt){c.vy-=g*dt;c.y=y0+c.vy*dt}else{c.y=sy;c.vy=vr}}
  else{c.vy-=g*dt;c.y+=c.vy*dt;if(c.y<=sy){c.y=sy;c.vy=(c.vx*TX[i]+c.vz*TZ[i])*slopeAt(i)}}
  c.gy=sy;
  return true;
}
// one step of an own car with input e ([step, throttle, steering, drift]); sounds, effects and rumble are the host's
function netDrive(c,e,dt){
  const n=c.net;c.net=-1;net.quiet=true; // rumble() sends a networked car's rumble through the host, which a guest never does
  drive(c,{thr:e[1],steer:e[2],hb:!!e[3],item:false},dt);
  const ok=netGlide(c,dt);
  c.net=n;net.quiet=false;
  return ok;
}
// the host's word on an own car: start from it and replay the inputs it had not used yet, then ease from where
// the car was drawn (shown) to there
function netRebase(c,ack,shown){
  c.ack=ack;
  if(netCanPredict(c)&&ack>=0){
    for(const e of net.hist.get(c.slot)||[])if(e[0]>ack&&!netDrive(c,e,STEP))break;
  }
  c.ox=c.oz=c.oh=0;
  const ox=shown[0]-c.x,oz=shown[1]-c.z;
  if(c.alive&&ox*ox+oz*oz<36){c.ox=ox;c.oz=oz;c.oh=wrapA(shown[2]-c.h);c.x=shown[0];c.z=shown[1];c.h=shown[2]}
}
// one fixed step on a guest: drive this device's own cars, keep the rest moving and the camera following
function netGuestUpdate(dt){
  net.step++;
  netPose();
  const fresh=performance.now()-net.snapT<250,ease=Math.exp(-dt*10);
  for(const c of cars){if(!c.mine)continue;
    c.ox=c.ox||0;c.oz=c.oz||0;c.oh=c.oh||0;
    c.x-=c.ox;c.z-=c.oz;c.h-=c.oh; // the car itself, without the easing
    if(!c.alive&&c.strike&&state==='race'){const a=aimRaw(c),e=[net.step,r2(-a.y),r2(a.x),0,a.fire?1:0]; // out, with an airstrike crosshair
      let h=net.hist.get(c.slot);if(!h)net.hist.set(c.slot,h=[]);h.push(e);if(h.length>720)h.splice(0,h.length-600)}
    else if(c.alive&&state!=='lobby'){const inp=readInput(c),e=[net.step,r2(clamp(inp.thr,-1,1)),r2(clamp(inp.steer,-STEER.from*2,STEER.from*2)),inp.hb?1:0,inp.item?1:0];
      let h=net.hist.get(c.slot);if(!h)net.hist.set(c.slot,h=[]);
      h.push(e);if(h.length>720)h.splice(0,h.length-600);
      if(inp.item)c.itemQ=3;if(inp.drop)c.dropQ=3; // sent with the next few inputs, so a lost packet does not lose the press
      if(netCanPredict(c))netDrive(c,e,dt);
      else if(c.alive&&fresh){c.x+=c.vx*dt;c.z+=c.vz*dt; // falling or not racing: keep going the way the host had it
        if(!c.falling&&!c.crashed){const up=c.y-c.gy;c.idx=nearest(c.x,c.z,c.idx,6);c.gy=surfY(c.idx,c.x,c.z);
          if(up>.02){c.vy-=G*dt;c.y=Math.max(c.gy,c.y+c.vy*dt)}else c.y=c.gy}}}
    c.ox*=ease;c.oz*=ease;c.oh*=ease;
    c.x+=c.ox;c.z+=c.oz;c.h+=c.oh}
  for(const b of cars.concat(crates))if(b.crashed)b.crashT+=dt; // keeps the wreck animation running
  for(const p of pickups){p.mesh.visible=p.t<=0;if(p.t<=0)pickupPose(p,dt)}
  for(const p of missiles)if(Math.random()<dt*45)puff(p.x-Math.sin(p.h)*1.4,p.y,p.z-Math.cos(p.h)*1.4,Math.random()<.4?0xff8a1f:0xb8bcc2,0,.5,0,.35,.3,0);
  for(const s of shots){s.x+=s.vx*dt;s.z+=s.vz*dt;s.mesh.position.set(s.x,s.y,s.z)}
  for(const q of mortars)if(Math.random()<dt*30)puff(q.x,q.y,q.z,0x8f8f86,0,.4,0,.35,.3,0);
  if(state==='race'||state==='roundover')roundTime+=dt;
  if(battle)frameViews(dt);else frameCamera(dt);
  for(const c of cars)if(c.alive){ndc.set(c.x,c.y+.6,c.z).project(camera);c.edgeX=ndc.x;c.edgeY=ndc.y}
}
// once per drawn frame: the host sends the state of the race, a guest sends its players' inputs
function netTick(){
  if(!net.role)return;
  const now=performance.now();
  if(net.role==='host'){
    if(net.fxq.length){const e=net.fxq.splice(0);netAll(()=>({t:'fx',mid:net.mid,e}),true)}
    if(state!=='lobby'&&now-net.sendT>=15){net.sendT=now;let s=null;netAll(()=>s||(s=netSnapshot()),false)}
  }else{
    if(state!=='lobby')netPose();
    if(state!=='lobby'&&net.host&&now-net.sendT>=15){net.sendT=now;
      const i=[];
      for(const c of cars)if(c.mine&&(c.alive||c.strike)){const h=net.hist.get(c.slot),e=h&&h[h.length-1];if(!e)continue;
        i.push([c.slot,e[1],e[2],e[3],c.itemQ>0||e[4]?1:0,e[0],c.dropQ>0?1:0]);if(c.itemQ>0)c.itemQ--;if(c.dropQ>0)c.dropQ--}
      if(i.length)netSend(net.host,{t:'in',i},false);
    }
  }
}
// twice a second, even when no frames are drawn: a ping both ways, and noticing a device that went quiet
function netBeat(){
  if(!net.role)return;
  const now=performance.now(),ping=()=>({t:'pg',a:Math.round(now)});
  if(net.role==='host'){
    for(const p of [...net.peers.values()]){if(!p.ready)continue;
      netSend(p,ping(),false);
      if(!net.hostRecon&&now-p.seen>NETCFG.drop)netDropPeer(p.id,true)}
    for(const [k,a] of net.away)if(now-a.at>120000)net.away.delete(k);
  }else if(net.host&&!net.recon){
    netSend(net.host,ping(),false);
    if(net.lobbyOk&&now-net.host.seen>(net.hostAway?NETCFG.retry:NETCFG.lost))netLost('');
    else if(net.lobbyOk&&state!=='lobby'&&now-net.snapT>1500&&!net.hostAway)toast('Waiting for the host…','#f7f0df');
  }
  if(state==='lobby'&&net.role)netBar(); // keeps the ping fresh
}
setInterval(netBeat,500);

// ---------- lobby controls ----------
const KINDNAME={open:'Open',password:'Password',local:'Local'};
const LISTMODE={race:'Classic',battle:'Battle',cup:'Grand Prix',practice:'Practice'};
function netBar(){
  const pick=!!net.pick&&!net.role,form=net.form&&!net.role&&!pick;
  $('nhost').hidden=$('njoin').hidden=!!net.role||pick||form;$('nhost').disabled=$('njoin').disabled=$('nstart').disabled=net.busy;
  $('nleave').hidden=!net.role;$('nleave').textContent=net.role==='host'?'Stop hosting':'Leave network game';
  $('npick').hidden=!pick;$('nform').hidden=!form;
  if(net.role||pick||form){$('netbox').hidden=false;$('nopen').setAttribute('aria-expanded','true')}
  let t=net.status;
  if(net.role==='host'){const ps=[...net.peers.values()].filter(p=>p.ready),n=ps.length,ms=ps.filter(p=>p.rtt).map(p=>Math.round(p.rtt));
    const who=net.kind==='server'?(net.lk==='open'?'Open to everyone on this site':net.lk==='password'?'Password protected':'Only devices on this network can see it')+
        '. On the other devices, open this site, press Join network game and pick it from the list.':
      `. This site has no game server, so the game is not listed: on the other devices, press Join network game and type the code <b>${net.code}</b>`+(net.pw?' and the password':'')+'.';
    t=`Hosting <b>${escHtml(net.name||'Ledge Rush game')}</b>. ${who} ${n} other device${n===1?'':'s'} connected`+(ms.length?` (ping ${ms.join(', ')} ms)`:'')+'.'+(net.status?' '+net.status:'')}
  else if(net.role==='guest')t=net.recon?`Lost the connection to the host. Getting back in… (try ${net.recon.n||1})`:!net.lobbyOk?'Connecting to the host…':
    `Joined <b>${escHtml(net.name||(net.kind==='broker'?'game '+net.code:'the game'))}</b>`+(chOpen(net.host&&net.host.u)?'':' through the game server, so expect a little delay')+(net.host&&net.host.rtt?` · ping ${Math.round(net.host.rtt)} ms`:'')+'. Press your keys to take a seat. The host starts the race.'+(net.status?' '+net.status:'');
  if(net.role&&net.gv)t+=` <small>Game version ${net.gv.slice(0,6)}</small>`;
  $('nstat').innerHTML=t;$('nstat').classList.toggle('warn',!!net.warn&&!!net.status||!!net.recon);
  if(pick){const w=net.pick.pw;
    $('nrooms').innerHTML=w?'':net.pick.rooms.map(r=>`<button class="mini" data-code="${r.code}"${r.full?' disabled':''}>${r.kind==='password'?'🔒 ':''}${escHtml(r.name)}`+
      `<span class="rtag">${[KINDNAME[r.kind],LISTMODE[r.mode],r.players+' player'+(r.players===1?'':'s'),r.racing?'racing now':'',r.full?'full':''].filter(Boolean).join(' · ')}</span></button>`).join('');
    $('ncodebox').hidden=net.pick.kind!=='broker'||!!w;
    $('npassbox').hidden=!w;if(w)$('npassname').textContent=w.name||'game '+(w.code||typedCode($('ncode').value));
    $('nlook').hidden=net.pick.kind!=='server'||!!w;$('ncancel').textContent=w?'Back':'Cancel'}
}
$('nhost').onclick=netHostForm;$('njoin').onclick=netJoin;$('nleave').onclick=()=>netLeave('');
$('nstart').onclick=()=>netHost();
$('nback').onclick=()=>{net.form=false;net.status='';net.warn=false;netBar()};
$('nkind').onclick=e=>{const b=e.target.closest('button[data-kind]');if(b){netKind(b.dataset.kind);netBar()}};
for(const id of ['nname','npw'])$(id).onkeydown=e=>{if(e.key==='Enter')netHost()};
$('ngo').onclick=netJoinCode;$('ncode').onkeydown=e=>{if(e.key==='Enter')netJoinCode()};
$('npgo').onclick=netJoinPw;$('npass').onkeydown=e=>{if(e.key==='Enter')netJoinPw()};
$('ncancel').onclick=()=>{
  if(net.pick&&net.pick.pw&&(net.pick.rooms.length||net.pick.kind==='broker')){net.pick.pw=null;net.status='';net.warn=false;netBar();return} // back to the list
  if(net.pending)net.pending.close();net.pending=null;net.pick=null;net.status='';netBar()};
$('nlook').onclick=()=>{if(net.pending)net.pending.close();net.pending=null;net.pick=null;netJoin()};
$('nrooms').onclick=e=>{const b=e.target.closest('button[data-code]');if(b)netPickRoom(b.dataset.code)};
