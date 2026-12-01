// Ledge Rush · Round flow: the shared camera in classic, eliminations, respawns and the fixed-step update.
// ================= round flow =================
const DEG=Math.PI/180;let HALF_FOV=CAM.fov/2*DEG;
// The lens (the Lens button in the lobby). Long, which the game starts with, is a 36 degree lens from farther away, as
// folio-2025 frames its world: it frames the same stretch of road at the point the view aims at as Wide, the 54 degree
// lens the game first had, but the picture is flatter, like a model seen from across the room, cars and scenery keep
// more of their size toward the top of the screen, and less of the road far ahead is in view. LENS.k: how much farther
// away the camera stands (the lobby and the podium stand back by as much). Each device picks its own; who is out is
// decided by distance (outAt below), never by the picture.
const LENSES={wide:{name:'Wide',fov:CAM.fov},long:{name:'Long',fov:36}},LENS={id:'long',k:1};
function setLens(id){if(!LENSES[id])id='long';LENS.id=id;const f=LENSES[id].fov;LENS.k=Math.tan(CAM.fov/2*DEG)/Math.tan(f/2*DEG);HALF_FOV=f/2*DEG;
  camera.fov=f;camera.updateProjectionMatrix();const b=$('lensb');if(b)b.textContent='Lens: '+LENSES[id].name}
// zoom (0 to 10) to camera distance in metres and back, and the tilt that goes with a distance (CAM in js/core.js)
const zoomDist=z=>(3.95+.05*z)*(1+z/4)*CAM.len*CAM.lens,
  zoomOf=D=>clamp((Math.sqrt(1.0375*1.0375-.05*(3.95-D/(CAM.len*CAM.lens)))-1.0375)/.025,0,10);
function tiltFor(D){return clamp(CAM.pitch+5*zoomOf(D)-5,8,89)*DEG}
// the shared view's own state: the highest zoom allowed right now (10, less while the Extras squeeze is on), the zoom
// and the look point on their springs, and the first and last car the view is framed on (frameCamera)
let camCap=10,camZ=CAM.floor,camZv=0,pairA=null,pairB=null,pairT=0;
const camS=new THREE.Vector3(),camV=new THREE.Vector3();
// metres behind the leader, in a straight line, at which a car is out: the gap the widest view is made for, a little more with Assist
const outAt=c=>camCap/CAM.gap*CAM.len*(c.assist?ASSIST.out:1);
// ground the screen covers around the look point, per unit of camera distance, at a given tilt:
// sideways, toward the top and toward the bottom. Tilted, it sees further up the screen than down.
function reach(th){
  const s=Math.sin(th),c=1/Math.tan(th);
  return{x:Math.tan(HALF_FOV),top:s*(1/Math.tan(Math.max(3*DEG,th-HALF_FOV))-c),bot:s*(c-1/Math.tan(th+HALF_FOV))};
}
// which way the road runs around sample i, as a camera yaw: the heading averaged from a little behind to well ahead,
// so the view leans into a bend before the leader gets there and does not swing with every wiggle
function roadYaw(i){
  let x=0,z=0;for(let k=-Math.round(CAM.turn.behind/SPACING);k<=CAM.turn.ahead/SPACING;k+=2){const j=wrapI(i+k);x+=TX[j];z+=TZ[j]}
  return CAM.turn.on&&(x||z)?Math.atan2(x,z):Math.PI;
}
// which way a starting grid at sample i faces: the road's heading averaged over the grid's own rows, so the view sits
// straight behind the cars on the line (roadYaw looks well ahead, and would stand across a grid placed before a bend)
function gridYaw(i){
  let x=0,z=0;for(let k=-Math.round(START.row*1.5);k<=2;k++){const j=wrapI(i+k);x+=TX[j];z+=TZ[j]}
  return CAM.turn.on&&(x||z)?Math.atan2(x,z):Math.PI;
}
// the car the round-end shot rides behind: the winner while it is still on the road
function winnerShot(){
  if(state!=='roundover'&&state!=='matchover')return null;
  let w=roundWinner;
  if(!w){const a=cars.filter(c=>c.alive);if(a.length===1)w=a[0]} // a guest is not told the winner; the last car standing is it
  return w&&w.alive&&!w.falling?w:null;
}
// Frame the first and the last car: look at the middle between them and zoom by the gap, so the pack fills the
// screen when it is together and the view only pulls back as far as the stragglers need.
function frameCamera(dt){
  if(!leader)return;
  const win=winnerShot();
  camWin+=((win?1:0)-camWin)*Math.min(1,dt*2.2);
  if(win){winCar=win;const sp=Math.hypot(win.vx,win.vz),hd=sp>4?Math.atan2(win.vx,win.vz):win.h;
    winOrbit=state==='matchover'?winOrbit+dt*.35:0;
    winYaw+=wrapA(hd+winOrbit-winYaw)*Math.min(1,dt*3)}
  else if(camWin<.01){winYaw=camYaw;winOrbit=0}
  const grid=state==='countdown',i=leader.idx;
  let last=leader,n=0,gy=0;for(const c of cars)if(c.alive&&!c.falling){if(c.prog<last.prog)last=c;gy+=c.gy;n++}
  if(CAM.turn.on&&!grid){ // turn with the group: the heading is read part of the way back from the leader toward the middle of the pack
    let back=0,m=0;for(const c of cars)if(c.alive&&!c.falling&&c!==leader){back+=clamp(leader.prog-c.prog,0,90);m++}
    camYaw+=wrapA(roadYaw(i-(m?back/m*CAM.turn.pack:0))-camYaw)*Math.min(1,dt*CAM.turn.rate)}
  // Extras: late in a round the highest zoom comes down, and with it the distance at which a car is out (outAt)
  {const C=CAM.close;camCap=EXTRA.on&&!practice&&!trial&&state==='race'&&roundTime>C.after?Math.max(C.min,10-(roundTime-C.after)*C.rate):10}
  // the gap between the first and the last car and the middle of the two (the first a touch ahead of itself, by its speed).
  // A last car further back than a car may be (while the start fence stands, or with Assist) does not drag the view off the others
  let gap=Math.hypot(leader.x-last.x,leader.z-last.z)/CAM.len;const far=camCap/CAM.gap,k=gap>far?far/gap:1;gap*=k;
  let mx=leader.x+(leader.vx*.054+(last.x-leader.x)*k)/2,mz=leader.z+(leader.vz*.054+(last.z-leader.z)*k)/2;
  // another car is first or last now: hold the framing on the old two for a moment, then ease over to the new two
  if(grid||!pairA||(leader===pairA&&last===pairB)||(leader===pairB&&last===pairA)){pairA=leader;pairB=last;pairT=0}
  else if((pairT+=dt/CAM.swap)<1){
    const ox=(pairA.x+pairB.x)/2,oz=(pairA.z+pairB.z)/2,og=Math.min(far,Math.hypot(pairA.x-pairB.x,pairA.z-pairB.z)/CAM.len),w=Math.max(0,2*pairT-1);
    if(og<gap)pairT+=2*dt/CAM.swap; // the new two are further apart: no time to lose
    mx=ox+(mx-ox)*w;mz=oz+(mz-oz)*w;gap=og+(gap-og)*w;
  }else{pairA=leader;pairB=last;pairT=0}
  const zT=clamp(Math.max(cars.length<2?CAM.solo:CAM.floor,CAM.gap*gap),0,camCap),[K,B]=CAM.spring,lag=1-zT/10;
  if(grid){camZ=zT;camZv=0}else{camZv+=(K*(zT-camZ)-B*camZv)*dt;camZ+=camZv*dt}
  const z=clamp(zT-(zT-camZ)*lag,0,10),sh=CAM.ahead*(1-z/5)*CAM.len;
  // the look point rides half-way between the leader's road height and the pack's, so the view eases over hills and bridges
  camLook.set(mx+Math.sin(camYaw)*sh,n?(leader.gy+gy/n)/2:leader.gy,mz+Math.cos(camYaw)*sh);
  if(grid){ // the starting grid: settle on it at once, with nothing left in the springs for GO
    camT.lerp(camLook,Math.min(1,dt*8));camS.copy(camT);camV.set(0,0,0);
    camD+=(zoomDist(z)-camD)*Math.min(1,dt*6);
    return;
  }
  camV.x+=(K*(camLook.x-camS.x)-B*camV.x)*dt;camV.z+=(K*(camLook.z-camS.z)-B*camV.z)*dt;camS.x+=camV.x*dt;camS.z+=camV.z*dt;
  camT.x=camLook.x-(camLook.x-camS.x)*lag;camT.z=camLook.z-(camLook.z-camS.z)*lag;camT.y+=(camLook.y-camT.y)*Math.min(1,dt*1.6);
  camD=zoomDist(z);
}
const ndc=new THREE.Vector3(),ray=new THREE.Raycaster(),ground0=new THREE.Plane(new THREE.Vector3(0,1,0),0),hit=new THREE.Vector3();
// why: what the call-out says (KOCALL.why in js/game.js): left behind, off the edge (with the car that knocked it off,
// as the records count a knock-off), or what the caller names
function eliminate(c,showBurst,keepWreck,why){
  const fell=c.crashed||c.falling,by=fell&&c.fellBy&&c.fellBy!==c&&!c.fellBy.crate?c.fellBy.slot:-1;
  c.alive=false;c.item=null;renderChips();emit('out',c.slot,why===undefined?fell?1:0:why,by);rumble(c,1,500);
  if(showBurst){
    ray.setFromCamera({x:clamp(ndc.x,-.92,.92),y:clamp(ndc.y,-.88,.88)},camera);ground0.constant=-camT.y;
    if(ray.ray.intersectPlane(ground0,hit))emit('burst',hit.x,hit.z,COLORS[c.slot],26,22);
  }
  if(!keepWreck)c.mesh.root.visible=false;
}
// practice: put a car back on the road just behind the leader. battle: back where it last had grip, or, when the
// nearest rival is far from there, on the road a little behind that rival so the fight goes on (BRESPAWN)
const BRESPAWN={far:110,back:55}; // metres along the road
function respawn(c){
  if(battle){const rv=battleRival(c);if(rv){let j=wrapI(rv.safe-Math.round(BRESPAWN.back/SPACING));for(let k=0;k<40&&CROSS[j];k++)j=wrapI(j-1);c.safe=j;c.reIdx=undefined}}
  const ref=!battle&&leader&&leader!==c&&leader.alive&&!leader.falling?leader:null,item=c.item;
  // falling again soon after a respawn at about the same spot: start further back each time, for a run-up
  const again=!ref&&c.reIdx!==undefined&&roundTime-c.reT<9&&Math.abs(wrapA((c.safe-c.reIdx)/N*2*Math.PI))<40/N*2*Math.PI;
  c.spawnBack=again?Math.min(120,(c.spawnBack|0)+30):0;
  const i=ref?ref.idx-6:c.safe-4-c.spawnBack;
  const rel=wrapI(i-lastBase),lap=ref?Math.round((ref.prog-6-rel)/N):c.lap+(rel>c.rel+N/2?-1:rel<c.rel-N/2?1:0);
  place(c,i,(Math.random()-.5)*.4,lap);if(!ref){c.reIdx=wrapI(i+4+c.spawnBack);c.reT=roundTime}
  c.item=item;c.shieldT=battle?2:1.2;c.off=false;runReset(c);
  if(ref){const v=Math.hypot(ref.vx,ref.vz)*.8;c.vx=TX[c.idx]*v;c.vz=TZ[c.idx]*v}
  emit('burst',c.x,c.z,COLORS[c.slot],10,10);
}
function update(dt){
  pollPads();
  if(state==='lobby')return;
  if(net.role==='guest'){netGuestUpdate(dt);return} // another device runs the race; this one only draws it
  if(state==='cuptable'||state==='podium')return; // a grand prix between tracks, or at its end: everything holds still
  const live=state==='race'||state==='roundover';
  if(state==='countdown'){timer-=dt;say(String(Math.ceil(timer)),cars.filter(c=>c.mine).map(c=>NAMES[c.slot]+': '+ctl(c)).join('   '));
    if(!trial)for(const c of cars)c.wind=clamp((c.wind||0)+(gridGas(c)?dt:-dt),0,1); // gas on the grid winds the car up (TURBO in js/core.js)
    if(timer<=0){state='race';say('GO!','');timer=.8;if(!trial)for(const c of cars)launch(c)}}
  else if(state==='race'){roundTime+=dt;matchT+=dt;if(timer>0){timer-=dt;if(timer<=0)say('','')}}
  else if(state==='roundover'){roundTime+=dt;timer-=dt;if(timer<=0)endRound()}
  for(const c of cars){
    if(!c.alive)continue;
    if(c.falling){
      if(c.falling&&state==='race')assistSave(c);
      continue;
    }
    const inp=live?dazzle(c,readInput(c)):NOINPUT;
    drive(c,inp,dt);
    if(c.assist)assistKeep(c,dt);
    // the item key: a time trial restarts the lap with it; in a race it fires on a press, while held or on letting go (itemInput)
    if(trial){if(state==='race'&&inp.item&&!c.itemPrev)trialReset(c,'Lap restarted');c.itemPrev=!!inp.item}
    else if(state==='race')itemInput(c,inp);
    else{c.trig=c.cock=false;c.itemPrev=!!inp.item;c.dropPrev=!!inp.drop}
  }
  for(const b of crates)if(b.alive&&!b.falling){b.vx*=1-2.5*dt;b.vz*=1-2.5*dt}
  const active=cars.filter(c=>c.alive).concat(crates.filter(b=>b.alive));
  for(let a=0;a<active.length;a++)for(let b=a+1;b<active.length;b++)if(!active[a].falling&&!active[b].falling)collide(active[a],active[b]);
  // Keep stepping falling/crashed cars too so off-screen falls still pancake & burn on the mat
  for(const b of cars.concat(crates))if(b.alive||b.falling)track(b,dt);
  if(live&&!trial)updateItems(dt);
  // leader & camera
  let best=null;for(const c of cars)if(c.alive&&!c.falling&&(!best||c.prog>best.prog))best=c;
  if(best)leader=best;
  if(state==='race')for(const c of cars)if(c.alive)runStats(c,dt);
  if(battle)frameViews(dt);else frameCamera(dt);
  if(state!=='race')return;
  if(battle){battleRules(dt);return}
  if(trial){trialRules();return}
  const outBefore=cars.filter(c=>!c.alive).length; // grand prix: a car that goes out now outlasted these
  for(const c of cars){if(!c.alive)continue;
    ndc.set(c.x,c.y+.6,c.z).project(camera);c.edgeX=ndc.x;c.edgeY=ndc.y;
    // falling behind: a car that drops too far behind the leader, as the crow flies, is out on the spot (Mashed's rule:
    // no clock, and being off the side of the screen costs nothing). Its badge shows what it has left from CAM.warn on.
    // While the start fence stands nobody goes out this way: the start is for getting away, not for dropping out.
    // The badge warns all the same, and a car that is warned early in a round has less drag (dragOf in js/physics.js)
    const lim=outAt(c),gap=leader&&leader!==c?Math.hypot(c.x-leader.x,c.z-leader.z):0,was=c.off,out=gap>=lim&&!fenceUp();
    c.left=lim-gap;c.off=gap>lim*CAM.warn;if(c.off&&!was)c.offAt=roundTime;
    if(practice){
      if(c.crashed){if(c.crashT>.85)respawn(c)}
      else if(out&&!c.falling){statsDeath(c,'offscreen');respawn(c)}
    }else if(c.crashed)eliminate(c,false,true);       // hit the mat: out, and the wreck stays where it landed
    else if(out){if(!c.falling)statsDeath(c,'offscreen');eliminate(c,!c.falling,c.falling)}
    if(cupOn&&!c.alive)cupAward(c,outBefore);else if(!c.alive)tugAward(c,outBefore);
  }
  if(practice)return;
  const alive=cars.filter(c=>c.alive);
  if(alive.length<=1){
    const w=alive[0];if(w)sev(w,'roundWin');statsRoundEnd();state='roundover';timer=2.8;roundWinner=w;if(w)slowMo();
    if(cupOn){
      if(w){cupAward(w,cars.length-1);w.rWins++;renderChips();say(NAMES[w.slot]+' wins the round','+'+(cars.length-1)+' · '+w.score+' points in the cup');$('big').style.color=CSS[w.slot]}
      else say('Nobody survived','Round '+(cup.round+1)+' of '+GP_ROUNDS);
    }else if(w){tugAward(w,cars.length-1);renderChips();say(NAMES[w.slot]+' scores!',tugLine());$('big').style.color=CSS[w.slot]}
    else{renderChips();say('Nobody survived',tugLine())}
  }
}
// the gas on the grid: a CPU driver goes for the moment it picked when the round was set up (botStart in js/bots.js)
const gridGas=c=>c.bot?c.botGas>0&&timer<=c.botGas:readInput(c).thr>TURBO.gas;
// GO: a car wound up for a moment gets a turbo start, one wound up for too long bogs down (TURBO in js/core.js)
function launch(c){
  const w=c.wind||0;c.wind=0;if(!w)return;
  const good=w<=TURBO.window;c.kickT=good?(w+TURBO.window)*TURBO.len:-w*TURBO.len;c.kickRear=good&&cars.length>3&&c.grid>1;
  emit('start',c.slot,good?1:0);if(good)rumble(c,.5,200);
}
// classic: the points for going out after `before` other cars (TUG), kept between 0 and the top of the bar. A car
// that did not win the round cannot take the point that wins the match: it stays one short
function tugAward(c,before){
  if(c.tugDone)return;c.tugDone=true;
  const t=TUG[tugN()],win=tugWin(),last=before>=cars.length-1;let d=t[clamp(before,0,t.length-1)];if(d<0&&tugEnd())d=0;
  const was=c.points;c.points=clamp(was+d,0,last?win:Math.max(was,win-1));c.tugD=c.points-was;
}
const tugEnd=()=>matchT>=TUG.end; // the end game: no more points lost
// the round-end line: what every car gained or lost, then the standings
function tugLine(){
  return cars.map(c=>NAMES[c.slot]+' '+(c.tugD>0?'+':c.tugD<0?'\u2212':'\u00b1')+Math.abs(c.tugD|0)+' ('+c.points+')').join(' · ')+(tugEnd()?' · End game: nobody loses points now':' · first to '+tugWin());
}
// the car that has won the match: the most points of those at the top of the bar, the round winner on a tie
function matchWinner(){
  const at=cars.filter(c=>c.points>=tugWin());if(!at.length)return null;
  return at.sort((a,b)=>b.points-a.points||(b===roundWinner)-(a===roundWinner))[0];
}
function endRound(){
  $('big').style.color='';
  const w=roundWinner;
  if(cupOn){cupRoundDone();return}
  const mw=matchWinner();
  if(mw){statsMatchEnd(mw);state='matchover';say(NAMES[mw.slot]+' wins!','Enter or Start for a rematch, Esc for the lobby');$('big').style.color=CSS[mw.slot];return}
  startRound(w&&!w.falling?w.idx:(leader?leader.safe:lastBase));
}

