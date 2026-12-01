// Ledge Rush · Driving, collisions, falling and landing, and following progress along the road.
// ================= physics =================
const G=54; // gravity
// how much of its drag a car has left (DRAFT in js/core.js): less in the slipstream of a car straight ahead, and
// less again for a car left well behind early in a round with three or more racing
function dragOf(c){
  let f=1,n=0;
  for(const o of cars){if(!o.alive)continue;n++;if(o===c||o.falling)continue;
    const dx=o.x-c.x,dz=o.z-c.z,d=Math.hypot(dx,dz),sp=Math.hypot(o.vx,o.vz),near=DRAFT.reach-d/CAM.len;
    if(near>0&&sp>1&&dx*o.vx+dz*o.vz>DRAFT.cone*d*sp&&Math.abs(o.y-c.y)<1.5)f=Math.min(f,1-near*DRAFT.gain)}
  if(c.off&&n>=DRAFT.field&&roundTime<DRAFT.early)f*=DRAFT.far;
  return f;
}
const boosted=c=>c.boostT>0||c.kickT>0; // a drift boost or a turbo start: the flames, the speed lines and the sound
const HURT_SIGN=-1; // which way a positive steer turns, as seen from the car's right side
function drive(c,inp,dt){
  const S=c.spec,fx=Math.sin(c.h),fz=Math.cos(c.h),rx=-fz,rz=fx;
  c.steer+=(clamp(inp.steer+HURT_SIGN*hurtPull(c)*clamp(Math.abs(c.vf||0)/12,0,1),-1,1)-c.steer)*Math.min(1,dt*FEEL.steerRate); // bent wheels pull to their side (HURT in js/cars.js)
  c.boostT=Math.max(0,c.boostT-dt);c.slickT=Math.max(0,c.slickT-dt);c.knockT=Math.max(0,c.knockT-dt);
  c.shieldT=Math.max(0,c.shieldT-dt);c.springT=Math.max(0,c.springT-dt);
  if(c.y-c.gy>.15){
    c.yr=-c.steer*S.turn*.3;c.h+=c.yr*dt;c.h+=c.w*dt;c.w*=Math.exp(-1.5*dt);
    c.vx*=1-.12*dt;c.vz*=1-.12*dt;c.charge=0;
    c.vf=c.vx*fx+c.vz*fz;c.vr=c.vx*rx+c.vz*rz;c.slip=0;
    return;
  }
  let vf=c.vx*fx+c.vz*fz,vr=c.vx*rx+c.vz*rz;
  const boosting=c.boostT>0,slick=c.slickT>0,SU=c.bot?botSurfAt(c.idx):surfAt(c.idx); // what the road under the car is made of
  const fire=c.flameT>0&&(battle||c!==leader),rough=!!c.rough,maxV=S.maxV*(boosting?FEEL.boostSpeed:1)*(slick?.85:1)*(fire?FLAME.boost:1)*(c.land?OPEN.slow:rough?FEEL.rough:1)*SU.top*hurtTop(c); // a flamethrower pushes you along a little
  const top=maxV/Math.sqrt(dragOf(c)); // in a tow, or left behind: the same pull runs out later
  let thr=boosting&&inp.thr>=0?Math.max(inp.thr,.7):inp.thr;
  // the start (TURBO in js/core.js): kickT counts a turbo start down from above zero, a bogged engine up from below
  if(c.kickT>0){vf+=TURBO.push*(c.kickRear?TURBO.rear:1)*Math.min(dt,c.kickT);c.kickT=Math.max(0,c.kickT-dt)}
  else if(c.kickT<0){c.kickT=Math.min(0,c.kickT+dt);thr=Math.min(thr,0)}
  // weight transfer: braking loads the nose (sharper turn-in, a lighter tail that steps out), throttle loads the tail
  const loadT=thr<0&&vf>1?1:thr>0?-.5:0;c.load=(c.load||0)+(loadT-(c.load||0))*Math.min(1,dt*FEEL.loadRate);
  // on ice the pull falls away as the car slides: cos^8 of the angle between its nose and its travel, down to SU.point
  const point=SU.point&&vf>1?Math.max(SU.point,(vf*vf/(vf*vf+vr*vr))**4):1;
  if(thr>0){const k=Math.max(0,vf)/top;vf+=S.accel*SU.drive*point*(boosting?FEEL.boostAccel:fire?FLAME.accel:1)*thr*dt*Math.max(0,1-k*k)} // strong pull that tapers late
  else if(thr<0){if(vf>1)vf+=thr*S.brake*SU.brake*dt;else vf=Math.max(-15,vf+thr*30*dt)}
  else vf-=vf*1.1*(SU.roll??SU.brake)*dt; // coasting: the road slows a car less the slicker it is (ice hardly at all)
  vf-=vf*.12*dt;
  {const i=c.idx,lat=(c.x-PX[i])*NX[i]+(c.z-PZ[i])*NZ[i]; // the loose strip along an open edge drags (RIM in js/core.js)
    c.grit=extOf(i,lat)-Math.abs(lat)<RIM.band&&!CROSS[i]&&!barrierAt(i,lat);if(c.grit)vf-=vf*RIM.drag*dt} // the last strip before a drop, at the road or beyond a shore
  if(vf>top)vf-=(vf-top)*Math.min(1,(rough?4:2.5)*dt); // rough ground beside the road drags a car down quickly
  const drift=inp.hb&&Math.abs(vf)>6,auth=Math.max(.35,Math.min(1,Math.abs(vf)/6))*(vf<-.5?-1:1);
  c.yr=-c.steer*(drift?S.driftTurn:S.turn)*auth*(1-Math.abs(vf)/maxV*FEEL.speedSteer)*(slick?.3:1)*(1+FEEL.loadTurn*c.load);
  c.h+=c.yr*dt;c.h+=c.w*dt;c.w*=Math.exp(-(slick?1.2:FEEL.spinDamp)*dt);
  let grip=drift?S.driftGrip:(Math.abs(c.steer)>.7&&vf>S.maxV*SU.top*.7?S.grip*FEEL.cornerGrip:S.grip);
  if(c.knockT>0)grip*=FEEL.knockGrip;
  grip*=SU.grip*(rough?FEEL.roughGrip:1)*(1-FEEL.loadGrip*Math.max(0,c.load));
  if(SU.fall)grip*=Math.max(SU.floor,1-SU.fall*Math.abs(vr)*Math.abs(vf)); // snow and ice: a slide at speed runs away
  if(HAND.help&&!drift){const ang=Math.atan2(Math.abs(vr),Math.abs(vf)+1)*57.2958;grip*=1+HAND.help*clamp((HAND.to-ang)/(HAND.to-HAND.from),0,1)} // Loose handling: a car going nearly straight still grips
  if(slick)grip=Math.min(grip,.5);
  // the tyres can only pull so hard: a big sideways slide (a shove, a landing, a flick) scrubs off at a steady rate
  vr-=Math.sign(vr)*Math.min(Math.abs(vr)*Math.min(1,grip*dt),FEEL.tyreMu*G*(SU.mu??SU.grip)*(rough?FEEL.roughGrip:1)*dt);
  if(drift)vf-=vf*.3*dt;
  // drift boost: slide for a while, straighten up, get a kick
  if(!ownCars())c.charge=0; // the Mashed rules have no drift boost
  else if(Math.abs(vr)>5&&vf>12&&!slick&&c.knockT<=0){c.charge=Math.min(FEEL.driftMax,c.charge+dt);c.chargeHold=.22}
  else if(c.charge>0&&(c.chargeHold-=dt)<=0){
    if(c.charge>=FEEL.driftMin){
      c.boostT=Math.max(c.boostT,(FEEL.boostBase+FEEL.boostExtra*(c.charge-FEEL.driftMin)/(FEEL.driftMax-FEEL.driftMin))*S.boost);
      emit('burst',c.x-fx*2,c.z-fz*2,0xff8a1f,8,10);rumble(c,.35,160);
    }
    c.charge=0;
  }
  c.vf=vf;c.vr=vr;c.slip=Math.abs(vr);
  c.vx=fx*vf+rx*vr;c.vz=fz*vf+rz*vr;
  // hills: slower up, faster down
  const sl=slopeAt(c.idx)*FEEL.hill;c.vx-=TX[c.idx]*sl*G*dt;c.vz-=TZ[c.idx]*sl*G*dt;
}
const massOf=b=>b.m*(b.shieldT>0?3:1);
// Bodies are one or two circles along their length. Hits apply an impulse at the contact point,
// so a clip on the tail spins a car and a square hit from behind shoves it forward.
function collide(a,b){
  const dx=b.x-a.x,dz=b.z-a.z,R=a.reach+b.reach;
  if(dx*dx+dz*dz>R*R||Math.abs(a.y-b.y)>1.5)return;
  const sa=Math.sin(a.h),ca=Math.cos(a.h),sb=Math.sin(b.h),cb=Math.cos(b.h),rr=a.cr+b.cr;
  let ov=0,nx=0,nz=0,px=0,pz=0;
  for(const oa of a.circles){const ax=a.x+sa*oa,az=a.z+ca*oa;
    for(const ob of b.circles){const ex=b.x+sb*ob-ax,ez=b.z+cb*ob-az,d2=ex*ex+ez*ez;
      if(d2<rr*rr){const d=Math.sqrt(d2)||.001,o=rr-d;if(o>ov){ov=o;nx=ex/d;nz=ez/d;px=ax+nx*(a.cr-o/2);pz=az+nz*(a.cr-o/2)}}}}
  if(ov<=0)return;
  const ma=massOf(a),mb=massOf(b),ia=1/ma,ib=1/mb,s=ia+ib;
  a.x-=nx*ov*ia/s;a.z-=nz*ov*ia/s;b.x+=nx*ov*ib/s;b.z+=nz*ov*ib/s;
  const rax=px-a.x,raz=pz-a.z,rbx=px-b.x,rbz=pz-b.z;
  const vn=(b.vx+b.w*rbz-a.vx-a.w*raz)*nx+(b.vz-b.w*rbx-a.vz+a.w*rax)*nz;
  if(vn>=0)return;
  const Ia=a.I*ma/a.m,Ib=b.I*mb/b.m,cra=raz*nx-rax*nz,crb=rbz*nx-rbx*nz;
  const j=(-(1+FEEL.restitution)*vn+FEEL.bumpKick)/(s+cra*cra/Ia+crb*crb/Ib);
  a.vx-=j*nx*ia;a.vz-=j*nz*ia;a.w-=cra*j/Ia;
  b.vx+=j*nx*ib;b.vz+=j*nz*ib;b.w+=crb*j/Ib;
  if(!a.crate&&!b.crate){a.hitBy=b;b.hitBy=a;a.hitAt=b.hitAt=roundTime}
  a.w=clamp(a.w,-7,7);b.w=clamp(b.w,-7,7);
  const hard=-vn;
  if(hard>5){
    a.knockT=Math.max(a.knockT,clamp(j*ia*.03,0,.4));b.knockT=Math.max(b.knockT,clamp(j*ib*.03,0,.4));
    shake=Math.min(1,shake+hard/40);rumble(a,hard/25,140);rumble(b,hard/25,140);
    emit('sparks',px,pz);bodyHit(a,px,pz,hard);bodyHit(b,px,pz,hard);
  }
}
function crashBody(b,g){
  b.y=g.y;b.vx=b.vz=b.vy=0;b.crashed=true;b.crashT=0;b.inWater=g.water;
  if(b.crate){
    emit('burst',b.x,b.z,g.water?0x9ef7f4:0xc4955a,12,15,g.y+1);
    if(g.water)emit('ring',b.x,b.z,8,0xd8fffe,g.y+.25);
    return;
  }
  wreckLook(b);statsDeath(b,g.water?'splash':'pancake');
  if(g.water){
    emit('burst',b.x,b.z,0x8ef5f2,22,19,g.y+1.1);
    emit('ring',b.x,b.z,11,0xe2fffd,g.y+.25);
  }else{
    emit('burst',b.x,b.z,COLORS[b.slot],18,18,g.y+1.2);
    emit('burst',b.x,b.z,0xff8a1f,10,14,g.y+1.4);
  }
  shake=Math.min(1,shake+.55);rumble(b,1,420);
}
// Progress follows the road sample a body is on. A drop onto another stretch of road moves it at once: a short cut
// counts, but a drop that skips most of a lap counts as dropping a lap behind instead (and that lap is no record).
function trackProg(b,i,drop){
  const old=b.prog,rel=((i-lastBase)%N+N)%N,dd=rel-b.rel;
  b.idx=i;
  if(dd<-N/2)b.lap++;else if(dd>N/2)b.lap--;
  b.rel=rel;b.prog=b.lap*N+rel;
  if(drop&&b.prog-old>N*SKIP){b.lap--;b.prog-=N;b.lapOk=false}
}
const SKIP=.35;
// heights are world heights; gy is the road surface under a body (or the last one it left)
// a car that hits a wall, a rock ridge or a bank dents where it struck: this much of the knock a car would give at that speed
const WALL_DENT=1.3;
function track(b,dt){
  if(b.falling){
    if(b.crashed){b.crashT+=dt;return}
    b.fallT=(b.fallT||0)+dt;const y0=b.y;
    b.vy-=G*dt;b.y+=b.vy*dt;b.x+=b.vx*dt;b.z+=b.vz*dt;b.vx*=1-.3*dt;b.vz*=1-.3*dt;
    if(b.vy<0){const k=deckAt(b.x,b.z,b.y-.05,y0+.05);if(k>=0){land(b,k,true);return}} // caught by a lower stretch of road
    const g=groundAt(b.x,b.z);
    if(b.y<=g.y)crashBody(b,g);
    return;
  }
  const y0=b.y,air=y0>b.gy+.02,prevVy=b.vy,g=b.spec?airG():G; // cars in flight follow the Jumps rule; crates do not
  b.x+=b.vx*dt;b.z+=b.vz*dt;
  if(b.crate){b.h+=b.w*dt;b.w*=Math.exp(-3*dt)}
  trackProg(b,nearest(b.x,b.z,b.idx,25),false);
  // Support: progress stays on b.idx; at a flat crossroads the other arm (at the same height) holds the car up too
  let sup=b.idx,lat=(b.x-PX[sup])*NX[sup]+(b.z-PZ[sup])*NZ[sup];
  if(Math.abs(lat)>extOf(sup,lat)+.2){
    const alt=deckAt(b.x,b.z,b.gy-1.2,b.gy+1.2);
    if(alt>=0&&circDist(N,alt,sup)>8){sup=alt;lat=(b.x-PX[alt])*NX[alt]+(b.z-PZ[alt])*NZ[alt]}
    if(alt===sup&&b.land&&!CROSS[alt]&&!b.crate&&circDist(N,alt,b.idx)>30)trackProg(b,alt,true); // over the land onto another stretch of road: from here on it is on that one, as after a drop // another stretch of road, not this one a few samples on: round the outside of a bend those see a spot past the edge as still theirs
  }
  const hw=HW[sup];
  if(b.spec&&!air&&Math.abs(lat)>hw)obstHit(b,2,sup); // bushes and boulders on the rough ground (js/scene.js)
  let onDeck=Math.abs(lat)<=extOf(sup,lat)+.2,onLand=false;
  // held by a wall, the start fence, or the barrier at the far side of a strip of land
  const bar=barrierAt(sup,lat),lim=bar-.35-b.rr-(bar>hw?.9:0);let sy=surfY(sup,b.x,b.z);
  // open land beside the road (OPEN in js/scene.js): the car is on the ground itself, which a steep slope turns into a wall
  if(!onDeck&&!bar){const h=landUnder(sup,lat,b.x,b.z,y0,air);
    if(h!==null){const step=Math.hypot(b.vx,b.vz)*dt;
      if(!air&&h-y0>.03&&h-y0>step*OPEN.steep){const v=Math.hypot(b.vx,b.vz);b.x-=b.vx*dt;b.z-=b.vz*dt;
        if(v>9&&b.spec){bodyHit(b,b.x+b.vx/v*b.rr,b.z+b.vz/v*b.rr,v*WALL_DENT);shake=Math.min(1,shake+v/50);rumble(b,v/30,140);emit('snd',1,b.x,b.z,v)}
        b.vx*=-.25;b.vz*=-.25;sy=Math.max(y0,landUnder(sup,lat,b.x,b.z,y0+OPEN.step,air)??y0)}
      else sy=h;
      onDeck=onLand=true}}
  b.land=onLand;
  if(bar&&Math.abs(lat)>lim&&y0-sy<2){
    const sg=Math.sign(lat),push=Math.abs(lat)-lim;
    b.x-=NX[sup]*sg*push;b.z-=NZ[sup]*sg*push;
    const vn=(b.vx*NX[sup]+b.vz*NZ[sup])*sg;
    if(vn>0){b.vx-=NX[sup]*sg*vn*1.35;b.vz-=NZ[sup]*sg*vn*1.35;if(vn>8){shake=Math.min(1,shake+vn/50);rumble(b,vn/30,120);if(!b.crate){emit('snd',1,b.x,b.z,vn);bodyHit(b,b.x+NX[sup]*sg*b.rr,b.z+NZ[sup]*sg*b.rr,vn*WALL_DENT)}}}
    onDeck=true;
  }
  // teetering on an open edge (TEETER in js/core.js): cars only, on the ground, where nothing holds them in
  if(b.spec){
    const sg=Math.sign(lat)||1,over=Math.abs(lat)-extOf(sup,lat);
    if(!air&&!bar&&!onLand&&!CROSS[sup]&&over>0&&over<=TEETER.out&&(b.tip||0)<1){
      b.tipV=(b.tipV||0)+(TEETER.base+TEETER.over*over+TEETER.self*(b.tip||0))*(b.assist?TEETER.assist:1)*dt;
      b.tip=Math.min(1,(b.tip||0)+b.tipV*dt);b.tipMax=Math.max(b.tipMax||0,b.tip);
      const k=1-TEETER.drag*dt;b.vx*=k;b.vz*=k;
      // which way it leans, as seen from the car: to its right (leanR) and to its nose (leanF)
      const fx=Math.sin(b.h),fz=Math.cos(b.h),ox=NX[sup]*sg,oz=NZ[sup]*sg;
      b.leanR=b.tip*(ox*-fz+oz*fx);b.leanF=b.tip*(ox*fx+oz*fz);
      if((b.tipBuzz=(b.tipBuzz||0)-dt)<=0){b.tipBuzz=.12;rumble(b,.2+.4*b.tip,90)}
      onDeck=b.tip<1;
      if(!onDeck){b.vx+=ox*TEETER.shove;b.vz+=oz*TEETER.shove} // over it goes
    }else if(b.tip>0||b.tipMax>0){
      if(onDeck&&!air){
        if(b.tipMax>=TEETER.saved&&b.tip<1&&!b.bot)emit('saved',b.slot);
        b.tipMax=0;
      }
      b.tipV=0;b.tip=Math.max(0,b.tip-TEETER.back*dt);
      const m=b.tip/Math.max(1e-6,Math.hypot(b.leanR||0,b.leanF||0));
      if(b.tip>0&&isFinite(m)){b.leanR*=m;b.leanF*=m}else{b.leanR=b.leanF=0}
    }
  }
  b.rough=onDeck&&Math.abs(lat)>hw+.3; // off the road, on the rough ground beside it
  b.overRoad=onDeck;
  if(onDeck){
    if(!air){
      const vr=clamp((sy-y0)/dt,-40,40);
      if(sy<y0-1e-4&&vr<b.vy-g*dt){b.vy-=g*dt;b.y=y0+b.vy*dt} // the road drops away faster than the car falls: airborne over the crest
      else{b.y=sy;b.vy=vr}
    }else{
      b.vy-=g*dt;b.y+=b.vy*dt;
      if(b.y<=sy){
        b.y=sy;b.vy=(b.vx*TX[sup]+b.vz*TZ[sup])*slopeAt(sup);
        if(!b.crate&&prevVy<-8){emit('burst',b.x,b.z,0xd8ad76,6,7,.3);rumble(b,.25,80)}
      }
    }
    b.gy=sy;
    if(b.y<=sy+.02&&sup===b.idx&&Math.abs(lat)<hw-2&&!CROSS[sup])b.safe=sup;
    return;
  }
  // past the edge: fly on while above the road it left, and land on any road below on the way down
  if(air){
    b.vy-=g*dt;b.y+=b.vy*dt;
    if(b.vy<0){const k=deckAt(b.x,b.z,b.y-.05,y0+.05);if(k>=0){land(b,k,false);return}}
    if(b.y>b.gy)return;
  }
  b.falling=true;b.fallT=0;b.fallAt=roundTime;b.fellBy=b.hitBy&&roundTime-b.hitAt<3.5?b.hitBy:null;
  b.vy=air?Math.min(prevVy,-4):Math.max(b.vy,0)+2;
  b.spin=[(Math.random()-.5)*6,(Math.random()-.5)*4,(Math.random()-.5)*6];rumble(b,.5,300);
  if(b.mesh&&b.mesh.contact)b.mesh.contact.visible=false;
}
// set down on road sample k from a fall or a flight
function land(b,k,fell){
  const y=surfY(k,b.x,b.z),hard=-b.vy;
  b.y=b.gy=y;b.vy=(b.vx*TX[k]+b.vz*TZ[k])*slopeAt(k);trackProg(b,k,true);
  if(fell){
    b.falling=false;b.fallT=0;b.fellBy=null;b.spin=[0,0,0];
    const m=b.mesh;if(m&&m.rig){m.rig.rotation.set(0,0,0);m.contact.visible=true}else if(m)m.root.rotation.set(0,b.h,0);
  }
  b.vx*=.88;b.vz*=.88;b.knockT=Math.max(b.knockT||0,.3);
  if(!b.crate){emit('burst',b.x,b.z,0xd8ad76,12,12,.3);shake=Math.min(1,shake+clamp(hard/60,.1,.4));rumble(b,clamp(hard/30,.3,.8),200);b.drops=(b.drops|0)+1}
}

