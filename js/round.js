// Ledge Rush · Round flow: the shared camera in classic, eliminations, respawns and the fixed-step update.
// ================= round flow =================
const DEG=Math.PI/180,HALF_FOV=CAM.fov/2*DEG;
// tilt follows distance: lower and flatter up close, steeper as the view pulls back
// closeK: late in a long round the view tips toward straight down (CAM.close), so it shows less road
let closeK=0;
function tiltFor(D){
  const [g,b,w]=CAM.tilt;
  const t=D<=CAM.base?g+(b-g)*clamp((D-CAM.grid)/(CAM.base-CAM.grid),0,1):b+(w-b)*clamp((D-CAM.base)/(CAM.wide-CAM.base),0,1);
  return (t+Math.max(0,CAM.close.tilt-t)*closeK)*DEG;
}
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
// Follow the leader, but pan toward the pack and pull back when cars spread out, so being a bit
// too fast or too slow widens the view before it costs anyone the round.
function frameCamera(dt){
  if(!leader)return;
  const win=winnerShot();
  camWin+=((win?1:0)-camWin)*Math.min(1,dt*2.2);
  if(win){winCar=win;const sp=Math.hypot(win.vx,win.vz),hd=sp>4?Math.atan2(win.vx,win.vz):win.h;
    winOrbit=state==='matchover'?winOrbit+dt*.35:0;
    winYaw+=wrapA(hd+winOrbit-winYaw)*Math.min(1,dt*3)}
  else if(camWin<.01){winYaw=camYaw;winOrbit=0}
  if(state==='countdown'){ // the starting grid: frame all the cars, close and low
    let x=0,z=0,n=0;for(const c of cars)if(c.alive){x+=c.x;z+=c.z;n++}
    const i=leader.idx;
    if(n){camLook.set(x/n+TX[i]*3,leader.gy,z/n+TZ[i]*3);camT.lerp(camLook,Math.min(1,dt*8))}
    camD+=(CAM.grid-camD)*Math.min(1,dt*6);
    return;
  }
  const i=leader.idx,lx=leader.x+TX[i]*5+leader.vx*.22,lz=leader.z+TZ[i]*5+leader.vz*.22;
  if(CAM.turn.on){ // turn with the group: the heading is read part of the way back from the leader toward the middle of the pack
    let back=0,n=0;for(const c of cars)if(c.alive&&!c.falling&&c!==leader){back+=clamp(leader.prog-c.prog,0,90);n++}
    camYaw+=wrapA(roadYaw(i-(n?back/n*CAM.turn.pack:0))-camYaw)*Math.min(1,dt*CAM.turn.rate)}
  // the screen's axes on the ground: right (rx,rz) and down (dx,dz); the top of the screen faces camYaw
  const rx=-Math.cos(camYaw),rz=Math.sin(camYaw),dx=-Math.sin(camYaw),dz=-Math.cos(camYaw);
  // late in a round the widest view closes in, and then tips to look down, so somebody has to drop out
  {const C=CAM.close,on=!practice&&!trial&&state==='race'?clamp((roundTime-C.after-(CAM.wide-C.min)/C.rate)/C.over,0,1):0;closeK+=(on-closeK)*Math.min(1,dt*(on>closeK?20:2))}
  const wide=Math.max(CAM.close.min,CAM.wide-(!practice&&!trial&&roundTime>CAM.close.after?(roundTime-CAM.close.after)*CAM.close.rate:0)),rise=practice||trial?1:clamp(roundTime/CAM.rise,0,1),base=Math.min(CAM.grid+(CAM.base-CAM.grid)*rise*rise*(3-2*rise),wide);
  const R=reach(tiltFor(camD)),k=CAM.leadKeep,ax=R.x*CAM.margin*Math.max(1,camera.aspect),aT=R.top*CAM.margin,aB=R.bot*CAM.margin;
  let minx=0,maxx=0,minz=0,maxz=0; // spread of the other cars across (x) and down (z) the screen, from the leader's look point
  for(const c of cars)if(c.alive&&!c.falling&&c!==leader){const ox=c.x-lx,oz=c.z-lz,u=ox*rx+oz*rz,w=ox*dx+oz*dz;
    minx=Math.min(minx,u);maxx=Math.max(maxx,u);minz=Math.min(minz,w);maxz=Math.max(maxz,w)}
  // shortest distance at which everyone fits while the leader stays inside the middle part of the screen
  const D=clamp(Math.max((maxx-minx)/2/ax,Math.max(maxx,-minx)/(ax*(1+k)),(maxz-minz)/(aT+aB),maxz/(aB+k*aT),-minz/(aT+k*aB)),base,wide);
  // pan toward the middle of the pack, as far as the leader's share of the screen allows
  const ox=clamp((minx+maxx)/2,-ax*D*k,ax*D*k),oz=clamp((maxz*aT+minz*aB)/(aT+aB),-aB*D*k,aT*D*k);
  // the look point rides the leader's road height, half-way toward the pack's, so the view eases over hills and bridges
  let gy=0,gn=0;for(const c of cars)if(c.alive&&!c.falling){gy+=c.gy;gn++}
  camLook.set(lx+ox*rx+oz*dx,gn?(leader.gy+gy/gn)/2:leader.gy,lz+ox*rz+oz*dz);
  camT.x+=(camLook.x-camT.x)*Math.min(1,dt*4);camT.z+=(camLook.z-camT.z)*Math.min(1,dt*4);camT.y+=(camLook.y-camT.y)*Math.min(1,dt*1.6);
  camD+=(D-camD)*Math.min(1,dt*2.5);
}
const ndc=new THREE.Vector3(),ray=new THREE.Raycaster(),ground0=new THREE.Plane(new THREE.Vector3(0,1,0),0),hit=new THREE.Vector3();
// seconds a car may stay off screen: half as long again with Assist on, for players who are still learning to keep up
const graceOf=c=>CAM.grace*(c.assist?1.5:1);
function eliminate(c,showBurst,keepWreck){
  c.alive=false;c.item=null;renderChips();emit('out',c.slot);rumble(c,1,500);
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
  c.item=item;c.shieldT=battle?2:1.2;c.offT=0;runReset(c);
  if(ref){const v=Math.hypot(ref.vx,ref.vz)*.8;c.vx=TX[c.idx]*v;c.vz=TZ[c.idx]*v}
  emit('burst',c.x,c.z,COLORS[c.slot],10,10);
}
function update(dt){
  pollPads();
  if(state==='lobby')return;
  if(net.role==='guest'){netGuestUpdate(dt);return} // another device runs the race; this one only draws it
  if(state==='cuptable'||state==='podium')return; // a grand prix between tracks, or at its end: everything holds still
  const live=state==='race'||state==='roundover';
  if(state==='countdown'){timer-=dt;say(String(Math.ceil(timer)),cars.filter(c=>c.mine).map(c=>NAMES[c.slot]+': '+ctl(c)).join('   '));if(timer<=0){state='race';say('GO!','');timer=.8}}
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
    if(state==='race'&&inp.item&&!c.itemPrev){if(trial)trialReset(c,'Lap restarted');else useItem(c)}
    c.itemPrev=inp.item;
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
    ndc.set(c.x,c.y+.6,c.z).project(camera);
    // off screen starts a countdown instead of ending your round on the spot; get back in view and it runs back down
    const off=Math.abs(ndc.x)>1||Math.abs(ndc.y)>1;if(off&&c.offT<=0)c.offAt=roundTime;c.off=off;c.edgeX=ndc.x;c.edgeY=ndc.y;
    // while the start fence stands nobody is counted off screen either: the start is for getting away, not for dropping out
    c.offT=c.off&&!fenceUp()?c.offT+dt:Math.max(0,c.offT-dt*2);
    if(practice){
      if(c.crashed){if(c.crashT>.85)respawn(c)}
      else if(c.offT>graceOf(c)&&!c.falling){statsDeath(c,'offscreen');respawn(c)}
    }else if(c.crashed)eliminate(c,false,true);       // hit the mat: out, and the wreck stays where it landed
    else if(c.offT>graceOf(c)){if(!c.falling)statsDeath(c,'offscreen');eliminate(c,!c.falling,c.falling)}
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
// classic: the points for going out after `before` other cars (TUG), kept between 0 and WIN
function tugAward(c,before){
  if(c.tugDone)return;c.tugDone=true;
  const t=TUG[clamp(cars.length,2,4)];let d=t[clamp(before,0,t.length-1)];if(d<0&&tugEnd())d=0;
  const was=c.points;c.points=clamp(was+d,0,WIN);c.tugD=c.points-was;
}
const tugEnd=()=>matchT>=TUG.end; // the end game: no more points lost
// the round-end line: what every car gained or lost, then the standings
function tugLine(){
  return cars.map(c=>NAMES[c.slot]+' '+(c.tugD>0?'+':c.tugD<0?'\u2212':'\u00b1')+Math.abs(c.tugD|0)+' ('+c.points+')').join(' · ')+(tugEnd()?' · End game: nobody loses points now':' · first to '+WIN);
}
// the car that has won the match: the most points of those at WIN, the round winner on a tie
function matchWinner(){
  const at=cars.filter(c=>c.points>=WIN);if(!at.length)return null;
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

