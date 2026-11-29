// Ledge Rush · Game state, the lobby (seats, modes, tracks), the help dialog and the power-up table (ITEMS).
// ================= game state & lobby =================
let state='lobby',timer=0,roundTime=0,slots=[],cars=[],crates=[],dropCrates=[],pickups=[],hazards=[],planes=[],erasers=[],swaps=[],leader=null,lastBase=0,roundWinner=null;
// modes: race = classic (one shared screen, off screen and you are out), battle = own view per player,
// cup = grand prix (classic knockout rounds over a cup of tracks, js/cup.js), trial = time trial (one driver and a ghost, js/trial.js),
// practice = no eliminations
const MODES=['race','battle','cup','trial','practice'],MODENAME={race:'classic',battle:'battle',cup:'grand prix',trial:'time trial',practice:'practice'},LIVES=3,WINS=['lives',120,180,300];
const savedMode=()=>{const m=store.get('lr2-mode','race');return MODES.includes(m)?m:'race'};
let battle=false,battleWin=store.get('lr2-battle','lives');if(!WINS.includes(battleWin))battleWin='lives';
const winName=w=>w==='lives'?LIVES+' crashes':w/60+' minutes';
const TRACKMODES=[...Object.keys(TRACKS),'random'],savedTrack=()=>{const t=store.get('lr2-track','classic');return TRACKMODES.includes(t)?t:'classic'};
// trackMode: the lobby's track choice. trackId: the track being driven now (a grand prix changes it from race to race)
let gameMode=savedMode(),trackMode=savedTrack(),trackId=trackMode,trackSeed=0,practice=false;
const prefs=store.get('lr2-prefs',{})||{};
const camT=new THREE.Vector3(),camLook=new THREE.Vector3();
let camD=71,camWin=0,winYaw=Math.PI,winOrbit=0,winCar=null,shake=0,lobbyAng=0,cpuN=0,uid=0;
const isCpu=src=>src.startsWith('cpu');
// sources: kb0..kb4 keyboard layouts, gp0.. gamepads, cpu.. CPU drivers, n<device>:<source> a player on another device (host side),
// x.. a player on another device as seen by a guest
const isNet=src=>src[0]==='n'||src[0]==='x';
const netNo=src=>src[0]==='n'?parseInt(src.slice(1))||0:0;
const srcLabel=src=>isCpu(src)?'CPU driver':src[0]==='n'?'Device '+(netNo(src)+1)+(src.includes(':gp')?' · gamepad':src.includes(':tc')?' · touch':' · keyboard'):src[0]==='x'?(src==='x0'?'On the host device':'Device '+((+src.slice(1)||0)+1)):src[0]==='k'?'Keys: '+kbKeys(KB[+src[2]],' '):src[0]==='t'?'Touch screen':'Gamepad '+(+src[2]+1);
const ctl=c=>c.bot?'CPU':isNet(c.src)?'Net':c.src[0]==='k'?kbShort(KB[+c.src[2]]):c.src[0]==='t'?'Touch':'Pad '+(+c.src[2]+1);

function newBody(o){return Object.assign({x:0,z:0,y:0,gy:0,vx:0,vz:0,vy:0,h:0,w:0,idx:0,rel:0,lap:0,prog:0,falling:false,fallT:0,crashed:false,crashT:0,alive:true,spin:[0,0,0],knockT:0,shieldT:0,phaseT:0,springT:0,rampCd:0,overRoad:true},o)}
function place(b,i,f,lap){
  i=((i%N)+N)%N;
  Object.assign(b,{x:PX[i]+NX[i]*f*HW[i],z:PZ[i]+NZ[i]*f*HW[i],y:PY[i],gy:PY[i],vx:0,vz:0,vy:0,w:0,h:Math.atan2(TX[i],TZ[i]),idx:i,safe:i,falling:false,fallT:0,crashed:false,crashT:0,scored:false,alive:true,overRoad:true,
    steer:0,slip:0,vf:0,vr:0,stuck:0,rev:0,charge:0,chargeHold:0,boostT:0,slickT:0,shieldT:0,phaseT:0,springT:0,rampCd:0,knockT:0,skL:null,skR:null,offT:0,off:false,hitBy:null,hitAt:0,fellBy:null});
  b.rel=((i-lastBase)%N+N)%N;b.lap=lap!==undefined?lap:(b.rel>N/2?-1:0);b.prog=b.lap*N+b.rel;
  b.mesh.root.visible=true;b.mesh.root.rotation.set(0,b.h,0);resetLook(b);
}
function setPhased(b,on){
  const m=b.mesh;if(!m||!m.rig||m.phased===on)return;
  m.phased=on;const gm=ghostMats[b.slot|0]||ghostMats[0];
  m.rig.traverse(o=>{if(o.isMesh&&o.userData.mat){o.material=on?gm:o.userData.mat;o.castShadow=!on}});
  if(m.phaseWire)m.phaseWire.visible=on;
}
// the look of a car on the road (upright, full size, no scorch or flames) and of a wreck on the mat
function resetLook(b){
  const m=b.mesh;m.root.scale.set(1,1,1);b.inWater=false;if(m.panels){undentCar(m);m.jolt=0}
  if(m.rig){setPhased(b,false);m.rig.rotation.set(0,0,0);m.rig.scale.set(1,1,1);m.contact.visible=true;m.contact.position.y=.055;m.contact.scale.setScalar(1);m.scorch.visible=false;m.flames.group.visible=false;m.ripple.visible=false;m.spring.visible=false;m.swapRing.visible=false}
}
function wreckLook(b){
  const m=b.mesh,wet=groundAt(b.x,b.z).water;b.inWater=wet;
  if(m.rig){setPhased(b,false);m.rig.rotation.set(0,0,0);m.contact.visible=false;m.spring.visible=false;m.swapRing.visible=false;m.scorch.visible=!wet;m.flames.group.visible=!wet;m.ripple.visible=wet}
}
// crates and pickups are laid out again whenever the track changes (kept clear of crossings)
const nearCrossing=(x,z,r=14)=>CROSSINGS.some(cx=>Math.hypot(x-cx.x,z-cx.z)<r);
function setupProps(){
  for(const b of crates)scene.remove(b.mesh.root);for(const p of pickups)scene.remove(p.mesh);
  crates=[];
  for(const[t,f]of[[.16,.4],[.24,-.45],[.25,.12],[.43,.35],[.63,-.4],[.70,.32],[.81,-.3],[.88,.42],[.89,-.1]]){
    const idx=Math.floor(t*N),x=PX[idx]+NX[idx]*f*HW[idx],z=PZ[idx]+NZ[idx]*f*HW[idx];
    if(nearCrossing(x,z,16))continue;
    crates.push(newBody({crate:true,m:.5,I:.6,circles:[0],cr:1.25,reach:1.25,rr:1.05,mesh:crateMesh(),home:[idx,f]}));
  }
  pickups=[];
  const count=Math.max(6,Math.round(N/52));
  for(let k=0;k<count;k++){const i=Math.floor((k+.5)/count*N),two=k%3===0;
    for(const f of two?[-.42,.42]:[k%2?.3:-.3]){
      const x=PX[i]+NX[i]*f*HW[i],z=PZ[i]+NZ[i]*f*HW[i];
      if(nearCrossing(x,z,14))continue;
      pickups.push({i,x,y:PY[i],z,t:0,mesh:gemMesh()});
    }}
  for(const p of pickups)p.mesh.position.set(p.x,p.y+1.6,p.z);
  for(const b of crates)place(b,b.home[0],b.home[1]);
}
function clearItems(){
  for(const h of hazards)scene.remove(h.mesh);for(const p of planes)scene.remove(p.mesh);
  for(const b of dropCrates)scene.remove(b.mesh.root);for(const e of erasers)scene.remove(e.mesh);
  for(const c of cars)if(c.mesh&&c.mesh.swapRing)c.mesh.swapRing.visible=false;
  hazards=[];planes=[];dropCrates=[];erasers=[];swaps=[];
}
let curTrack=null;
function setTrack(T){curTrack=T;buildTrack(T);lastBase=0;setupProps();clearItems();clearSkids();netTrackChanged()}
function rollTrack(){
  trackId=trackMode;
  if(trackMode==='random'){trackSeed=1+Math.floor(Math.random()*99999);const T=randomTrack(trackSeed);if(T){setTrack(T);return}}
  trackSeed=0;setTrack(sampleLoop(TRACKS[trackMode]||CLASSIC));
}

const STEERICON={turn:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M3.5 10h17M12 12v9"/></svg>',
  point:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18M3 12h18M12 3l-3 3m3-3 3 3M21 12l-3-3m3 3-3 3"/></svg>'};
// card stats, from the car table: each bar is 1 to 5 relative to the other cars
const STATROWS=[['Top speed','maxV'],['Pickup','accel'],['Turning','turn'],['Weight','mass'],['Drift boost','boost']];
const statPips=(key,v)=>{const vs=SPECS.map(S=>S[key]),lo=Math.min(...vs),hi=Math.max(...vs);return 1+Math.round((v-lo)/((hi-lo)||1)*4)};
const whoTag=src=>isCpu(src)?'CPU':src[0]==='k'?kbShort(KB[+src[2]]):src[0]==='g'?'Pad '+(+src[2]+1):src[0]==='t'?'Touch':srcLabel(src).replace(' · keyboard','').replace(' · gamepad',' pad').replace(' · touch',' touch');
function renderSlots(){
  const guest=net.role==='guest';
  if(net.role&&gameMode==='trial')gameMode='race'; // a time trial is for one device
  const solo=gameMode==='trial',gp=gameMode==='cup',tjoin=TOUCH.on&&!slots.some(s=>s.src==='tc0'&&(!guest||s.own));let tfirst=tjoin;
  $('slots').innerHTML=[0,1,2,3].map(k=>{const s=slots[k];
    if(!s){const tb=tfirst?`<button class="go tjoin" data-a="touch" data-k="${k}">Tap to join</button>`:'';tfirst=false;
      return`<div class="slot empty" style="--c:${CSS[k]}"><b>${NAMES[k]}</b>${tb||`<div class="ghost">+</div>`}${TOUCH.on?'':'<span>Press any of your keys<br>or <kbd>A</kbd> on a pad to join</span>'}${guest||solo?'':`<button class="addcpu" data-a="cpu" data-k="${k}">Add CPU</button>`}</div>`}
    // a guest device only edits its own seats; the host edits local seats and can remove anyone
    const S=SPECS[s.car],cpu=isCpu(s.src),mine=guest?!!s.own:!isNet(s.src),pt=s.mode==='point',
      steer=STEERICON[pt?'point':'turn']+(pt?'Point the way':'Classic steering'),stTip=pt?'Hold the direction on screen you want to go':'Turn from the car’s own point of view';
    return`<div class="slot" style="--c:${CSS[k]}"><div class="top"><b>${NAMES[k]}</b><span class="who">${whoTag(s.src)}</span>${mine||!guest?`<button class="x" data-a="leave" data-k="${k}" aria-label="Remove ${NAMES[k]}">×</button>`:''}</div>
      <canvas data-k="${k}" width="192" height="120" role="img" aria-label="${NAMES[k]} ${S.name}" title="${S.blurb}"></canvas>
      <div class="pick">${mine?`<button class="mini" data-a="prev" data-k="${k}" aria-label="Previous car">◀</button>`:''}<strong title="${S.blurb}">${S.name}</strong>${mine?`<button class="mini" data-a="next" data-k="${k}" aria-label="Next car">▶</button>`:''}</div>
      <div class="stats">${STATROWS.map(([n,key])=>{const v=statPips(key,S[key]);return`<span>${n}</span><span class="bar" aria-label="${n} ${v} of 5">${[1,2,3,4,5].map(i=>`<i${i<=v?' class="on"':''}></i>`).join('')}</span>`}).join('')}</div>
      ${cpu?'':mine?`<button class="mini steer" data-a="mode" data-k="${k}" title="${stTip}">${steer}</button>`:`<span class="steer mini" title="${stTip}">${steer}</span>`}</div>`}).join('');
  $('gmode').innerHTML='<small>Mode</small><span>'+MODENAME[gameMode]+'</span>';
  $('bwin').innerHTML='<small>Win by</small><span>'+winName(battleWin)+'</span>';$('bwin').hidden=gameMode!=='battle';
  $('tmode').innerHTML='<small>Track</small><span>'+TRACKNAME[trackMode]+(trackMode==='random'&&trackSeed?' #'+trackSeed:'')+'</span>';$('tmode').hidden=gp;
  $('cupb').innerHTML='<small>Cup</small><span>'+cupDef().name+'</span>';$('cupb').hidden=!gp;$('cupb').title=cupTrackNames(cupDef());
  $('theme').innerHTML='<small>Theme</small><span>'+TH.name+'</span>';
  $('reroll').hidden=trackMode!=='random'||guest||gp;
  $('start').textContent=guest?'Host starts':'Start '+(gameMode==='race'?'race':MODENAME[gameMode]);
  for(const id of['start','gmode','bwin','tmode','cupb','theme'])$(id).disabled=guest;
  renderCpuLevel(guest);$('cpulvl').hidden=solo;
  // one short line about the mode in the lobby; the full how-to lives behind "Help & keys"
  $('lobbyNote').textContent=gameMode==='practice'?'Practice: drive freely, falling off just puts you back.':
    solo?'Time trial: just you, the clock and a ghost of your best lap. No power-ups. Your item key restarts the lap.':
    gp?cupDef().name+': '+cupTrackNames(cupDef())+'. '+GP_ROUNDS+' knockout rounds on each track, a point for every car you outlast.':
    gameMode==='battle'?(battleWin==='lives'?'Battle: own screen each. Knock rivals off. '+LIVES+' crashes and you are out.':'Battle: own screen each. +1 per knock-off, −1 per fall. Best score at the bell wins.'):
    'Classic: one shared screen. Stay on the road and on screen. First to '+WIN+' points wins.';
  const layouts=KB.map(m=>`<kbd>${kbKeys(m,' ')}</kbd>`).join(' ');
  $('howto').innerHTML=`<p><b>Join:</b> press any of your keys (${layouts}) or <kbd>A</kbd> on a gamepad. On your card, left and right pick a car, down switches steering and your drift key leaves.</p>`+
    `<p><b>Start:</b> `+(guest?'the host starts the race and picks the mode and the track.':'<kbd>Enter</kbd> or <kbd>Space</kbd> starts, <kbd>C</kbd> adds a CPU car, <kbd>Esc</kbd> comes back to the lobby.')+`</p>`+
    `<p><b>Modes:</b> Classic is one shared screen: fall off the road or stay off screen for 2 seconds and you are out; first to ${WIN} points wins. Battle gives everyone their own view: knock the others off the road, `+(battleWin==='lives'?LIVES+' crashes and you are out.':'and when the clock runs out the best score wins (+1 for a knock-off, −1 each time you fall).')+` Grand Prix is a cup of three or four tracks with ${GP_ROUNDS} classic knockout rounds on each: every round you score a point for each car you outlast, and the most points after the last track wins the cup. Time trial is you alone against the clock and a ghost of your best lap in that car on that track; your item key starts the lap again. Practice has no eliminations.</p>`+
    `<p><b>Themes:</b> Day, Night or Winter change the look of any track, never how the cars handle. At night, watch for red brake lights ahead.</p>`+
    (TOUCH.on?`<p><b>Touch:</b> tap <b>Tap to join</b> on an empty card. Your left thumb steers: put it down anywhere on the left half and push toward where you want to go. On the right, <b>Drift</b> and <b>Item</b>; with classic steering you also get <b>Gas</b> and <b>Brake</b>. <b>☰</b> top left, tapped twice, goes back to the lobby. Turn the phone sideways.</p>`:'')+
    `<p><b>Power-ups:</b> purple gems hold a power-up. Grab one, then press your item key.</p>`;
  netBar();netLobbyChanged();
}
function join(src,pref){
  if(state!=='lobby')return;
  if(net.role==='guest'){ // ask the host for a seat
    if(isCpu(src)||slots.some(s=>s.own&&s.src===src))return;
    const p=prefs[src]||{};netSend(net.host,{t:'join',src,car:p.car|0,mode:p.mode==='point'?'point':'turn'},true);return}
  if(slots.length>=4||slots.some(s=>s.src===src))return;
  const p=pref||prefs[src]||{};
  slots.push({src,car:isCpu(src)?Math.floor(Math.random()*SPECS.length):clamp(p.car|0,0,SPECS.length-1),mode:p.mode==='point'?'point':'turn'});renderSlots();
}
function slotAction(k,a){
  const s=slots[k];if(!s||state!=='lobby')return;
  if(net.role==='guest'){if(s.own)netSend(net.host,{t:'slot',src:s.src,a},true);return}
  if(a==='cpu'){join('cpu'+cpuN++);return}
  if(a==='leave')slots.splice(k,1);
  else if(a==='prev')s.car=(s.car+SPECS.length-1)%SPECS.length;
  else if(a==='next')s.car=(s.car+1)%SPECS.length;
  else if(a==='mode'&&!isCpu(s.src))s.mode=s.mode==='point'?'turn':'point';
  if(a!=='leave'&&!isCpu(s.src)&&!isNet(s.src)){prefs[s.src]={car:s.car,mode:s.mode};store.set('lr2-prefs',prefs)}
  renderSlots();
}
$('slots').onclick=e=>{const b=e.target.closest('button[data-a]');if(!b)return;if(b.dataset.a==='touch')touchJoin();else slotAction(+b.dataset.k,b.dataset.a)};
$('nopen').onclick=()=>{const b=$('nopen'),on=b.getAttribute('aria-expanded')!=='true';b.setAttribute('aria-expanded',on);$('netbox').hidden=!on};
$('start').onclick=()=>quickStart();
$('gmode').onclick=()=>{do gameMode=MODES[(MODES.indexOf(gameMode)+1)%MODES.length];while(net.role&&gameMode==='trial');store.set('lr2-mode',gameMode);renderSlots()};
$('bwin').onclick=()=>{battleWin=WINS[(WINS.indexOf(battleWin)+1)%WINS.length];store.set('lr2-battle',battleWin);renderSlots()};
$('tmode').onclick=()=>{trackMode=TRACKMODES[(TRACKMODES.indexOf(trackMode)+1)%TRACKMODES.length];store.set('lr2-track',trackMode);rollTrack();renderSlots()};
$('theme').onclick=()=>{setTheme(THEMEORDER[(THEMEORDER.indexOf(themeId)+1)%THEMEORDER.length]);renderSlots()};
$('reroll').onclick=()=>{rollTrack();renderSlots()};
$('fs').onclick=()=>{try{document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen().catch(()=>{})}catch(e){}};
// controls dialog
function renderBinds(){
  $('binds').innerHTML='<table><thead><tr><th>Layout</th>'+ACTIONS.map(a=>`<th>${ACTLABEL[a]}</th>`).join('')+'</tr></thead><tbody>'+
    KB.map((m,i)=>`<tr><th>${m.name}</th>`+ACTIONS.map(a=>{const w=waitBind&&waitBind.i===i&&waitBind.a===a;
      return`<td><button class="mini key${w?' wait':''}" data-i="${i}" data-a="${a}">${w?'Press a key':keyName(m.keys[a])}</button></td>`}).join('')+'</tr>').join('')+'</tbody></table>';
}
$('binds').onclick=e=>{const b=e.target.closest('button.key');if(!b)return;waitBind={i:+b.dataset.i,a:b.dataset.a};renderBinds()};
$('ctrl').onclick=()=>{$('dlg').hidden=false;renderBinds()};
function closeDlg(){waitBind=null;$('dlg').hidden=true;$('sdlg').hidden=true;renderSlots()}
$('dlgClose').onclick=closeDlg;
$('bindReset').onclick=()=>{KB.forEach((m,i)=>m.keys=Object.assign({},KB_DEFAULT[i].keys));store.set('lr2-keys',KB.map(k=>k.keys));waitBind=null;renderBinds()};

function onKey(code){
  const go=code==='Enter'||code==='NumpadEnter'||code==='Space';
  if(state==='lobby'){
    if(go){quickStart();return}
    const hit=findBind(code);
    if(hit){const src='kb'+hit.i,k=slots.findIndex(s=>s.src===src);
      if(k<0)join(src);else if(hit.a==='left')slotAction(k,'prev');else if(hit.a==='right')slotAction(k,'next');
      else if(hit.a==='down')slotAction(k,'mode');else if(hit.a==='drift')slotAction(k,'leave');
      return}
    if(code==='KeyC')join('cpu'+cpuN++);
  }else{
    if(code==='Escape'){if(net.role==='guest')netLeave('You left the network game.');else toLobby()}
    else if((state==='matchover'||state==='podium')&&go)startMatch(true);
    else if(state==='cuptable'&&go)cupNext();
  }
}
function pollPads(){
  padList.forEach((g,p)=>{if(!g)return;
    const b=i=>!!(g.buttons[i]&&g.buttons[i].pressed),ax=g.axes[0]||0;
    const now={a:b(0),b:b(1),y:b(3),st:b(9),l:b(14)||ax<-.6,r:b(15)||ax>.6},pr=padPrev[p]||{},hit=k=>now[k]&&!pr[k];
    padPrev[p]=now;
    if(state==='lobby'&&!dlgOpen()){const src='gp'+p,k=slots.findIndex(s=>s.src===src);
      if(hit('st'))quickStart();
      else if(k<0){if(hit('a'))join(src)}
      else if(hit('l'))slotAction(k,'prev');else if(hit('r'))slotAction(k,'next');else if(hit('y'))slotAction(k,'mode');else if(hit('b'))slotAction(k,'leave');
    }else if((state==='matchover'||state==='podium')&&hit('st'))startMatch(true);
    else if(state==='cuptable'&&hit('st'))cupNext()});
}
function quickStart(){
  if(state!=='lobby'||net.role==='guest')return;
  if(!slots.some(s=>!isCpu(s.src))){if(TOUCH.on)touchJoin();else join('kb0')}
  if(gameMode!=='practice'&&gameMode!=='trial')while(slots.length<2)join('cpu'+cpuN++);
  startMatch(false);
}
function toLobby(){
  if(state!=='lobby'&&net.role!=='guest')statsRoundEnd();
  const wasCup=cupOn&&net.role!=='guest';
  state='lobby';for(const c of cars){scene.remove(c.mesh.root);disposeCar(c.mesh)}cars=[];clearItems();trialClear();cupClear();
  trial=cupOn=false;if(wasCup||trackId!==trackMode)rollTrack(); // back to the lobby's own track choice
  $('tags').innerHTML='';battle=false;setViews();
  $('lobby').style.display='grid';document.body.classList.remove('playing');$('chips').innerHTML='';say('','');$('big').style.color='';$('hint').textContent='';renderSlots();
}
function makeCars(keepStats){
  const old=cars;
  for(const c of cars){scene.remove(c.mesh.root);disposeCar(c.mesh)}
  // a time trial seats only the first person in the lobby
  const solo=trial?slots.find(s=>!isCpu(s.src)&&!isNet(s.src)):null;
  // mine: driven from this device, so it gets the on-screen help; net: driven from another device (host side)
  cars=slots.map((s,k)=>{if(solo&&s!==solo)return null;const S=SPECS[s.car];
    return newBody({spec:S,m:S.mass,I:S.mass*1.6,circles:[-S.len,S.len],cr:S.rad,reach:S.len+S.rad,rr:S.rad+.2,
      src:s.src,bot:isCpu(s.src),net:netNo(s.src),mine:net.role==='guest'?!!s.own:!isCpu(s.src)&&!isNet(s.src),mode:s.mode,slot:k,points:0,crashes:0,kos:0,score:0,item:null,itemPrev:false,botItemT:0,mesh:carMesh(S.id,COLORS[k]),lane:0,care:16+Math.random()*6})}).filter(Boolean);
  clearSkids();makeTags();setViews();
  if(keepStats)for(const c of cars){const o=old.find(k=>k.slot===c.slot);if(o&&o.sm)c.sm=o.sm} // the next track of a grand prix: same match
  else statsMatch();
  $('lobby').style.display='none';document.body.classList.add('playing');$('big').style.color='';
  const hint=$('hint'),first=cars[0],restart=trial&&first?(first.src[0]==='k'?keyName(KB[+first.src[2]].keys.item):first.src[0]==='t'?'Item':'X')+': restart lap':'';
  hint.textContent=[practice?'Practice':trial?'Time trial':'',restart,TOUCH.on?'':net.role==='guest'?'Esc leaves':'Esc: lobby'].filter(Boolean).join(' · ');hint.style.animation='none';void hint.offsetWidth;hint.style.animation='';
}
function startMatch(rematch){
  if(!slots.length||net.role==='guest')return;
  practice=gameMode==='practice';battle=gameMode==='battle';trial=gameMode==='trial';cupOn=gameMode==='cup';
  if(trial&&net.role){trial=false;return}
  if(trial?!slots.some(s=>!isCpu(s.src)&&!isNet(s.src)):!practice&&slots.length<2)return;
  if(cupOn){cupClear();cupBegin()}
  else if(rematch&&trackMode==='random'&&!trial)rollTrack(); // a time trial keeps its random track, and with it the ghost
  makeCars();
  if(cupOn)cupCars();
  if(trial)trialSetup();
  startRound(0);
  netStarted();
}
function startRound(base){
  base=wrapI(base);
  for(let k=0;k<40&&(CROSS[base]||CROSS[wrapI(base-7)]);k++)base=wrapI(base+2);
  lastBase=base;const i1=base-7,spots=[[base,-.4],[base,.4],[i1,-.4],[i1,.4]];
  const order=[0,1,2,3].sort(()=>Math.random()-.5);
  cars.forEach((c,k)=>{if(trial)place(c,base,0,0);else place(c,spots[order[k]][0],spots[order[k]][1]);c.item=null;c.itemPrev=false;c.cupOut=false});
  roundTime=0;for(const c of cars)runReset(c);
  for(const b of crates){const d=((b.home[0]-base)%N+N)%N;place(b,b.home[0],b.home[1]);b.h=0;b.mesh.root.rotation.set(0,0,0);
    if(d>N-20||d<40||trial){b.alive=false;b.mesh.root.visible=false}} // a time trial has the road to itself
  for(const p of pickups){const d=((p.i-base)%N+N)%N;p.t=d>N-15||d<22?4:0;if(trial){p.t=1e9;p.mesh.visible=false}}
  clearItems();
  leader=cars[0];
  base=wrapI(base);camT.set(PX[base]+TX[base]*8,PY[base],PZ[base]+TZ[base]*8);camD=CAM.grid;camWin=0;
  for(const v of views)if(v.car){v.t.set(v.car.x,v.car.gy,v.car.z);v.yaw=v.car.h}
  roundTime=0;timer=3;state='countdown';renderChips();
}
// every power-up has its own icon and colour, used in the lobby legend, the score chips and the tag above the car
const ITEMS={
  boost:{name:'Boost',short:'speed burst',does:'a burst of speed',col:'#f07800',svg:'<path d="M13.5 1.5 4.5 13.5h6l-2.5 9 11-13.5h-6.5z"/>'},
  shock:{name:'Shockwave',short:'blasts nearby cars',does:'blasts away cars near you',col:'#0b93a8',svg:'<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="6.500" fill="none" stroke-width="2.400"/><circle cx="12" cy="12" r="10.300" fill="none" stroke-width="2"/>'},
  ink:{name:'Ink blot',short:'drops behind you',does:'drops behind you; cars that hit it spin',col:'#1b1830',svg:'<path d="M12 2.500c2 3.500 6 6 6 10.500a6 6 0 0 1-12 0c0-4.500 4-7 6-10.500z"/><circle cx="4.500" cy="19.500" r="2"/><circle cx="20" cy="5.500" r="1.600"/>'},
  plane:{name:'Paper plane',short:'hunts a rival',does:'chases the leader (in battle, the nearest rival) and knocks them sideways',col:'#2b2622',svg:'<path d="M2 11 22 2.500 14.500 21.500l-3.500-7z" fill="#fff" stroke-width="1.800" stroke-linejoin="round"/><path d="M11 14.500 22 2.500" fill="none" stroke-width="1.800"/>'},
  shield:{name:'Shield',short:'blocks hits',does:'blocks hits for 5 seconds and shoves harder',col:'#2f6fe0',svg:'<path d="M12 2 20 5v6c0 5-3.500 9-8 11-4.500-2-8-6-8-11V5z"/><path d="M12 6.500v11M7.500 11.500h9" stroke="#fff" stroke-width="2.200" fill="none"/>'},
  ramp:{name:'Cardboard ramp',short:'drops a jump ramp',does:'drops a cardboard ramp behind you that launches cars into the air',col:'#c98330',svg:'<path d="M2 19 21 9v10z"/><path d="M8 11 14 5m0 0h-4m4 0v4" fill="none" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>'},
  crates:{name:'Crate spill',short:'drops 3 crates',does:'dumps three pushable cardboard crates behind you',col:'#9e6830',svg:'<rect x="7" y="3" width="10" height="8" rx="1"/><rect x="2" y="13" width="9" height="8" rx="1"/><rect x="13" y="13" width="9" height="8" rx="1"/><path d="M12 3v4M6.5 13v4M17.5 13v4" stroke="#f7f0df" stroke-width="2" fill="none"/>'},
  eraser:{name:'Pink eraser',short:'bouncing forward shot',does:'fires a bouncy eraser ahead that ricochets off walls and shoves rivals',col:'#d94f70',svg:'<path d="M14.5 3.5 21 10l-9 9H6.5L3 15.5z"/><path d="M14.5 3.5 21 10l-3.5 3.5L11 7z" fill="#4c82c4"/><path d="M9.5 8.5 16 15" stroke="#fff" stroke-width="2.2" fill="none"/>'},
  swap:{name:'Cut & paste',short:'swaps places',does:'warns a rival, then swaps places with them',col:'#a82c8b',svg:'<path d="M4 8h13m-3.5-4L17.5 8l-4 4M20 16H7m3.5-4L6.5 16l4 4" fill="none" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>'},
  spring:{name:'Folded spring',short:'hop or ledge save',does:'hops over hazards and corners, or bounces back right after sliding off',col:'#1b9e77',svg:'<path d="M5 4h14M6 20h12M7 6l10 3.5L7 13l10 3.5L7 20" fill="none" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>'},
  phase:{name:'Tracing paper',short:'phase through hits',does:'turn translucent for 3.5s and glide straight through cars, crates and items',col:'#5c6b7a',svg:'<rect x="4" y="4" width="16" height="16" rx="3" fill-opacity=".22" stroke-width="2.2" stroke-dasharray="3.5 2.5"/><path d="M8 12h8" fill="none" stroke-width="2" stroke-linecap="round"/>'},
  mine:{name:'Mine',short:'blast trap',does:'drops a mine behind you; explodes and blasts nearby cars and crates',col:'#c92a2a',svg:'<circle cx="12" cy="12" r="6.5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.2 2.2M16.9 16.9l2.2 2.2M19.1 4.9l-2.2 2.2M7.1 16.9l-2.2 2.2" fill="none" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="12" r="2.2" fill="#ffe033"/>'}};
const icon=(k,size)=>`<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="${ITEMS[k].col}" stroke="${ITEMS[k].col}" stroke-width="0" aria-hidden="true">${ITEMS[k].svg}</svg>`;
$('legend').innerHTML='<h3 style="grid-column:1/-1">Power-ups</h3>'+Object.keys(ITEMS).map(k=>`<div>${icon(k,20)}<span><b>${ITEMS[k].name}</b>: ${ITEMS[k].does}</span></div>`).join('');
const itemKey=c=>c.bot?'':c.src[0]==='k'?keyName(KB[+c.src[2]].keys.item):'X';
function showItem(c,k){
  c.tagT=3;
  if(c.tag){ // players on this device get a short call-out saying what it is and which key uses it; other cars just show the icon
    c.tag.innerHTML=icon(k,22)+(c.mine?`<span><b>${ITEMS[k].name}</b>: ${ITEMS[k].short} · press <kbd>${itemKey(c)}</kbd></span>`:'');c.tag.classList.toggle('open',!!c.mine)}
}
function giveItem(c,k){c.item=k;c.botItemT=.4+Math.random()*1.6;showItem(c,k);renderChips()}
function makeTags(){
  $('tags').innerHTML='';
  for(const c of cars){
    const mk=cls=>{const e=document.createElement('div');e.className='tag '+cls;e.style.setProperty('--c',CSS[c.slot]);$('tags').appendChild(e);return e};
    c.tag=mk('');c.warn=mk('warn');c.warn.innerHTML=icon('plane',16)+'<b>Incoming!</b>';
    c.swapWarn=mk('swap');c.swapWarn.innerHTML=icon('swap',16)+'<b>Swap!</b>';
    c.edge=mk('edge');
  }
}
function renderChips(){
  // classic: points toward the win. battle: crashes left, or the score and a clock in a timed match
  // the chip shows the car itself, the name, the tally and the held power-up as a small badge (the tag over the car names it)
  const pips=(on,n)=>`<span class="pips">${Array.from({length:n},(_,i)=>`<i class="pip${i<on?' on':''}"></i>`).join('')}</span>`;
  if(trial){$('chips').innerHTML=trialChips();return}
  const tally=c=>practice?'':cupOn?`<span class="pts">${c.score} pts</span>`:battle?(battleWin==='lives'?pips(Math.max(0,LIVES-c.crashes),LIVES):`<span class="pts">${c.score} pts</span>`):pips(c.points,WIN);
  $('chips').innerHTML=cars.map(c=>`<div class="chip${c.alive?'':' out'}" style="--c:${CSS[c.slot]}" title="${NAMES[c.slot]} · ${c.spec.name} · ${ctl(c)}"><img class="car" alt="${c.spec.name}" src="${carThumb(c.spec.id,c.slot)}"><b>${NAMES[c.slot]}</b>${tally(c)}${c.item?`<span class="itm" title="${ITEMS[c.item].name}">${icon(c.item,15)}</span>`:''}</div>`).join('')+
    (battle&&battleWin!=='lives'?'<div class="chip clock" id="clock"></div>':'')+
    (cupOn&&cupInfo?`<div class="chip clock" title="Track ${cupInfo[0]+1} of ${cupInfo[1]}, round ${cupInfo[2]+1} of ${GP_ROUNDS}">${cupInfo[0]+1}/${cupInfo[1]} · round ${cupInfo[2]+1}</div>`:'');
  for(const v of views)if(v.el&&v.car)v.el.classList.toggle('out',!v.car.alive);
}
// the big centre text; each new line bounces in, the countdown numbers hardest
function say(big,small){const b=$('big');
  if(b.textContent!==big){b.textContent=big;const cd=/^[1-9]$|^GO!$/.test(big);b.dataset.n=cd?big:'';
    b.classList.remove('bump','land');if(big){void b.offsetWidth;b.classList.add(cd?'bump':'land')}}
  $('small').textContent=small}
let toastT=0;function toast(t,css){const e=$('toast');e.textContent=t;e.style.color=css;e.style.opacity=1;toastT=1.6}

