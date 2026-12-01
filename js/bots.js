// Ledge Rush · CPU drivers.
// Everything a CPU car knows about a track is worked out from the track data when the track is built (botPlan):
// a racing line that cuts the bends as far as the road and its edges allow, a speed for every sample of that
// line for every car type, the bends worth drifting through and the drops off a ridge that cut a corner.
// botInput then follows that line each step, and adds what the plan cannot know: other cars, hazards,
// power-ups, ramming a rival toward an open edge, and taking a shortcut on purpose.
// ================= bots =================
// Difficulty, picked in the lobby. corner: share of the grip-limited corner speed a car dares. top: share of top speed.
// look: steering look-ahead. wobble: steering error. brake: share of full braking it plans with.
// drift / ram / cut / leap: how keen it is to drift, to shove rivals off, to drop off a ridge on purpose, and to try a jump.
// react: seconds before it thinks about a new power-up. ease: how much it eases off when far ahead of every person.
const CPU_LEVELS=['easy','normal','hard'];
const BOTLEVEL={
  easy:  {corner:.6, top:.78,look:1.2, wobble:.09,brake:.62,margin:1,  drift:0,  ram:0,  cut:.1, leap:0,  react:1.6,ease:.84,smart:.3},
  normal:{corner:.84,top:.92,look:1.05,wobble:.03,brake:.8, margin:.4, drift:.5, ram:.45,cut:.4, leap:.15,react:.6, ease:.94,smart:.75},
  hard:  {corner:1,  top:1,  look:1,   wobble:0,  brake:.9, margin:0,  drift:1,  ram:1,  cut:.8, leap:.5, react:.15,ease:1,  smart:1}};
// The start (TURBO in js/core.js): the share of CPU drivers that go for a turbo start, and the share that hold the gas
// too long and bog down; the rest just pull away. botStart picks how long before GO this one puts its foot down.
const BOTSTART={easy:[.15,.25],normal:[.45,.15],hard:[.75,.08]};
function botStart(){
  const [turbo,bog]=BOTSTART[cpuLevel],r=Math.random();
  return r<turbo?TURBO.window*(.3+.65*Math.random()):r<turbo+bog?TURBO.window+.1+Math.random()*.6:0;
}
// battle: share of its speed a CPU car keeps while it waits for the rival it hunts to catch up
const BATTLE_WAIT={easy:.75,normal:.6,hard:.5};
let cpuLevel=store.get('lr2-cpu','normal');if(!CPU_LEVELS.includes(cpuLevel))cpuLevel='normal';
function renderCpuLevel(guest){
  const b=$('cpulvl');if(!b)return;
  b.innerHTML='<small>CPU</small><span>'+cpuLevel+'</span>';b.disabled=!!guest;
  b.title='How well CPU drivers race: easy, normal or hard';
}
{const b=$('cpulvl');if(b)b.onclick=()=>{cpuLevel=CPU_LEVELS[(CPU_LEVELS.indexOf(cpuLevel)+1)%CPU_LEVELS.length];store.set('lr2-cpu',cpuLevel);renderSlots()}}

// ---------- the plan for the current track ----------
let botPlan=null;
const planNow=()=>botPlan&&botPlan.px===PX?botPlan:(botPlan=makePlan());
function makePlan(){
  const n=N,w=i=>(i%n+n)%n,off=new Float32Array(n),lo=new Float32Array(n),hi=new Float32Array(n);
  // how far from the middle the line may go, to the left (lo, below 0) and to the right (hi): closer to a wall or
  // land than to an open drop. Most bends have a rail on the inside and a drop on the outside
  for(let i=0;i<n;i++){const x=CROSS[i]?3.2:0;lo[i]=-Math.max(0,HW[i]-Math.max(x,EL[i]?2:2.9));hi[i]=Math.max(0,HW[i]-Math.max(x,ER[i]?2:2.9))}
  // minimum-curvature line: pull each point toward the middle of its neighbours, a few samples apart
  const lx=i=>PX[i]+NX[i]*off[i],lz=i=>PZ[i]+NZ[i]*off[i];
  for(const[K,it]of[[9,120],[5,120],[3,80]])for(let r=0;r<it;r++)for(let i=0;i<n;i++){
    const a=w(i-K),b=w(i+K),mx=(lx(a)+lx(b))/2,mz=(lz(a)+lz(b))/2;
    const want=(mx-PX[i])*NX[i]+(mz-PZ[i])*NZ[i];
    off[i]=clamp(off[i]+(want-off[i])*.6,lo[i],hi[i]);
  }
  // curvature of the line (1/radius), and how far each sample is from the next along it
  const kap=new Float32Array(n),ds=new Float32Array(n);
  for(let i=0;i<n;i++){
    const a=w(i-4),b=w(i+4),ax=lx(i)-lx(a),az=lz(i)-lz(a),bx=lx(b)-lx(i),bz=lz(b)-lz(i);
    const ang=Math.abs(Math.atan2(ax*bz-az*bx,ax*bx+az*bz)),L=(Math.hypot(ax,az)+Math.hypot(bx,bz))/2;
    kap[i]=ang/Math.max(.5,L);
    ds[i]=Math.max(.3,Math.hypot(lx(w(i+1))-lx(i),lz(w(i+1))-lz(i)));
  }
  // smooth the curvature a little so a single kinked sample does not cause a stab of the brakes
  const ks=new Float32Array(n);for(let i=0;i<n;i++){let m=0;for(let k=-3;k<=3;k++)m=Math.max(m,kap[w(i+k)]);ks[i]=m}
  // crests: taken fast they throw the car into the air, and in the air it cannot steer. For each crest find the
  // fastest speed whose flight still lands on the road ahead, close to the line and pointing the right way.
  const lift=new Float32Array(n).fill(1e9);
  for(let i=0;i<n;i++){
    if(PY[w(i+2)]+PY[w(i-2)]-2*PY[i]>-.01)continue; // not a crest
    const ok=v=>{
      const s0=(PY[w(i+1)]-PY[w(i-1)])/(2*SPACING),hx=TX[i],hz=TZ[i],x0=lx(i),z0=lz(i);
      let j=i,air=false;
      for(let t=.02;t<3;t+=.02){
        const y=PY[i]+v*s0*t-G*t*t/2,x=x0+hx*v*t,z=z0+hz*v*t;
        j=nearest(x,z,j,8);
        if(y>PY[j]+.15){air=true;continue}
        if(!air){if(t>.2)return true;continue} // never left the road
        const lt=(x-PX[j])*NX[j]+(z-PZ[j])*NZ[j];
        return Math.abs(lt)<HW[j]-(edgeOf(j,lt)?1.2:2.4)&&Math.abs(lt-off[j])<4&&hx*TX[j]+hz*TZ[j]>.93;
      }
      return false;
    };
    let v=60;while(v>16&&!ok(v))v-=2;
    lift[i]=v;
  }
  // bends worth drifting through: long and tight, with a wall or plenty of road on the outside to slide into
  const drift=new Uint8Array(n);
  for(let i=0;i<n;i++){
    if(ks[i]<1/30)continue;
    let tot=0,k=0;while(k<60&&ks[w(i+k)]>1/45){tot+=ks[w(i+k)]*ds[w(i+k)];k++}
    const sg=Math.sign(TX[i]*TZ[w(i+6)]-TZ[i]*TX[w(i+6)]); // +1: the bend turns toward +N, so the outside is -N
    let safe=true;for(let j=-4;j<k+8;j++){const q=w(i+j);if(!edgeOf(q,-sg)&&HW[q]+sg*off[q]<10||ks[q]>1/12){safe=false;break}}
    if(tot>.6&&safe)drift[i]=1;
  }
  // drops off an open edge that cut a corner: a lower road beside the edge, landing far enough ahead to be worth it and
  // not so far that the lap does not count. Most run the same way (Ridge); a lower road that runs back the other way
  // (a terrace below a hairpin, Switchback) is taken slowly, turning off the edge and round on landing.
  const cuts=[];
  for(const[u,l]of analyzeLoop({n,px:PX,pz:PZ,py:PY,tx:TX,tz:TZ,hw:HW}).ledges){
    const gain=w(l-u),side=Math.sign((PX[l]-PX[u])*NX[u]+(PZ[l]-PZ[u])*NZ[u]),dot=TX[u]*TX[l]+TZ[u]*TZ[l],flip=dot<-.7;
    if(edgeOf(u,side)||gain<(flip?50:30)||gain>n*SKIP-25||!flip&&dot<.7||PY[u]-PY[l]>CLEAR+5)continue;
    const d=Math.abs((PX[l]-PX[u])*NX[u]+(PZ[l]-PZ[u])*NZ[u]),dy=PY[u]-PY[l];
    let c=cuts.find(q=>q.side===side&&q.flip===flip&&circDist(n,q.u1,u)<=6&&circDist(n,q.l,l)<n*.1);
    if(c){if(u!==c.u1){c.u1=u;c.l=l;c.d=d;c.dy=dy}c.gain=Math.max(c.gain,gain)}else cuts.push({u0:u,u1:u,l,side,gain,d,dy,flip});
  }
  // jumps that cut a corner (Leap): hit a crest flat out on the line, then hold the wheel straight and fly off the
  // edge onto a road further round. The flight follows the physics: on the road the car rides the surface until it
  // drops away faster than the car falls; off it, the car falls until it comes down on a deck or the ground.
  const fly=(i0,crest,v,turn)=>{ // turn: how far the car turns away from the line at the crest, then holds
    let j=i0,x=lx(j),z=lz(j),y=PY[j],vy=0,air=false,hx=TX[j],hz=TZ[j],held=false;const dt=1/120,g=airG();
    for(let t=0;t<4;t+=dt){
      if(w(j-i0)<w(crest-i0)){const a=w(j+2),dx=lx(a)-x,dz=lz(a)-z,L=Math.hypot(dx,dz)||1;hx=dx/L;hz=dz/L}
      else if(!held){held=true;const hd=Math.atan2(hx,hz)+turn;hx=Math.sin(hd);hz=Math.cos(hd)}
      const y0=y;x+=hx*v*dt;z+=hz*v*dt;j=nearest(x,z,j,6);
      const over=Math.abs((x-PX[j])*NX[j]+(z-PZ[j])*NZ[j])<=HW[j]+.2,sy=surfY(j,x,z);
      if(over&&!air){const vr=(sy-y)/dt;if(sy<y-1e-4&&vr<vy-g*dt){air=true;vy-=g*dt;y+=vy*dt}else{vy=vr;y=sy}continue}
      if(!air&&!over){air=true;vy=Math.max(vy,0)+2} // off the edge (track() gives the same little hop)
      vy-=g*dt;y+=vy*dt;
      if(over&&y<=sy){y=sy;vy=0;air=false;continue} // back down on the road it left: roll on
      if(!over&&vy<0){const k=deckAt(x,z,y-.05,y0+.05);if(k>=0)return{k,x,z,hx,hz}}
      if(y<FLOOR)return{k:-1};
    }
    return{k:-1};
  };
  const leaps=[];
  for(let i=2;i<n-2;i++){
    const cv=PY[i+2]+PY[i-2]-2*PY[i];
    if(cv>-.05||cv>PY[i+3]+PY[i-1]-2*PY[i+1]||cv>PY[i+1]+PY[i-3]-2*PY[i-1])continue; // the sharpest point of a crest
    // the landing: on a road far enough round, heading roughly its way, with room to slide sideways on landing
    const leapAt=(v,turn)=>{const r=fly(w(i-25),i,v,turn);if(r.k<0)return null;
      const k=r.k,gain=w(k-i),lt=(r.x-PX[k])*NX[k]+(r.z-PZ[k])*NZ[k],dot=r.hx*TX[k]+r.hz*TZ[k],vl=(r.hx*NX[k]+r.hz*NZ[k])*v*.88;
      const room=HW[k]-lt*Math.sign(vl)-(edgeOf(k,vl)?0:1.2);
      return gain>40&&gain<n*SKIP-25&&dot>-.3&&Math.abs(lt)<HW[k]-1&&room>8.5?{k,gain,dot,turn,room}:null};
    // of the ways off the edge that work at top speed, take the one that still works the slowest (the most forgiving)
    let top=null;
    for(let a=-.4;a<=.41;a+=.1){const r=leapAt(44.3,a);if(!r)continue;
      let vmin=44.3;while(vmin>30&&leapAt(vmin-1,a))vmin-=1;r.vmin=vmin;
      const at=leapAt(Math.min(44.3,vmin+3),a);r.room=at?at.room:0; // the speed a CPU car takes it at
      if(!top||vmin<top.vmin-.5||Math.abs(vmin-top.vmin)<=.5&&r.room>top.room)top=r}
    if(!top)continue;
    const vmin=top.vmin;
    leaps.push({at:i,k:top.k,gain:top.gain,vmin,turn:top.turn,h:0});
  }
  return{px:PX,n,off,lo,hi,kap:ks,ds,lift,drift,cuts:cuts.filter(c=>w(c.u1-c.u0)>=(c.flip?8:14)),leaps,speed:{}};
}
// target speed at every sample for one car type at one difficulty: as fast as it can turn through each bend,
// braking early enough for the next one (a backward pass at the braking it plans with, helped or hurt by the hill)
const BOT_SLIP=.45;
function speedsFor(P,S,L){
  const key=S.id+'/'+cpuLevel+'/'+surfSig;if(P.speed[key])return P.speed[key];
  const n=P.n,v=new Float32Array(n);
  for(let i=0;i<n;i++){
    const U=botSurfAt(i),turn=S.turn*1.02; // yaw rate it can hold, less a little at speed (FEEL.speedSteer)
    let vc=turn/(P.kap[i]+turn*FEEL.speedSteer/S.maxV+1e-6);
    // on a slick road the tyres give out before the steering does: hold the slide to about BOT_SLIP of the speed.
    // On snow and ice the grip also gives way as that slide grows with speed (U.fall), so look again at the speed found.
    if(U.grip<1)for(let k=0,g=U.grip;k<(U.fall?3:1);k++){vc=Math.min(vc,BOT_SLIP*S.grip*FEEL.cornerGrip*g/(P.kap[i]+1e-6));
      if(U.fall)g=U.grip*Math.max(U.floor,1-U.fall*vc*vc*vc*P.kap[i]/(S.grip*FEEL.cornerGrip*U.grip))}
    v[i]=Math.min(S.maxV*L.top*U.top,Math.max(13,vc*L.corner),P.lift[i]);
  }
  for(let pass=0;pass<2;pass++)for(let i=n-1;i>=0;i--){
    const U=botSurfAt(i),j=(i+1)%n,a=Math.max(20*U.brake,S.brake*L.brake*U.brake+slopeAt(i)*FEEL.hill*G);
    v[i]=Math.min(v[i],Math.sqrt(v[j]*v[j]+2*a*P.ds[i]));
  }
  return P.speed[key]=v;
}

// ---------- driving ----------
// a CPU driver dazzled by a Flash drives half blind (botBlind, js/arsenal.js)
function botInput(c){return botBlind(c,botDrive(c))}
function botDrive(c){
  const P=planNow(),L=BOTLEVEL[cpuLevel],S=c.spec,sp=Math.hypot(c.vx,c.vz),n=N,w=i=>(i%n+n)%n;
  const ai=c.ai||(c.ai={bias:0,pers:(Math.random()-.5)*1.4,wob:0,wobT:0,ramT:0,ramCd:2+Math.random()*3,ram:null,cutLap:-99,cutGo:false,item:null,keyT:0,hb:false,driftCd:0,mood:Math.random()});
  const V=speedsFor(P,S,L);
  // a new power-up: think about it for a moment before using it
  if(c.item!==ai.item){ai.item=c.item;if(c.item)c.botItemT+=L.react*(.5+Math.random())}
  // The item key: a tap for what goes one a press (the Mortar fires as the tap ends), a burst of the Rattler or the
  // Flamethrower, a squirt of oil; then a pause before the next, so a CPU driver never empties its hands in one go
  let item=false;
  if(ai.keyT>0){ai.keyT-=STEP;item=ai.keyT>0&&!!c.item}
  else if(c.item){c.botItemT-=STEP;
    if(c.botItemT<=0&&botWantsItem(c,P,L,V)){const k=c.item,burst=k==='gun'||k==='flame';item=true;
      ai.keyT=burst?.6:k==='oil'?.2:.1;c.botItemT=burst?.25+Math.random()*.4:.8+Math.random()*1.2}}
  // stuck against something: back out
  if(c.rev>0){c.rev-=STEP;return{thr:-1,steer:c.revSteer,hb:false,item}}
  if(sp<2.5&&state==='race'){c.stuck+=STEP;if(c.stuck>1.2){c.stuck=0;c.rev=.9;c.revSteer=Math.random()<.5?-1:1}}else c.stuck=0;
  const i=c.idx,lat=(c.x-PX[i])*NX[i]+(c.z-PZ[i])*NZ[i];
  const fx=Math.sin(c.h),fz=Math.cos(c.h);
  let pace=1,want=P.off[i]+ai.pers;

  // ---- shortcut off a ridge: decided once a lap, well before the drop. Line up on the far side, then turn off the edge ----
  let cutting=null,cutSet=false;
  for(const cut of P.cuts){
    const toU=w(cut.u0-i),into=w(i-cut.u0),span=Math.max(0,w(cut.u1-cut.u0)-8);
    if(toU<80&&toU>50&&ai.cutLap!==c.lap){ai.cutLap=c.lap;ai.cutGo=Math.random()<L.cut}
    if(!ai.cutGo||ai.cutLap!==c.lap)continue;
    if(into<=span){cutting=cut;break}
    if(toU<45){cutSet=true;want=(cut.side>0?P.lo[i]:P.hi[i])*.5;if(cut.flip)pace=Math.min(pace,clamp(23/Math.max(1,V[i]),.2,1))}
  }
  // ---- a jump that cuts a corner: decided once a lap; flat out to the crest, then wheel straight off the edge ----
  let leaping=null,leapRun=false;
  for(const lp of P.leaps){
    const to=w(lp.at-i),past=w(i-lp.at);
    if(to<130&&to>100&&ai.leapLap!==c.lap){ai.leapLap=c.lap;ai.leapGo=Math.random()<L.leap}
    if(!ai.leapGo||ai.leapLap!==c.lap)continue;
    if(to<=95){if(to<14&&sp<lp.vmin+2){ai.leapGo=false;continue}leapRun=true;leaping=lp;break} // not fast enough: brake for the bend instead
    if(past<45&&!c.falling&&(c.drops|0)===ai.leapDrops){leaping=lp;break}
  }
  if(leapRun)ai.leapDrops=c.drops|0;
  // ---- ram a rival toward an open edge (never in practice) ----
  ai.ramCd-=STEP;
  if(ai.ramT>0){ai.ramT-=STEP;const r=ai.ram;if(!r||!r.alive||r.falling||r.shieldT>0)ai.ramT=0}
  else if(!practice&&state==='race'&&L.ram>0&&ai.ramCd<=0&&!cutting&&!leaping){
    ai.ramCd=.5;let best=null,bs=0;
    for(const r of cars){
      if(r===c||!r.alive||r.falling||r.shieldT>0||Math.abs(r.y-c.y)>1.5)continue;
      const dx=r.x-c.x,dz=r.z-c.z,d=Math.hypot(dx,dz),reach=battle?20:15;if(d>reach||d<1)continue;
      const ahead=(dx*fx+dz*fz)/d;if(ahead<.1)continue;
      const ri=r.idx,rl=(r.x-PX[ri])*NX[ri]+(r.z-PZ[ri])*NZ[ri],sg=Math.sign(rl);
      if(barrierAt(ri,rl)||edgeOf(ri,rl)===3||CROSS[ri]||Math.abs(rl)<HW[ri]*(battle?.15:.3))continue; // only worth it next to a drop right at the road
      if(Math.sign(rl-lat)!==sg)continue;                       // we must be on the inside of them
      const s=(Math.abs(rl)/HW[ri])*(c.m/r.m)*(battle?1.6:1)*(1.2-d/reach);
      if(s>bs){bs=s;best=r}
    }
    if(best&&bs*L.ram>(battle?.4:.55)){ai.ram=best;ai.ramT=.7+L.ram*.8;ai.ramCd=3+Math.random()*4/L.ram}
  }
  // ---- battle: hunt. Pick the nearest rival along the road (people a little sooner than CPU cars), run it down when
  // it is ahead, ease off and let it come when it is behind, and ram it once it is close. Two cars that pick each
  // other always meet: the one in front waits, the one behind charges ----
  if(battle&&!practice&&state==='race'&&!cutting&&!leaping){
    ai.huntCd=(ai.huntCd||0)-STEP;
    const gapTo=r=>{let g=w(r.idx-i);if(g>n/2)g-=n;return g};
    if(ai.huntCd<=0||!ai.hunt||!ai.hunt.alive||ai.hunt.falling){
      ai.huntCd=.6;let bd=1e9;ai.hunt=null;
      for(const r of cars){if(r===c||!r.alive||r.falling)continue;
        const d=Math.abs(gapTo(r))*(r.bot?1:.7)*(r.shieldT>0?1.8:1);
        if(d<bd){bd=d;ai.hunt=r}}
    }
    const r=ai.hunt;
    if(r&&!r.falling){
      const g=gapTo(r);
      if(g<-10&&ai.ramT<=0)pace=Math.min(pace,BATTLE_WAIT[cpuLevel]);           // it is behind: let it come
      if(g>0&&g*SPACING<26&&ai.ramT<=0&&ai.huntRamCd<=0&&Math.abs(r.y-c.y)<1.5&&!(r.shieldT>0)){
        ai.ram=r;ai.ramT=.8+Math.max(L.ram,.3)*.8;ai.huntRamCd=1.2+Math.random()*1.5;
      }
    }
    ai.huntRamCd=(ai.huntRamCd||0)-STEP;
  }
  const ramming=ai.ramT>0&&ai.ram;
  ai.cutting=!!cutting||!!leaping||(ai.cutting&&c.falling);

  // ---- other cars and hazards ahead: find a free lane past all of them, nearest the line ----
  let dodge=null,dodgeAl=0;
  if(!ramming&&!cutting&&!cutSet&&!leaping){
    const range=12+sp,blocks=[];
    const look=(x,z,r,vx,vz)=>{
      const dx=x-c.x,dz=z-c.z,al=dx*TX[i]+dz*TZ[i];if(al<1.5||al>range||Math.abs(dx*NX[i]+dz*NZ[i])>HW[i]+6)return;
      if(vx!==undefined&&sp-(vx*TX[i]+vz*TZ[i])<1.5)return; // a car that is not slower: just follow
      const j=w(i+Math.round(al/SPACING)),ol=(x-PX[j])*NX[j]+(z-PZ[j])*NZ[j],gap=r+c.spec.rad+1.3;
      blocks.push([ol-gap,ol+gap,al,j]);
    };
    for(const o of cars)if(o!==c&&o.alive&&!o.falling&&Math.abs(o.y-c.y)<1.5)look(o.x,o.z,1.3,o.vx,o.vz);
    if(L.smart>.5)for(const h of hazards)if(!h.dead&&Math.abs(h.y-c.gy)<1.5)look(h.x,h.z,h.r);
    if(L.smart>.3)for(const m of mortars)if(m.owner!==c&&Math.abs(m.ty-c.gy)<3)look(m.tx,m.tz,MORTAR_R*.75); // get out of a landing ring
    for(const b of crates)if(b.alive&&!b.falling)look(b.x,b.z,1.2);
    if(blocks.length){
      const j0=w(i+Math.round(Math.min(range,30)/SPACING)),mL=HW[j0]-(EL[j0]?1.5:2.2),mR=HW[j0]-(ER[j0]?1.5:2.2),lane=clamp(P.off[j0]+ai.pers,-mL,mR);
      const free=v=>blocks.every(b=>v<=b[0]||v>=b[1]);
      if(!free(lane)){
        let best=null;
        for(const b of blocks)for(const v of[b[0],b[1]])if(v>=-mL&&v<=mR&&free(v)&&(best===null||Math.abs(v-lane)<Math.abs(best-lane)))best=v;
        let near=1e9;for(const b of blocks)if(lane>b[0]&&lane<b[1])near=Math.min(near,b[2]);
        if(best===null)pace=Math.min(pace,.75);else{dodge=best;dodgeAl=near}
      }
    }
  }
  // ---- a row of pickups ahead and nothing in hand: move over for the one that takes the least change of line ----
  if(dodge===null&&!c.item&&!ramming&&!cutting&&!cutSet&&!leaping&&state==='race'){
    let best=null,bd=1e9;
    for(const p of pickups){if(p.t>0||Math.abs(p.y-c.gy)>2)continue;
      const g=w(p.i-i);if(g<3||g>35||p.lat<P.lo[p.i]||p.lat>P.hi[p.i])continue; // 4 to 45 m up the road, and not out by an open edge
      const d=Math.abs(p.lat-(P.off[p.i]+ai.bias));if(d<bd){bd=d;best=p}}
    if(best){dodge=best.lat;dodgeAl=w(best.i-i)*SPACING}
  }
  if(dodge!==null)want=dodge;
  want=clamp(want,P.lo[i]-.6,P.hi[i]+.6);
  ai.bias+=(want-P.off[i]-ai.bias)*Math.min(1,STEP*(dodge!==null?8:2));

  // ---- where to steer: a point on the line a speed-dependent distance ahead (pure pursuit) ----
  // dodging: aim straight for the gap beside the obstacle, so the car moves over in time
  const Ld=clamp(5+sp*.3,6,20)*L.look,a=w(i+Math.round((dodge!==null?clamp(dodgeAl,11,Ld):Ld)/SPACING));
  let ox=clamp(dodge!==null?dodge:P.off[a]+ai.bias,-HW[a]+1.4,HW[a]-1.4),tx=PX[a]+NX[a]*ox,tz=PZ[a]+NZ[a]*ox;
  if(cutting){ // turn off the open edge at the angle that drops the car onto the near half of the road below
    const tf=Math.sqrt(2*Math.max(1,cutting.dy)/G)+.08,vl=Math.max(3,cutting.d-HW[i]-HW[cutting.l]*.45)/tf,ang=Math.asin(clamp(vl/Math.max(sp,10),.15,cutting.flip?.95:.75));
    const hd=Math.atan2(TX[i],TZ[i])-cutting.side*ang;tx=c.x+Math.sin(hd)*10;tz=c.z+Math.cos(hd)*10;
  }else if(ramming){
    const r=ai.ram,ri=r.idx,rl=(r.x-PX[ri])*NX[ri]+(r.z-PZ[ri])*NZ[ri],sg=Math.sign(rl);
    tx=r.x+r.vx*.18+NX[ri]*sg*1.2;tz=r.z+r.vz*.18+NZ[ri]*sg*1.2;
    if(Math.abs(lat)>HW[i]-2.2&&Math.sign(lat)===sg&&!edgeOf(i,lat))ai.ramT=0; // about to follow them off: stop
  }
  const dx=tx-c.x,dz=tz-c.z,dist=Math.max(2,Math.hypot(dx,dz));
  const alpha=wrapA(Math.atan2(dx,dz)-c.h);
  if(L.wobble){ai.wobT-=STEP;if(ai.wobT<=0){ai.wobT=.3+Math.random()*.6;ai.wob=(Math.random()-.5)*2*L.wobble}}
  const yaw=2*Math.sin(alpha)/dist*Math.max(sp,7)+ai.wob*2;
  const drifting=ai.hb&&sp>8;
  const rate=(drifting?S.driftTurn:S.turn)*Math.max(.35,Math.min(1,sp/6))*(1-sp/S.maxV*FEEL.speedSteer);
  let steer=clamp(-yaw/rate,-1,1);
  if(Math.abs(alpha)>1.6)steer=alpha>0?-1:1;

  // ---- speed: the plan's speed here and just ahead, less when off the line or close to an open edge ----
  let vt=Math.min(V[i],V[w(i+2)],V[w(i+5)]);
  // In a slipstream, or left behind, a car has less drag (dragOf in js/physics.js). Where only its top speed holds a CPU
  // driver back it takes the extra like anybody else, as far as it can still brake down to the plan before the next bend
  {const U=botSurfAt(i),top=S.maxV*L.top*U.top,f=vt>=top-.5?dragOf(c):1;
    if(f<1){let d=0,k=0;while(k<70&&V[w(i+k)]>=top-.5){d+=P.ds[w(i+k)];k++}
      vt=Math.min(top/Math.sqrt(f),Math.sqrt(top*top+2*S.brake*L.brake*U.brake*Math.max(0,d-6)))}}
  const edge=HW[i]-Math.abs(lat),out=(c.vx*NX[i]+c.vz*NZ[i])*Math.sign(lat);
  if(!edgeOf(i,lat)&&edge<2.2&&out>1&&!cutting)vt=Math.min(vt,sp-4);           // sliding toward a drop: scrub speed
  if(Math.abs(alpha)>.8)vt=Math.min(vt,Math.max(12,S.maxV*.5));
  if(cutting)vt=cutting.flip?23:Math.max(vt,S.maxV*.6);
  if(leaping)vt=leapRun?Math.min(S.maxV*1.1,leaping.vmin+4.5):S.maxV;
  if(ramming)vt=S.maxV;
  // easier drivers ease off when far ahead of every person in the race, so a shared screen stays fun
  if(L.ease<1&&!practice){
    let best=-1e9;for(const o of cars)if(!o.bot&&o.alive)best=Math.max(best,o.prog);
    if(best>-1e9&&c.prog-best>40)pace*=L.ease;
  }
  vt*=pace;
  const thr=clamp((vt-sp)/2.5,-1,1);

  // ---- drifting on purpose through long tight bends: slide in, straighten out for the boost ----
  ai.driftCd-=STEP;
  let hb=false;
  if(L.drift>0&&ownCars()&&!ramming&&!cutting&&!leaping){ // only where a drift earns a boost
    if(ai.hb)hb=(P.drift[i]||P.drift[w(i+4)])&&sp>14&&Math.abs(alpha)<1.3&&!(c.knockT>0);
    else if(P.drift[w(i+3)]&&sp>20&&ai.driftCd<=0&&Math.abs(alpha)>.12){
      hb=(ai.mood+Math.random()*.02)<L.drift||S.boost>1.3;ai.driftCd=hb?0:1.5;
    }
  }
  if(ai.hb&&!hb)ai.driftCd=1;
  ai.hb=hb;
  if(leaping&&!leapRun){ // past the crest: hold the heading the plan worked out, off the edge
    if(ai.leapH===undefined)ai.leapH=c.h+leaping.turn;
    return{thr:.6,steer:clamp(-wrapA(ai.leapH-c.h)*4,-1,1),hb:false,item};
  }
  ai.leapH=undefined;
  // just down from a jump or a drop, crossways (or facing back) on the road: brake and swing round
  ai.recT=Math.max(0,(ai.recT||0)-STEP);
  if(cutting||leaping){ai.recT=3;ai.recDrops=c.drops|0}
  if(ai.recT>0&&(c.drops|0)>ai.recDrops&&Math.abs(alpha)>.5){
    return{thr:sp>10?-1:.4,steer:alpha>0?-1:1,hb:false,item};
  }
  return{thr,steer,hb,item};
}

// ---------- power-ups ----------
// a few seconds after picking one up, a CPU driver uses it anyway; until then it waits for a good moment
function botWantsItem(c,P,L,V){
  // held: seconds this driver has been ready to use it; once it has started on an item, the rest follows sooner
  const fx=Math.sin(c.h),fz=Math.cos(c.h),sp=Math.hypot(c.vx,c.vz),held=-c.botItemT+(c.used?6:0),n=N,w=i=>(i%n+n)%n;
  const rivals=cars.filter(o=>o!==c&&o.alive&&!o.falling);
  const rel=o=>{const dx=o.x-c.x,dz=o.z-c.z;return{d:Math.hypot(dx,dz),al:dx*fx+dz*fz,lt:-dx*fz+dz*fx}};
  const near=r=>rivals.some(o=>rel(o).d<r);
  const behind=(lo,hi,wide)=>rivals.some(o=>{const q=rel(o);return q.al<-lo&&q.al>-hi&&Math.abs(q.lt)<wide});
  const ahead=(lo,hi,wide)=>rivals.some(o=>{const q=rel(o);return q.al>lo&&q.al<hi&&Math.abs(q.lt)<wide});
  const hunted=missiles.some(p=>p.t===c&&!p.missed)||mortars.some(m=>m.owner!==c&&Math.hypot(m.tx-c.x,m.tz-c.z)<MORTAR_R+3);
  const open=k=>{const o=cars[k];if(!o)return false;const i=o.idx,l=(o.x-PX[i])*NX[i]+(o.z-PZ[i])*NZ[i];return!edgeOf(i,l)&&HW[i]-Math.abs(l)<3.5};
  // nothing to brake for over the next stretch: a boost is not wasted
  let clear=true;for(let k=0;k<45;k+=3)if(V[w(c.idx+k)]<c.spec.maxV*.9){clear=false;break}
  // a bend is coming, or the car is in one: where what is dropped behind does most harm
  let corner=false;for(let k=0;k<14;k+=2)if(V[w(c.idx+k)]<c.spec.maxV*botSurfAt(w(c.idx+k)).top*.92){corner=true;break}
  const inLane=(x,z,r)=>{const dx=x-c.x,dz=z-c.z,al=dx*fx+dz*fz,lt=Math.abs(-dx*fz+dz*fx);return al>2&&al<12&&lt<r+1.5};
  const blocked=hazards.some(h=>!h.dead&&inLane(h.x,h.z,h.r))||crates.some(b=>b.alive&&!b.falling&&inLane(b.x,b.z,1.2));
  // scattergun: a rival right beside you, best when it is near an open edge
  const beside=()=>rivals.some(o=>{const q=rel(o);return Math.abs(q.lt)>1.5&&q.d<SCAT.range*.9&&Math.abs(q.al)<Math.abs(q.lt)*1.6+1.5&&Math.abs(o.y-c.y)<3&&!(o.shieldT>0)&&(open(cars.indexOf(o))||battle||Math.abs(q.lt)<8)});
  if(c.item==='scatter'&&c.ammo<SCAT.shells)return beside()||Math.abs(roundTime-c.scatAt)>6; // shells left: save them for a rival beside you
  if(Math.random()>L.smart)return held>2.5; // a less careful driver just uses it after a while
  switch(c.item){
    // grapple: someone a fair way ahead on the road and nothing to brake for, or far behind the leader in classic
    case'hook':{let t=null;for(const o of rivals){const g=w(o.idx-c.idx);if(g>12&&g*SPACING<HOOK.reach*.9&&Math.abs(o.y-c.y)<4&&!(o.shieldT>0))t=o}
      return(!!t&&(clear||battle||leader!==c))||held>10}
    case'scatter':return beside()||held>9;
    // what goes out of the back waits for a rival close behind and a bend to catch it in
    case'oil':return(corner&&behind(2,24,4.5))||held>9;
    case'mine':return(corner&&behind(2,30,5))||held>9;
    // the guns wait for their laser sight to lock on
    case'gun':return!!lockOn(c,'gun')||held>8;
    case'missile':{const t=lockOn(c,'missile')||(held>4&&pickRival(c));return!!t&&!(t.shieldT>0)}
    case'mortar':return!!rivalAhead(c,20,80)||held>(battle?5:9);
    case'flame':return behind(1,FLAME.range*.85,3.5)||held>8;
    case'drum':return(corner&&behind(8,28,7))||held>9;
    // a flash: with rivals close, best when one of them is near an open edge
    case'flash':return rivals.some(o=>rel(o).d<45&&(battle||open(cars.indexOf(o))))||held>6;
    case'strike':return false; // only knocked-out cars get one (updateStrikes)
    case'shield':return hunted||blocked||rivals.some(o=>{const q=rel(o);return q.d<6&&((o.vx-c.vx)*(c.x-o.x)+(o.vz-c.vz)*(c.z-o.z))>q.d*4})||held>9;
    // a hop flies a long way at speed and cannot steer: keep it to bounce back from a slide off the edge,
    // and only spend it on a long flat straight after holding it a good while
  }
  return held>3; // a power-up this driver does not know yet
}
