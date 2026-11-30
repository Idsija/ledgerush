// Ledge Rush · Battle mode: scoring and one view per player on this device.
// ================= battle =================
const tv=new THREE.Vector3();
// ---------- battle: scoring ----------
// the nearest rival along the road from where c would come back, when it is more than BRESPAWN.far away (else null)
function battleRival(c){
  const gap=p=>{const d=((p.idx-c.safe)%N+N)%N;return Math.min(d,N-d)};
  const r=cars.filter(o=>o!==c&&o.alive&&!o.falling&&!o.crashed).sort((p,q)=>gap(p)-gap(q))[0];
  return r&&gap(r)*SPACING>BRESPAWN.far?r:null;
}
// Camping: a car that hardly moves (under CAMP.slow m/s) fills a camp meter, and driving empties it twice as fast.
// At CAMP.T seconds it is called out, the CPUs go for it first, and a shell drops on it every CAMP.every seconds (its
// red ring shows first, so driving away is enough). At CAMP.wreck (walls can keep a parked car on the road) it blows
// up: a crash like any other
const CAMP={T:4,slow:6,every:1.8,wreck:12};
function campRules(dt){
  for(const c of cars){
    if(!c.alive||c.falling||c.crashed||state!=='race'){c.campT=0;c.camping=false;continue}
    const slow=Math.hypot(c.vx,c.vz)<CAMP.slow||c.knockT>0; // being thrown about is not driving
    c.campT=clamp((c.campT||0)+(slow?dt:-2*dt),0,CAMP.wreck);
    if(!c.camping&&c.campT>=CAMP.T){c.camping=true;c.campShell=.4;emit('camp',c.slot)}
    else if(c.camping&&c.campT<CAMP.T*.5)c.camping=false;
    if(c.camping&&(c.campShell-=dt)<=0){c.campShell=CAMP.every;dropShellOn(c)}
    if(c.camping&&c.campT>=CAMP.wreck&&!(c.shieldT>0)){
      c.camping=false;c.campT=0;emit('mine',c.x,c.z);blast(c.x,c.y,c.z,8,1,null,'mortar');crashBody(c,{y:c.gy,water:false})}
  }
}
function battleRules(dt){
  campRules(dt||STEP);
  for(const c of cars){if(!c.alive||!c.crashed)continue;
    if(!c.scored){ // hit the mat: a crash for this car, and a knock-off for whoever hit it last
      c.scored=true;c.crashes++;c.score--;
      const by=c.fellBy;c.fellBy=c.hitBy=null;
      if(by&&by!==c){by.kos++;by.score++;emit('ko',by.slot,c.slot)}else emit('fell',c.slot);
      if(battleWin==='lives'&&c.crashes>=LIVES){eliminate(c,false,true,2);continue}
      renderChips();
    }
    if(c.crashT>.85)respawn(c);
  }
  if(battleWin==='lives'){const alive=cars.filter(c=>c.alive);if(alive.length<=1)battleEnd(alive[0]||null)}
  else if(roundTime>=battleWin){const r=cars.slice().sort((a,b)=>b.score-a.score||a.crashes-b.crashes);
    battleEnd(r[0].score===r[1].score&&r[0].crashes===r[1].crashes?null:r[0])}
}
function battleEnd(w){
  statsMatchEnd(w);state='matchover';roundWinner=w;slowMo();
  say(w?NAMES[w.slot]+' wins!':'It\'s a draw!','Enter or Start for a rematch, Esc for the lobby');$('big').style.color=w?CSS[w.slot]:'';
}
// ---------- battle: one view per player on this device ----------
let views=[],viewKey='';
const VR={x:0,y:0,w:1,h:1}; // the part of the screen being drawn, as fractions (y from the top)
function viewRects(n){
  const tall=innerHeight>innerWidth;
  return n<=1?[[0,0,1,1]]:n===2?(tall?[[0,0,1,.5],[0,.5,1,.5]]:[[0,0,.5,1],[.5,0,.5,1]]):[[0,0,.5,.5],[.5,0,.5,.5],[0,.5,.5,.5],[.5,.5,.5,.5]];
}
function setViews(){
  views=[];viewKey='';$('views').innerHTML='';
  if(!battle||!cars.length)return;
  const mine=cars.filter(c=>c.mine).slice(0,4);
  // nobody on this device is driving: one view that watches the leader
  for(const c of mine.length?mine:[null])views.push({car:c,t:new THREE.Vector3(c?c.x:0,0,c?c.z:0),D:CAM.watch,yaw:c?c.h:Math.PI});
  if(mine.length===3){ // three players: the spare corner shows the whole track
    let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9;
    for(let i=0;i<N;i++){x0=Math.min(x0,PX[i]);x1=Math.max(x1,PX[i]);z0=Math.min(z0,PZ[i]);z1=Math.max(z1,PZ[i])}
    views.push({car:null,over:true,t:new THREE.Vector3((x0+x1)/2,0,(z0+z1)/2+12),H:300,bx:x1-x0+40,bz:z1-z0+40})}
  for(const v of views){const e=document.createElement('div');e.className='view';
    if(views.length>1&&v.car){e.style.setProperty('--c',CSS[v.car.slot]);e.innerHTML=`<b>${NAMES[v.car.slot]}</b>`}
    $('views').appendChild(e);v.el=e}
  layoutViews();
}
function layoutViews(){
  const key=views.length+(innerHeight>innerWidth?'t':'w');if(key===viewKey)return;
  viewKey=key;const R=viewRects(views.length);
  views.forEach((v,i)=>{[v.x,v.y,v.w,v.h]=R[i];Object.assign(v.el.style,{left:v.x*100+'%',top:v.y*100+'%',width:v.w*100+'%',height:v.h*100+'%'})});
}
// A player's own view is a chase camera: behind their car, turning with it, looking ahead.
// "Point the way" steering reads the stick against the screen, so a turning view would chase its
// own tail; those players get a view that turns with the road instead, like the shared classic camera.
function chaseView(v){return CAM.chase.on&&!!v.car&&v.car.mode!=='point'}
function frameViews(dt){
  for(const v of views){if(v.over)continue;
    const c=v.car&&v.car.alive?v.car:leader;if(!c)continue; // out of the match: watch the leader
    const k=Math.min(1,dt*(state==='countdown'?8:5));
    if(chaseView(v)){
      const sp=Math.hypot(c.vx,c.vz),hd=sp>4?Math.atan2(c.vx,c.vz):c.h; // the way it is going, or facing when slow
      v.yaw+=wrapA(hd-v.yaw)*Math.min(1,dt*(state==='countdown'?8:3.2));
      const a=CAM.chase.ahead;
      v.t.x+=(c.x+Math.sin(v.yaw)*a+c.vx*.12-v.t.x)*k;v.t.z+=(c.z+Math.cos(v.yaw)*a+c.vz*.12-v.t.z)*k;
      v.t.y+=((c.falling?v.t.y:c.gy)-v.t.y)*Math.min(1,dt*(state==='countdown'?8:2.5));
      v.D=CAM.chase.dist;
    }else{
      v.t.x+=(c.x+c.vx*.3-v.t.x)*k;v.t.z+=(c.z+c.vz*.3-v.t.z)*k; // look a little ahead of where the car is heading
      v.t.y+=((c.falling?v.t.y:c.gy)-v.t.y)*Math.min(1,dt*2);
      // line up behind the car on the grid, then turn with the road under the car (not with the car, so the stick
      // keeps a steady "up"): roughly behind it on any track, without spinning when it steers
      if(state==='countdown')v.yaw+=wrapA(c.h-v.yaw)*Math.min(1,dt*8);
      else if(!c.falling&&!c.crashed){
        let r=roadYaw(c.idx);if(Math.abs(wrapA(r-v.yaw))>Math.PI/2)r+=Math.PI; // keep looking the way it already looks along the road
        const sp=Math.hypot(c.vx,c.vz);if(sp>8&&Math.abs(wrapA(Math.atan2(c.vx,c.vz)-r))>2.2)r+=Math.PI; // driving the other way: turn round
        v.yaw+=wrapA(r-v.yaw)*Math.min(1,dt*CAM.turn.rate)}
      v.D=v.car?CAM.chase.dist:CAM.watch; // as close and low as the chase view; only a spectator's view of the leader sits back
    }
  }
}

