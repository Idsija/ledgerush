// Ledge Rush · Network play: pairing (own server or PeerJS broker), connections, hosting, joining and messages.
// ================= network play =================
// One device hosts and runs the race. The others send their inputs and draw what the host sends back.
// Devices find each other through the game's own server (server.js) when the page comes from it.
// Without one (static hosting) they use a public PeerJS pairing server and a room code. Once paired,
// game data goes straight between the devices over WebRTC; with the game's own server it can also
// pass through that server when a direct connection is not possible.
const NETCFG={
  server:'',                                     // '' = the server this page came from, or e.g. 'wss://example.com/ws'
  broker:'wss://0.peerjs.com/peerjs?key=peerjs', // public pairing server, used when there is no game server
  ice:[{urls:'stun:stun.l.google.com:19302'}],   // helps two devices find a direct route; [] to use none
  prefix:'ledgerush-',                           // room names on the public pairing server
  direct:true};                                  // false: never connect directly, always go through the game server
const NETV=4,ITEMKEYS=Object.keys(ITEMS),STATES=['countdown','race','roundover','matchover','cuptable','podium'];
const net={role:null,kind:'',sig:null,pending:null,pick:null,code:'',status:'',busy:false,peers:new Map(),host:null,
  me:0,mid:0,seq:0,lastSeq:0,sendT:0,snapT:0,fxq:[],fresh:false,lobbyOk:false,joinT:0,ui:['','','']};
const r1=v=>Math.round(v*10)/10,r2=v=>Math.round(v*100)/100,r3=v=>Math.round(v*1000)/1000;
const chOpen=ch=>!!ch&&ch.readyState==='open';
const spinOf=()=>[(Math.random()-.5)*5,(Math.random()-.5)*3,(Math.random()-.5)*5];

// ---------- effects: the host plays them and passes them on ----------
// effect heights from -3 to 3 are above the road at that spot (see baseY); anything else is a world height (wrecks on the ground)
const fxY=(x,z,y)=>y>-3&&y<3?y+baseY(x,z):y;
const FX={
  burst:(x,z,col,n,sp,y)=>burst(x,z,col,Math.min(n,40),sp,fxY(x,z,y===undefined?1:y)),
  ring:(x,z,max,col,y=.5)=>ring(x,z,max,col,fxY(x,z,y)),
  sparks:(x,z)=>{const y=fxY(x,z,1);for(let k=0;k<6;k++)puff(x,y,z,0xffd75e,(Math.random()-.5)*14,4+Math.random()*5,(Math.random()-.5)*14,.45,.25,25)},
  splat:(x,z)=>{const y=fxY(x,z,.6);for(let k=0;k<8;k++)puff(x,y,z,0x1b1830,(Math.random()-.5)*10,3+Math.random()*4,(Math.random()-.5)*10,.5,.3,25)},
  mine:(x,z)=>{const y=fxY(x,z,0);ring(x,z,11,0xff5a22,y+.5);ring(x,z,6.5,0xffe033,y+.5);burst(x,z,0xff6a1f,18,18,y+1.2);burst(x,z,0x2b2622,10,12,y+1)},
  hop:(x,z,y=.3)=>{y=fxY(x,z,y);ring(x,z,5,0x2ec49c,y);burst(x,z,0x2ec49c,8,9,y+.4)},
  swap:(x,z)=>{const y=fxY(x,z,0);ring(x,z,8,0xd43cb0,y+.5);burst(x,z,0xd43cb0,12,14,y+1.1);burst(x,z,0xf7d21c,8,12,y+1.2)},
  out:slot=>{if(NAMES[slot])toast(NAMES[slot]+' is out!',CSS[slot])},
  ko:(a,b)=>{if(NAMES[a]&&NAMES[b])toast(NAMES[a]+' knocked '+NAMES[b]+' off!',CSS[a])},
  fell:slot=>{if(NAMES[slot])toast(NAMES[slot]+' fell off',CSS[slot])},
  rumble:(slot,s,ms)=>rumble(cars[slot],s,ms),
  st:(slot,type,v)=>{const c=cars[slot];if(c&&c.mine&&EV[type])applyEv(c,EV[type],Math.round(v))}}; // a stat event for a player on this device
function emit(name,...a){
  a=a.map(r1);FX[name](...a);
  if(net.role==='host'&&net.peers.size&&net.fxq.length<80)net.fxq.push([name,...a]);
}
function netRumble(c,strength,ms){if(net.role==='host'&&net.fxq.length<80)net.fxq.push(['rumble',c.slot,r2(strength),ms])}

// ---------- pairing ----------
function wsOpen(url,ms){return new Promise((ok,no)=>{let ws;try{ws=new WebSocket(url)}catch(e){no(e);return}
  const t=setTimeout(()=>{ws.onopen=ws.onerror=ws.onclose=null;try{ws.close()}catch(e){}no(new Error('timeout'))},ms);
  ws.onopen=()=>{clearTimeout(t);ws.onerror=ws.onclose=null;ok(ws)};
  ws.onerror=ws.onclose=()=>{clearTimeout(t);no(new Error('unreachable'))}})}
// the game's own server: room list, room codes and a relay
async function sigServer(){
  const url=NETCFG.server||(/^https?:$/.test(location.protocol)?(location.protocol==='https:'?'wss://':'ws://')+location.host+'/ws':'');
  if(!url)throw new Error('none');
  const ws=await wsOpen(url,2500),waits=[];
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
    else if(m.t==='closed'){if(sig.onclosed)sig.onclosed('The host closed the game.')}};
  ws.onclose=()=>{if(!sig.dead&&sig.onclosed)sig.onclosed('Lost the connection to the game server.')};
  try{const hi=await sig.ask(null,['hi'],2000);if(hi.app!=='ledgerush')throw new Error('none')}catch(e){sig.close();throw e}
  return sig;
}
// a public PeerJS server: it only passes the connection offers along, under a room name
async function sigBroker(id){
  const ws=await wsOpen(NETCFG.broker+'&id='+encodeURIComponent(id)+'&token='+Math.random().toString(36).slice(2)+'&version=1.5.4',6000);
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
  ws.onclose=()=>{clearInterval(beat);if(!sig.dead&&sig.onclosed)sig.onclosed('')};
  try{await opened}catch(e){sig.close();throw e}
  return sig;
}
const netCode=()=>{let c='';for(let k=0;k<4;k++)c+='ABCDEFGHJKLMNPQRSTUVWXYZ'[Math.floor(Math.random()*24)];return c};
const cleanCode=c=>String(c||'').toUpperCase().replace(/[^A-Z]/g,'').slice(0,4);

// ---------- one connection to another device ----------
function mkPeer(id,initiator){
  const p={id,no:0,pc:null,r:null,u:null,ready:false,cand:[],remote:false};
  if(!NETCFG.direct&&net.kind==='server')return p;
  let pc;try{pc=p.pc=new RTCPeerConnection({iceServers:NETCFG.ice})}catch(e){return p}
  pc.onicecandidate=e=>{if(e.candidate&&net.sig)net.sig.send(id,{k:'ice',c:e.candidate.toJSON()})};
  const hook=ch=>{ // 'r' is reliable (lobby, effects), 'u' drops late packets (positions, inputs)
    if(ch.label==='r')p.r=ch;else if(ch.label==='u')p.u=ch;else return;
    ch.onopen=ch.onclose=()=>netChan(p,ch);
    ch.onmessage=e=>{let m;try{m=JSON.parse(e.data)}catch(err){return}netMsg(p,m)}};
  if(initiator){hook(pc.createDataChannel('r'));hook(pc.createDataChannel('u',{ordered:false,maxRetransmits:0}));
    pc.createOffer().then(o=>pc.setLocalDescription(o)).then(()=>{if(net.sig)net.sig.send(id,{k:'offer',sdp:pc.localDescription.sdp})}).catch(()=>{})}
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
  if(ch.readyState==='open'){if(ch.label==='r'&&net.kind==='broker'&&net.role==='guest'&&net.host===p)netSend(p,{t:'hello',v:NETV},true)}
  else if(ch.label==='r'&&net.kind==='broker')netRtcLost(p);
  if(state==='lobby')netBar();
}
function netRtcLost(p){
  if(net.kind==='server'){p.u=p.r=null;return} // the game server keeps passing messages along
  if(net.role==='host')netDropPeer(p.id);
  else if(net.role==='guest'&&net.host===p)netLeave(net.lobbyOk?'Lost the connection to the host.':'Could not connect to the host. Check that both devices are on the same network.');
}
function netSend(p,m,reliable){
  if(!p||!net.sig)return;
  if(!reliable&&chOpen(p.u)){if(p.u.bufferedAmount<65536)try{p.u.send(JSON.stringify(m))}catch(e){}return}
  if(net.kind==='server'){net.sig.send(p.id,{k:'d',d:m});return}
  if(chOpen(p.r))try{p.r.send(JSON.stringify(m))}catch(e){}
}

// ---------- hosting ----------
async function netHost(){
  if(net.role||net.busy)return;
  net.busy=true;net.status='Connecting…';net.pick=null;netBar();
  try{
    let sig=null;
    try{sig=await sigServer()}catch(e){}
    if(sig){const m=await sig.ask({t:'host'},['hosted','err']);if(m.t!=='hosted'||cleanCode(m.code).length<4){sig.close();throw new Error('busy')}net.code=cleanCode(m.code)}
    else for(let tries=0;tries<4&&!sig;tries++){const code=netCode();
      try{sig=await sigBroker(NETCFG.prefix+code);net.code=code}catch(e){if(e.message!=='taken'||tries===3)throw e}}
    net.sig=sig;net.kind=sig.kind;net.role='host';net.status='';net.peers.clear();net.fxq.length=0;
    sig.onpeer=id=>netAddPeer(id);
    sig.ongone=id=>netDropPeer(id);
    sig.onmsg=(from,d)=>{let p=net.peers.get(from);
      if(!p){if(net.kind!=='broker'||d.k!=='offer')return;
        if(net.peers.size>=3){sig.send(from,{k:'full'});return}
        p=netAddPeer(from)}
      if(d.k==='d')netMsg(p,d.d);else netSignal(p,d)};
    sig.onclosed=why=>{if(net.kind==='server')netLeave(why);else{net.status='The pairing service dropped out. Devices that are already connected can keep playing.';netBar()}};
  }catch(e){net.status=netWhy(e)}
  net.busy=false;renderSlots();
}
function netAddPeer(id){
  let p=net.peers.get(id);if(p)return p;
  p=mkPeer(id,false);
  for(p.no=1;[...net.peers.values()].some(q=>q.no===p.no);p.no++);
  net.peers.set(id,p);
  setTimeout(()=>{if(net.peers.get(id)===p&&!p.ready)netDropPeer(id)},20000); // never finished connecting
  return p;
}
function netDropPeer(id){
  const p=net.peers.get(id);if(!p)return;
  net.peers.delete(id);const was=p.ready;p.ready=false;
  if(p.pc)setTimeout(()=>{try{p.pc.close()}catch(e){}},300);
  if(state==='lobby')slots=slots.filter(s=>netNo(s.src)!==p.no);
  else{ // a CPU driver takes over the cars of a device that left
    for(const c of cars)if(c.net===p.no){c.net=0;c.bot=true;c.src=slots[c.slot].src='cpu'+cpuN++}
    renderChips()}
  if(was)toast('Device '+(p.no+1)+' left','#f7f0df');
  renderSlots();
}
const netSeat=s=>({o:isCpu(s.src)?-1:netNo(s.src),ls:s.src[0]==='n'?s.src.slice(s.src.indexOf(':')+1):'',car:s.car,mode:s.mode});
const netLobbyMsg=p=>({t:'lobby',v:NETV,you:p.no,gm:gameMode,bw:battleWin,tm:trackMode,cu:cupId,seed:trackSeed,th:themeId,open:state==='lobby',slots:slots.map(netSeat)});
const netTrackMsg=()=>({t:'track',cp:curTrack.cp,shift:curTrack.shift,seed:curTrack.seed|0,id:trackId});
const netStartMsg=p=>Object.assign(netLobbyMsg(p),{t:'start',mid:net.mid,practice,cr:cupOn&&cup?cup.race:0}); // cr: the track of a grand prix
function netAll(make,reliable){for(const p of net.peers.values())if(p.ready)netSend(p,make(p),reliable)}
function netLobbyChanged(){
  if(net.role!=='host')return;
  netAll(netLobbyMsg,true);
  if(net.kind==='server')net.sig.raw({t:'info',open:state==='lobby',players:slots.length});
}
function netTrackChanged(){if(net.role==='host'&&curTrack)netAll(netTrackMsg,true)}
function netStarted(){if(net.role!=='host')return;net.mid++;net.seq=0;netAll(netStartMsg,true);netLobbyChanged()}
function netInput(c){
  const n=c.netIn;if(!n||performance.now()-n.at>700)return NOINPUT;
  const item=n.item||n.latch;n.latch=false;return{thr:n.thr,steer:n.steer,hb:n.hb,item};
}
function netSnapshot(){
  return{t:'s',mid:net.mid,n:++net.seq,st:state,tm:r2(timer),rt:r2(roundTime),ld:leader?leader.slot:0,sh:r2(shake),
    ui:[$('big').textContent,$('small').textContent,$('big').style.color],
    c:cars.map(c=>[r2(c.x),r2(c.y),r2(c.z),r3(c.h),r1(c.vx),r1(c.vz),r2(c.w),(c.alive?1:0)|(c.falling?2:0)|(c.off?4:0)|(c.crashed?8:0)|(c.mesh.root.visible?16:0)|(c.overRoad?32:0),r2(c.steer||0),r1(c.vr||0),r1(c.vf||0),
      r2(c.charge||0),r2(c.boostT||0),r2(c.shieldT||0),r2(c.slickT||0),c.item?ITEMKEYS.indexOf(c.item)+1:0,c.points,r2(c.offT||0),c.idx,c.crashes,c.score,r2(c.phaseT||0),r2(c.springT||0),r1(c.vy||0),r2(c.hitA||0),r2(c.hitK||0),c.hits|0]),
    b:crates.map(b=>[r2(b.x),r2(b.y),r2(b.z),r2(b.h),(b.alive?1:0)|(b.falling?2:0)|(b.crashed?8:0)|(b.mesh.root.visible?16:0)]),
    dc:dropCrates.map(b=>[b.id,r2(b.x),r2(b.y),r2(b.z),r2(b.h),(b.alive?1:0)|(b.falling?2:0)|(b.crashed?8:0)|(b.mesh.root.visible?16:0)]),
    p:pickups.map(p=>p.t>0?0:1).join(''),
    hz:hazards.map(h=>[h.id,h.k,r1(h.x),r1(h.z),r2(h.rot),h.arm<=0?1:0,r2(h.y)]),
    pl:planes.map(p=>[p.id,r2(p.x),r2(p.z),r2(p.h),p.t.slot,r2(p.y)]),
    er:erasers.map(e=>[e.id,r2(e.x),r2(e.z),r2(e.spin),r2(e.y)]),
    sw:swaps.map(s=>[s.a.slot,s.b.slot,r2(s.t)]),gp:cupOn&&cupInfo?cupInfo:0};
}

// ---------- joining ----------
async function netJoin(){ // the Join button: look for games on this network first
  if(net.role||net.busy)return;
  net.busy=true;net.status='Looking for games on this network…';netBar();
  try{
    let sig=null;
    try{sig=await sigServer()}catch(e){}
    if(sig){net.pending=sig;
      const m=await sig.ask({t:'list'},['rooms']),rooms=(Array.isArray(m.rooms)?m.rooms:[]).map(r=>({code:cleanCode(r&&r.code),players:r&&r.players|0,racing:!!(r&&r.racing)})).filter(r=>r.code.length===4);
      if(rooms.length===1){net.busy=false;await netJoinRoom(rooms[0].code);return}
      net.pick={kind:'server',rooms};net.status=rooms.length?'Pick a game, or type a room code.':'No game found on this network yet. Type the room code from the host\'s screen, or look again.'}
    else{ // no game server behind this page: pair through the public service, which needs the room code
      net.pending=await sigBroker(NETCFG.prefix+'g-'+Math.random().toString(36).slice(2,12));
      net.pick={kind:'broker',rooms:[]};net.status='Type the room code shown on the host\'s screen.'}
  }catch(e){net.status=netWhy(e)}
  net.busy=false;renderSlots();
  if(net.pick)try{$('ncode').focus()}catch(e){}
}
function netJoinCode(){netJoinRoom($('ncode').value)}
async function netJoinRoom(code){
  if(net.role||net.busy)return;
  code=cleanCode(code);
  if(code.length<4){net.status='A room code has 4 letters.';netBar();return}
  net.busy=true;net.status='Joining game '+code+'…';netBar();
  let sig=net.pending;net.pending=null;
  try{
    if(sig&&sig.ws.readyState!==1)sig=null;
    if(!sig)try{sig=await sigServer()}catch(e){}
    if(!sig)sig=await sigBroker(NETCFG.prefix+'g-'+Math.random().toString(36).slice(2,12));
    let hostId=NETCFG.prefix+code;
    if(sig.kind==='server'){const m=await sig.ask({t:'join',code},['joined','err']);
      if(m.t!=='joined'){net.pending=sig;sig=null;throw new Error(m.why==='full'?'full':'nogame')}
      hostId=String(m.host)}
    net.sig=sig;net.kind=sig.kind;net.role='guest';net.code=code;net.pick=null;net.status='';net.lobbyOk=false;net.mid=0;net.me=0;
    net.host=mkPeer(hostId,true);
    sig.onmsg=(from,d)=>{if(net.role!=='guest'||!net.host||from!==net.host.id)return;
      if(d.k==='d')netMsg(net.host,d.d);else if(d.k==='full')netLeave('That game is full.');else netSignal(net.host,d)};
    sig.onclosed=why=>{if(net.kind==='server')netLeave(why);else if(!chOpen(net.host&&net.host.r))netLeave('Lost the pairing service before the host answered.')};
    sig.onexpire=src=>{if(src===hostId&&!net.lobbyOk)netLeave('No game with the code '+code+'.')};
    slots=[];
    if(net.kind==='server')netSend(net.host,{t:'hello',v:NETV},true);
    clearTimeout(net.joinT);
    net.joinT=setTimeout(()=>{if(net.role==='guest'&&!net.lobbyOk)netLeave(net.kind==='broker'?'No game answered to the code '+code+'. Check the code and that both devices are on the same network.':'The host did not answer.')},15000);
  }catch(e){if(sig&&sig!==net.pending)sig.close();net.status=netWhy(e)}
  net.busy=false;renderSlots();
}
function netWhy(e){
  const w=e&&e.message;
  return w==='nogame'?'No game with that code.':w==='full'?'That game is full.':w==='busy'?'The game server is full right now. Try again in a minute.':
    w==='taken'?'Could not get a free room code. Try again.':'Network play is not available from this page. It needs the deployed site, see the readme.';
}
function netLeave(why){
  const role=net.role;
  clearTimeout(net.joinT);
  if(role==='host')netAll(()=>({t:'bye'}),true);else if(role==='guest')netSend(net.host,{t:'bye'},true);
  const pcs=[...net.peers.values(),net.host].filter(p=>p&&p.pc).map(p=>p.pc),sigs=[net.sig,net.pending];
  const hostNos=role==='host'?[...net.peers.values()].map(p=>p.no):[];
  Object.assign(net,{role:null,kind:'',sig:null,pending:null,pick:null,code:'',host:null,busy:false,lobbyOk:false,mid:0,status:typeof why==='string'?why:''});
  net.peers.clear();net.fxq.length=0;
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
  renderSlots();
}

// ---------- messages ----------
function netMsg(p,m){
  if(!m||typeof m!=='object')return;
  if(net.role==='host'){
    if(net.peers.get(p.id)!==p)return;
    switch(m.t){
      case'hello':
        p.ready=true;netSend(p,netTrackMsg(),true);netSend(p,netLobbyMsg(p),true);
        if(state!=='lobby')netSend(p,netStartMsg(p),true); // a match is running: let the new device watch it
        renderSlots();break;
      case'join':if(state==='lobby'&&p.ready&&typeof m.src==='string'&&/^(kb|gp|tc)\d$/.test(m.src))join('n'+p.no+':'+m.src,{car:m.car|0,mode:m.mode});break;
      case'slot':{const k=slots.findIndex(s=>s.src==='n'+p.no+':'+m.src);if(k>=0&&['leave','prev','next','mode'].includes(m.a))slotAction(k,m.a);break}
      case'in':
        if(Array.isArray(m.i))for(const a of m.i.slice(0,4)){if(!Array.isArray(a))continue;
          const c=cars[a[0]|0];if(!c||c.net!==p.no)continue;
          const n=c.netIn||(c.netIn={latch:false});
          n.thr=clamp(+a[1]||0,-1,1);n.steer=clamp(+a[2]||0,-1,1);n.hb=!!a[3];n.item=!!a[4];if(n.item)n.latch=true;n.at=performance.now()}
        break;
      case'bye':netDropPeer(p.id);break;
    }
  }else if(net.role==='guest'&&p===net.host){
    switch(m.t){
      case'track':{const cp=m.cp;
        if(!Array.isArray(cp)||cp.length<4||cp.length>40||!cp.every(q=>Array.isArray(q)&&q.length>=4&&q.length<=6&&q.every(Number.isFinite)&&Math.abs(q[0])<1000&&Math.abs(q[1])<1000))return;
        const T=sampleLoop(cp.map(q=>[q[0],q[1],clamp(q[2],3,14),q[3]?1:0,clamp(q[4]||0,-12,30),clamp(q[5]||0,0,6)]));
        if(T.n<50||T.n>4000)return;
        shiftLoop(T,((m.shift|0)%T.n+T.n)%T.n);T.seed=trackSeed=m.seed|0;trackId=TRACKMODES.includes(m.id)?m.id:trackMode;setTrack(T);break}
      case'lobby':case'start':
        if(m.v!==NETV){netLeave('This device runs a different version of the game than the host. Reload the page on both.');return}
        net.lobbyOk=true;clearTimeout(net.joinT);net.me=m.you|0;
        gameMode=MODES.includes(m.gm)?m.gm:'race';battleWin=WINS.includes(m.bw)?m.bw:'lives';trackMode=TRACKMODES.includes(m.tm)?m.tm:'classic';trackSeed=m.seed|0;
        if(THEMES[m.th]&&m.th!==themeId)applyTheme(m.th); // the host's look, not saved as this device's own choice
        if(CUPS.some(k=>k.id===m.cu))cupId=m.cu;
        slots=(Array.isArray(m.slots)?m.slots:[]).slice(0,4).map((s,k)=>{s=s||{};const own=s.o===net.me&&/^(kb|gp|tc)\d$/.test(s.ls);
          return{src:own?s.ls:s.o<0?'cpu'+k:'x'+(s.o|0),own,car:clamp(s.car|0,0,SPECS.length-1),mode:s.mode==='point'?'point':'turn'}});
        for(const s of slots)if(s.own)prefs[s.src]={car:s.car,mode:s.mode};
        store.set('lr2-prefs',prefs);
        if(m.t==='start'){if(!slots.length)return;
          practice=gameMode==='practice';battle=gameMode==='battle';trial=false;cupOn=gameMode==='cup';net.mid=m.mid|0;net.lastSeq=0;net.fresh=true;net.ui=['','',''];
          cupClear();clearItems();makeCars(cupOn&&(m.cr|0)>0);state='countdown';timer=3;roundTime=0;leader=cars[0];say('','');renderChips()}
        else if(m.open&&state!=='lobby'){net.mid=0;toLobby()}
        else if(state==='lobby')renderSlots();
        break;
      case's':netSnap(m);break;
      case'cup':netCupMsg(m);break;
      case'fx':
        if(state!=='lobby'&&m.mid===net.mid&&Array.isArray(m.e))for(const e of m.e.slice(0,80))
          if(Array.isArray(e)&&Object.prototype.hasOwnProperty.call(FX,e[0])&&e.slice(1).every(Number.isFinite))FX[e[0]](...e.slice(1,7));
        break;
      case'bye':netLeave('The host closed the game.');break;
    }
  }
}
// what the host sent: put every car, crate and item where the host says it is
function netSnap(m){
  if(state==='lobby'||m.mid!==net.mid||!(m.n>net.lastSeq)||!Array.isArray(m.c)||m.c.length!==cars.length)return;
  net.lastSeq=m.n;net.snapT=performance.now();
  const was=state;state=STATES.includes(m.st)?m.st:state;if(was==='race'&&(state==='roundover'||state==='matchover'))slowMo(); // the host slowed down too
  timer=+m.tm||0;roundTime=+m.rt||0;shake=clamp(+m.sh||0,0,1);
  let dirty=false;
  m.c.forEach((a,i)=>{const c=cars[i];if(!Array.isArray(a)||a.length<24||!a.every(Number.isFinite))return;
    const ox=c.x,oz=c.z,fell=c.falling,wreck=c.crashed,item=ITEMKEYS[a[15]-1]||null,alive=!!(a[7]&1);
    c.x=a[0];c.y=a[1];c.z=a[2];c.h=a[3];c.vx=a[4];c.vz=a[5];c.w=a[6];c.falling=!!(a[7]&2);c.off=!!(a[7]&4);c.crashed=!!(a[7]&8);c.overRoad=!!(a[7]&32);
    c.steer=a[8];c.vr=a[9];c.vf=a[10];c.slip=Math.abs(a[9]);c.charge=a[11];c.boostT=a[12];c.shieldT=a[13];c.slickT=a[14];c.offT=a[17];c.idx=wrapI(a[18]);if(!c.falling&&!c.crashed)c.gy=surfY(c.idx,c.x,c.z);
    c.phaseT=a[21];c.springT=a[22];c.vy=a[23];if(a.length>=27){c.hitA=a[24];c.hitK=a[25];c.hits=a[26]}
    if(c.falling&&!fell){c.spin=spinOf();if(c.mesh.contact)c.mesh.contact.visible=false}
    if(c.crashed&&!wreck){c.crashT=0;wreckLook(c)}
    if((wreck&&!c.crashed)||(fell&&!c.falling))resetLook(c); // back on the road
    if(Math.hypot(c.x-ox,c.z-oz)>8)c.skL=c.skR=null; // moved to a new spot: no tyre mark across the map
    if(item!==c.item){c.item=item;if(item)showItem(c,item);dirty=true}
    if(alive!==c.alive||a[16]!==c.points||a[19]!==c.crashes||a[20]!==c.score){c.alive=alive;c.points=clamp(a[16]|0,0,WIN);c.crashes=a[19]|0;c.score=a[20]|0;dirty=true}
    c.mesh.root.visible=!!(a[7]&16)});
  leader=cars[clamp(m.ld|0,0,cars.length-1)];
  if(Array.isArray(m.gp)&&m.gp.length===3&&m.gp.every(Number.isFinite)&&(!cupInfo||m.gp.some((v,i)=>v!==cupInfo[i]))){cupInfo=m.gp.map(v=>v|0);dirty=true}
  if(Array.isArray(m.b))m.b.forEach((a,i)=>{const b=crates[i];if(!b||!Array.isArray(a)||a.length<5||!a.every(Number.isFinite))return;
    const fell=b.falling,wreck=b.crashed;b.x=a[0];b.y=a[1];b.z=a[2];b.h=a[3];b.alive=!!(a[4]&1);b.falling=!!(a[4]&2);b.crashed=!!(a[4]&8);b.mesh.root.visible=!!(a[4]&16);
    if(b.falling&&!fell)b.spin=spinOf();
    if(b.crashed&&!wreck)b.crashT=0;
    if((wreck&&!b.crashed)||(fell&&!b.falling))resetLook(b)});
  const dc=(Array.isArray(m.dc)?m.dc:[]).filter(a=>Array.isArray(a)&&a.length>=6&&a.every(Number.isFinite)).slice(0,24);
  dropCrates=dropCrates.filter(b=>{if(dc.some(a=>a[0]===b.id))return true;scene.remove(b.mesh.root);return false});
  for(const a of dc){let b=dropCrates.find(k=>k.id===a[0]);
    if(!b){b=newBody({id:a[0],crate:true,temp:true,mesh:crateMesh()});dropCrates.push(b)}
    const fell=b.falling,wreck=b.crashed;b.x=a[1];b.y=a[2];b.z=a[3];b.h=a[4];b.alive=!!(a[5]&1);b.falling=!!(a[5]&2);b.crashed=!!(a[5]&8);b.mesh.root.visible=!!(a[5]&16);
    if(b.falling&&!fell)b.spin=spinOf();
    if(b.crashed&&!wreck)b.crashT=0;
    if((wreck&&!b.crashed)||(fell&&!b.falling))resetLook(b)}
  if(typeof m.p==='string')pickups.forEach((p,i)=>p.t=m.p[i]==='1'?0:1);
  const hz=(Array.isArray(m.hz)?m.hz:[]).filter(a=>Array.isArray(a)&&a.length>=6&&a.every(Number.isFinite)).slice(0,36);
  hazards=hazards.filter(h=>{if(hz.some(a=>a[0]===h.id))return true;scene.remove(h.mesh);return false});
  for(const a of hz){let h=hazards.find(k=>k.id===a[0]);
    if(!h){const k=a[1]|0,mesh=hazMesh(k),y=+a[6]||0;mesh.position.set(a[2],y+.08,a[3]);mesh.rotation.y=a[4];h={id:a[0],k,x:a[2],y,z:a[3],rot:a[4],armed:!!a[5],mesh};hazards.push(h)}
    else h.armed=!!a[5]}
  const pl=(Array.isArray(m.pl)?m.pl:[]).filter(a=>Array.isArray(a)&&a.length>=5&&a.every(Number.isFinite)).slice(0,12);
  planes=planes.filter(q=>{if(pl.some(a=>a[0]===q.id))return true;scene.remove(q.mesh);return false});
  for(const a of pl){let q=planes.find(k=>k.id===a[0]);
    if(!q){const mesh=new THREE.Mesh(planeG,lam(WHITE));mesh.castShadow=true;scene.add(mesh);q={id:a[0],mesh};planes.push(q)}
    q.x=a[1];q.z=a[2];q.h=a[3];q.t=cars[a[4]]||null;q.y=+a[5]||1.8;q.mesh.position.set(q.x,q.y,q.z);q.mesh.rotation.y=q.h}
  const er=(Array.isArray(m.er)?m.er:[]).filter(a=>Array.isArray(a)&&a.length>=4&&a.every(Number.isFinite)).slice(0,16);
  erasers=erasers.filter(e=>{if(er.some(a=>a[0]===e.id))return true;scene.remove(e.mesh);return false});
  for(const a of er){let e=erasers.find(k=>k.id===a[0]);
    if(!e){const mesh=eraserMesh();e={id:a[0],mesh};erasers.push(e)}
    e.x=a[1];e.z=a[2];e.spin=a[3];e.y=+a[4]||0;e.mesh.position.set(e.x,e.y+.08,e.z);e.mesh.rotation.y=e.spin}
  const sw=(Array.isArray(m.sw)?m.sw:[]).filter(a=>Array.isArray(a)&&a.length>=3&&a.every(Number.isFinite)).slice(0,4);
  swaps=sw.map(a=>({a:cars[a[0]],b:cars[a[1]],t:a[2]})).filter(s=>s.a&&s.b);
  if(Array.isArray(m.ui)){
    const big=String(m.ui[0]||'').slice(0,60),col=/^(rgb\(\d+, ?\d+, ?\d+\)|#[0-9a-f]{3,8})$/i.test(m.ui[2])?m.ui[2]:'';
    // the countdown names this device's own players and keys; the rest is the host's wording
    const small=state==='countdown'?cars.filter(c=>c.mine).map(c=>NAMES[c.slot]+': '+ctl(c)).join('   '):state==='matchover'?'The host can start a rematch · Esc leaves the game':String(m.ui[1]||'').slice(0,120);
    if(big!==net.ui[0]||small!==net.ui[1]||col!==net.ui[2]){say(big,small);$('big').style.color=col;net.ui=[big,small,col]}}
  if(dirty)renderChips();
  if(net.fresh){net.fresh=false;if(battle)frameViews(1);else frameCamera(1)}
}
// between two messages from the host, keep things moving the way they were going
function netGuestUpdate(dt){
  const coast=performance.now()-net.snapT<250;
  for(const c of cars)if(c.alive&&coast){c.x+=c.vx*dt;c.z+=c.vz*dt;
    if(!c.falling&&!c.crashed){const up=c.y-c.gy;c.idx=nearest(c.x,c.z,c.idx,6);c.gy=surfY(c.idx,c.x,c.z);
      if(up>.02){c.vy-=G*dt;c.y=Math.max(c.gy,c.y+c.vy*dt)}else c.y=c.gy}}
  for(const b of cars.concat(crates,dropCrates))if(b.crashed)b.crashT+=dt; // keeps the wreck animation running
  for(const p of pickups){p.mesh.visible=p.t<=0;if(p.t<=0){p.mesh.rotation.y+=dt*2.2;p.mesh.position.y=p.y+1.6+Math.sin(roundTime*3+p.i)*.25}}
  for(const p of planes)if(Math.random()<dt*45)puff(p.x,p.y-.2,p.z,0xffffff,0,.5,0,.35,.3,0);
  for(const e of erasers){e.spin+=dt*11;e.mesh.rotation.y=e.spin;if(Math.random()<dt*22)puff(e.x,e.y+.4,e.z,0xe98290,0,.6,0,.3,.25,0)}
  for(const s of swaps)s.t=Math.max(0,s.t-dt);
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
  }else if(state!=='lobby'&&now-net.sendT>=15){net.sendT=now;
    const i=[];
    for(const c of cars)if(c.mine&&c.alive){const inp=readInput(c);i.push([c.slot,r2(clamp(inp.thr,-1,1)),r2(clamp(inp.steer,-1,1)),inp.hb?1:0,inp.item?1:0])}
    if(i.length)netSend(net.host,{t:'in',i},false);
  }
}

// ---------- lobby controls ----------
function netBar(){
  const pick=!!net.pick&&!net.role;
  $('nhost').hidden=$('njoin').hidden=!!net.role||pick;$('nhost').disabled=$('njoin').disabled=net.busy;
  $('nleave').hidden=!net.role;$('nleave').textContent=net.role==='host'?'Stop hosting':'Leave network game';
  $('npick').hidden=!pick;
  if(net.role||pick){$('netbox').hidden=false;$('nopen').setAttribute('aria-expanded','true')}
  let t=net.status;
  if(net.role==='host'){const n=[...net.peers.values()].filter(p=>p.ready).length;
    t=`Hosting. Room code <b>${net.code}</b>. On the other devices, open this site and press Join network game`+(net.kind==='server'?'':', then type the code')+`. ${n} other device${n===1?'':'s'} connected.`+(net.status?' '+net.status:'')}
  else if(net.role==='guest')t=!net.lobbyOk?'Connecting to the host…':`Joined game <b>${net.code}</b>`+(chOpen(net.host&&net.host.u)?'':' through the game server, so expect a little delay')+'. Press your keys to take a seat. The host starts the race.';
  $('nstat').innerHTML=t;
  if(pick){$('nrooms').innerHTML=net.pick.rooms.map(r=>`<button class="mini" data-code="${r.code}">Join game ${r.code} · ${r.players} player${r.players===1?'':'s'}${r.racing?' · racing now':''}</button>`).join('');
    $('nlook').hidden=net.pick.kind!=='server'}
}
$('nhost').onclick=netHost;$('njoin').onclick=netJoin;$('nleave').onclick=()=>netLeave('');
$('ngo').onclick=netJoinCode;
$('ncancel').onclick=()=>{if(net.pending)net.pending.close();net.pending=null;net.pick=null;net.status='';netBar()};
$('nlook').onclick=()=>{if(net.pending)net.pending.close();net.pending=null;net.pick=null;netJoin()};
$('nrooms').onclick=e=>{const b=e.target.closest('button[data-code]');if(b)netJoinRoom(b.dataset.code)};

