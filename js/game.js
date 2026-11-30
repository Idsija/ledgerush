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

function newBody(o){return Object.assign({x:0,z:0,y:0,gy:0,vx:0,vz:0,vy:0,h:0,w:0,yr:0,load:0,idx:0,rel:0,lap:0,prog:0,falling:false,fallT:0,crashed:false,crashT:0,alive:true,spin:[0,0,0],knockT:0,shieldT:0,springT:0,gunN:0,gunT:0,overRoad:true},o)}
function place(b,i,f,lap){
  i=((i%N)+N)%N;
  Object.assign(b,{x:PX[i]+NX[i]*f*HW[i],z:PZ[i]+NZ[i]*f*HW[i],y:PY[i],gy:PY[i],vx:0,vz:0,vy:0,w:0,yr:0,load:0,h:Math.atan2(TX[i],TZ[i]),idx:i,safe:i,falling:false,fallT:0,crashed:false,crashT:0,scored:false,alive:true,overRoad:true,
    steer:0,slip:0,vf:0,vr:0,stuck:0,rev:0,charge:0,chargeHold:0,boostT:0,slickT:0,shieldT:0,springT:0,gunN:0,gunT:0,hookT:0,hook:null,knockT:0,skL:null,skR:null,left:0,off:false,tip:0,tipV:0,tipMax:0,leanR:0,leanF:0,hitBy:null,hitAt:0,fellBy:null,wpnAt:-9,wpnK:null,wpnBy:null,offAt:null,blindAt:null,blindBy:null});
  b.rel=((i-lastBase)%N+N)%N;b.lap=lap!==undefined?lap:(b.rel>N/2?-1:0);b.prog=b.lap*N+b.rel;
  b.mesh.root.visible=true;b.mesh.root.rotation.set(0,b.h,0);resetLook(b);
}
// the see-through look of the time trial ghost car
function setPhased(b,on){
  const m=b.mesh;if(!m||!m.rig||m.phased===on)return;
  m.phased=on;const gm=ghostMats[b.slot|0]||ghostMats[0];
  m.rig.traverse(o=>{if(o.isMesh&&o.userData.mat){o.material=on?gm:o.userData.mat;o.castShadow=!on}});
}
// the look of a car on the road (upright, full size, no scorch or flames) and of a wreck on the mat
function resetLook(b){
  const m=b.mesh;m.root.scale.set(1,1,1);b.inWater=false;if(m.panels){undentCar(m);m.jolt=0}
  if(m.rig){m.rig.rotation.set(0,0,0);m.rig.scale.set(1,1,1);m.contact.visible=true;m.contact.position.y=.055;m.contact.scale.setScalar(1);m.scorch.visible=false;m.flames.group.visible=false;m.ripple.visible=false;m.spring.visible=false}
}
function wreckLook(b){
  const m=b.mesh,wet=groundAt(b.x,b.z).water;b.inWater=wet;
  if(m.rig){m.rig.rotation.set(0,0,0);m.contact.visible=false;m.spring.visible=false;m.scorch.visible=!wet;m.flames.group.visible=!wet;m.ripple.visible=wet}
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
  const count=Math.max(6,Math.round(N/GEM.every));
  for(let k=0;k<count;k++){const i=Math.floor((k+.5)/count*N),two=k%3===0;let first=null;
    for(const f of two?[-.42,.42]:[k%2?.3:-.3]){
      const x=PX[i]+NX[i]*f*HW[i],z=PZ[i]+NZ[i]*f*HW[i];
      if(nearCrossing(x,z,14))continue;
      const p={i,x,y:PY[i],z,hx:x,hz:z,t:0,k:null,mesh:null,twin:first};if(first)first.twin=p;else first=p; // a pair side by side offers two different power-ups
      setPickup(p,rollPickup(p));pickups.push(p);
    }}
  for(const p of pickups)p.mesh.position.set(p.x,p.y+1.6,p.z);
  for(const b of crates)place(b,b.home[0],b.home[1]);
}
function clearItems(){
  for(const h of hazards)scene.remove(h.mesh);for(const p of missiles)scene.remove(p.mesh);
  for(const s of shots)scene.remove(s.mesh);for(const m of mortars){scene.remove(m.mesh);scene.remove(m.mark)}
  for(const c of cars){c.gunN=0;c.hookT=0;c.hook=null}
  hazards=[];missiles=[];shots=[];mortars=[];arsenalClear();
}
let curTrack=null;
function setTrack(T){curTrack=T;seaY=trackMeta(T).sea??null;refreshSurface();placeWater();buildTrack(T);lastBase=0;setupProps();clearItems();clearSkids();netTrackChanged()}
function rollTrack(){
  trackId=trackMode;
  if(trackMode==='random'){trackSeed=1+Math.floor(Math.random()*99999);const T=randomTrack(trackSeed);if(T){setTrack(T);return}}
  trackSeed=0;setTrack(sampleLoop(TRACKS[trackMode]||TRACKS.classic));
}

// the two toy arenas, Playroom and Wooden Playset (js/wood.js); Day, Night and Winter are on the Theme button
function updateArenaBtns(){
  const guest=net.role==='guest';
  for(const b of document.querySelectorAll('#arenaBtns button[data-arena]')){
    const on=b.dataset.arena===themeId;
    b.classList.toggle('on',on);b.setAttribute('aria-pressed',on);b.disabled=guest;
  }
}
function drawArenaThumbs(){
  const drawPlayroom=g=>{
    const W=180,H=76;
    g.fillStyle='#cfa06b';g.fillRect(0,0,W,H);
    g.fillStyle='rgba(92,52,18,.22)';for(let y=0;y<H;y+=11)g.fillRect(0,y,W,1.2);
    g.fillStyle='#eadfb9';g.fillRect(14,8,152,60);
    g.fillStyle='#6fb359';g.fillRect(18,12,144,52);
    g.strokeStyle='#868c94';g.lineWidth=6;g.beginPath();g.moveTo(20,50);g.lineTo(158,50);g.stroke();
    g.strokeStyle='#eaf4fb';g.lineWidth=14;g.beginPath();g.moveTo(126,10);g.bezierCurveTo(116,32,140,48,132,68);g.stroke();
    g.strokeStyle='#2b7cd4';g.lineWidth=10;g.beginPath();g.moveTo(126,10);g.bezierCurveTo(116,32,140,48,132,68);g.stroke();
    for(const[x,y,w,h,c]of[[24,18,16,9,'#e03b2e'],[26,27,14,8,'#f2c124'],[142,20,16,9,'#2b6de0'],[36,49,14,8,'#2ea84b']]){
      g.fillStyle=c;g.fillRect(x,y,w,h);g.fillStyle='rgba(255,255,255,.32)';g.fillRect(x,y,w,2);
      g.fillStyle=c;for(let s=2;s<w-2;s+=5)g.fillRect(x+s,y-2,3,2);
    }
    for(const[tx,ty,s]of[[54,24,.9],[152,48,.85],[18,52,.78]]){
      g.fillStyle='#6e4220';g.fillRect(tx-1.5*s,ty+3*s,3*s,4*s);
      g.fillStyle='#2a943c';g.beginPath();g.moveTo(tx,ty-9*s);g.lineTo(tx+6*s,ty+4*s);g.lineTo(tx-6*s,ty+4*s);g.fill();
    }
    g.lineCap='round';
    g.strokeStyle='rgba(0,0,0,.3)';g.lineWidth=22;g.beginPath();g.moveTo(-6,54);g.bezierCurveTo(46,14,116,14,186,48);g.stroke();
    g.strokeStyle='#f2701c';g.lineWidth=20;g.beginPath();g.moveTo(-6,50);g.bezierCurveTo(46,10,116,10,186,44);g.stroke();
    g.strokeStyle='#353b43';g.lineWidth=14;g.beginPath();g.moveTo(-6,50);g.bezierCurveTo(46,10,116,10,186,44);g.stroke();
    g.setLineDash([6,5]);g.strokeStyle='#f6efe0';g.lineWidth=1.6;g.beginPath();g.moveTo(-6,50);g.bezierCurveTo(46,10,116,10,186,44);g.stroke();
    g.setLineDash([]);
    g.strokeStyle='#2f72e0';g.lineWidth=2.6;g.beginPath();g.moveTo(46,18);g.quadraticCurveTo(86,9,124,18);g.stroke();
    g.fillStyle='#e23b2e';g.fillRect(62,21,12,7);g.fillStyle='#fff';g.fillRect(64,23,8,2);
    g.fillStyle='#2f6fe0';g.fillRect(98,22,12,7);g.fillStyle='#fff';g.fillRect(100,24,8,2);
  };
  const drawWood=g=>{
    const W=180,H=76;
    const sky=g.createLinearGradient(0,0,0,H);sky.addColorStop(0,'#a7c8dc');sky.addColorStop(.55,'#e9dcc2');sky.addColorStop(1,'#6b965a');
    g.fillStyle=sky;g.fillRect(0,0,W,H);
    const step=(y,cTop,cPly)=>{g.fillStyle=cPly;g.fillRect(0,y+4,W,H-y);g.fillStyle=cTop;g.beginPath();g.moveTo(0,y+4);g.quadraticCurveTo(50,y-6,100,y+4);g.quadraticCurveTo(145,y+11,W,y);g.lineTo(W,H);g.lineTo(0,H);g.fill()};
    step(22,'#88b06f','#d8b07b');step(36,'#6d995c','#c89b62');step(50,'#57824d','#d8b07b');
    g.strokeStyle='#37a6d1';g.lineWidth=18;g.beginPath();g.moveTo(118,16);g.bezierCurveTo(106,36,136,52,124,80);g.stroke();
    g.strokeStyle='rgba(255,255,255,.45)';g.lineWidth=1.5;g.beginPath();g.moveTo(114,22);g.bezierCurveTo(106,38,130,52,122,74);g.stroke();
    for(const[tx,ty,s]of[[24,22,.9],[36,26,.8],[156,22,.95],[144,30,.78],[28,54,.85]]){
      g.fillStyle='#dcb47e';g.fillRect(tx-1.5*s,ty+4*s,3*s,5*s);
      g.fillStyle='#2f613b';g.beginPath();g.moveTo(tx,ty-8*s);g.lineTo(tx+6*s,ty+5*s);g.lineTo(tx-6*s,ty+5*s);g.fill();
    }
    g.fillStyle='#b8382c';g.fillRect(142,35,14,10);g.fillStyle='#2a3038';g.beginPath();g.moveTo(140,36);g.lineTo(149,28);g.lineTo(158,36);g.fill();
    g.strokeStyle='#c79960';g.lineWidth=3.5;for(const x of[42,88,134]){g.beginPath();g.moveTo(x,34);g.lineTo(x,64);g.stroke()}
    g.lineCap='round';
    g.strokeStyle='rgba(0,0,0,.28)';g.lineWidth=22;g.beginPath();g.moveTo(-6,52);g.bezierCurveTo(48,16,116,16,186,46);g.stroke();
    g.strokeStyle='#dcb47e';g.lineWidth=20;g.beginPath();g.moveTo(-6,48);g.bezierCurveTo(48,12,116,12,186,42);g.stroke();
    g.strokeStyle='#323840';g.lineWidth=14;g.beginPath();g.moveTo(-6,48);g.bezierCurveTo(48,12,116,12,186,42);g.stroke();
    g.setLineDash([6,5]);g.strokeStyle='#f6efe0';g.lineWidth=1.6;g.beginPath();g.moveTo(-6,48);g.bezierCurveTo(48,12,116,12,186,42);g.stroke();
    g.setLineDash([]);
    g.fillStyle='#e23b2e';g.fillRect(68,21,12,7);g.fillStyle='#f7d21c';g.fillRect(102,24,12,7);
  };
  for(const b of document.querySelectorAll('#arenaBtns button[data-arena]')){
    const cv=b.querySelector('canvas');if(!cv)continue;
    const g=cv.getContext('2d');
    if(b.dataset.arena==='playroom')drawPlayroom(g);else drawWood(g);
  }
}

const STEERICON={turn:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M3.5 10h17M12 12v9"/></svg>',
  point:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18M3 12h18M12 3l-3 3m3-3 3 3M21 12l-3-3m3 3-3 3"/></svg>'};
// card stats, from the car table: each bar is 1 to 5 relative to the other cars
const ASSISTTIP='For new players: eases your car away from open edges, and bounces you back onto the road if you slide off anyway';
const STATROWS=[['SPD','Top speed','maxV'],['PKP','Pickup','accel'],['TRN','Turning','turn'],['WGT','Weight','mass'],['DRF','Drift boost','boost']];
const statPips=(key,v)=>{const vs=SPECS.map(S=>S[key]),lo=Math.min(...vs),hi=Math.max(...vs);return 1+Math.round((v-lo)/((hi-lo)||1)*4)};
const whoTag=src=>isCpu(src)?'CPU':src[0]==='k'?kbShort(KB[+src[2]]):src[0]==='g'?'Pad '+(+src[2]+1):src[0]==='t'?'Touch':srcLabel(src).replace(' · keyboard','').replace(' · gamepad',' pad').replace(' · touch',' touch');
function renderSlots(){
  const guest=net.role==='guest';
  if(net.role&&gameMode==='trial')gameMode='race'; // a time trial is for one device
  const solo=gameMode==='trial',gp=gameMode==='cup',tjoin=TOUCH.on&&!slots.some(s=>s.src==='tc0'&&(!guest||s.own));let tfirst=tjoin;
  $('slots').innerHTML=[0,1,2,3].map(k=>{const s=slots[k];
    if(!s){const tb=tfirst?`<button class="go tjoin" data-a="touch" data-k="${k}">Tap to join</button>`:'';tfirst=false;
      return`<div class="slot empty" style="--c:${CSS[k]}"><span class="bay-num">BAY 0${k+1}</span><b>${NAMES[k]}</b>${tb}${TOUCH.on?'':'<span>Press any key or <kbd>A</kbd> on pad</span>'}${guest||solo?'':`<button class="addcpu" data-a="cpu" data-k="${k}">+ Add CPU</button>`}</div>`}
    // a guest device only edits its own seats; the host edits local seats and can remove anyone
    const S=SPECS[s.car],cpu=isCpu(s.src),mine=guest?!!s.own:!isNet(s.src),pt=s.mode==='point',
      steer=STEERICON[pt?'point':'turn']+(pt?'Point the way':'Classic steering'),stTip=pt?'Hold the direction on screen you want to go':'Turn from the car’s own point of view';
    return`<div class="slot" style="--c:${CSS[k]}"><div class="top"><span class="bay-num">0${k+1}</span><b>${shapeIcon(k,14)}${NAMES[k]}</b><span class="who">${whoTag(s.src)}</span>${mine||!guest?`<button class="x" data-a="leave" data-k="${k}" aria-label="Remove ${NAMES[k]}">×</button>`:''}</div>
      <div class="mid"><canvas data-k="${k}" width="192" height="120" role="img" aria-label="${NAMES[k]} ${S.name}" title="${S.blurb}"></canvas>
      <div class="info"><div class="pick">${mine?`<button class="mini" data-a="prev" data-k="${k}" aria-label="Previous car">◀</button>`:''}<strong title="${S.blurb}">${S.name}</strong>${mine?`<button class="mini" data-a="next" data-k="${k}" aria-label="Next car">▶</button>`:''}</div>
      <div class="stats">${STATROWS.map(([short,full,key])=>{const v=statPips(key,S[key]);return`<span title="${full}">${short}</span><span class="bar" aria-label="${full} ${v} of 5">${[1,2,3,4,5].map(i=>`<i${i<=v?' class="on"':''}></i>`).join('')}</span>`}).join('')}</div></div></div>
      ${cpu?'':`<div class="opts">${mine?`<button class="mini steer" data-a="mode" data-k="${k}" title="${stTip}">${steer}</button>`:`<span class="steer mini" title="${stTip}">${steer}</span>`}${mine?`<button class="mini assist${s.assist?' on':''}" data-a="assist" data-k="${k}" aria-pressed="${!!s.assist}" aria-label="Assist ${s.assist?'on':'off'}" title="${ASSISTTIP}">Assist</button>`:s.assist?`<span class="assist mini on" title="${ASSISTTIP}">Assist</span>`:''}</div>`}</div>`}).join('');
  updateArenaBtns();
  $('gmode').innerHTML='<small>Mode</small><span>'+MODENAME[gameMode]+'</span>';
  $('bwin').innerHTML='<small>Win by</small><span>'+winName(battleWin)+'</span>';$('bwin').hidden=gameMode!=='battle';
  {const tt=gameMode==='trial'; // a time trial runs on the standard rules
    $('handb').innerHTML='<small>Handling</small><span>'+HANDLINGS[handId].name+'</span>';$('handb').hidden=tt;
    $('handb').title='Grip: cars hold the road. Loose: rally handling, cars slide through every bend and shoves carry further';
    $('jumpb').innerHTML='<small>Jumps</small><span>'+JUMPSETS[jumpId].name+'</span>';$('jumpb').hidden=tt;
    $('jumpb').title='Normal, or Floaty: cars hang in the air longer and fly further off humps and ledges';
    $('extrab').innerHTML='<small>Extras</small><span>'+EXTRASETS[extraId].name+'</span>';$('extrab').hidden=tt||gameMode==='battle'||gameMode==='practice';
    $('extrab').title='Off: classic rules as in the Mashed games. On: late in a round the view closes in, so somebody has to drop out'}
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
    'Classic: one shared screen. Stay on the road and on screen. The last car takes a point, the first out loses one. First to '+WIN+' wins.';
  const layouts=KB.map(m=>`<kbd>${kbKeys(m,' ')}</kbd>`).join(' ');
  $('howto').innerHTML=`<p><b>Join:</b> press any of your keys (${layouts}) or <kbd>A</kbd> on a gamepad. On your card, left and right pick a car, down switches steering, up turns Assist on or off (it bounces new players back onto the road when they slide off an edge) and your drift key leaves.</p>`+
    `<p><b>Start:</b> `+(guest?'the host starts the race and picks the mode and the track.':'<kbd>Enter</kbd> or <kbd>Space</kbd> starts, <kbd>C</kbd> adds a CPU car, <kbd>Esc</kbd> comes back to the lobby.')+`</p>`+
    `<p><b>Modes:</b> Classic is one shared screen: fall off the road or drop ${10/CAM.gap} car lengths behind the leader and you are out; a badge on your car shows the metres you have left. Points are a tug of war: everyone starts on ${TUG.start}, the last car left takes a point and the first car out loses one, and the first to ${WIN} wins. After ${TUG.end/60} minutes the end game starts and nobody loses points any more. Battle gives everyone their own view: knock the others off the road, `+(battleWin==='lives'?LIVES+' crashes and you are out.':'and when the clock runs out the best score wins (+1 for a knock-off, −1 each time you fall).')+` Grand Prix is a cup of three or four tracks with ${GP_ROUNDS} classic knockout rounds on each: every round you score a point for each car you outlast, and the most points after the last track wins the cup. Time trial is you alone against the clock and a ghost of your best lap in that car on that track; your item key starts the lap again. Practice has no eliminations.</p>`+
    `<p><b>Arenas &amp; Themes:</b> Switch live between Playroom and Wooden Playset (Day, Night or Winter) in Race Control. Themes change how the world looks, never how the cars handle.</p>`+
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
$('arenaBtns').onclick=e=>{const b=e.target.closest('button[data-arena]');if(!b||net.role==='guest')return;setTheme(b.dataset.arena);renderSlots()};
$('nopen').onclick=()=>{const b=$('nopen'),on=b.getAttribute('aria-expanded')!=='true';b.setAttribute('aria-expanded',on);$('netbox').hidden=!on};
$('start').onclick=()=>quickStart();
$('gmode').onclick=()=>{do gameMode=MODES[(MODES.indexOf(gameMode)+1)%MODES.length];while(net.role&&gameMode==='trial');store.set('lr2-mode',gameMode);renderSlots()};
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
  cars=slots.map((s,k)=>{if(solo&&s!==solo)return null;const S=SPECS[s.car];
    return newBody({spec:S,m:S.mass,I:S.mass*1.6,circles:[-S.len,S.len],cr:S.rad,reach:S.len+S.rad,rr:S.rad+.2,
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
  applyRules(trial);
  if(trial?!slots.some(s=>!isCpu(s.src)&&!isNet(s.src)):!practice&&slots.length<2)return;
  if(cupOn){cupClear();cupBegin()}
  else if(rematch&&trackMode==='random'&&!trial)rollTrack(); // a time trial keeps its random track, and with it the ghost
  makeCars();matchT=0;
  if(!cupOn&&!battle&&!practice&&!trial)for(const c of cars)c.points=TUG.start;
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
  base=wrapI(base);
  if(base&&!trial)base=calmGrid(base);
  for(let k=0;k<40&&[0,5,10,15].some(d=>CROSS[wrapI(base-d*(START.row*(START.stagger?1.5:1))/15)]);k++)base=wrapI(base+2);
  lastBase=base;const r=START.row,st=START.stagger?r/2:0,spots=[[base,-.4],[base-st,.4],[base-r,-.4],[base-r-st,.4]];
  const order=[0,1,2,3].sort(()=>Math.random()-.5);
  cars.forEach((c,k)=>{if(trial)place(c,base,0,0);else place(c,spots[order[k]][0],spots[order[k]][1]);c.gridH=c.h;c.assistT=0;c.item=null;c.itemPrev=false;c.cupOut=false;c.tugDone=false;c.tugD=0});
  roundTime=0;for(const c of cars)runReset(c);
  for(const b of crates){const d=((b.home[0]-base)%N+N)%N;place(b,b.home[0],b.home[1]);b.h=0;b.mesh.root.rotation.set(0,0,0);
    if(d>N-20||d<40||trial){b.alive=false;b.mesh.root.visible=false}} // a time trial has the road to itself
  for(const p of pickups){const d=((p.i-base)%N+N)%N;p.x=p.hx;p.z=p.hz;p.t=d>N-15||d<22?4:0;setPickup(p,rollPickup(p));if(trial){p.t=1e9;p.mesh.visible=false}}
  clearItems();
  leader=cars[0];
  base=wrapI(base);camT.set(PX[base]+TX[base]*8,PY[base],PZ[base]+TZ[base]*8);camD=zoomDist(CAM.solo);camWin=0;camYaw=gridYaw(base);
  for(const v of views)if(v.car){v.t.set(v.car.x,v.car.gy,v.car.z);v.yaw=v.car.h}
  roundTime=0;timer=3;state='countdown';renderChips();
}
// every power-up has its own icon and its own colour (no two alike), used on the pickups on the road, in the Help legend,
// the score chips and the tag above the car.
// The order is the order the network sends them in.
const ITEMS={
  hook:{name:'Grapple',short:'reel in the car ahead',does:'hooks the nearest car ahead on the road and reels you in toward it, dragging it back a little. Catch up, or close in for a shove',col:'#0c8fb0',svg:'<path d="M9 3.5v10.5a4.2 4.2 0 0 1-8.4 0" fill="none" stroke-width="2.6" stroke-linecap="round"/><path d="M.6 14 3.4 11" fill="none" stroke-width="2.4" stroke-linecap="round"/><circle cx="9" cy="3.5" r="2.4"/><path d="M11.5 3.5h11" fill="none" stroke-width="2" stroke-dasharray="2.4 1.8" stroke-linecap="round"/>'},
  gun:{name:'Rattler',short:'machine gun, laser sight',does:'machine gun: a long stream of about 50 rounds straight ahead. Its laser sight turns red when it locks on, and the stream bends toward a locked car. Every hit shoves and twists the car, so it is hard to steer under fire; rounds also set off mines and shoot down missiles',col:'#8a5a2b',svg:'<rect x="1.5" y="8.5" width="11" height="7" rx="1.6"/><rect x="11.5" y="9.6" width="6.5" height="1.8"/><rect x="11.5" y="12.6" width="6.5" height="1.8"/><circle cx="20.6" cy="10.5" r="1.3"/><circle cx="20.6" cy="13.5" r="1.3"/>'},
  missile:{name:'Seeker',short:'homing missile, laser lock',does:'homing missile: its laser sight is green until a car ahead is in it, then red. Fire on a lock and it hunts that car; without one it follows the road to the leader (in battle, the nearest rival). A big blast on the first car it touches. Swerve late, or shoot it down',col:'#7048e8',svg:'<path d="M20.5 3.5c-4.5.3-8 2.6-11 6.5l4.5 4.5c3.9-3 6.2-6.5 6.5-11z"/><path d="M9.5 10 5 10.5 3 13l4 .5zM14 14.5l-.5 4.5-2.5 2-.5-4z"/><path d="M7.6 16.4 3.5 20.5" stroke="#ff8a1f" stroke-width="2.6" stroke-linecap="round" fill="none"/>'},
  mortar:{name:'Mortar',short:'three lobbed shells',does:'lobs three shells, one after another, at the car ahead (or down the road). Each red ring shows where a shell will land a moment later. Hard to aim, but a direct hit throws a car right off the road',col:'#6b8e23',svg:'<path d="M3 19.5C5 10.5 11 6 19 6" fill="none" stroke-width="2" stroke-dasharray="2.6 2.2" stroke-linecap="round"/><circle cx="18.5" cy="6.5" r="3.4"/><circle cx="12.5" cy="4" r="2"/><circle cx="21.5" cy="12" r="1.7"/><rect x="1.5" y="17" width="8" height="4.5" rx="1.2"/>'},
  scatter:{name:'Scattergun',short:'three side blasts',does:'shotgun with three shells, one per press: each blasts out of both sides of your car at once, so it can hit two rivals. Throws them out toward the edge, harder each time you hit the same car again quickly; light cars fly into the air',col:'#d6336c',svg:'<rect x="8.5" y="3" width="7" height="18" rx="1.6"/><path d="M8 12 1.5 6.5M8 12H1M8 12 1.5 17.5M16 12l6.5-5.5M16 12h7M16 12l6.5 5.5" fill="none" stroke-width="2.2" stroke-linecap="round"/>'},
  flame:{name:'Flamethrower',short:'fire out of the back',does:'shoots fire out of the back of your car for a couple of seconds and pushes you along a little faster. Cars in the fire slow down, twist and get scorched',col:'#f76707',svg:'<path d="M12.5 2c.6 3.6 6 6.2 6 12.3A6.5 6.5 0 0 1 5.5 14.6c0-2.9 1.6-4.7 2.9-6.4.1 2.4 1 3.7 2.3 4.1-.7-3.7.4-7.5 1.8-10.3z"/><path d="M12 21.5a3 3 0 0 1-3-3c0-1.8 1.6-3 2.4-4.6.7 1.7 3.6 2.6 3.6 4.6a3 3 0 0 1-3 3z" fill="#ffd43b"/>'},
  mine:{name:'Mines',short:'three blast traps',does:'drops three mines behind you, one after another, spread across the road. Each arms after a second (its red light comes on) and blows up under the next car that touches it',col:'#d62828',svg:'<circle cx="12" cy="12" r="6.5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.2 2.2M16.9 16.9l2.2 2.2M19.1 4.9l-2.2 2.2M7.1 16.9l-2.2 2.2" fill="none" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="12" r="2.2" fill="#ff2a1a"/>'},
  oil:{name:'Oil slick',short:'trail behind you',does:'leaves a trail of oil behind you; a car that drives over it loses its grip for a moment and spins',col:'#1b1830',svg:'<path d="M12 2.5c2 3.5 5.5 6 5.5 10a5.5 5.5 0 0 1-11 0c0-4 3.5-6.5 5.5-10z"/><ellipse cx="12" cy="21" rx="9" ry="1.8"/><path d="M9.4 13.2a2.9 2.9 0 0 0 2.6 3" stroke="#9b8cff" stroke-width="1.6" fill="none" stroke-linecap="round"/>'},
  drum:{name:'Barrel bomb',short:'two rolling barrels, steer to aim',does:'rolls two explosive barrels back down the road at whoever is behind you. Steer while they go to swing them to that side; each blows up on a car it hits, or after a few seconds',col:'#2b9348',svg:'<rect x="5.5" y="4" width="13" height="17" rx="2.6"/><path d="M5.5 9h13M5.5 16h13" stroke="#2b2622" stroke-width="1.8" fill="none"/><path d="M8.5 12.5h7" stroke="#ffd43b" stroke-width="2.2" fill="none"/><path d="M14 4V1.5M14 1.5l3 1" fill="none" stroke-width="1.6" stroke-linecap="round"/>'},
  flash:{name:'Flash',short:'dazzles everyone else',does:'dazzles every other car for a few seconds: it flares and its steering wanders, and CPU drivers lift off. Your own view stays clear on a shared screen',col:'#f2c200',svg:'<path d="M12 1.5l2.3 5.4 5.6-2.1-2.1 5.6 5.4 2.3-5.4 2.3 2.1 5.6-5.6-2.1L12 23l-2.3-5.5-5.6 2.1 2.1-5.6L.8 11.7l5.4-2.3-2.1-5.6 5.6 2.1z"/><circle cx="12" cy="11.7" r="3.6" fill="#fff8db"/>'},
  strike:{name:'Airstrike',short:'steer the crosshair, drop a bomb',does:'for players who are out of the round: steer a crosshair over the cars still racing and drop a bomb from above. It reloads after a few seconds',col:'#0b7285',svg:'<circle cx="12" cy="12" r="8" fill="none" stroke-width="2.4"/><path d="M12 1v6.5M12 16.5V23M1 12h6.5M16.5 12H23" fill="none" stroke-width="2.4" stroke-linecap="round"/><circle cx="12" cy="12" r="2.4"/>'},
  shield:{name:'Shield',short:'blocks hits',does:'blocks every weapon for 5 seconds and makes you hard to shove',col:'#2f6fe0',svg:'<path d="M12 2 20 5v6c0 5-3.500 9-8 11-4.500-2-8-6-8-11V5z"/><path d="M12 6.500v11M7.500 11.500h9" stroke="#fff" stroke-width="2.200" fill="none"/>'}};
const icon=(k,size)=>`<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="${ITEMS[k].col}" stroke="${ITEMS[k].col}" stroke-width="0" aria-hidden="true">${ITEMS[k].svg}</svg>`;
$('legend').innerHTML='<h3 style="grid-column:1/-1">Weapons and gadgets</h3>'+Object.keys(ITEMS).map(k=>`<div>${icon(k,20)}<span><b>${ITEMS[k].name}</b>: ${ITEMS[k].does}</span></div>`).join('');
const itemKey=c=>c.bot?'':c.src[0]==='k'?keyName(KB[+c.src[2]].keys.item):c.src[0]==='t'?'Item':'X';
function showItem(c,k){
  c.tagT=3;
  if(c.tag){ // players on this device get a short call-out saying what it is and which key uses it; other cars just show the icon
    c.tag.innerHTML=icon(k,22)+(c.mine?`<span><b>${ITEMS[k].name}</b>: ${ITEMS[k].short} · press <kbd>${itemKey(c)}</kbd></span>`:'');c.tag.classList.toggle('open',!!c.mine)}
}
function giveItem(c,k){c.item=k;c.scatN=0;c.scatAt=-9;c.botItemT=.4+Math.random()*1.6;showItem(c,k);renderChips()}
function makeTags(){
  $('tags').innerHTML='';
  for(const c of cars){
    const mk=cls=>{const e=document.createElement('div');e.className='tag '+cls;e.style.setProperty('--c',CSS[c.slot]);$('tags').appendChild(e);return e};
    c.tag=mk('');c.warn=mk('warn');c.warn.innerHTML=icon('missile',16)+'<b>Incoming!</b>';
    c.edge=mk('edge');
    c.pin=mk('pin');c.pin.innerHTML=shapeIcon(c.slot,16);
  }
}
function renderChips(){
  // classic: points toward the win. battle: crashes left, or the score and a clock in a timed match
  // Retro Motorsport Pit-Board plaques with race numbers, seat shapes, car thumbs, LED bars & held item badge
  const pips=(on,n)=>`<span class="pips${n>6?' many':''}">${Array.from({length:n},(_,i)=>`<i class="pip${i<on?' on':''}"></i>`).join('')}</span>`;
  if(trial){$('chips').innerHTML=trialChips();return}
  const tally=c=>practice?'':cupOn?`<span class="pts">${c.score} pts</span>`:battle?(battleWin==='lives'?pips(Math.max(0,LIVES-c.crashes),LIVES):`<span class="pts">${c.score} pts</span>`):pips(c.points,WIN);
  $('chips').innerHTML=cars.map(c=>`<div class="chip${c.alive?'':' out'}" style="--c:${CSS[c.slot]}" title="${NAMES[c.slot]} · ${c.spec.name} · ${ctl(c)}"><div class="chip-in"><span class="num">0${c.slot+1}</span><img class="car" alt="${c.spec.name}" src="${carThumb(c.spec.id,c.slot)}">${shapeIcon(c.slot,12)}<div class="meta"><div class="head"><b>${NAMES[c.slot]}</b>${c.alive?'':'<span class="dnf">DNF</span>'}</div>${tally(c)}</div>${c.item||c.strike?`<span class="itm" title="${ITEMS[c.item||'strike'].name}">${icon(c.item||'strike',14)}</span>`:''}</div></div>`).join('')+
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

