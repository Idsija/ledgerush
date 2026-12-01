// Ledge Rush · Game state, the lobby (seats, modes, tracks), the help dialog and the power-up table (ITEMS).
// ================= game state & lobby =================
let state='lobby',timer=0,roundTime=0,matchT=0,slots=[],cars=[],crates=[],pickups=[],hazards=[],missiles=[],shots=[],mortars=[],leader=null,lastBase=0,roundWinner=null;
// modes: race = classic (one shared screen, fall too far behind the leader and you are out), battle = own view per player,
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
let camD=71,camYaw=Math.PI,camWin=0,winYaw=Math.PI,winOrbit=0,winCar=null,shake=0,lobbyAng=0,cpuN=0,uid=0;
const isCpu=src=>src.startsWith('cpu');
// sources: kb0..kb4 keyboard layouts, gp0.. gamepads, cpu.. CPU drivers, n<device>:<source> a player on another device (host side),
// x.. a player on another device as seen by a guest
const isNet=src=>src[0]==='n'||src[0]==='x';
const netNo=src=>src[0]==='n'?parseInt(src.slice(1))||0:0;
const srcLabel=src=>isCpu(src)?'CPU driver':src[0]==='n'?'Device '+(netNo(src)+1)+(src.includes(':gp')?' · gamepad':src.includes(':tc')?' · touch':' · keyboard'):src[0]==='x'?(src==='x0'?'On the host device':'Device '+((+src.slice(1)||0)+1)):src[0]==='k'?'Keys: '+kbKeys(KB[+src[2]],' '):src[0]==='t'?'Touch screen':'Gamepad '+(+src[2]+1);
const ctl=c=>c.bot?'CPU':isNet(c.src)?'Net':c.src[0]==='k'?kbShort(KB[+c.src[2]]):c.src[0]==='t'?'Touch':'Pad '+(+c.src[2]+1);

function newBody(o){return Object.assign({x:0,z:0,y:0,gy:0,vx:0,vz:0,vy:0,h:0,w:0,yr:0,load:0,idx:0,rel:0,lap:0,prog:0,falling:false,fallT:0,crashed:false,crashT:0,alive:true,spin:[0,0,0],knockT:0,shieldT:0,springT:0,ammo:0,trig:false,cock:false,gunT:0,overRoad:true},o)}
function place(b,i,f,lap){
  i=((i%N)+N)%N;
  Object.assign(b,{x:PX[i]+NX[i]*f*HW[i],z:PZ[i]+NZ[i]*f*HW[i],y:PY[i],gy:PY[i],vx:0,vz:0,vy:0,w:0,yr:0,load:0,h:Math.atan2(TX[i],TZ[i]),idx:i,safe:i,falling:false,fallT:0,crashed:false,crashT:0,scored:false,alive:true,overRoad:true,
    steer:0,slip:0,vf:0,vr:0,stuck:0,rev:0,charge:0,chargeHold:0,boostT:0,slickT:0,shieldT:0,springT:0,trig:false,cock:false,gunT:0,hookT:0,hook:null,knockT:0,skL:null,skR:null,left:0,off:false,tip:0,tipV:0,tipMax:0,leanR:0,leanF:0,kickT:0,kickRear:false,wind:0,holdT:0,holdS:0,hitBy:null,hitAt:0,fellBy:null,wpnAt:-9,wpnK:null,wpnBy:null,offAt:null,blindAt:null,blindBy:null});
  b.rel=((i-lastBase)%N+N)%N;b.lap=lap!==undefined?lap:(b.rel>N/2?-1:0);b.prog=b.lap*N+b.rel;
  b.mesh.root.visible=true;b.mesh.root.rotation.set(0,b.h,0);resetLook(b);
}
// the see-through look of the time trial ghost car
function setPhased(b,on){
  const m=b.mesh;if(!m||!m.rig||m.phased===on)return;
  m.phased=on;const gm=ghostMats[b.slot|0]||ghostMats[0];
  m.rig.traverse(o=>{if(o.isMesh&&o.userData.mat){o.material=on?gm:o.userData.mat;o.castShadow=!on}});
}
// the look of a car on the road (upright, whole, no scorch or flames) and of a wreck (which keeps the pose it landed in: wreckStart in js/cars.js)
function resetLook(b){
  const m=b.mesh;m.root.scale.set(1,1,1);b.inWater=false;if(m.panels){undentCar(m);m.jolt=0}hurtReset(b);if(m.wreck)unwreck(m);
  if(m.rig){m.rig.rotation.set(0,0,0);m.rig.scale.set(1,1,1);m.contact.visible=true;m.contact.position.y=.055;m.contact.scale.setScalar(1);m.scorch.visible=false;m.flames.group.visible=false;m.ripple.visible=false;m.spring.visible=false}
}
function wreckLook(b){
  const m=b.mesh,wet=groundAt(b.x,b.z).water;b.inWater=wet;
  if(m.rig){m.contact.visible=false;m.spring.visible=false;m.scorch.visible=!wet;m.flames.group.visible=!wet;m.ripple.visible=wet}
}
// crates, tyre stacks and pickups are laid out again whenever the track changes (kept clear of crossings)
const CLUTTER={gap:30,first:6,last:8,in:1.7,max:16}; // tyre stacks along the open edges: metres apart, into and before the end of a stretch, in from the edge
const nearCrossing=(x,z,r=14)=>CROSSINGS.some(cx=>Math.hypot(x-cx.x,z-cx.z)<r);
function setupProps(){
  for(const b of crates)scene.remove(b.mesh.root);for(const p of pickups)scene.remove(p.mesh);
  crates=[];
  for(const[t,f]of[[.16,.4],[.24,-.45],[.25,.12],[.43,.35],[.63,-.4],[.70,.32],[.81,-.3],[.88,.42],[.89,-.1]]){
    const idx=Math.floor(t*N),x=PX[idx]+NX[idx]*f*HW[idx],z=PZ[idx]+NZ[idx]*f*HW[idx];
    if(nearCrossing(x,z,16))continue;
    crates.push(newBody({crate:true,m:.5,I:.6,circles:[0],cr:1.25,reach:1.25,rr:1.05,mesh:crateMesh(),home:[idx,f]}));
  }
  // Tyre stacks stand along the open outside of the bends, as the kerbs and barrels of the Mashed tracks do:
  // something to bounce off where the road has no rail, and a mark that shows where the edge is. One stands a
  // little way into every open stretch and then one every CLUTTER.gap metres (further apart on a track with a lot
  // of open edge, so there are about CLUTTER.max at most). Shoved off the road, a stack is gone until the next
  // round. None stand on an edge a recipe opens by hand (a drop that is a short cut, a pinch point, the jetties of
  // Frost Pier), by a crossing or on a bridge. Worked out from the track alone, so every device in a network game
  // has the same ones.
  {const bare=(i,s)=>openEdge(i,s?1:-1)&&edgesOf(curTrack.cp[curTrack.seg[i]])[s]<0&&!nearCrossing(PX[i],PZ[i],HW[i]+12),runs=[];let total=0;
    for(const s of[0,1]){let i0=0;while(i0<N&&bare(i0,s)===bare(wrapI(i0-1),s))i0++;if(i0===N)continue; // this side is all one kind
      for(let c=0,i=i0;c<N;){let len=0;const v=bare(i,s);while(c+len<N&&bare(wrapI(i+len),s)===v)len++;if(v){runs.push([i,len,s]);total+=len*SPACING}i=wrapI(i+len);c+=len}}
    const gap=Math.max(CLUTTER.gap,total/CLUTTER.max);
    for(const[i,len,s]of runs)for(let d=CLUTTER.first;d<=len*SPACING-CLUTTER.last;d+=gap){const k=wrapI(i+Math.round(d/SPACING));
      crates.push(newBody({crate:true,tyre:true,m:.7,I:.7,circles:[0],cr:1.05,reach:1.05,rr:.9,mesh:tyreMesh(),home:[k,(s?1:-1)*(dropEdge(k,s?1:-1)-CLUTTER.in)/HW[k]]}))}} // CLUTTER.in from the drop: on the road, or out on the rough ground of a shore
  // pickups: three or four rows of four across the road, spread evenly round the lap. A row that would sit on or
  // beside a crossing moves along the road to the nearest clear spot. No random numbers here: every device in a
  // network game works out the same spots.
  pickups=[];
  const rows=clamp(Math.round(N*SPACING/GEM.row),3,4),lats=i=>{const L=-(HW[i]-(EL[i]?GEM.wall:GEM.open)),R=HW[i]-(ER[i]?GEM.wall:GEM.open);return[0,1,2,3].map(k=>L+(R-L)*k/3)},
    clear=i=>!CROSS[i]&&lats(i).every(l=>!nearCrossing(PX[i]+NX[i]*l,PZ[i]+NZ[i]*l,GEM.clear));
  for(let r=0;r<rows;r++){let i=Math.floor((r+.5)/rows*N);
    for(let d=0;d<=60;d++){if(clear(wrapI(i+d))){i=wrapI(i+d);break}if(clear(wrapI(i-d))){i=wrapI(i-d);break}}
    for(const lat of lats(i)){const x=PX[i]+NX[i]*lat,z=PZ[i]+NZ[i]*lat,p={n:pickups.length,i,row:r,lat,x,y:PY[i],z,t:0,k:null,mesh:null,bumpT:0};
      pickups.push(p);setPickup(p,rollPickup(p));p.mesh.position.set(x,p.y+1.6,z)}}
  for(const b of crates)place(b,b.home[0],b.home[1]);
}
function clearItems(){
  for(const h of hazards)scene.remove(h.mesh);for(const p of missiles)scene.remove(p.mesh);
  for(const s of shots)scene.remove(s.mesh);for(const m of mortars){scene.remove(m.mesh);scene.remove(m.mark)}
  for(const c of cars){c.trig=c.cock=false;c.hookT=0;c.hook=null}
  hazards=[];missiles=[];shots=[];mortars=[];arsenalClear();
}
let curTrack=null;
// the edges are built for the mode (ARENA in js/road.js): going into or out of battle, the track is built again
function arenaSync(){if(typeof curTrack!=='undefined'&&curTrack&&(gameMode==='battle')!==ARENA)setTrack(curTrack)}
function setTrack(T){curTrack=T;seaY=trackMeta(T).sea??null;refreshSurface();placeWater();buildTrack(T);lastBase=0;setupProps();clearItems();clearSkids();netTrackChanged()}
function rollTrack(){
  trackId=trackMode;
  if(trackMode==='random'){trackSeed=1+Math.floor(Math.random()*99999);const T=randomTrack(trackSeed);if(T){setTrack(T);return}}
  trackSeed=0;setTrack(sampleLoop(TRACKS[trackMode]||TRACKS.classic));
}

const STEERICON={turn:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M3.5 10h17M12 12v9"/></svg>',
  point:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18M3 12h18M12 3l-3 3m3-3 3 3M21 12l-3-3m3 3-3 3"/></svg>'};
// card stats, from the car table: each bar is 1 to 5 relative to the other cars
const EVENTIP='Classic, grand prix and practice put everyone in the same car, as a Mashed match does: the car you pick is a look. Extras gives each car its own handling and size back';
const ASSISTTIP='For new players: eases your car away from open edges, and bounces you back onto the road if you slide off anyway';
const STATROWS=[['SPD','Top speed','maxV'],['PKP','Pickup','accel'],['TRN','Turning','turn'],['WGT','Weight','mass'],['DRF','Drift boost','boost']];
const statPips=(key,v)=>{const vs=SPECS.map(S=>S[key]),lo=Math.min(...vs),hi=Math.max(...vs);return 1+Math.round((v-lo)/((hi-lo)||1)*4)};
const whoTag=src=>isCpu(src)?'CPU':src[0]==='k'?kbShort(KB[+src[2]]):src[0]==='g'?'Pad '+(+src[2]+1):src[0]==='t'?'Touch':srcLabel(src).replace(' · keyboard','').replace(' · gamepad',' pad').replace(' · touch',' touch');
function renderSlots(){
  const guest=net.role==='guest';
  if(net.role&&gameMode==='trial')gameMode='race'; // a time trial is for one device
  const solo=gameMode==='trial',gp=gameMode==='cup',even=!solo&&gameMode!=='battle'&&extraId==='off',tjoin=TOUCH.on&&!slots.some(s=>s.src==='tc0'&&(!guest||s.own));let tfirst=tjoin;
  $('slots').innerHTML=[0,1,2,3].map(k=>{const s=slots[k];
    if(!s){const tb=tfirst?`<button class="go tjoin" data-a="touch" data-k="${k}">Tap to join</button>`:'';tfirst=false;
      return`<div class="slot empty" style="--c:${CSS[k]}"><span class="bay-num">BAY 0${k+1}</span><b>${NAMES[k]}</b>${tb}${TOUCH.on?'':'<span>Press any key or <kbd>A</kbd> on pad</span>'}${guest||solo?'':`<button class="addcpu" data-a="cpu" data-k="${k}">+ Add CPU</button>`}</div>`}
    // a guest device only edits its own seats; the host edits local seats and can remove anyone
    const S=SPECS[s.car],cpu=isCpu(s.src),mine=guest?!!s.own:!isNet(s.src),pt=s.mode==='point',tip=even?S.name+'. '+EVENTIP:S.blurb,
      steer=STEERICON[pt?'point':'turn']+(pt?'Point the way':'Classic steering'),stTip=pt?'Hold the direction on screen you want to go':'Turn from the car’s own point of view';
    return`<div class="slot" style="--c:${CSS[k]}"><div class="top"><span class="bay-num">0${k+1}</span><b>${shapeIcon(k,14)}${NAMES[k]}</b><span class="who">${whoTag(s.src)}</span>${mine||!guest?`<button class="x" data-a="leave" data-k="${k}" aria-label="Remove ${NAMES[k]}">×</button>`:''}</div>
      <div class="mid"><canvas data-k="${k}" width="192" height="120" role="img" aria-label="${NAMES[k]} ${S.name}" title="${tip}"></canvas>
      <div class="info"><div class="pick">${mine?`<button class="mini" data-a="prev" data-k="${k}" aria-label="Previous car">◀</button>`:''}<strong title="${tip}">${S.name}</strong>${mine?`<button class="mini" data-a="next" data-k="${k}" aria-label="Next car">▶</button>`:''}</div>
      ${even?`<div class="stats even" title="${EVENTIP}">Same car for everyone</div>`:`<div class="stats">${STATROWS.map(([short,full,key])=>{const v=statPips(key,S[key]);return`<span title="${full}">${short}</span><span class="bar" aria-label="${full} ${v} of 5">${[1,2,3,4,5].map(i=>`<i${i<=v?' class="on"':''}></i>`).join('')}</span>`}).join('')}</div>`}</div></div>
      ${cpu?'':`<div class="opts">${mine?`<button class="mini steer" data-a="mode" data-k="${k}" title="${stTip}">${steer}</button>`:`<span class="steer mini" title="${stTip}">${steer}</span>`}${mine?`<button class="mini assist${s.assist?' on':''}" data-a="assist" data-k="${k}" aria-pressed="${!!s.assist}" aria-label="Assist ${s.assist?'on':'off'}" title="${ASSISTTIP}">Assist</button>`:s.assist?`<span class="assist mini on" title="${ASSISTTIP}">Assist</span>`:''}</div>`}</div>`}).join('');
  $('gmode').innerHTML='<small>Mode</small><span>'+MODENAME[gameMode]+'</span>';
  $('bwin').innerHTML='<small>Win by</small><span>'+winName(battleWin)+'</span>';$('bwin').hidden=gameMode!=='battle';
  {const tt=gameMode==='trial'; // a time trial runs on the standard rules
    $('handb').innerHTML='<small>Handling</small><span>'+HANDLINGS[handId].name+'</span>';$('handb').hidden=tt;
    $('handb').title='Grip: cars hold the road. Loose: rally handling, cars slide through every bend and shoves carry further';
    $('jumpb').innerHTML='<small>Jumps</small><span>'+JUMPSETS[jumpId].name+'</span>';$('jumpb').hidden=tt;
    $('jumpb').title='Normal, or Floaty: cars hang in the air longer and fly further off humps and ledges';
    $('extrab').innerHTML='<small>Extras</small><span>'+EXTRASETS[extraId].name+'</span>';$('extrab').hidden=tt||gameMode==='battle';
    $('extrab').title='Off: the rules of the Mashed games. On: what Ledge Rush adds to them. Each car handles its own way, a drift earns a boost, the Shield and the Grapple are among the pickups, and late in a round the view closes in'}
  $('tmode').innerHTML='<small>Track</small><span>'+TRACKNAME[trackMode]+(trackMode==='random'&&trackSeed?' #'+trackSeed:'')+'</span>';$('tmode').hidden=gp;
  $('cupb').innerHTML='<small>Cup</small><span>'+cupDef().name+'</span>';$('cupb').hidden=!gp;$('cupb').title=cupTrackNames(cupDef());
  $('theme').innerHTML='<small>Scenery</small><span>'+SCENERY[sceneryId].name+'</span>';
  $('tod').innerHTML='<small>Time</small><span>'+TIMES[timeId].name+'</span>';$('tod').hidden=timesOf(sceneryId).length<2;
  $('weather').innerHTML='<small>Weather</small><span>'+WEATHERS[weatherId].name+'</span>';$('weather').hidden=weathersOf(sceneryId).length<2;
  $('reroll').hidden=trackMode!=='random'||guest||gp;
  $('start').textContent=guest?'Host starts':'Start '+(gameMode==='race'?'race':MODENAME[gameMode]);
  for(const id of['start','gmode','bwin','handb','jumpb','extrab','tmode','cupb','theme','tod','weather'])$(id).disabled=guest;
  renderCpuLevel(guest);$('cpulvl').hidden=solo;
  // one short line about the mode in the lobby; the full how-to lives behind "Keys"
  $('lobbyNote').textContent=gameMode==='practice'?'Practice: drive freely, falling off just puts you back.':
    solo?'Time trial: just you, the clock and a ghost of your best lap. No weapons. Your item key restarts the lap.':
    gp?cupDef().name+': '+cupTrackNames(cupDef())+'. '+GP_ROUNDS+' knockout rounds on each track, a point for every car you outlast.':
    gameMode==='battle'?(battleWin==='lives'?'Battle: own screen each. Knock rivals off. '+LIVES+' crashes and you are out.':'Battle: own screen each. +1 per knock-off, −1 per fall. Best score at the bell wins.'):
    'Classic: one shared screen. Stay on the road and keep up with the leader. The last car left takes 2 points and the one before it 1, the first out loses 2 and the next 1. First to '+TUG.win[4]+' wins.';
  const layouts=KB.map(m=>`<kbd>${kbKeys(m,' ')}</kbd>`).join(' ');
  $('howto').innerHTML=`<p><b>Join:</b> press any of your keys (${layouts}) or <kbd>A</kbd> on a gamepad. On your card, left and right pick a car, down switches steering, up turns Assist on or off (it bounces new players back onto the road when they slide off an edge) and your drift key leaves.</p>`+
    `<p><b>Start:</b> `+(guest?'the host starts the race and picks the mode and the track.':'<kbd>Enter</kbd> or <kbd>Space</kbd> starts, <kbd>C</kbd> adds a CPU car, <kbd>Esc</kbd> comes back to the lobby.')+`</p>`+
    `<p><b>Modes:</b> Classic is one shared screen: fall off the road or drop ${10/CAM.gap} car lengths behind the leader and you are out; a badge on your car shows the metres you have left. Points are a tug of war: with four cars everyone starts on ${TUG.start[4]}, the last car left takes 2 points and the one that went out just before it 1, the first car out loses 2 and the second 1, and the first to ${TUG.win[4]} wins (with two or three cars: start on ${TUG.start[2]}, plus 1 for the last car left and minus 1 for the first out, first to ${TUG.win[2]}). After ${TUG.end/60} minutes the end game starts and nobody loses points any more. Battle gives everyone their own view: knock the others off the road, `+(battleWin==='lives'?LIVES+' crashes and you are out.':'and when the clock runs out the best score wins (+1 for a knock-off, −1 each time you fall).')+` Grand Prix is a cup of three or four tracks with ${GP_ROUNDS} classic knockout rounds on each: every round you score a point for each car you outlast, and the most points after the last track wins the cup. Time trial is you alone against the clock and a ghost of your best lap in that car on that track; your item key starts the lap again. Practice has no eliminations.</p>`+
    `<p><b>Driving:</b> Put your foot down just before GO for a turbo start; about a third of a second early is the best one. Hold the gas for longer than that on the grid and the engine bogs down. Straight behind another car its slipstream pulls you along. With classic steering the wheel turns further the longer you hold it, and at once with the brake down; gas and brake together are the handbrake, like your drift key: the tail steps out and the car turns sharply. In classic, grand prix and practice every car drives the same. The Extras button gives each car its own handling and a boost out of a drift, as battle and time trial always have.</p>`+
    `<p><b>Edges:</b> Beside the road lies rough ground: you can slide onto it and drive back, a little slower. Along the road it ends at a bank of rock. On the outside of the bends it ends at a drop, marked by a glowing rim: that is where a slide or a shove ends in a fall. In battle that drop is right at the road. The tyre stacks that stand there catch a car once, then they are gone until the next round. Some tracks have a drop right at the road: the drop off Ridge and the terraces of Switchback are short cuts, and the jetties of Frost Pier have no rails at all.</p>`+
    `<p><b>Scenery:</b> The Scenery, Time and Weather buttons in Race Control pick where and when you race: Valley, Forest, Mountain or Desert, by day or night, in clear weather, rain, snow or ice. Rain makes the road slippery. Ice freezes it: the cars keep their speed, but once one slides it hardly grips, and it cannot pull itself straight with the throttle. Frost Pier is always icy. Nothing else about the look changes how the cars handle.</p>`+
    (TOUCH.on?`<p><b>Touch:</b> tap <b>Tap to join</b> on an empty card. Your left thumb steers: put it down anywhere on the left half and push toward where you want to go. On the right, <b>Drift</b> and <b>Item</b>; with classic steering you also get <b>Gas</b> and <b>Brake</b>. <b>☰</b> top left, tapped twice, goes back to the lobby. Turn the phone sideways.</p>`:'')+
    `<p><b>Weapons:</b> each floating badge holds the weapon or gadget its icon shows. Grab one, then press your item key. A red ring on the road is a mortar about to land: get out of it. A laser sight turns red when it has locked on to you: swerve out of it.</p>`+
    `<p><b>Airstrike:</b> knocked out of a round? A moment later you get a crosshair. Steer it over a car that is still racing and press your item key to drop a bomb there. It reloads in ${STRIKE.reload} seconds.</p>`;
  netBar();netLobbyChanged();
}
function join(src,pref){
  if(state!=='lobby')return;
  if(net.role==='guest'){ // ask the host for a seat
    if(isCpu(src)||slots.some(s=>s.own&&s.src===src))return;
    const p=prefs[src]||{};netSend(net.host,{t:'join',src,car:p.car|0,mode:p.mode==='point'?'point':'turn',as:p.assist?1:0},true);return}
  if(slots.length>=4||slots.some(s=>s.src===src))return;
  const p=pref||prefs[src]||{};
  slots.push({src,car:isCpu(src)?Math.floor(Math.random()*SPECS.length):clamp(p.car|0,0,SPECS.length-1),mode:p.mode==='point'?'point':'turn',assist:!isCpu(src)&&!!p.assist});renderSlots();
}
function slotAction(k,a){
  if(state!=='lobby')return;
  if(a==='cpu'){if(net.role!=='guest')join('cpu'+cpuN++);return}
  const s=slots[k];if(!s)return;
  if(net.role==='guest'){if(s.own)netSend(net.host,{t:'slot',src:s.src,a},true);return}
  if(a==='leave')slots.splice(k,1);
  else if(a==='prev')s.car=(s.car+SPECS.length-1)%SPECS.length;
  else if(a==='next')s.car=(s.car+1)%SPECS.length;
  else if(a==='mode'&&!isCpu(s.src))s.mode=s.mode==='point'?'turn':'point';
  else if(a==='assist'&&!isCpu(s.src))s.assist=!s.assist;
  if(a!=='leave'&&!isCpu(s.src)&&!isNet(s.src)){prefs[s.src]={car:s.car,mode:s.mode,assist:!!s.assist};store.set('lr2-prefs',prefs)}
  renderSlots();
}
$('slots').onclick=e=>{const b=e.target.closest('button[data-a]');if(!b)return;if(b.dataset.a==='touch')touchJoin();else slotAction(+b.dataset.k,b.dataset.a)};
$('nopen').onclick=()=>{const b=$('nopen'),on=b.getAttribute('aria-expanded')!=='true';b.setAttribute('aria-expanded',on);$('netbox').hidden=!on};
$('start').onclick=()=>quickStart();
$('gmode').onclick=()=>{do gameMode=MODES[(MODES.indexOf(gameMode)+1)%MODES.length];while(net.role&&gameMode==='trial');store.set('lr2-mode',gameMode);arenaSync();renderSlots()};
$('handb').onclick=()=>{const k=Object.keys(HANDLINGS);handId=k[(k.indexOf(handId)+1)%k.length];store.set('lr2-handling',handId);applyRules(false);renderSlots()};
$('jumpb').onclick=()=>{const k=Object.keys(JUMPSETS);jumpId=k[(k.indexOf(jumpId)+1)%k.length];store.set('lr2-jumps',jumpId);applyRules(false);renderSlots()};
$('extrab').onclick=()=>{const k=Object.keys(EXTRASETS);extraId=k[(k.indexOf(extraId)+1)%k.length];store.set('lr2-extras',extraId);applyRules(false);renderSlots()};
$('bwin').onclick=()=>{battleWin=WINS[(WINS.indexOf(battleWin)+1)%WINS.length];store.set('lr2-battle',battleWin);renderSlots()};
$('tmode').onclick=()=>{trackMode=TRACKMODES[(TRACKMODES.indexOf(trackMode)+1)%TRACKMODES.length];store.set('lr2-track',trackMode);rollTrack();renderSlots()};
const nextOf=(list,v)=>list[(list.indexOf(v)+1)%list.length];
$('theme').onclick=()=>{setLook(0,nextOf(SCENERYORDER,sceneryId));renderSlots()};
$('tod').onclick=()=>{setLook(1,nextOf(timesOf(sceneryId),timeId));renderSlots()};
$('weather').onclick=()=>{setLook(2,nextOf(weathersOf(sceneryId),weatherId));renderSlots()};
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
      else if(hit.a==='down')slotAction(k,'mode');else if(hit.a==='up')slotAction(k,'assist');else if(hit.a==='drift')slotAction(k,'leave');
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
    const now={a:b(0),b:b(1),x:b(2),y:b(3),st:b(9),l:b(14)||ax<-.6,r:b(15)||ax>.6},pr=padPrev[p]||{},hit=k=>now[k]&&!pr[k];
    padPrev[p]=now;
    if(state==='lobby'&&!dlgOpen()){const src='gp'+p,k=slots.findIndex(s=>s.src===src);
      if(hit('st'))quickStart();
      else if(k<0){if(hit('a'))join(src)}
      else if(hit('l'))slotAction(k,'prev');else if(hit('r'))slotAction(k,'next');else if(hit('y'))slotAction(k,'mode');else if(hit('x'))slotAction(k,'assist');else if(hit('b'))slotAction(k,'leave');
    }else if((state==='matchover'||state==='podium')&&hit('st'))startMatch(true);
    else if(state==='cuptable'&&hit('st'))cupNext()});
}
function quickStart(){
  if(state!=='lobby'||net.role==='guest')return;
  if(!slots.some(s=>!isCpu(s.src))){if(TOUCH.on)touchJoin();else join('kb0')}
  if(gameMode!=='practice'&&gameMode!=='trial')while(slots.length<4)join('cpu'+cpuN++); // a full field of four: Airstrike and the camera squeeze need the cars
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
  cars=slots.map((s,k)=>{if(solo&&s!==solo)return null;const S=specOf(s.car); // its own row of the car table, or the one car everybody drives
    return newBody({spec:S,m:S.mass,I:S.mass*1.6*((S.len+S.rad)/1.9)**2,circles:[-S.len,0,S.len],cr:S.rad,reach:S.len+S.rad,rr:S.rad+.2, // a longer car is as hard to spin by a hit on its corner as the short ones were
      src:s.src,bot:isCpu(s.src),assist:!isCpu(s.src)&&!!s.assist,assistT:0,net:netNo(s.src),mine:net.role==='guest'?!!s.own:!isCpu(s.src)&&!isNet(s.src),mode:s.mode,slot:k,points:0,crashes:0,kos:0,score:0,item:null,itemPrev:false,botItemT:0,mesh:carMesh(S.id,COLORS[k]),lane:0,care:16+Math.random()*6})}).filter(Boolean);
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
  arenaSync();
  applyRules(trial);
  if(trial?!slots.some(s=>!isCpu(s.src)&&!isNet(s.src)):!practice&&slots.length<2)return;
  if(cupOn){cupClear();cupBegin()}
  else if(rematch&&trackMode==='random'&&!trial)rollTrack(); // a time trial keeps its random track, and with it the ghost
  makeCars();matchT=0;
  if(!cupOn&&!battle&&!practice&&!trial)for(const c of cars)c.points=TUG.start[tugN()];
  if(cupOn)cupCars();
  if(trial)trialSetup();
  startRound(0);
  netStarted();
}
// how much the road bends around a grid at sample i (radians): the furthest any part of it, from the back row to the
// first metres after the line, points away from the way the grid itself faces
function gridBend(i){
  const h=gridYaw(i);let m=0;
  for(let k=-Math.round(START.row*1.5)-4;k<=Math.round(START.calm/SPACING);k+=2){const j=wrapI(i+k);m=Math.max(m,Math.abs(wrapA(Math.atan2(TX[j],TZ[j])-h)))}
  return m;
}
// a restart lines up where the last winner stopped, but on a bend the cars would face every which way and the view
// would sit across them: move the grid back (never forward, nobody gains road) to the nearest straight enough stretch
function calmGrid(base){
  let best=base,bv=1e9;
  for(let k=0;k<=START.search;k+=2){const i=wrapI(base-k);
    if([0,5,10,15].some(d=>CROSS[wrapI(i-d*(START.row*(START.stagger?1.5:1))/15)]))continue;
    const b=gridBend(i);if(b<START.straight*Math.PI/180)return i;
    if(b+k*.0015<bv){bv=b+k*.0015;best=i}}
  return best;
}
function startRound(base){
  base=wrapI(base);obstReset();
  if(base&&!trial)base=calmGrid(base);
  for(let k=0;k<40&&[0,5,10,15].some(d=>CROSS[wrapI(base-d*(START.row*(START.stagger?1.5:1))/15)]);k++)base=wrapI(base+2);
  lastBase=base;const r=START.row,st=START.stagger?r/2:0,spots=[[base,-.4],[base-st,.4],[base-r,-.4],[base-r-st,.4]];
  const order=[0,1,2,3].sort(()=>Math.random()-.5);
  cars.forEach((c,k)=>{if(trial)place(c,base,0,0);else place(c,spots[order[k]][0],spots[order[k]][1]);c.grid=order[k];c.botGas=c.bot?botStart():0;c.gridH=c.h;c.assistT=0;c.item=null;c.itemPrev=false;c.cupOut=false;c.tugDone=false;c.tugD=0});
  roundTime=0;for(const c of cars)runReset(c);
  for(const b of crates){const d=((b.home[0]-base)%N+N)%N;place(b,b.home[0],b.home[1]);b.h=0;b.mesh.root.rotation.set(0,0,0);
    if(d>N-20||d<40||trial){b.alive=false;b.mesh.root.visible=false}} // a time trial has the road to itself
  clearItems(); // before the pickups are rolled: last round's oil must not keep Oil out of this one
  // every pickup starts the round with a new item; a row right on the grid comes later, and a time trial has none
  for(const p of pickups)p.t=1;
  for(const p of pickups){const d=((p.i-base)%N+N)%N;p.bumpT=0;p.t=0;setPickup(p,rollPickup(p));if(d>N-15||d<22)p.t=GEM.respawn;if(trial)p.t=1e9;p.mesh.visible=p.t<=0}
  leader=cars[0];
  base=wrapI(base);camT.set(PX[base]+TX[base]*8,PY[base],PZ[base]+TZ[base]*8);camD=zoomDist(CAM.solo);camWin=0;camYaw=gridYaw(base);
  for(const v of views)if(v.car){v.t.set(v.car.x,v.car.gy,v.car.z);v.yaw=v.car.h}
  roundTime=0;timer=3;state='countdown';renderChips();
}
// every power-up has its own icon and its own colour (no two alike), used on the pickups on the road, in the Help legend,
// the score chips and the tag above the car.
// The order is the order the network sends them in.
const ITEMS={
  hook:{name:'Grapple',short:'reel in the car ahead',does:'hooks the nearest car ahead on the road and reels you in toward it, dragging it back a little. Catch up, or close in for a shove',col:'#0891b2',svg:'<path d="M2.6 21.2C5 21 6.5 18.8 8 16.4l1.8-1.8" fill="none" stroke="#164e63" stroke-width="2.5" stroke-linecap="round"/><path d="M2.6 21.2C5 21 6.5 18.8 8 16.4l1.8-1.8" fill="none" stroke="#38bdf8" stroke-width="1.15" stroke-dasharray="1.8 2.2" stroke-linecap="round"/><path d="M10.4 13.6 18.8 5.2" fill="none" stroke="#0891b2" stroke-width="2.8" stroke-linecap="round"/><path d="M16.2 6.2 21.2 2.8l-3.4 5z" fill="#06b6d4"/><path d="M16.6 7.4C14.8 4.4 11.4 3.4 8.8 5.2c-.9.7-1.3 1.7-1.2 2.8" fill="none" stroke="#0891b2" stroke-width="2.3" stroke-linecap="round"/><path d="M7.6 8 9.9 6.7l-.5 2.4z" fill="#0891b2"/><path d="M16.6 7.4c3 1.8 4 5.2 2.2 7.8-.7.9-1.7 1.3-2.8 1.2" fill="none" stroke="#0891b2" stroke-width="2.3" stroke-linecap="round"/><path d="M16 16.4l1.3-2.3-2.4.5z" fill="#0891b2"/><path d="M12.2 11.8 19.6 4.4" fill="none" stroke="#cffafe" stroke-width="1" stroke-linecap="round"/><circle cx="10.2" cy="13.8" r="2.3" fill="#164e63" stroke="#0891b2" stroke-width="1.2"/><circle cx="10.2" cy="13.8" r=".9" fill="#fffaf0"/>'},
  gun:{name:'Rattler',short:'machine gun, laser sight',does:'machine gun: 50 rounds straight ahead, fired for as long as you hold the key. Its laser sight turns red when it locks on, and the stream bends toward a locked car. Every hit shoves and twists the car, so it is hard to steer under fire; rounds also set off mines and shoot down missiles',col:'#b86214',svg:'<rect x="2" y="7.6" width="7.8" height="8" rx="1.8" fill="#2d343d"/><rect x="3.4" y="9.3" width="4.8" height="2.4" rx=".8" fill="#d97706"/><rect x="3.5" y="15" width="4.4" height="3.8" rx="1.1" fill="#92400e"/><rect x="9.2" y="8.4" width="6.8" height="2.1" rx=".7" fill="#475569"/><rect x="9.2" y="11.1" width="6.8" height="2.1" rx=".7" fill="#2d343d"/><rect x="9.2" y="13.8" width="5.8" height="1.7" rx=".6" fill="#475569"/><rect x="13" y="7.8" width="2" height="8.2" rx=".6" fill="#b86214"/><path d="M15.6 11.2 18.2 6.6l.6 3.1 3.8 1.5-3.8 1.5-.6 3.1z" fill="#ff7b00"/><path d="M16.1 11.2 18 8.7l.4 1.6 2.3.9-2.3.9-.4 1.6z" fill="#fff3a1"/><line x1="15.2" y1="17.2" x2="20.8" y2="17.2" stroke="#ef4444" stroke-width="1.3" stroke-linecap="round"/><circle cx="21.4" cy="17.2" r="1.05" fill="#ef4444"/>'},
  missile:{name:'Seeker',short:'homing missile, laser lock',does:'homing missile: its laser sight is green until a car ahead is in it, then red. Fire on a lock and it hunts that car; without one it follows the road to the leader (in battle, the nearest rival). A big blast on the first car it touches. Swerve late, or shoot it down',col:'#7048e8',svg:'<path d="M4.4 7.8V4.5h3.3M19.6 16.2v3.3h-3.3" fill="none" stroke="#e03131" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" opacity=".9"/><path d="M8.8 15.2c-3.4.3-5.2 2.4-6 6 3.6-.8 5.7-2.6 6-6z" fill="#ff6b1a"/><path d="M8.4 15.6c-2 .4-3.2 1.7-3.8 3.8 2.1-.6 3.4-1.8 3.8-3.8z" fill="#ffe066"/><path d="M9.4 9.8 4.6 10.2 3.1 13.3h4.5z" fill="#5b21b6"/><path d="M14.2 14.6 13.8 19.4 10.7 20.9v-4.5z" fill="#5b21b6"/><path d="M20.5 3.5c-4.3.2-8.3 2.7-12 6.9l5.1 5.1c4.2-3.7 6.7-7.7 6.9-12z" fill="#7048e8"/><path d="M20.5 3.5c-2.1.1-4.1.8-5.9 2.1l3.8 3.8c1.3-1.8 2-3.8 2.1-5.9z" fill="#ef4444"/><path d="M13.6 6.6 17.4 10.4" stroke="#fff" stroke-width="1.35" stroke-linecap="round" opacity=".92"/><circle cx="13.2" cy="10.8" r="1.5" fill="#fffaf0"/>'},
  mortar:{name:'Mortar',short:'three lobbed shells',does:'three shells, one for each press: a shell is lobbed at the car ahead (or down the road) when you let go of the key. Each red ring shows where a shell will land a moment later. Hard to aim, but a direct hit throws a car right off the road',col:'#829414',svg:'<rect x="2" y="18.6" width="8.6" height="2.7" rx="1.2" fill="#53610c"/><path d="M4 19 7.8 11.4l3.6 2L7.4 19.4z" fill="#829414"/><path d="M7.2 11 12 13.7" stroke="#2b3024" stroke-width="2.1" stroke-linecap="round"/><path d="M10.4 9.4C11.8 4.4 15.6 3.4 17.8 5.4" fill="none" stroke="#829414" stroke-width="2" stroke-dasharray="2.4 2.1" stroke-linecap="round"/><ellipse cx="17.8" cy="19.5" rx="4.4" ry="2.1" fill="none" stroke="#ef4444" stroke-width="1.45"/><circle cx="17.8" cy="19.5" r=".95" fill="#ef4444"/><g transform="translate(18 10.2) rotate(8)"><path d="M-2.1-3.9h4.2l-.8 2.1h-2.6z" fill="#475569"/><ellipse cx="0" cy="1.1" rx="2.8" ry="3.5" fill="#262b20"/><rect x="-2.7" y=".2" width="5.4" height="1.6" rx=".5" fill="#facc15"/></g>'},
  scatter:{name:'Scattergun',short:'three side blasts',does:'shotgun with three shells, one per press: each blasts out of both sides of your car at once, so it can hit two rivals. Throws them out toward the edge, harder each time you hit the same car again quickly; light cars fly into the air',col:'#db2777',svg:'<path d="M8.4 12 2 5.8l2.1 4.6L.8 12l3.3 1.6L2 18.2z" fill="#db2777"/><path d="M8.4 12 4.4 9l1.1 3-1.1 3z" fill="#ffe066"/><path d="M15.6 12 22 5.8l-2.1 4.6 3.3 1.6-3.3 1.6L22 18.2z" fill="#db2777"/><path d="M15.6 12 19.6 9l-1.1 3 1.1 3z" fill="#ffe066"/><rect x="7.8" y="5.4" width="1.6" height="3.3" rx=".6" fill="#1e242b"/><rect x="14.6" y="5.4" width="1.6" height="3.3" rx=".6" fill="#1e242b"/><rect x="7.8" y="15.3" width="1.6" height="3.3" rx=".6" fill="#1e242b"/><rect x="14.6" y="15.3" width="1.6" height="3.3" rx=".6" fill="#1e242b"/><rect x="8.8" y="3" width="6.4" height="18" rx="2.6" fill="#242932" stroke="#db2777" stroke-width="1.05"/><path d="M9.9 7.5h4.2l-.6 2.9h-3z" fill="#7dd3fc"/><rect x="11.3" y="11.5" width="1.4" height="7.6" rx=".6" fill="#f43f5e"/>'},
  flame:{name:'Flamethrower',short:'fire out of the back',does:'shoots fire out of the back of your car for as long as you hold the key, a couple of seconds in all, and pushes you along a little faster unless you lead. Cars in the fire slow down, twist and get scorched',col:'#f95700',svg:'<path d="M12.6 1.8c.3 3.8 4.9 5.6 6 10.4.9 4.2-1.9 9.6-6.7 9.6-4.9 0-7.5-3.7-7-8.1.4-3.3 2.3-5.1 3.4-6.6-.2 2.3.7 3.6 1.8 4.1-.7-3.4.4-7 2.5-9.4z" fill="#f95700"/><path d="M12.2 8.2c1 2.4 3.8 4 3.8 7.4 0 3-1.9 5-4.1 5-2.3 0-4.1-1.8-4.1-4.5 0-2.2 1.4-3.5 2.3-4.5.2 1.4.8 2 1.4 2.1-.4-1.9-.1-3.9.7-5.5z" fill="#ffc400"/><path d="M11.9 14c.9 1.5 2 2.5 2 4 0 1.3-.9 2.1-2 2.1s-2-.8-2-2.1c0-1.3 1.2-2.4 2-4z" fill="#fff9db"/><circle cx="18.6" cy="5.6" r="1.35" fill="#ffc400"/>'},
  mine:{name:'Mines',short:'two blast traps',does:'two mines, one for each press, dropped right behind you. Each arms after a moment (its red light comes on) and blows up under the next car that touches it',col:'#d62828',svg:'<g fill="#b91c1c"><path d="M10.5 2h3l-.6 4.2h-1.8zM10.5 22h3l-.6-4.2h-1.8zM2 10.5v3l4.2-.6v-1.8zM22 10.5v3l-4.2-.6v-1.8zM4 6.1 6.1 4l2.4 3.4-1.1 1.1zM17.9 20 20 17.9l-3.4-2.4-1.1 1.1zM20 6.1 17.9 4l-2.4 3.4 1.1 1.1zM6.1 20 4 17.9l3.4-2.4 1.1 1.1z"/></g><circle cx="12" cy="12" r="6.8" fill="#2d2926" stroke="#d62828" stroke-width="1.3"/><circle cx="12" cy="12" r="4.6" fill="none" stroke="#facc15" stroke-width="1.6"/><circle cx="12" cy="12" r="2.8" fill="#ff2a1a"/><circle cx="11.2" cy="11.2" r="1.05" fill="#fff5f5"/>'},
  oil:{name:'Oil slick',short:'trail behind you',does:'leaves a trail of oil behind you for as long as you hold the key, ten pools in all, and it lies there for a minute; a car that drives over it loses its grip for a moment and spins',col:'#3d2a78',svg:'<path d="M3.2 19.6c.2-2 3.6-2.6 7.4-2.4 2.6.1 4.8-.5 7.2 0 2.4.5 3.6 1.6 2.8 3-.8 1.4-5 1.8-9.2 1.7-4.6-.1-8.4-.7-8.2-2.3z" fill="#1b1630" stroke="#3d2a78" stroke-width=".9"/><path d="M6.4 19.5c2.8-.9 7 1 11.2-.3" fill="none" stroke="#38bdf8" stroke-width="1.3" stroke-linecap="round"/><path d="M12 2.4c2.4 3.8 5.6 6.4 5.6 10.2a5.6 5.6 0 0 1-11.2 0C6.4 8.8 9.6 6.2 12 2.4z" fill="#18142b" stroke="#3d2a78" stroke-width="1.1"/><path d="M9 12.4a3.2 3.2 0 0 0 3.4 3.2" fill="none" stroke="#c084fc" stroke-width="1.8" stroke-linecap="round"/><path d="M10.2 8.2C9.3 9.7 8.9 10.8 9 12" fill="none" stroke="#38bdf8" stroke-width="1.4" stroke-linecap="round"/><circle cx="14.2" cy="10.4" r="1.05" fill="#e0f2fe"/><circle cx="19.6" cy="14.5" r="1.25" fill="#3d2a78"/>'},
  drum:{name:'Barrel bomb',short:'two rolling barrels, steer to aim',does:'two explosive barrels, one for each press, rolled back down the road at whoever is behind you. Steer as one goes to swing it to that side; it blows up on a car or a wall it hits, or after 5 seconds, and the blast is the biggest there is',col:'#158f4e',svg:'<path d="M13.5 6.4c.1-2.2 1.7-3 3.3-2.8" fill="none" stroke="#4a433d" stroke-width="1.6" stroke-linecap="round"/><path d="M18.2 1.2l.7 1.8 1.9.1-1.6 1.2.5 1.8L18.2 5l-1.5 1.1.5-1.8-1.6-1.2 1.9-.1z" fill="#ff6b1a"/><circle cx="18.2" cy="3.8" r="1.15" fill="#fff3a1"/><rect x="5.6" y="6.8" width="12.8" height="14.4" rx="1.6" fill="#158f4e"/><rect x="7" y="7.4" width="2.1" height="13.2" rx=".9" fill="#4ade80" opacity=".55"/><rect x="4.6" y="6" width="14.8" height="2.2" rx="1.1" fill="#0f6a39"/><rect x="4.6" y="19.8" width="14.8" height="2.2" rx="1.1" fill="#0f6a39"/><rect x="5.1" y="10" width="13.8" height="1.7" rx=".7" fill="#1f252b"/><rect x="5.1" y="16.3" width="13.8" height="1.7" rx=".7" fill="#1f252b"/><rect x="5.6" y="11.7" width="12.8" height="4.6" fill="#ffd43b"/><path d="M8.6 16.3 10.6 11.7h2l-2 4.6zm4.8 0 2-4.6h2l-2 4.6z" fill="#1f252b"/>'},
  flash:{name:'Flash',short:'dazzles everyone else',does:'dazzles every other car for a few seconds: it flares and its steering wanders, and CPU drivers lift off. Your own view stays clear on a shared screen',col:'#e09800',svg:'<path d="M12 1.2l2.1 7.6 5.3-4.2-4.2 5.3L22.8 12l-7.6 2.1 4.2 5.3-5.3-4.2L12 22.8l-2.1-7.6-5.3 4.2 4.2-5.3L1.2 12l7.6-2.1-4.2-5.3 5.3 4.2z" fill="#d98800"/><path d="M12 3.2l1.5 6.6L20.8 12l-7.3 2.2L12 20.8l-1.5-6.6L3.2 12l7.3-2.2z" fill="#ffe033"/><circle cx="12" cy="12" r="3.4" fill="#fff"/><circle cx="17.8" cy="6.2" r="1.15" fill="#f59e0b"/>'},
  strike:{name:'Airstrike',short:'steer the crosshair, drop a bomb',does:'for players who are out of the round: steer a crosshair over the cars still racing and drop a bomb from above. It reloads after a few seconds',col:'#334155',svg:'<circle cx="12" cy="12" r="8.4" fill="none" stroke="#dc2626" stroke-width="2" stroke-dasharray="8.6 4.595" stroke-dashoffset="-2.3" stroke-linecap="round"/><path d="M12 1.6V5M12 19v3.4M1.6 12H5M19 12h3.4" stroke="#dc2626" stroke-width="2.1" stroke-linecap="round"/><g transform="translate(12 12) scale(1.16)"><path d="M-3.1-5.4h6.2l-1.4 3h-3.4z" fill="#dc2626"/><path d="M-2.9-2.3C-3.5 1.5-2.3 4.7 0 6.2 2.3 4.7 3.5 1.5 2.9-2.3z" fill="#1e293b"/><rect x="-2.7" y="-.8" width="5.4" height="1.2" rx=".4" fill="#facc15"/><circle cx="-.9" cy="1.6" r=".85" fill="#94a3b8"/></g>'},
  shield:{name:'Shield',short:'blocks hits',does:'blocks every weapon for 5 seconds and makes you hard to shove',col:'#2563eb',svg:'<path d="M12 2 20.4 5.2v6c0 5.3-3.7 9.2-8.4 11-4.7-1.8-8.4-5.7-8.4-11v-6z" fill="#1e40af"/><path d="M12 2 3.6 5.2v6c0 5.3 3.7 9.2 8.4 11z" fill="#2563eb"/><path d="M12 4.1 18.4 6.5v4.6c0 4.2-2.9 7.4-6.4 8.9-3.5-1.5-6.4-4.7-6.4-8.9V6.5z" fill="none" stroke="#bfdbfe" stroke-width="1.35"/><path d="M7.6 11.6 11.4 7.8M8.5 14.8 15.4 7.9" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".92"/><path d="M12 18 16.2 13.8" stroke="#93c5fd" stroke-width="1.5" stroke-linecap="round" opacity=".75"/>'}};
const icon=(k,size)=>`<svg class="ic" style="--ic:${ITEMS[k].col}" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" aria-hidden="true">${ITEMS[k].svg}</svg>`;
$('legend').innerHTML='<h3 style="grid-column:1/-1">Weapons and gadgets</h3>'+Object.keys(ITEMS).map(k=>`<div>${icon(k,30)}<span><b>${ITEMS[k].name}</b>: ${ITEMS[k].does}</span></div>`).join('');
const itemKey=c=>c.bot?'':c.src[0]==='k'?keyName(KB[+c.src[2]].keys.item):c.src[0]==='t'?'Item':'X';
// how the item key works for each kind: one a press, while held, or on letting go
const HOWTO={gun:'hold',flame:'hold',oil:'hold',mortar:'press and let go of'};
function showItem(c,k){
  c.tagT=3;
  if(c.tag){ // players on this device get a short call-out saying what it is and which key uses it; other cars just show the icon
    c.tag.innerHTML=icon(k,26)+'<i class="n"></i>'+(c.mine?`<span><b>${ITEMS[k].name}</b>: ${ITEMS[k].short} · ${HOWTO[k]||'press'} <kbd>${itemKey(c)}</kbd></span>`:'');c.tag._n='';c.tag.classList.toggle('open',!!c.mine)}
}
function giveItem(c,k){c.item=k;c.ammo=ammoOf(k);c.used=c.trig=c.cock=false;c.scatAt=-9;c.botItemT=.4+Math.random()*1.6;showItem(c,k);renderChips()}
function makeTags(){
  $('tags').innerHTML='';
  for(const c of cars){
    const mk=cls=>{const e=document.createElement('div');e.className='tag '+cls;e.style.setProperty('--c',CSS[c.slot]);$('tags').appendChild(e);return e};
    c.tag=mk('');c.warn=mk('warn');c.warn.innerHTML=icon('missile',20)+'<b>Incoming!</b>';
    c.edge=mk('edge');
    c.pin=mk('pin');c.pin.innerHTML=shapeIcon(c.slot,16);
  }
}
function renderChips(){
  // classic: points toward the win. battle: crashes left, or the score and a clock in a timed match
  // Retro Motorsport Pit-Board plaques with race numbers, seat shapes, car thumbs, LED bars & held item badge
  const pips=(on,n)=>`<span class="pips${n>6?' many':''}">${Array.from({length:n},(_,i)=>`<i class="pip${i<on?' on':''}"></i>`).join('')}</span>`;
  if(trial){$('chips').innerHTML=trialChips();return}
  const tally=c=>practice?'':cupOn?`<span class="pts">${c.score} pts</span>`:battle?(battleWin==='lives'?pips(Math.max(0,LIVES-c.crashes),LIVES):`<span class="pts">${c.score} pts</span>`):pips(c.points,tugWin());
  $('chips').innerHTML=cars.map(c=>`<div class="chip${c.alive?'':' out'}" style="--c:${CSS[c.slot]}" title="${NAMES[c.slot]} · ${c.spec.name} · ${ctl(c)}"><div class="chip-in"><span class="num">0${c.slot+1}</span><img class="car" alt="${c.spec.name}" src="${carThumb(c.spec.id,c.slot)}">${shapeIcon(c.slot,12)}<div class="meta"><div class="head"><b>${NAMES[c.slot]}</b>${c.alive?'':'<span class="dnf">DNF</span>'}</div>${tally(c)}</div>${c.item||c.strike?`<span class="itm" title="${ITEMS[c.item||'strike'].name}">${icon(c.item||'strike',24)}</span>`:''}</div></div>`).join('')+
    (battle&&battleWin!=='lives'?'<div class="chip clock"><span class="chip-in" id="clock"></span></div>':'')+
    (cupOn&&cupInfo?`<div class="chip clock" title="Track ${cupInfo[0]+1} of ${cupInfo[1]}, round ${cupInfo[2]+1} of ${GP_ROUNDS}"><span class="chip-in">${cupInfo[0]+1}/${cupInfo[1]} · round ${cupInfo[2]+1}</span></div>`:'');
  for(const v of views)if(v.el&&v.car)v.el.classList.toggle('out',!v.car.alive);
}
// the big centre text; each new line bounces in, the countdown numbers hardest
function say(big,small){const b=$('big');
  if(b.textContent!==big){b.textContent=big;const cd=/^[1-9]$|^GO!$/.test(big);b.dataset.n=cd?big:'';
    b.classList.remove('bump','land');if(big){void b.offsetWidth;b.classList.add(cd?'bump':'land')}}
  $('small').textContent=small}
let toastT=0;function toast(t,css){const e=$('toast');e.textContent=t;e.style.color=css;e.style.opacity=1;toastT=1.6}
// The knockout call-out: three big lines across the screen when a car is out of the round (in battle: out of the match).
// Who sent it off, the name of the car in its own colour, and how it went. why: 0 left behind, 1 off the edge,
// 2 out of lives. by: the seat of the car that knocked it off the road, or -1. A second knockout takes the place of the first.
const KOCALL={t:1.7,why:['Left behind','Off the edge','Out of lives']};
let koT=0;
function koCall(slot,why=0,by=-1){
  if(!NAMES[slot])return;const e=$('ko'),[top,name,how]=e.children,did=NAMES[by]&&by!==slot;
  top.textContent=did?NAMES[by]+' takes out':'Out!';name.textContent=NAMES[slot];how.textContent=KOCALL.why[why]||KOCALL.why[0];
  e.style.setProperty('--c',CSS[slot]);e.style.setProperty('--by',did?CSS[by]:CSS[slot]);
  e.classList.remove('on');void e.offsetWidth;e.classList.add('on');koT=KOCALL.t; // off and on again restarts the throw
}

