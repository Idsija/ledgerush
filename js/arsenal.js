// Ledge Rush · More weapons: laser sights and lock-on, the three-shell Mortar, Mines and the Oil slick trail (dropped one
// after another), the Flamethrower, the Barrel bomb, the Flash, and the Airstrike that knocked-out players get.
// The host runs all of it (updateArsenal); every device draws it (arsenalSync) from what the host sends.
// ================= arsenal =================
// Flamethrower: T seconds of fire out of the back; range and cone (half-angle, radians) of the stream; boost: top speed
// and pickup while it burns; slow: how fast a burning car loses speed (1/s); spin: how much the fire twists it
const FLAME={T:2.4,range:13,cone:.42,boost:1.1,accel:1.3,slow:1.6,spin:9},
  // Barrel bomb: n barrels, seconds between them, launch speed backward and upward, gravity, how far steering angles them
  // (radians at full lock), blast radius and power
  DRUM={n:2,every:.3,speed:22,up:5,g:38,angle:.8,R:7,pow:1,life:3,roll:.25}, // rolls along the road (roll: speed lost a second) and goes off after `life` s
  // Flash: how long a flash lasts, how fast it comes up and how long it holds before fading, and how bright it gets
  // (calm: with the system's reduce-motion setting). One soft rise and one slow fade: it never flickers.
  FLASH={T:3.2,rise:.22,hold:.7,peak:.84,calm:.6,split:.65},
  // Airstrike: seconds after going out before the crosshair shows, seconds between strikes, crosshair speed,
  // bomb fall time, blast radius and power, and how high the bomb falls from. lock: seconds the crosshair must sit on a
  // car (within lockR) to lock on, its ring then turns red and follows the car; home: how fast (m/s) a locked bomb
  // drifts toward where its car will be when it lands, so a hard brake or a late swerve can still beat it
  STRIKE={wait:1,reload:6.5,speed:60,T:1.2,R:8,pow:1.3,height:44,lock:.75,lockR:4.5,home:16};
const STRIKE_AIM={easy:{tol:7,speed:.6,react:1.2},normal:{tol:4.5,speed:.85,react:.5},hard:{tol:3,speed:1,react:.15}};
let barrels=[];

// the car c's laser sight is locked on: the nearest rival straight ahead, in a narrow beam (wider and longer for the Seeker)
function lockOn(c,kind){
  if(!c||!c.alive||c.falling||c.crashed)return null;
  const gun=kind==='gun',hi=gun?GUN.range:MIS.range,fx=Math.sin(c.h),fz=Math.cos(c.h);let best=null,bd=1e9;
  for(const o of cars){if(o===c||!o.alive||o.falling||o.crashed)continue;
    const dx=o.x-c.x,dz=o.z-c.z,al=dx*fx+dz*fz,lt=Math.abs(dx*fz-dz*fx);
    if(al>2&&al<hi&&lt<(gun?2+al*.07:3.5+al*.15)&&Math.abs(o.y-c.y)<6&&al<bd){bd=al;best=o}}
  return best;
}
const sightKind=c=>c.gunN>0||c.item==='gun'?'gun':c.item==='missile'?'missile':null;

// ---------- using one ----------
function useArsenal(c,it){
  const fx=Math.sin(c.h),fz=Math.cos(c.h);
  if(it==='flame'){c.flameT=FLAME.T;rumble(c,.4,300);emit('burst',c.x-fx*3,c.z-fz*3,0xff8a1f,8,10,.8)}
  else if(it==='drum'){c.drumN=DRUM.n;c.drumT=0}
  else if(it==='flash'){ // everyone else is dazzled for a moment: their cars flare and their steering wanders (CPU drivers lift off too)
    for(const o of cars)if(o!==c&&o.alive){o.blindT=FLASH.T;o.blindAt=roundTime;o.blindBy=c}
    emit('flash',c.x,c.z);rumble(c,.3,120);
  }
}
// the things that come out one after another: mortar shells, mines, oil pools and barrels
function fireShell(c,k){
  const fx=Math.sin(c.h),fz=Math.cos(c.h),t=rivalAhead(c,10,85),sc=()=>(Math.random()-.5)*2*MOR.spread;let tx,ty,tz;
  if(t){ // where the car will be when the shell lands: the three shells walk on ahead of it, a few metres apart, never quite exact
    const step=k*MOR.walk;tx=t.x+t.vx*MOR.T+fx*step+sc();tz=t.z+t.vz*MOR.T+fz*step+sc();ty=t.gy;
    // never on the shooter's own nose: the ring stays clear ahead of where the shooter will be by then
    const ax=c.x+c.vx*MOR.T,az=c.z+c.vz*MOR.T,gap=(tx-ax)*fx+(tz-az)*fz,need=MORTAR_R+MOR.clear;
    if(gap<need){tx+=fx*(need-gap);tz+=fz*(need-gap)}}
  else{ // nobody ahead: down the road, each shell a little further
    const v=Math.max(0,c.vf),d=Math.min(85,Math.max(30+k*10+v*.6,v*MOR.T+MORTAR_R+MOR.clear+k*MOR.walk)); // clear of where the shooter will be
    const dir=c.vx*TX[c.idx]+c.vz*TZ[c.idx]<0?-1:1,i=wrapI(c.idx+dir*Math.round(d/SPACING));
    const lat=clamp((c.x-PX[c.idx])*NX[c.idx]+(c.z-PZ[c.idx])*NZ[c.idx]+sc(),-HW[i]*.6,HW[i]*.6);
    tx=PX[i]+NX[i]*lat;tz=PZ[i]+NZ[i]*lat;ty=PY[i];
  }
  const mark=markMesh();mark.position.set(tx,ty+.12,tz);
  mortars.push({id:++uid,sx:c.x,sy:c.gy+1.6,sz:c.z,tx,ty,tz,x:c.x,y:c.gy+1.6,z:c.z,t:0,T:MOR.T,H:10+Math.hypot(tx-c.x,tz-c.z)*.15,owner:c,mesh:shellMesh(),mark});
  emit('burst',c.x,c.z,0x6b6b5a,10,8,1.4);shake=Math.min(1,shake+.12);rumble(c,.5,140);
}
// a shell from nowhere on a camping car in Battle (js/battle.js campRules): it falls straight down onto where the car will be
function dropShellOn(t){
  const tx=t.x+t.vx*MOR.T,tz=t.z+t.vz*MOR.T,ty=t.gy,mark=markMesh();mark.position.set(tx,ty+.12,tz);
  mortars.push({id:++uid,sx:tx,sy:ty+34,sz:tz,tx,ty,tz,x:tx,y:ty+34,z:tz,t:0,T:MOR.T,H:0,owner:null,mesh:shellMesh(),mark});
}
function dropMine(c){ // the three go left, middle, right of the car's line, so they cover most of a lane or two
  const fx=Math.sin(c.h),fz=Math.cos(c.h),back=c.spec.len+MINE.r+1.2,side=((c.mineN|0)-2)*MINE.spread; // out of its own reach
  const x=c.x-fx*back-fz*side,z=c.z-fz*back+fx*side,rot=c.h,m=mineMesh();
  m.position.set(x,c.gy+.08,z);m.rotation.y=rot;
  hazards.push({id:++uid,k:1,x,y:c.gy,z,rot,r:MINE.r,life:22,hits:0,arm:MINE.arm,owner:c,mesh:m});
  emit('burst',x,z,0xe0392d,5,7,.5);rumble(c,.25,90);
}
function dropOil(c){
  const fx=Math.sin(c.h),fz=Math.cos(c.h),back=c.spec.len+c.spec.rad+1.2,x=c.x-fx*back,z=c.z-fz*back,rot=Math.random()*6,sc=OIL.r/3.6,m=oilMesh();
  m.position.set(x,c.gy+.08,z);m.rotation.y=rot;m.scale.setScalar(sc);
  hazards.push({id:++uid,k:0,x,y:c.gy,z,rot,sc,r:OIL.r,life:OIL.life,hits:0,arm:.5,owner:c,mesh:m});
  if(c.oilN%3===0)emit('splat',x,z);
}
// a barrel goes up and back; steering while it goes swings it toward that side
function throwBarrel(c){
  const fx=Math.sin(c.h),fz=Math.cos(c.h),rx=-fz,rz=fx,st=clamp(c.steer||0,-1,1),a=DRUM.angle*Math.abs(st),sd=Math.sign(st);
  const ux=-fx*Math.cos(a)+rx*sd*Math.sin(a),uz=-fz*Math.cos(a)+rz*sd*Math.sin(a),back=c.spec.len+c.spec.rad+.6;
  barrels.push({id:++uid,x:c.x-fx*back,y:c.gy+1.6,z:c.z-fz*back,vx:ux*DRUM.speed+c.vx*.2,vz:uz*DRUM.speed+c.vz*.2,vy:DRUM.up,owner:c,arm:.15,rot:0,life:DRUM.life,mesh:barrelMesh()});
  emit('burst',c.x-fx*back,c.z-fz*back,0x2f8f46,6,8,1.2);rumble(c,.35,110);shake=Math.min(1,shake+.06);
}
function barrelBoom(b){b.dead=true;scene.remove(b.mesh);emit('mine',b.x,b.z);blast(b.x,b.y,b.z,DRUM.R,DRUM.pow,b.owner,'drum')}

// ---------- the host, every step ----------
function updateArsenal(dt){
  for(const c of cars){
    const busy=c.alive&&!c.falling&&!c.crashed;
    if(!busy){c.morN=c.mineN=c.oilN=c.drumN=0;c.flameT=0}
    if(c.morN>0&&(c.morT-=dt)<=0){c.morT=MOR.every;fireShell(c,c.morK|0);c.morK=(c.morK|0)+1;c.morN--}
    if(c.mineN>0&&(c.mineT-=dt)<=0){c.mineT=MINE.every;dropMine(c);c.mineN--}
    if(c.oilN>0&&(c.oilT-=dt)<=0){c.oilT=OIL.every;dropOil(c);c.oilN--}
    if(c.drumN>0&&(c.drumT-=dt)<=0){c.drumT=DRUM.every;throwBarrel(c);c.drumN--}
    if(c.blindT>0)c.blindT=Math.max(0,c.blindT-dt);
    if(c.flameT>0){c.flameT=Math.max(0,c.flameT-dt);burn(c,dt)}
  }
  for(const b of barrels){
    const y0=b.y;b.x+=b.vx*dt;b.z+=b.vz*dt;b.arm-=dt;b.life-=dt;b.rot+=dt*Math.hypot(b.vx,b.vz)/.72;
    if(b.arm<=0)for(const o of cars)if(o.alive&&!o.falling&&Math.abs(o.y+.8-b.y)<1.8&&carDist2(o,b.x,b.z)<(o.cr+.8)**2){barrelBoom(b);break}
    if(b.dead)continue;
    if(b.life<=0){barrelBoom(b);continue}
    if(b.rolling){ // on the road: it follows the surface, slowing a little; off the side it drops
      const s=Math.max(0,1-DRUM.roll*dt);b.vx*=s;b.vz*=s;
      const k=deckAt(b.x,b.z,b.y-1.5,b.y+.1);if(k>=0){b.y=surfY(k,b.x,b.z)+.72;b.mesh.position.set(b.x,b.y,b.z);b.mesh.rotation.set(b.rot,Math.atan2(b.vx,b.vz),0);continue}
      b.rolling=false;b.vy=0}
    b.vy-=DRUM.g*dt;b.y+=b.vy*dt;
    if(b.vy<0){const k=deckAt(b.x,b.z,b.y-.77,y0-.67);
      if(k>=0){b.y=surfY(k,b.x,b.z)+.72;b.rolling=true;b.vy=0;emit('burst',b.x,b.z,0x6b6b5a,4,6,.4);continue} // lands on a road and rolls
      const g=groundAt(b.x,b.z);if(b.y<=g.y){b.y=g.y;barrelBoom(b);continue}} // over the edge: it goes off down on the mat
    b.mesh.position.set(b.x,b.y,b.z);b.mesh.rotation.set(b.rot,Math.atan2(b.vx,b.vz),0);
  }
  barrels=barrels.filter(b=>!b.dead);
  updateStrikes(dt);
}
// the flamethrower: a cone of fire behind c. A car in it slows, twists and gets scorched; armed mines in it go off.
function burn(c,dt){
  const fx=Math.sin(c.h),fz=Math.cos(c.h),tan=Math.tan(FLAME.cone);
  const inFire=(x,z,y)=>{const dx=x-c.x,dz=z-c.z,b=-(dx*fx+dz*fz),lt=Math.abs(dx*fz-dz*fx);
    return b>c.spec.len&&b<FLAME.range&&lt<1.4+b*tan&&Math.abs(y-c.y)<2.5?1-b/FLAME.range:0};
  for(const o of cars){if(o===c||!o.alive||o.falling)continue;const k=inFire(o.x,o.z,o.y);if(!k)continue;
    if(o.shieldT>0){if(Math.random()<dt*8)emit('sparks',o.x,o.z);continue}
    const s=Math.max(0,1-FLAME.slow*(.4+.6*k)*dt),sd=Math.sign((o.x-c.x)*fz-(o.z-c.z)*fx)||1;o.vx*=s;o.vz*=s;o.w+=sd*FLAME.spin*(.4+.6*k)*dt;o.knockT=Math.max(o.knockT,.12);
    o.hitBy=c;o.hitAt=roundTime;wpnHit(o,'flame',c);
    o.burnE=(o.burnE||0)+dt;if(o.burnE>.16){o.burnE=0;emit('burn',o.x,o.z);bodyHit(o,c.x,c.z,10);rumble(o,.35,90)}}
  for(const h of hazards)if(h.k===1&&!h.dead&&h.arm<=0&&inFire(h.x,h.z,h.y))h.chain=.05;
}

// ---------- Airstrike: knocked-out players get a crosshair and drop bombs on the cars still racing ----------
// In classic, grand prix and a battle to 3 crashes, a car that is out (and is not the last one standing) gets a crosshair
// on the road a moment later. Its steering moves the crosshair across the screen and its item key drops a bomb there.
const strikeOn=()=>state==='race'&&!practice&&!trial&&(!battle||battleWin==='lives')&&cars.filter(c=>c.alive).length>=2;
// which way is "up the screen" for this player: the shared camera turns with the road, a battle chase view turns
// with the car it watches (the leader, once you are out), and a "point the way" view turns with the road under its car
function strikeYaw(c){
  if(!battle)return camYaw;
  const v=views.find(v=>v.car===c);if(v)return v.yaw;
  if(!CAM.chase.on||c.mode==='point'||!leader)return c.gridH===undefined?Math.PI:c.gridH;
  return Math.hypot(leader.vx,leader.vz)>4?Math.atan2(leader.vx,leader.vz):leader.h;
}
// the screen direction a player holds and whether the item key is down: x right, y down, as on the screen
function aimRaw(c){
  let x=0,y=0,fire=false;
  if(c.net){const n=c.netIn;if(n&&performance.now()-n.at<=700){x=n.steer;y=-n.thr;fire=!!(n.item||n.latch);n.latch=false}}
  else if(c.src[0]==='t'){x=TOUCH.x;y=TOUCH.y;fire=TOUCH.btn.item.size>0;if(Math.hypot(x,y)<.2)x=y=0}
  else if(c.src[0]==='k'){const m=KB[+c.src[2]].keys,h=a=>keys.has(m[a])?1:0;x=h('right')-h('left');y=h('down')-h('up');fire=!!h('item')}
  else{const g=padList[+c.src[2]];if(g){const b=i=>!!(g.buttons[i]&&g.buttons[i].pressed);x=g.axes[0]||0;y=g.axes[1]||0;
    if(Math.hypot(x,y)<.2)x=y=0;if(b(14))x=-1;if(b(15))x=1;if(b(12))y=-1;if(b(13))y=1;fire=b(2)||b(3)||b(4)}}
  const m=Math.hypot(x,y);if(m>1){x/=m;y/=m}
  return{x,y,fire};
}
// a CPU driver that is out picks the leader (in battle the nearest car), aims where it will be when the bomb lands,
// and drops when close enough; easy drivers aim loosely and slowly
function botAim(c,s){
  const L=STRIKE_AIM[cpuLevel]||STRIKE_AIM.normal,live=cars.filter(o=>o.alive&&!o.falling);
  let t=!battle&&leader&&leader.alive&&!leader.falling?leader:null;
  if(!t)for(const o of live)if(!t||Math.hypot(o.x-s.x,o.z-s.z)<Math.hypot(t.x-s.x,t.z-s.z))t=o;
  if(!t)return{wx:0,wz:0,fire:false};
  // the crosshair rides onto the car itself (a locked bomb finds its own way), then drops once it has been on it a moment
  const px=t.x+t.vx*.12-s.x,pz=t.z+t.vz*.12-s.z,d=Math.hypot(px,pz),k=Math.min(1,d/4)*L.speed/(d||1);
  s.aimT=d<L.tol&&s.cd<=0?(s.aimT||0)+STEP:0;
  return{wx:px*k,wz:pz*k,fire:s.aimT>L.react&&(s.lock===t||cpuLevel==='easy')};
}
function roadY(x,z){const k=deckAt(x,z,-1e9,1e9);return k>=0?surfY(k,x,z):groundAt(x,z).y}
function updateStrikes(dt){
  const on=strikeOn();
  for(const c of cars){
    if(c.alive){c.strike=null;continue}
    let s=c.strike;
    if(!s){if(!on)continue;
      const f=battle?leader:null,x=f?f.x:camT.x,z=f?f.z:camT.z;
      s=c.strike={x,z,y:roadY(x,z),cd:STRIKE.wait,bomb:null,prev:true,aimT:0,yk:0,cand:null,lockT:0,lock:null};renderChips();continue}
    if(!on&&!s.bomb){c.strike=null;renderChips();continue}
    s.cd=Math.max(0,s.cd-dt);
    if(on){
      let wx,wz,fire;
      if(c.bot)({wx,wz,fire}=botAim(c,s));
      else{const a=aimRaw(c),Y=strikeYaw(c);fire=a.fire;wx=-Math.cos(Y)*a.x-Math.sin(Y)*a.y;wz=Math.sin(Y)*a.x-Math.cos(Y)*a.y}
      s.x+=wx*STRIKE.speed*dt;s.z+=wz*STRIKE.speed*dt;
      // lock on: the car under the crosshair, held there for STRIKE.lock seconds. A locked crosshair rides along with
      // its car until the player steers it away
      let cand=null,cd=STRIKE.lockR;
      for(const o of cars)if(o.alive&&!o.falling&&!(o.shieldT>0)){const d=Math.hypot(o.x-s.x,o.z-s.z);if(d<cd){cd=d;cand=o}}
      if(cand&&cand===s.cand)s.lockT+=dt;else{s.cand=cand;s.lockT=0}
      s.lock=cand&&s.lockT>=STRIKE.lock?cand:null;
      if(s.lock&&Math.hypot(wx,wz)<.15){s.x+=(s.lock.x-s.x)*Math.min(1,dt*10);s.z+=(s.lock.z-s.z)*Math.min(1,dt*10)}
      // keep it on screen: near the shared camera, or near the car a battle view follows
      const f=battle?leader:null,cx=f?f.x:camT.x,cz=f?f.z:camT.z,R=battle?42:Math.max(30,camD*.75),dx=s.x-cx,dz=s.z-cz,d=Math.hypot(dx,dz);
      if(d>R){s.x=cx+dx/d*R;s.z=cz+dz/d*R}
      if((s.yk=(s.yk+1)%4)===0)s.y=roadY(s.x,s.z);
      if(fire&&!s.prev&&s.cd<=0&&!s.bomb){
        s.y=roadY(s.x,s.z);s.bomb={x:s.x,y:s.y,z:s.z,t:0,tgt:s.lock};s.cd=STRIKE.reload;emit('strike',s.x,s.z);sev(c,'item',ITEMKEYS.indexOf('strike'));
      }
      s.prev=fire;
    }
    if(s.bomb){const b=s.bomb,t=b.tgt; // a locked bomb drifts after its car as it falls
      if(t&&t.alive&&!t.falling){const r=Math.max(0,STRIKE.T-b.t),dx=t.x+t.vx*r-b.x,dz=t.z+t.vz*r-b.z,d=Math.hypot(dx,dz),k=Math.min(d,STRIKE.home*dt)/(d||1);
        b.x+=dx*k;b.z+=dz*k;if(d>.5)b.y=roadY(b.x,b.z)}}
    if(s.bomb&&(s.bomb.t+=dt)>=STRIKE.T){const b=s.bomb;s.bomb=null;emit('mine',b.x,b.z);blast(b.x,b.y,b.z,STRIKE.R,STRIKE.pow,c,'strike')}
  }
}

// ---------- meshes ----------
// Barrel bomb: a green toy oil drum with dark hoops and a yellow hazard band
const drumG=new THREE.CylinderGeometry(.72,.72,1.5,10),drumHoopG=new THREE.CylinderGeometry(.76,.76,.14,10),drumBandG=new THREE.CylinderGeometry(.74,.74,.3,10);
drumG.rotateZ(Math.PI/2);drumHoopG.rotateZ(Math.PI/2);drumBandG.rotateZ(Math.PI/2);
function barrelMesh(){const root=new THREE.Group(),b=new THREE.Mesh(drumG,lam(0x2f8f46));b.castShadow=true;root.add(b);
  for(const x of[-.5,.5]){const h=new THREE.Mesh(drumHoopG,lam(0x22262b));h.position.x=x;root.add(h)}
  root.add(new THREE.Mesh(drumBandG,lam(0xf2bd29)));scene.add(root);return root}
// laser sight: a thin bright beam from the nose, green while searching and red on a lock, with a ring round the target
const LASER_GREEN=srgb(0x52ff7a),LASER_RED=srgb(0xff2f2a);
const laserG=new THREE.BoxGeometry(.22,.22,1),laserDotG=new THREE.SphereGeometry(.38,8,6),lockG=new THREE.RingGeometry(2.3,2.75,24);
laserG.translate(0,0,.5);lockG.rotateX(-Math.PI/2);
const sights=[0,1,2,3].map(()=>{const m=new THREE.MeshBasicMaterial({color:LASER_GREEN,transparent:true,opacity:.7,depthWrite:false}),
  beam=new THREE.Mesh(laserG,m),dot=new THREE.Mesh(laserDotG,m),ring=new THREE.Mesh(lockG,new THREE.MeshBasicMaterial({color:LASER_RED,transparent:true,opacity:.85,side:THREE.DoubleSide,depthWrite:false}));
  beam.renderOrder=dot.renderOrder=ring.renderOrder=3;beam.visible=dot.visible=ring.visible=false;scene.add(beam,dot,ring);return{m,beam,dot,ring}});
// Airstrike: a crosshair in the player's colour, the size of the blast, and a bomb that drops into it
const crossRingG=new THREE.RingGeometry(.9,1,32),crossFillG=new THREE.CircleGeometry(1,32),crossBarG=new THREE.PlaneGeometry(.08,.5);
crossRingG.rotateX(-Math.PI/2);crossFillG.rotateX(-Math.PI/2);crossBarG.rotateX(-Math.PI/2);
const bombG=new THREE.SphereGeometry(.7,10,8),bombFinG=new THREE.BoxGeometry(1.1,.08,.5);
const crosses=[0,1,2,3].map(k=>{const g=new THREE.Group(),col=srgb(COLORS[k]),
  m=new THREE.MeshBasicMaterial({color:col,transparent:true,opacity:.9,side:THREE.DoubleSide,depthWrite:false}),
  fm=new THREE.MeshBasicMaterial({color:col,transparent:true,opacity:.18,side:THREE.DoubleSide,depthWrite:false});
  g.add(new THREE.Mesh(crossRingG,m));const fill=new THREE.Mesh(crossFillG,fm);g.add(fill);
  for(let a=0;a<4;a++){const b=new THREE.Mesh(crossBarG,m);const r=a*Math.PI/2;b.position.set(Math.sin(r)*.8,.01,Math.cos(r)*.8);b.rotation.y=r;g.add(b)}
  const dot=new THREE.Mesh(crossFillG,m);dot.scale.setScalar(.09);g.add(dot);
  g.traverse(o=>o.renderOrder=3);g.visible=false;g.scale.setScalar(STRIKE.R);scene.add(g);
  const bomb=new THREE.Group(),body=new THREE.Mesh(bombG,lam(0x2b2f36));body.scale.set(1,1.5,1);bomb.add(body);
  for(const r of[0,Math.PI/2]){const f=new THREE.Mesh(bombFinG,lam(COLORS[k]));f.position.y=1.1;f.rotation.y=r;f.rotation.x=Math.PI/2;bomb.add(f)}
  bomb.visible=false;scene.add(bomb);
  return{g,m,fm,fill,bomb,col:col.clone()}});
// Mines: a dark cap while arming, a red light once armed
const mineLightOff=lam(0x4a4440),mineLightOn=new THREE.MeshBasicMaterial({color:srgb(0xff2a1a)}),mineLightDim=new THREE.MeshBasicMaterial({color:srgb(0xc21d12)});
// Flash: one soft overlay over the whole screen, or one per split-screen view
const flashEl=document.createElement('div');flashEl.id='flash';document.body.appendChild(flashEl);
// how bright a flash is, seconds left b: a quick soft rise, a short hold, then a long fade (smoothstep, no flicker)
function flashLevel(b){
  if(!(b>0))return 0;const e=FLASH.T-b,ss=v=>{v=clamp(v,0,1);return v*v*(3-2*v)};
  return ss(e/FLASH.rise)*(e<FLASH.hold?1:1-ss((e-FLASH.hold)/(FLASH.T-FLASH.hold)));
}
function setFlash(el,v){const o=(v*(calmView?FLASH.calm:FLASH.peak)).toFixed(3);if(el._o!==o){el._o=o;el.style.opacity=o;el.style.display=v>.002?'block':'none'}}

// ---------- effects (the host passes them on to guests) ----------
FX.flash=(x,z)=>{const y=fxY(x,z,.5);ring(x,z,26,0xfff3c4,y);ring(x,z,14,0xffffff,y+.2);burst(x,z,0xfff3c4,16,24,y+1.5)};
FX.camp=slot=>{if(NAMES[slot])toast(NAMES[slot]+' is camping: incoming!',CSS[slot])};
FX.burn=(x,z)=>{const y=fxY(x,z,1);for(let k=0;k<4;k++)puff(x+(Math.random()-.5)*2,y,z+(Math.random()-.5)*2,k%2?0x3b332d:0xff8a1f,(Math.random()-.5)*3,3+Math.random()*3,(Math.random()-.5)*3,.5,.35,0)};
FX.strike=(x,z)=>{ring(x,z,STRIKE.R,0xff3b2a,fxY(x,z,.3));if(typeof sfx==='function')sfx('use:strike',hear(x,z))};

// ---------- every device, every drawn frame ----------
// a dazzled car's flare (one per seat, made the first time it is needed)
const flares=[];
function flareSprite(){const g=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,color:srgb(0xfff3c4),transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false}));g.visible=false;scene.add(g);return g}
function arsenalSync(dt){
  const racing=state==='race'||state==='roundover'||state==='countdown';
  // laser sights
  for(const c of cars){const S=sights[c.slot];if(!S)continue;
    const kind=racing&&c.alive&&!c.falling&&!c.crashed&&c.mesh.root.visible?sightKind(c):null;
    if(!kind){S.beam.visible=S.dot.visible=S.ring.visible=false;continue}
    const t=lockOn(c,kind),fx=Math.sin(c.h),fz=Math.cos(c.h),lead=c.spec.len+c.spec.rad+.2,x=c.x+fx*lead,y=c.y+.95,z=c.z+fz*lead;
    let ex,ey,ez;if(t){ex=t.x;ey=t.y+.8;ez=t.z}else{const L=kind==='gun'?GUN.range*.6:MIS.range*.45;ex=x+fx*L;ey=y;ez=z+fz*L}
    S.m.color.copy(t?LASER_RED:LASER_GREEN);S.m.opacity=t?.88:.7;
    S.beam.position.set(x,y,z);S.beam.lookAt(ex,ey,ez);S.beam.scale.set(1,1,Math.hypot(ex-x,ey-y,ez-z));
    S.dot.position.set(ex,ey,ez);S.beam.visible=S.dot.visible=true;
    S.ring.visible=!!t;if(t){S.ring.position.set(t.x,t.gy+.15,t.z);S.ring.rotation.y+=dt*3;S.ring.scale.setScalar(1+.08*Math.sin(roundTime*10))}
  }
  for(let k=cars.length;k<4;k++){const S=sights[k];S.beam.visible=S.dot.visible=S.ring.visible=false}
  // flamethrowers
  for(const c of cars)if(c.flameT>0&&c.alive&&!c.falling&&c.mesh.root.visible){
    const fx=Math.sin(c.h),fz=Math.cos(c.h),bk=c.spec.len+c.spec.rad;
    for(let n=dt*80;n>=1||Math.random()<n;n--){const a=c.h+Math.PI+(Math.random()-.5)*FLAME.cone*1.3,sp=22+Math.random()*10,r=Math.random();
      puff(c.x-fx*bk,c.gy+.8,c.z-fz*bk,r<.3?0xffb02e:r<.75?0xff6a1f:0xd9301f,Math.sin(a)*sp+c.vx*.85,.5+Math.random()*1.5,Math.cos(a)*sp+c.vz*.85,.32+Math.random()*.14,.62,0)}
  }
  // mines: dark while arming, a steady red light once armed that glows a little brighter and dimmer
  for(const h of hazards)if(h.k===1&&h.mesh.userData&&h.mesh.userData.cap){
    const armed=net.role==='guest'?!!h.armed:h.arm<=0,{cap,zone}=h.mesh.userData,glow=.5+.5*Math.sin(roundTime*6+h.id);
    cap.material=armed?(glow>.5?mineLightOn:mineLightDim):mineLightOff;cap.scale.setScalar(armed?1.1+.12*glow:1);
    zone.material=armed?mineZoneHotM:mineZoneArmM;zone.scale.setScalar(armed?.96+.06*glow:.55);
  }
  for(const b of barrels)if(b.mesh)b.mesh.visible=true;
  // airstrike crosshairs and bombs
  for(let k=0;k<4;k++){const X=crosses[k],c=cars.find(o=>o.slot===k),s=c&&racing?c.strike:null;
    X.g.visible=!!s;X.bomb.visible=!!(s&&s.bomb);
    if(c){const was=!!c.strikeTag;c.strikeTag=!!s;if(s&&!was)showItem(c,'strike')}
    if(!s)continue;
    const ready=s.cd<=0;X.g.position.set(s.x,s.y+.18,s.z);X.g.rotation.y+=dt*(ready?1.2:.4);
    X.m.color.copy(s.lock?LASER_RED:X.col);X.fm.color.copy(s.lock?LASER_RED:X.col);
    X.m.opacity=ready?.92:.4;X.fill.scale.setScalar(ready?1:clamp(1-s.cd/STRIKE.reload,0,1));X.fm.opacity=ready?.14+.08*Math.sin(roundTime*5):.12;
    if(s.bomb){const f=clamp(s.bomb.t/STRIKE.T,0,1);X.bomb.position.set(s.bomb.x,s.bomb.y+1+STRIKE.height*(1-f*f),s.bomb.z);X.bomb.rotation.y+=dt*4}
  }
  for(const v of views)if(v.el&&v.car)v.el.classList.toggle('strike',!v.car.alive&&!!v.car.strike);
  // the flash: on a shared screen nobody's view whites out (it would blind the player who fired it too); each dazzled
  // car flares instead. In split screen a dazzled player's own view also whites out, more softly
  const split=racing&&views.length>1;
  setFlash(flashEl,0);
  for(const v of views){if(!v.el)continue;let el=v.el.flashEl;
    if(!el){el=v.el.flashEl=document.createElement('i');el.className='flash';v.el.appendChild(el)}
    setFlash(el,split&&v.car&&v.car.alive?flashLevel(v.car.blindT)*FLASH.split:0)}
  for(const g of flares)if(g)g.visible=false;
  for(const c of cars){const k=racing&&c.alive&&!c.falling?flashLevel(c.blindT):0;if(k<=0)continue;
    const g=flares[c.slot]||(flares[c.slot]=flareSprite());g.visible=true;
    g.position.set(c.x,c.y+1.4,c.z);g.scale.setScalar(7+3*k+.8*Math.sin(roundTime*9+c.slot));g.material.opacity=.9*k}
}
function arsenalClear(){
  for(const b of barrels)scene.remove(b.mesh);barrels=[];
  for(const c of cars){c.morN=c.mineN=c.oilN=c.drumN=0;c.flameT=c.blindT=0;c.strike=null}
}
// a person dazzled by a flash: the steering wanders a little (CPU drivers get botBlind on top, in botInput)
function dazzle(c,inp){
  if(c.bot)return inp;const k=flashLevel(c.blindT);if(k<=0)return inp;
  return{thr:inp.thr,steer:clamp(inp.steer+k*.5*Math.sin(roundTime*2.3+c.slot*1.7),-1,1),hb:inp.hb,item:inp.item};
}
// a CPU driver dazzled by a flash: it lifts off and its steering wanders (smoothly, as if feeling its way)
function botBlind(c,inp){
  const k=flashLevel(c.blindT);if(k<=0)return inp;
  return{thr:inp.thr*(1-.35*k),steer:clamp(inp.steer+k*.7*Math.sin(roundTime*2.1+c.slot*1.7),-1,1),hb:inp.hb&&k<.5,item:inp.item&&k<.5};
}
