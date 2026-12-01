// Ledge Rush · Drawing: syncing meshes to the simulation, tags and badges, the PS1 post filter and the frame loop.
// ================= render =================
// the system's reduce-motion setting: no camera shake and no speed lines (the countdown bounce is already off in style.css)
let calmView=false;try{const q=matchMedia('(prefers-reduced-motion: reduce)');calmView=q.matches;q.addEventListener('change',()=>calmView=q.matches)}catch(e){}
function show(el,on){if(el&&el._on!==on){el._on=on;el.style.display=on?'flex':'none'}}
function tagAt(el,c,dy){tv.set(c.x,c.y+3.4,c.z).project(camera);
  if(Math.abs(tv.z)>1){show(el,false);return} // behind the camera
  el.style.transform=`translate(${((VR.x+(tv.x*.5+.5)*VR.w)*innerWidth).toFixed(1)}px,${((VR.y+(-tv.y*.5+.5)*VR.h)*innerHeight+dy).toFixed(1)}px) translate(-50%,-100%)`}
const camP=new THREE.Vector3(),camAim=new THREE.Vector3();let viewReach=80;
// camera D away from the look point T, tilted th below the horizon, with the top of the screen facing yaw
function setNear(n){if(camera.near!==n){camera.near=n;camera.updateProjectionMatrix()}}
function camPos(T,D,th,yaw){camP.set(T.x-Math.sin(yaw)*D*Math.cos(th),T.y+D*Math.sin(th),T.z-Math.cos(yaw)*D*Math.cos(th))}
function aimCamera(dt,v){
  let dist;setNear(20);
  if(state==='lobby'){
    lobbyAng+=dt*.05;const R=154;
    camera.position.set(Math.sin(lobbyAng)*R,114,Math.cos(lobbyAng)*R);camera.lookAt(0,-10,0);dist=215;
  }else if(state==='podium'&&podium&&!v){
    podiumCamera(dt);setNear(2);dist=40;viewReach=40;
  }else if(v&&v.over){
    camera.position.set(v.t.x,v.H,v.t.z+v.H*.3);camera.lookAt(v.t.x,0,v.t.z);dist=v.H*1.05;
  }else{
    // the shared camera follows the leader; a battle view follows its own car
    const c=v?(v.car&&v.car.alive?v.car:leader):leader;
    if(!v)shake*=Math.pow(.02,dt);
    // shake: hits, a light tremble near top speed, stronger while boosting
    const sp=c?Math.hypot(c.vx,c.vz):0,amp=(v?(c&&c.knockT>0?.6:0):shake*1.6)+clamp((sp-36)/12,0,1)*.16+(c&&c.boostT>0?.22:0);
    const sx=calmView?0:(Math.random()-.5)*amp,sz=calmView?0:(Math.random()-.5)*amp,tall=camera.aspect<1?1.25/camera.aspect*.8+.2:1;
    let T=v?v.t:camT,D=(v?v.D:camD)*tall,th=v&&v.car?CAM.chase.tilt*DEG:tiltFor(v?v.D:camD),yaw=v?v.yaw:camYaw;
    if(!v&&camWin>.002&&winCar){ // round over: swoop down behind the winner
      const e=camWin*camWin*(3-2*camWin),w=winCar;
      camAim.set(w.x+Math.sin(winYaw)*4,w.gy,w.z+Math.cos(winYaw)*4).sub(T).multiplyScalar(e).add(T);T=camAim;
      D+=(CAM.win.dist*tall-D)*e;th+=(CAM.win.tilt*DEG-th)*e;yaw+=wrapA(winYaw-yaw)*e;
    }
    D*=LENS.k;camPos(T,D,th,yaw);
    // close views need a close near plane, or the road in front of the camera gets cut away
    setNear(clamp(D*.35,2,20));
    camera.position.set(camP.x+sx,camP.y,camP.z+sz);camera.lookAt(T.x+sx,T.y,T.z+sz);
    // how far the view reaches, for the fog: further when the camera looks across the ground
    dist=D*Math.max(1,.74*Math.sin(th)/Math.sin(Math.max(3*DEG,th-HALF_FOV)));
    viewReach=D*(reach(th).top+.5);
  }
  camera.updateMatrixWorld();
  return dist;
}
// tags that float over the cars: held item, missile warning, and the falling-behind badge with the metres a car has left
function placeTags(dt,list){
  for(const c of list){
    const on=state!=='lobby'&&c.alive&&!c.falling,hasItem=on&&!!c.item,hunted=on&&missiles.some(p=>p.t===c&&!p.missed),edge=state==='race'&&on&&c.off&&!battle;
    // a small shape pin over every person's car (not CPU cars) on a shared screen, so you can find yours without telling colours apart
    const pin=on&&!c.bot&&!list.multi&&!c.phased;
    const aim=state!=='lobby'&&!c.alive&&!!c.strike; // out of the round: the tag rides the airstrike crosshair
    show(c.tag,hasItem||aim);show(c.warn,hunted);show(c.edge,edge);show(c.pin,pin);
    let dy=0;
    if(pin){tagAt(c.pin,c,dy);dy-=20}
    // holding an item for a long time: say again what it is and which key uses it
    if(hasItem&&c.mine){c.heldT=(c.heldT||0)+dt;if(c.heldT>10){c.heldT=-5;showItem(c,c.item)}}else c.heldT=0;
    if(hasItem){const n=ammoText(c);if(c.tag._n!==n){c.tag._n=n;const e=c.tag.querySelector('.n');if(e)e.textContent=n}} // what is left of it
    if(hasItem||aim){tagAt(c.tag,aim?c.strike:c,aim?0:dy);if(!aim)dy-=34;if(c.tagT>0&&(c.tagT-=dt)<=0)c.tag.classList.remove('open')}
    if(hunted){tagAt(c.warn,c,dy);dy-=30}
    if(edge){const raw=NAMES[c.slot].toUpperCase()+' '+Math.max(0,Math.ceil(c.left||0))+' m',
        t=c.edgeX<-.92?'◂ '+raw:c.edgeX>.92?raw+' ▸':c.edgeY>.86?raw+' ▴':c.edgeY<-.86?raw+' ▾':raw;
      if(c.edge._t!==t){c.edge._t=t;c.edge.innerHTML=shapeIcon(c.slot,14)+t}
      c.edge.style.transform=`translate(${((clamp(c.edgeX,-.92,.92)*.5+.5)*innerWidth).toFixed(1)}px,${((-clamp(c.edgeY,-.86,.86)*.5+.5)*innerHeight).toFixed(1)}px) translate(-50%,-50%) translateY(${Math.abs(c.edgeX)>.92||Math.abs(c.edgeY)>.86?(c.slot-1.5)*24:30}px)`}
  }
}
// draw the scene once: the whole screen, or one player's part of it
// Haze in a race starts this far behind what the camera looks at and is full this far behind it: the middle of the
// picture stays clear and only the far land fades into the sky.
const FOGS=[80,330];
function drawView(dt,v,multi){
  const W=innerWidth,Hh=innerHeight;
  VR.x=v?v.x:0;VR.y=v?v.y:0;VR.w=v?v.w:1;VR.h=v?v.h:1;
  camera.aspect=VR.w*W/(VR.h*Hh);camera.updateProjectionMatrix();
  if(v&&v.over)v.H=Math.max(v.bx/(1.9*Math.tan(HALF_FOV)*camera.aspect),v.bz/(1.72*Math.tan(HALF_FOV)));
  const dist=aimCamera(dt,v);
  const tl=multi?(v.car?[v.car]:[]):cars.slice();tl.multi=multi;placeTags(dt,tl);
  scene.fog.near=(dist+(state==='lobby'?140:FOGS[0]))*TH.fogK;scene.fog.far=(dist+(state==='lobby'?420:FOGS[1]))*TH.fogK;
  const ct=state==='lobby'?origin:v?v.t:camT;
  // the shadow box covers what the view shows, in steps of 10 so it does not breathe with every bit of zoom, and it
  // moves in whole shadow-map pixels, so shadow edges do not crawl as the camera follows the cars
  const sa=SUN_AT,sc=sun.shadow.camera,e=state==='lobby'?170:Math.ceil((v&&v.over?Math.min(280,v.H*1.3):Math.min(280,Math.max(60,viewReach*1.05)))/10)*10;
  if(sc.right!==e){sc.left=-e;sc.right=e;sc.top=e;sc.bottom=-e;sc.updateProjectionMatrix()}
  {const px=2*e/sun.shadow.mapSize.x,L=Math.hypot(sa[0],sa[2])||1,rx=sa[2]/L,rz=-sa[0]/L, // rx,rz: across the light, on the ground
      D=Math.hypot(sa[0],sa[1],sa[2]),ux=-sa[0]*sa[1]/(L*D),uy=L/D,uz=-sa[2]*sa[1]/(L*D),            // u: up the light's picture
      a=ct.x*rx+ct.z*rz,b=ct.x*ux+ct.y*uy+ct.z*uz,da=Math.round(a/px)*px-a,db=Math.round(b/px)*px-b;
    shTarget.set(ct.x+rx*da+ux*db,ct.y+uy*db,ct.z+rz*da+uz*db)}
  sun.position.set(shTarget.x+sa[0],shTarget.y+sa[1]-ct.y,shTarget.z+sa[2]);sun.target.position.copy(shTarget);
  if(GPU)rawU.value=look==='clean'?0:1;
  if(look==='clean'){const x=VR.x*W,y=(1-VR.y-VR.h)*Hh,w=VR.w*W,h=VR.h*Hh;
    renderer.setViewport(x,y,w,h);renderer.setScissor(x,y,w,h);renderer.setScissorTest(multi);renderer.render(scene,camera)}
  else{const t=look==='glow'?glowRT:rt,rw=t.width,rh=t.height,x=Math.round(VR.x*rw),y=Math.round((1-VR.y-VR.h)*rh);
    t.viewport.set(x,y,Math.round((VR.x+VR.w)*rw)-x,Math.round((1-VR.y)*rh)-y);t.scissor.copy(t.viewport);t.scissorTest=multi;
    renderer.setRenderTarget(t);renderer.render(scene,camera)}
}
const RIDE0={hz:2.2,damp:.4,roll:.1,pitch:.06,travel:.16};
function ride(m,c,dt,jw){
  const R=m.ride||RIDE0,w=2*Math.PI*R.hz,z=R.damp,air=c.y-c.gy>.15,S=m.sus||(m.sus={r:0,rv:0,p:0,pv:0,h:0,hv:0,droop:0,yr:0,ph:c.h,fa:0,air:false,vy:0});
  let dh=c.h-S.ph;dh=Math.atan2(Math.sin(dh),Math.cos(dh));S.ph=c.h;
  if(dt>0)S.yr+=(dh/dt-S.yr)*Math.min(1,dt*12);
  if(S.air&&!air)S.hv-=clamp(-S.vy*.1,.6,4.5); // landing: the body drops onto its springs
  S.air=air;if(air)S.vy=c.vy;
  const idle=Math.abs(c.vf)<2&&c.alive&&state!=='lobby'?Math.sin(performance.now()*.055+c.slot*2)*.018:0;
  const rT=air?0:clamp(R.roll*(c.vf*S.yr/100+c.vr*.06),-R.roll*1.6,R.roll*1.6)+jw*.3,
    pT=air?-.03:clamp(-m.acc/60*R.pitch,-R.pitch*1.3,R.pitch*1.5)+jw*.18;
  for(let k=0,n=Math.ceil(dt/.017),h=dt/(n||1);k<n;k++){ // small steps keep the springs steady at low frame rates
    S.rv+=(w*w*(rT-S.r)-2*z*w*S.rv)*h;S.r+=S.rv*h;
    S.pv+=(w*w*(pT-S.p)-2*z*w*S.pv)*h;S.p+=S.pv*h;
    S.hv+=(w*w*(idle-S.h)-2*z*w*S.hv)*h;S.h+=S.hv*h}
  S.h=clamp(S.h,-R.travel*.8,R.travel);S.r=clamp(S.r,-.3,.3);S.p=clamp(S.p,-.2,.2);
  m.body.rotation.z=S.r;m.body.rotation.x=S.p;m.body.position.y=S.h;
  S.droop+=((air?R.travel:0)-S.droop)*Math.min(1,dt*(air?6:18));
  // on an earth road and on the land every wheel rides the bumps on its own, and the body shivers a little with them
  {const k=air||calmView?0:c.land||c.rough?BOB.land:softRoad&&state!=='lobby'?BOB.road:0,v=clamp(Math.abs(c.vf)/BOB.full,0,1);S.odo=((S.odo||0)+Math.abs(c.vf)*dt)%1000;
    if(m.pivots)m.pivots.forEach((p,n)=>{p.position.y=p.userData.r-S.droop+(k?Math.sin(S.odo*BOB.wave+n*2.4)*Math.sin(S.odo*BOB.wave*.37+n)*k*v:0)});
    if(k)m.body.position.y+=Math.sin(S.odo*BOB.wave*.8)*k*v*BOB.body}
  // front wheels: steer, and point along the slide when the tail steps out (countersteer)
  const slide=Math.atan2(-c.vr,Math.max(2,Math.abs(c.vf))),ks=c.vf>4?clamp((Math.abs(c.vr)-2.5)/7,0,.85):0;
  S.fa+=(clamp(-c.steer*.42*(1-ks)+slide*ks,-.62,.62)-S.fa)*Math.min(1,dt*14);
  for(const f of m.front)f.rotation.y=S.fa;
  // the driven wheels spin up on a launch and in a power slide (capped so the spokes never strobe backwards)
  const spin=(m.acc>14&&c.vf>-1&&c.vf<16?(16-c.vf)*1.1:0)+(c.slip>4&&!(c.slickT>0)?c.slip*.5:0);
  for(const wh of m.wheels){const rear=wh.parent&&wh.parent.userData&&wh.parent.userData.z<0;
    wh.rotation.x+=clamp((c.vf+(rear?spin:0))/wh.userData.r,-28,28)*dt}
}
// BOB: metres a wheel moves up and down on an earth road and on the land, at `full` metres a second and above; wave:
// bumps per metre (as an angle), body: the share of it the body takes.
const BOB={road:.035,land:.075,full:22,wave:1.9,body:.45};
const TEETER_LEAN=.5; // radians a car leans over the edge when it has tipped all the way
// Things in the air. AIR.leaves: leaves come down around what the camera looks at, turn as they fall, lie where they land
// and fly up again when a car passes within `push` metres. n: how many where the trees are leafy and elsewhere (none in a
// dry land, in snow or with reduced motion), box: the half width and the height of the space they fall in, fall and
// drift: metres a second down and with the wind, lie: seconds one lies before the wind takes it up again. AIR.wind: now and then a white streak slides by on the wind, `n` at
// most at once, one every `every` seconds on average, `len` metres long, for `life` seconds. AIR.dust: an earth road
// gives off dust under a car going faster than `from`, this many puffs a second per metre a second, in the road's tone.
const AIR={leaves:{n:[150,60],box:[30,14],fall:1.5,drift:1.3,push:2.6,size:.46,lie:[5,12],tints:[0xb85a2a,0xcf9438,0x7d4a2c,0x9c9a3a]},
  wind:{n:4,every:1.1,len:[5,9],life:[1.4,2.4],speed:9,dir:[.86,.5],wide:.07},
  dust:{from:12,rate:.42,tone:[0x8a7458,.3]}};
const leafG=(()=>{const g=new THREE.PlaneGeometry(1,.6);g.rotateX(-Math.PI/2);return g})();
const leafIM=new THREE.InstancedMesh(leafG,new THREE.MeshLambertMaterial({color:srgb(0xffffff),side:THREE.DoubleSide}),AIR.leaves.n[0]),leaves=[];
leafIM.frustumCulled=false;leafIM.instanceMatrix.setUsage(THREE.DynamicDrawUsage);scene.add(leafIM);
{const r=mulberry(4242),c=new THREE.Color();for(let k=0;k<AIR.leaves.n[0];k++){leaves.push({x:(r()*2-1),z:(r()*2-1),y:r(),ph:r()*6.28,sp:.7+r()*.6,s:.7+r()*.6,rest:false,vx:0,vy:0,vz:0,fresh:true});
  leafIM.setColorAt(k,c.copy(srgb(AIR.leaves.tints[k%AIR.leaves.tints.length])).multiplyScalar(.8+r()*.4))}}
const windLines=[];let windWait=1;
{const g=new THREE.PlaneGeometry(1,1);g.rotateX(-Math.PI/2);
  for(let k=0;k<AIR.wind.n;k++){const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({color:srgb(0xffffff),transparent:true,opacity:0,depthWrite:false,fog:false}));m.visible=false;m.frustumCulled=false;scene.add(m);windLines.push({m,t:0,max:1})}}
const leafM4=new THREE.Matrix4(),leafQ=new THREE.Quaternion(),leafE=new THREE.Euler(),leafV=new THREE.Vector3(),leafS=new THREE.Vector3();
let leafN=0;
const leafCount=()=>calmView||TH.dry||TH.snow||ARENA?0:AIR.leaves.n[TH.dress&&TH.dress.leafy?0:1];
const airR=mulberry(99); // the air has dice of its own, so it never changes what happens in a round
function airTick(dt,cx,cz){
  const L=AIR.leaves,n=leafCount(),W=AIR.wind,B=L.box[0],t=swayU.value.x,racing=state==='race';
  leafIM.count=n;leafN++;
  for(let k=0;k<n;k++){const l=leaves[k];
    if(l.fresh){l.x=cx+l.x*B;l.z=cz+l.z*B;const g=groundAt(l.x,l.z);l.gy=g.y;l.wet=g.water;l.y=g.y+(l.y<.6?0:l.y)*L.box[1];l.fresh=false} // most of them lie on the ground to begin with
    // the space the leaves are in follows the view: one that falls behind comes in again on the far side, from above
    let moved=false;
    if(l.x<cx-B){l.x+=B*2;moved=true}else if(l.x>cx+B){l.x-=B*2;moved=true}
    if(l.z<cz-B){l.z+=B*2;moved=true}else if(l.z>cz+B){l.z-=B*2;moved=true}
    if(moved||(l.rest&&(l.lie-=dt)<0)){const g=groundAt(l.x,l.z);l.gy=g.y;l.wet=g.water;if(moved){l.vx=l.vy=l.vz=0;l.y=g.y+2+((k*7919)%100)/100*L.box[1]}else{l.vy=3+l.sp*2}l.rest=false}
    else if(!l.rest&&(k+leafN)%16===0){const g=groundAt(l.x,l.z);l.gy=g.y;l.wet=g.water} // the ground under a falling leaf is looked up now and then, not every frame
    if(l.rest){
      if(racing)for(const c of cars){if(!c.alive||c.falling)continue;const dx=l.x-c.x,dz=l.z-c.z,d=Math.hypot(dx,dz),v=Math.hypot(c.vx,c.vz);
        if(d<L.push&&v>5&&Math.abs(l.y-c.gy)<1.5){l.rest=false;l.vx=c.vx*.35+dx/(d+.1)*3;l.vz=c.vz*.35+dz/(d+.1)*3;l.vy=2+v*.12;break}}
    }else{
      l.vx+=(W.dir[0]*L.drift-l.vx)*Math.min(1,dt*1.5);l.vz+=(W.dir[1]*L.drift-l.vz)*Math.min(1,dt*1.5);l.vy+=(-L.fall*l.sp-l.vy)*Math.min(1,dt*2);
      l.x+=(l.vx+Math.sin(t*1.7+l.ph)*.8)*dt;l.z+=(l.vz+Math.cos(t*1.3+l.ph)*.8)*dt;l.y+=l.vy*dt;l.ph+=dt*l.sp*.6;
      if(l.vy<0&&l.y<l.gy+.08){
        if(l.wet){l.x=cx+Math.sin(l.ph*7)*B;l.z=cz+Math.cos(l.ph*5)*B;const g=groundAt(l.x,l.z);l.gy=g.y;l.wet=g.water;l.y=g.y+2+L.box[1]*.8} // one that lands on water is gone, and another starts above
        else{l.y=l.gy+.08;l.rest=true;l.lie=L.lie[0]+l.s%1*(L.lie[1]-L.lie[0])}}}
    const s=L.size*l.s;leafQ.setFromEuler(l.rest?leafE.set(0,l.ph,0):leafE.set(Math.sin(t*2.3*l.sp+l.ph)*1.1,l.ph,Math.cos(t*1.9*l.sp+l.ph)*1.1));
    leafIM.setMatrixAt(k,leafM4.compose(leafV.set(l.x,l.y,l.z),leafQ,leafS.set(s,s,s)))}
  if(n)leafIM.instanceMatrix.needsUpdate=true;
  // streaks of wind
  const blow=!calmView&&!TH.rain&&!ARENA&&state!=='lobby';
  windWait-=dt;
  for(const w of windLines){
    if(w.t<=0){w.m.visible=false;
      if(blow&&windWait<=0){windWait=W.every*(.4+airR()*1.2);w.max=w.t=W.life[0]+airR()*(W.life[1]-W.life[0]);w.len=W.len[0]+airR()*(W.len[1]-W.len[0]);
        const x=cx+(airR()*2-1)*30,z=cz+(airR()*2-1)*30;w.m.position.set(x,groundAt(x,z).y+1+airR()*2.5,z);w.m.rotation.y=Math.atan2(-W.dir[1],W.dir[0]);w.m.visible=true}
      continue}
    w.t-=dt;const k=1-w.t/w.max,e=Math.sin(k*Math.PI);
    w.m.position.x+=W.dir[0]*W.speed*dt;w.m.position.z+=W.dir[1]*W.speed*dt;w.m.scale.set(w.len*(.3+.7*e),1,W.wide);w.m.material.opacity=e*(TH.lights?.25:.6)}
}
// the world's own motion (SWAY and SHADE in js/scene.js): the wind in the trees and the shade of the clouds; still with reduced motion
function worldTick(dt){
  if(calmView)return;
  swayU.value.x+=dt*SWAY.rate*(TH.rain?SWAY.rain:1);
  if(shadeGroup.visible)for(const m of shadeGroup.children){const p=m.position,B=SHADE.box;
    p.x+=SHADE.wind[0]*dt;p.z+=SHADE.wind[1]*dt;if(p.x>B)p.x-=B*2;if(p.z>B)p.z-=B*2}
}
function sync(dt){
  fenceSync(dt);
  for(const c of cars.concat(crates)){
    const m=c.mesh,r=m.root;if(m.sil)showSil(m,r.visible&&state!=='lobby'&&c.alive&&!c.falling&&!c.crashed);if(!r.visible)continue;
    r.position.set(c.x,c.y,c.z);
    if(c.spec&&state==='race')obstHit(c,0); // a bush a car has gone through bursts on every device
    if(m.panels&&(c.hits|0)!==m.hits){if((c.hits|0)>m.hits&&!c.crashed)dentCar(m,c.hitA||0,c.hitK||0);m.hits=c.hits|0} // crumple after a hard knock
    if(c.crashed){
      const k=Math.min(1,c.crashT/.14),sq=Math.sin(k*Math.PI*.5);
      if(m.rig){
        r.rotation.set(0,c.h,0);
        // the wreck: crushed where it hit, lying the way it landed (js/cars.js)
        if(!m.wreck)wreckStart(m,c);
        wreckPose(m,c);
        m.body.rotation.z=m.body.rotation.x=m.body.position.y=0;m.shield.visible=false;m.spring.visible=false;
        if(c.inWater){
          r.position.y=c.y+.1+Math.sin(c.crashT*5+c.slot)*.14;
          const rp=1+((c.crashT*.9)%1)*.9;
          m.ripple.scale.setScalar(rp);
          if(Math.random()<dt*7)puff(c.x+(Math.random()-.5)*2,c.y+.4,c.z+(Math.random()-.5)*2,0xd8fffe,(Math.random()-.5)*3,2.2+Math.random()*2,(Math.random()-.5)*3,.4,.22,12);
        }else{
          // snappy 12fps stop-motion papercraft flame flicker + rising paper smoke & embers
          const step=Math.floor(c.crashT*12);
          m.flames.layers.forEach((lay,li)=>{
            const j=Math.sin(step*2.7+li*2.1+c.slot);
            lay.scale.set(1+j*.14,.78+.38*Math.abs(Math.cos(step*1.9+li*1.7)),1-j*.12);
            lay.rotation.z=j*.16;
          });
          if(Math.random()<dt*11){
            const ember=Math.random()<.35;
            puff(c.x+(Math.random()-.5)*1.6,c.y+1.1,c.z+(Math.random()-.5)*1.6,ember?0xff8a1f:0x36312d,(Math.random()-.5)*2.4,4.5+Math.random()*3.5,(Math.random()-.5)*2.4,ember?.45:.9,ember?.24:.55,0);
          }
        }
      }else{
        r.rotation.set(0,c.h,0);r.scale.set(1+.36*sq,1-.82*k,1+.36*sq);
      }
      c.skL=c.skR=null;continue;
    }
    if(c.falling){
      if(m.rig){r.rotation.set(0,c.h,0);m.rig.rotation.x+=c.spin[0]*dt;m.rig.rotation.y+=c.spin[1]*dt;m.rig.rotation.z+=c.spin[2]*dt}
      else{r.rotation.x+=c.spin[0]*dt;r.rotation.y+=c.spin[1]*dt;r.rotation.z+=c.spin[2]*dt}
    }else{
      r.rotation.set(0,c.h,0);
      if(m.rig){
        const up=c.y-c.gy,fx0=Math.sin(c.h),fz0=Math.cos(c.h),tilt=c.land&&up<.05, // on open land the car lies the way the ground does
          pitch=tilt?-Math.atan((landY(c.x+fx0*1.6,c.z+fz0*1.6)-landY(c.x-fx0*1.6,c.z-fz0*1.6))/3.2):-Math.atan(slopeAt(c.idx)*Math.cos(c.h-Math.atan2(TX[c.idx],TZ[c.idx]))), // nose follows the hill
          bank=tilt?Math.atan((landY(c.x+fz0,c.z-fx0)-landY(c.x-fz0,c.z+fx0))/2):0;
        // teetering on an edge: the car tips out over the drop and trembles
        const lr=c.leanR||0,lf=c.leanF||0,lean=Math.hypot(lr,lf),tr=lean>.02&&!calmView?Math.sin(performance.now()*.045+c.slot)*.035*lean:0;
        m.rig.rotation.x=(up>.04?clamp(-c.vy*.022,-.42,.42):pitch)+lf*TEETER_LEAN+tr;m.rig.rotation.y=0;m.rig.rotation.z=lr*TEETER_LEAN+tr+bank;
        m.contact.visible=!!c.overRoad&&up<8;m.contact.position.y=.055-up;m.contact.scale.setScalar(clamp(1-up*.09,.3,1));
      }
    }
    if(!m.body)continue;
    // suspension: the body rides on springs (js/blueprints.js ride). It leans out of corners, squats on the throttle,
    // dives on the brakes, bounces on landing and wobbles after a knock, while the wheels stay on the road, droop in
    // the air and turn into a slide. All worked out from host state, so guests see the same.
    if(dt>0){m.acc+=(clamp((c.vf-m.pvf)/dt,-90,90)-m.acc)*Math.min(1,dt*7)}m.pvf=c.vf;
    m.jolt=Math.max(0,m.jolt-dt*2.4);const jw=m.jolt*Math.sin(m.jolt*42);
    ride(m,c,dt,jw);
    m.shield.visible=c.shieldT>0&&(c.shieldT>1||Math.floor(c.shieldT*10)%2===0);
    if(m.shield.visible){m.shield.rotation.y+=dt*2;m.shield.rotation.x+=dt*1.3}
    if(m.spring){m.spring.visible=c.springT>0;if(c.springT>0){const p=1-c.springT/.38;m.spring.scale.set(1,.4+Math.sin(p*Math.PI)*1.5,1)}}
    if(!c.alive||c.falling||c.y-c.gy>.15){c.skL=c.skR=null;continue}
    const fx=Math.sin(c.h),fz=Math.cos(c.h),rx=-fz,rz=fx,S=c.spec,bk=S.len+.45,sd=S.rad-.05;
    if(m.engine>=DMG.smoke&&!m.phased&&state!=='lobby'&&!c.crashed&&Math.random()<dt*(5+20*m.engine)){ // a hurt engine smokes, more and darker the worse it is, and burns at the last
      const z=m.size[1]*.6,ex=c.x+fx*z+(Math.random()-.5)*.7,ez=c.z+fz*z+(Math.random()-.5)*.7;
      puff(ex,c.gy+1.2,ez,m.engine>=DMG.black?0x2b2622:0x9a958c,c.vx*.3+(Math.random()-.5)*1.5,2.4+Math.random()*1.6,c.vz*.3+(Math.random()-.5)*1.5,.8+m.engine*.6,.5+Math.random()*.4,0);
      if(m.engine>=DMG.fire)puff(ex,c.gy+1,ez,Math.random()<.5?0xff8a1f:0xf7d21c,c.vx*.5+(Math.random()-.5),1.6+Math.random()*1.4,c.vz*.5+(Math.random()-.5),.3,.5,0)}
    if(m.pipes&&!m.phased&&state!=='lobby'){ // exhaust: lazy puffs at idle, a dark stream on the throttle
      const hot=m.acc>12;m.puffT-=dt*(hot?15:Math.abs(c.vf)<3?3.5:1.2);
      if(m.puffT<=0){m.puffT=.7+Math.random()*.6;const p=m.pipes[Math.random()*m.pipes.length|0];
        puff(c.x+p[0]*fz+p[2]*fx,c.y+p[1],c.z-p[0]*fx+p[2]*fz,hot?0x8d857b:0xeae4d8,-fx*2.5+(Math.random()-.5),1.2+Math.random(),-fz*2.5+(Math.random()-.5),hot?.45:.8,hot?.3:.24,0)}}
    const sliding=c.slip>4||c.slickT>0;
    if(m.brakes&&!m.phased){const bm=sliding||c.vf<-2?m.tailBrake:m.tailIdle;for(const bl of m.brakes)bl.material=bm}
    if(sliding){ // tire marks from both rear wheels
      const lx=c.x-fx*bk-rx*sd,lz=c.z-fz*bk-rz*sd,qx=c.x-fx*bk+rx*sd,qz=c.z-fz*bk+rz*sd;
      if(c.skL){skidQuad(c.skL[0],c.skL[1],lx,lz,c.gy+.06);skidQuad(c.skR[0],c.skR[1],qx,qz,c.gy+.06)}
      c.skL=[lx,lz];c.skR=[qx,qz];
    }else c.skL=c.skR=null;
    // dust off loose ground: the grit strip along an open edge and the rough land beside the road, more the faster the car
    // goes. Dry ground and snow give it off; a wet road throws spray instead (below) and ice gives off nothing
    if((c.grit||c.rough)&&Math.abs(c.vf)>8&&!/wet|ice/.test(surfAt(c.idx).id)&&Math.random()<dt*Math.min(60,Math.abs(c.vf)*1.4)){
      const s=Math.random()<.5?-1:1;puff(c.x-fx*bk+rx*s*sd,c.gy+.3,c.z-fz*bk+rz*s*sd,dustHex(surfAt(c.idx).id),c.vx*.25+(Math.random()-.5)*3,1.2+Math.random()*1.6,c.vz*.25+(Math.random()-.5)*3,.8+Math.random()*.5,.4+Math.random()*.25,0)}
    // an earth road is dusty under a fast car when it is dry, and on the land a car leaves the marks of its wheels
    if(softRoad&&!c.grit&&!c.rough&&!c.land&&!c.falling&&Math.abs(c.vf)>AIR.dust.from&&surfAt(c.idx).id==='dry'&&!TH.rain&&airR()<dt*Math.abs(c.vf)*AIR.dust.rate){
      const s=airR()<.5?-1:1;puff(c.x-fx*bk+rx*s*sd,c.gy+.25,c.z-fz*bk+rz*s*sd,hexMix(dustHex(),...AIR.dust.tone),c.vx*.2+(airR()-.5)*2,1+airR()*1.4,c.vz*.2+(airR()-.5)*2,.9+airR()*.6,.35+airR()*.3,0)}
    if(c.land&&!sliding&&!c.falling&&Math.abs(c.vf)>3){const lx=c.x-fx*bk-rx*sd,lz=c.z-fz*bk-rz*sd,qx=c.x-fx*bk+rx*sd,qz=c.z-fz*bk+rz*sd;
      if(c.trL){skidQuad(c.trL[0],c.trL[1],lx,lz,c.gy+.07);skidQuad(c.trR[0],c.trR[1],qx,qz,c.gy+.07)}
      c.trL=[lx,lz];c.trR=[qx,qz];grassPress(lx,lz);grassPress(qx,qz)}else c.trL=c.trR=null;
    if(sliding&&Math.random()<dt*40){ // warm sunlit drift puffs; turning yellow, then orange, as the drift boost charges
      const s=Math.random()<.5?-1:1,col=c.slickT>0?0x1b1830:c.charge>=1.1?0xff8a1f:c.charge>=FEEL.driftMin?0xf7d21c:0xf6ead4;
      puff(c.x-fx*bk+rx*s*sd,c.gy+.4,c.z-fz*bk+rz*s*sd,col,(Math.random()-.5)*2,1.5,(Math.random()-.5)*2,.7,.7,0);
    }
    if(surfAt(c.idx).id==='wet'&&Math.abs(c.vf)>14&&Math.random()<dt*Math.abs(c.vf)*.9){ // spray off the rear wheels on a wet road
      const s=Math.random()<.5?-1:1;puff(c.x-fx*bk+rx*s*sd,c.gy+.35,c.z-fz*bk+rz*s*sd,0xd6e3ea,-fx*3+(Math.random()-.5)*2,2+Math.random()*1.5,-fz*3+(Math.random()-.5)*2,.4,.5,0)}
    {const tow=c.alive&&!c.falling&&state==='race'&&dragOf(c)<.8; // a boost or a turbo start, and fewer of them in a slipstream or when catching up from far behind
      if((boosted(c)||tow)&&state!=='lobby'&&!calmView)for(let n=dt*(boosted(c)?55:18);n>=1||Math.random()<n;n--)speedLine(c)}
    if(boosted(c)&&Math.random()<dt*60)puff(c.x-fx*(bk+.6),c.gy+.7,c.z-fz*(bk+.6),Math.random()<.5?0xff8a1f:0xf7d21c,-fx*6+(Math.random()-.5)*3,1+Math.random()*2,-fz*6+(Math.random()-.5)*3,.3,.45,0);
  }
  for(const m of mortars){const f=clamp(m.t/m.T,0,1);m.mark.scale.setScalar(MORTAR_R*(1+.06*Math.sin(roundTime*(12+f*36))));m.mark.rotation.y+=dt*2}
  arsenalSync(dt); // laser sights, flames, mine lights, barrels, airstrike crosshairs and the flash (js/arsenal.js)
  ghostSync();trialHud();
  waterTex.offset.y=(waterTex.offset.y-dt*.03)%1;seaU.uSeaT.value=(seaU.uSeaT.value+dt)%3600;grassTick(camT.x,camT.z,state==='lobby');grassRise(dt);
  cloudGroup.rotation.y+=dt*.004;worldTick(dt);airTick(calmView?0:dt,camT.x,camT.z);
  themeTick(dt);
  updateFx(dt);
  if(toastT>0){toastT-=dt;if(toastT<=0)$('toast').style.opacity=0}
  if(koT>0&&(koT-=dt)<=0)$('ko').classList.remove('on');
  if(state!=='lobby'&&views.length){
    layoutViews();const multi=views.length>1;
    if(multi)for(const c of cars)if(!c.mine){show(c.tag,false);show(c.warn,false);show(c.edge,false);show(c.pin,false)} // in split screen only your own car carries tags
    for(const v of views)drawView(dt,v,multi);
  }else drawView(dt,null,false);
  if(look==='ps1'){postQuad.material=postMat;renderer.setRenderTarget(null);renderer.render(postScene,postCam)}
  else if(look==='glow')glowDraw(state!=='lobby'&&views.length>1);
  const clock=battle&&$('clock');
  if(clock){const left=Math.max(0,Math.ceil(battleWin-roundTime)),s=Math.floor(left/60)+':'+String(left%60).padStart(2,'0');
    if(clock.textContent!==s){clock.textContent=s;clock.parentElement.classList.toggle('low',left<=10)}}
}
const origin=new THREE.Vector3(),shTarget=new THREE.Vector3(),SUN_AT=[66,84,-41];
// PS1 pass: draw the scene small, then blow it up with hard pixels, ordered dithering and 15-bit-style colour
const RT=GPU?THREE.RenderTarget:THREE.WebGLRenderTarget;
const rt=new RT(320,180,{minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter});
// depth and stencil: the stencil keeps see-through car silhouettes off the cars' own visible pixels
rt.stencilBuffer=true;rt.depthTexture=new THREE.DepthTexture(320,180);rt.depthTexture.format=THREE.DepthStencilFormat;rt.depthTexture.type=THREE.UnsignedInt248Type;
const postScene=new THREE.Scene(),postCam=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
// A full-screen pass on the WebGPU engine: a node material with the same `uniforms` to set as the classic shader has
// (each is a node underneath). build gets the nodes by name and gives the colour. A picture drawn earlier is read
// with its rows the other way up there (flipY on every place it is read), because three's WebGPU pictures start at the top.
const blankTex=new THREE.DataTexture(new Uint8Array(4),1,1);blankTex.needsUpdate=true;
function fsNodeMat(uniforms,build){const S=THREE.TSL,m=new THREE.NodeMaterial(),n={};m.depthTest=m.depthWrite=false;m.fog=false;m.rawOut=true;m.uniforms={};
  for(const k in uniforms){const v=uniforms[k].value,node=n[k]=v===null||v&&v.isTexture?S.texture(v||blankTex):S.uniform(v);
    m.uniforms[k]={get value(){return node.value},set value(x){node.value=x}}}
  m.fragmentNode=build(n,S);return m}
const postMat=GPU?fsNodeMat({t:{value:rt.texture},res:{value:new THREE.Vector2(320,180)}},(n,S)=>{
  const b2=a=>{const q=a.floor();return S.fract(q.x.div(2).add(q.y.mul(q.y).mul(.75)))},b4=a=>b2(a.mul(.5)).mul(.25).add(b2(a));
  const px=S.uv().mul(n.res).floor().toVar(),c=S.sRGBTransferOETF(S.acesFilmicToneMapping(n.t.sample(px.add(.5).div(n.res).flipY()).level(0).rgb,S.float(1.02)));
  return S.vec4(c.add(b4(px).sub(.5).div(22)).clamp().mul(28).add(.5).floor().div(28),1)}):new THREE.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{t:{value:rt.texture},res:{value:new THREE.Vector2(320,180)}},
  vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:`uniform sampler2D t;uniform vec2 res;varying vec2 v;
    float b2(vec2 a){a=floor(a);return fract(a.x/2.+a.y*a.y*.75);}
    float b4(vec2 a){return b2(.5*a)*.25+b2(a);}
    vec3 rrt(vec3 c){return(c*(c+.0245786)-.000090537)/(c*(.983729*c+.432951)+.238081);}
    vec3 aces(vec3 c){
      mat3 M1=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777);
      mat3 M2=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
      return clamp(M2*rrt(M1*(c*(1.02/.6))),0.,1.);
    }
    void main(){vec2 px=floor(v*res);vec3 c=aces(texture2D(t,(px+.5)/res).rgb);
      c=mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));
      float d=(b4(px)-.5)/22.;c=floor(clamp(c+d,0.,1.)*28.+.5)/28.;gl_FragColor=vec4(c,1.);}`});
const postQuad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),postMat);postScene.add(postQuad);
// Glow look: the scene is drawn into a picture that keeps brightness above white, and a last pass finishes it:
//   bloom   whatever is brighter than `thresh` (the rim of an open edge, lamps, flames, boosts) spills light, plus a
//           faint `mist` of glow from the whole picture
//   tilt    the top and bottom of the screen go softly out of focus, like a photo of a model (not in split screen)
//   grade   warm highlights and cool shadows (`warm`), a little more contrast (`curve`) and colour (`sat`)
//   vig     darker corners; lift: a touch more exposure, to make up for the contrast curve
// Tone mapping is the same ACES curve the Clean look uses. It needs WebGL 2 with float render targets; where a
// device has none the look is not offered. Numbers in GLOW.
const GLOW={bloom:.5,thresh:.95,knee:.7,mist:.045,tilt:.8,vig:.1,warm:.06,sat:1.08,curve:.1,lift:1.05,
  grain:.012,  // film grain, strongest in the mid tones and none in black or white; it also hides banding
  speedVig:.12,// the vignette tightens by this much at top speed
  haze:.07,    // the far part of the picture (its top) is lifted toward the colour of the horizon
  drops:.9,    // rain on the lens when it rains: how much each drop bends the picture (0: none)
  ao:2.4,      // shade where things meet: under and beside the cars, along rails and barriers, at the foot of cliffs, rocks and
  aoR:3};      // tufts. It is worked out from how far every pixel is from the eye, within aoR metres (not in split screen)
const glowOK=GPU||renderer.capabilities.isWebGL2&&renderer.extensions.has('EXT_color_buffer_float');
const glowRT=glowOK?new RT(4,4,{type:THREE.HalfFloatType,stencilBuffer:true,samples:4}):null;
// the picture also keeps how far each pixel is from the eye (the shade above reads it)
if(glowOK){glowRT.depthTexture=new THREE.DepthTexture(4,4);glowRT.depthTexture.format=THREE.DepthStencilFormat;glowRT.depthTexture.type=THREE.UnsignedInt248Type}
const glowBuf=()=>new RT(4,4,{type:THREE.HalfFloatType,depthBuffer:false});
const gQ=glowOK?[glowBuf(),glowBuf()]:null,gE=glowOK?[glowBuf(),glowBuf()]:null; // a quarter and an eighth of the picture, two each for the blur
const FSV='varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
const fsMat=(uniforms,frag,nodes)=>GPU?fsNodeMat(uniforms,nodes):new THREE.ShaderMaterial({depthTest:false,depthWrite:false,uniforms,vertexShader:FSV,fragmentShader:frag});
// the last pass of the Glow look on the WebGPU engine: the same steps as the classic shader below, as nodes
function glowNodes(n,S){return S.Fn(()=>{
  const v=S.uv(),fc=S.screenCoordinate.xy,LW=S.vec3(.299,.587,.114),hash=p=>S.fract(S.sin(p.dot(S.vec2(12.9898,78.233))).mul(43758.5453));
  const T=uv=>n.t.sample(uv.flipY()).level(0).rgb,Z=uv=>n.dep.sample(uv.flipY()).level(0).x;
  // rain on the lens
  const o=S.vec2(0).toVar();
  for(let k=0;k<2;k++){const sc=k?11:7,g=v.mul(S.vec2(sc*1.78,sc)),id=g.floor(),r=hash(id.add(k*7)),ph=S.fract(n.time.mul(r.mul(.1).add(.12)).add(r));
    const d=S.fract(g).sub(S.vec2(hash(id.add(3.1)).mul(.5).add(.25),ph.mul(-.5).add(.75))),rad=hash(id.add(9.7)).mul(.14).add(.16);
    o.addAssign(d.mul(S.smoothstep(rad.mul(.4),rad,d.length()).oneMinus().mul(S.smoothstep(.75,1,ph).oneMinus()).mul(S.step(r,.3)).mul(n.drops).div(sc)))}
  const w=v.sub(o).toVar(),c=T(w).toVar();
  // tilt: the top and bottom go softly out of focus
  const f=n.tilt.mul(S.smoothstep(.7,1,v.y).add(S.smoothstep(0,.18,v.y).oneMinus().mul(.7))).toVar();
  S.If(f.greaterThan(.01),()=>{const r=n.px.mul(f).mul(3.2);
    c.assign(c.mul(2).add(T(v.add(r.mul(S.vec2(1,0))))).add(T(v.add(r.mul(S.vec2(-1,0))))).add(T(v.add(r.mul(S.vec2(.5,.866))))).add(T(v.add(r.mul(S.vec2(-.5,.866))))).add(T(v.add(r.mul(S.vec2(.5,-.866))))).add(T(v.add(r.mul(S.vec2(-.5,-.866))))).div(8))});
  // shade where things meet, from how far every pixel is from the eye
  S.If(n.ao.greaterThan(0),()=>{
    const eye=uv=>{const d=n.cam.x.mul(n.cam.y).div(n.cam.y.sub(Z(uv).mul(n.cam.y.sub(n.cam.x))));return S.vec3(uv.mul(2).sub(1).mul(n.cam.zw).mul(d),d.negate())};
    S.If(Z(w).lessThan(.99999),()=>{
      const P=eye(w).toVar(),r=eye(w.add(S.vec2(n.px.x,0))).toVar(),l=eye(w.sub(S.vec2(n.px.x,0))).toVar(),u=eye(w.add(S.vec2(0,n.px.y))).toVar(),d=eye(w.sub(S.vec2(0,n.px.y))).toVar();
      const dx=S.select(r.z.sub(P.z).abs().lessThan(P.z.sub(l.z).abs()),r.sub(P),P.sub(l)),dy=S.select(u.z.sub(P.z).abs().lessThan(P.z.sub(d.z).abs()),u.sub(P),P.sub(d)),N=dx.cross(dy).normalize().toVar();
      const a0=S.fract(S.fract(fc.dot(S.vec2(.06711056,.00583715))).mul(52.9829189)).mul(6.2831853).toVar(),rad=n.aoR.div(P.z.negate().mul(2).mul(n.cam.zw)).toVar(),occ=S.float(0).toVar();
      for(let i=0;i<10;i++){const a=a0.add(i*2.39996),V=eye(w.add(S.vec2(S.cos(a),S.sin(a)).mul(rad).mul(Math.sqrt((i+.5)/10)))).sub(P).toVar(),vv=V.dot(V).toVar();
        occ.addAssign(S.max(0,V.dot(N).sub(vv.sqrt().mul(.06)).sub(.03)).div(vv.add(.12)).mul(S.step(vv,n.aoR.mul(n.aoR))))}
      c.mulAssign(occ.mul(n.ao).mul(.22).oneMinus().clamp(.25,1))})});
  c.addAssign(n.b1.sample(v.flipY()).level(0).rgb.add(n.b2.sample(v.flipY()).level(0).rgb).mul(n.bloom));
  c.assign(S.sRGBTransferOETF(S.acesFilmicToneMapping(c,n.ex)));
  const l=c.dot(LW);
  c.addAssign(S.vec3(1,.3,-.7).mul(S.smoothstep(.45,1,l)).add(S.vec3(-.6,0,.9).mul(S.smoothstep(0,.5,l).oneMinus())).mul(n.warm));
  c.assign(c.clamp());c.assign(S.mix(c,n.hazeC,n.haze.mul(S.smoothstep(.55,1,v.y))));c.assign(S.mix(c,c.mul(c).mul(c.mul(-2).add(3)),n.curve));
  c.assign(S.mix(S.vec3(c.dot(LW)),c,n.sat));
  c.mulAssign(n.vig.mul(S.smoothstep(.35,.95,v.sub(.5).mul(S.vec2(1.1,1)).length().mul(1.25))).oneMinus());
  c.addAssign(hash(fc.add(S.fract(n.time).mul(61))).sub(.5).mul(n.grain).mul(c.dot(LW).mul(2).sub(1).abs().oneMinus()));
  c.addAssign(hash(fc).sub(.5).div(255));
  return S.vec4(c,1)})()}
const brightMat=fsMat({t:{value:null},px:{value:new THREE.Vector2()},thresh:{value:GLOW.thresh},knee:{value:GLOW.knee},mist:{value:GLOW.mist}},
  `uniform sampler2D t;uniform vec2 px;uniform float thresh,knee,mist;varying vec2 v;
   void main(){vec3 c=texture2D(t,v+px*vec2(-1.,-1.)).rgb+texture2D(t,v+px*vec2(1.,-1.)).rgb+texture2D(t,v+px*vec2(-1.,1.)).rgb+texture2D(t,v+px*vec2(1.,1.)).rgb;
     c=min(c*.25,vec3(8.));float l=dot(c,vec3(.2126,.7152,.0722));gl_FragColor=vec4(c*(mist+smoothstep(thresh,thresh+knee,l)),1.);}`,
  (n,S)=>{const v=S.uv(),s=(x,y)=>n.t.sample(v.add(n.px.mul(S.vec2(x,y))).flipY()).level(0).rgb,c=S.min(s(-1,-1).add(s(1,-1)).add(s(-1,1)).add(s(1,1)).mul(.25),S.vec3(8)).toVar();
    return S.vec4(c.mul(n.mist.add(S.smoothstep(n.thresh,n.thresh.add(n.knee),c.dot(S.vec3(.2126,.7152,.0722))))),1)});
const blurMat=fsMat({t:{value:null},d:{value:new THREE.Vector2()}},
  `uniform sampler2D t;uniform vec2 d;varying vec2 v;
   void main(){gl_FragColor=vec4(texture2D(t,v).rgb*.227027+(texture2D(t,v+d*1.384615).rgb+texture2D(t,v-d*1.384615).rgb)*.316216+(texture2D(t,v+d*3.230769).rgb+texture2D(t,v-d*3.230769).rgb)*.070270,1.);}`,
  (n,S)=>{const v=S.uv(),s=k=>n.t.sample(v.add(n.d.mul(k)).flipY()).level(0).rgb;
    return S.vec4(s(0).mul(.227027).add(s(1.384615).add(s(-1.384615)).mul(.316216)).add(s(3.230769).add(s(-3.230769)).mul(.07027)),1)});
const copyMat=fsMat({t:{value:null}},'uniform sampler2D t;varying vec2 v;void main(){gl_FragColor=vec4(texture2D(t,v).rgb,1.);}',(n,S)=>S.vec4(n.t.sample(S.uv().flipY()).level(0).rgb,1));
const glowMat=fsMat({t:{value:null},b1:{value:null},b2:{value:null},px:{value:new THREE.Vector2()},ex:{value:1},bloom:{value:GLOW.bloom},tilt:{value:GLOW.tilt},
    vig:{value:GLOW.vig},warm:{value:GLOW.warm},sat:{value:GLOW.sat},curve:{value:GLOW.curve},
    time:{value:0},grain:{value:GLOW.grain},haze:{value:0},hazeC:{value:new THREE.Color()},drops:{value:0},
    dep:{value:null},ao:{value:0},cam:{value:new THREE.Vector4()},aoR:{value:GLOW.aoR}},
  `uniform sampler2D t,b1,b2;uniform vec2 px;uniform float ex,bloom,tilt,vig,warm,sat,curve,time,grain,haze,drops,ao,aoR;uniform vec3 hazeC;uniform sampler2D dep;uniform vec4 cam;varying vec2 v;
   // where a pixel is, seen from the eye (cam: near, far, and the tangent of half the lens across and up)
   vec3 eyeAt(vec2 uv){float z=texture2D(dep,uv).x*2.-1.,d=2.*cam.x*cam.y/(cam.y+cam.x-z*(cam.y-cam.x));return vec3((uv*2.-1.)*cam.zw*d,-d);}
   float shade(vec2 uv){
     float z0=texture2D(dep,uv).x;if(z0>.99999)return 1.;
     vec3 P=eyeAt(uv),r=eyeAt(uv+vec2(px.x,0.)),l=eyeAt(uv-vec2(px.x,0.)),u=eyeAt(uv+vec2(0.,px.y)),d=eyeAt(uv-vec2(0.,px.y));
     vec3 dx=abs(r.z-P.z)<abs(P.z-l.z)?r-P:P-l,dy=abs(u.z-P.z)<abs(P.z-d.z)?u-P:P-d,N=normalize(cross(dx,dy));
     float occ=0.,a0=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2831853;
     vec2 rad=aoR/(2.*-P.z*cam.zw);
     for(int i=0;i<10;i++){float fi=(float(i)+.5)/10.,a=a0+float(i)*2.39996;
       vec3 V=eyeAt(uv+vec2(cos(a),sin(a))*rad*sqrt(fi))-P;float vv=dot(V,V);
       occ+=max(0.,dot(V,N)-.06*sqrt(vv)-.03)/(vv+.12)*step(vv,aoR*aoR);}
     return clamp(1.-occ*ao*.22,.25,1.);}
   float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
   // rain on the lens: a few drops in a loose grid, each born, running down a little and drying; inside one the picture is bent
   vec2 lens(vec2 uv){vec2 o=vec2(0.);for(int k=0;k<2;k++){float sc=k==0?7.:11.;vec2 g=uv*vec2(sc*1.78,sc),id=floor(g);float r=hash(id+float(k)*7.),ph=fract(time*(.12+.1*r)+r);
       if(r>.3)continue;vec2 c=vec2(.25+.5*hash(id+3.1),.75-.5*ph),d=fract(g)-c;float rad=.16+.14*hash(id+9.7),a=smoothstep(rad,rad*.4,length(d))*smoothstep(1.,.75,ph);
       o+=d*a*drops/sc;}return o;}
   vec3 rrt(vec3 c){return(c*(c+.0245786)-.000090537)/(c*(.983729*c+.432951)+.238081);}
   vec3 aces(vec3 c){
     mat3 M1=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777);
     mat3 M2=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
     return clamp(M2*rrt(M1*(c*(ex/.6))),0.,1.);
   }
   void main(){
     vec2 w=drops>0.?v-lens(v):v;
     vec3 c=texture2D(t,w).rgb;
     float f=tilt*(smoothstep(.7,1.,v.y)+.7*smoothstep(.18,0.,v.y));
     if(f>.01){vec2 r=px*f*3.2;
       c=(c*2.+texture2D(t,v+r*vec2(1.,0.)).rgb+texture2D(t,v+r*vec2(-1.,0.)).rgb+texture2D(t,v+r*vec2(.5,.866)).rgb+texture2D(t,v+r*vec2(-.5,.866)).rgb
         +texture2D(t,v+r*vec2(.5,-.866)).rgb+texture2D(t,v+r*vec2(-.5,-.866)).rgb)/8.;}
     if(ao>0.)c*=shade(w);
     c+=(texture2D(b1,v).rgb+texture2D(b2,v).rgb)*bloom;
     c=aces(c);c=mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));
     float l=dot(c,vec3(.299,.587,.114));
     c+=warm*(vec3(1.,.3,-.7)*smoothstep(.45,1.,l)+vec3(-.6,0.,.9)*(1.-smoothstep(0.,.5,l)));
     c=clamp(c,0.,1.);c=mix(c,hazeC,haze*smoothstep(.55,1.,v.y));c=mix(c,c*c*(3.-2.*c),curve);
     c=mix(vec3(dot(c,vec3(.299,.587,.114))),c,sat);
     vec2 q=(v-.5)*vec2(1.1,1.);c*=1.-vig*smoothstep(.35,.95,length(q)*1.25);
     float lum=dot(c,vec3(.299,.587,.114));c+=(hash(gl_FragCoord.xy+fract(time)*61.)-.5)*grain*(1.-abs(2.*lum-1.));
     c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.;
     gl_FragColor=vec4(c,1.);}`,glowNodes);
function glowPass(mat,target){postQuad.material=mat;renderer.setRenderTarget(target);renderer.render(postScene,postCam)}
function glowDraw(multi){
  brightMat.uniforms.t.value=glowRT.texture;glowPass(brightMat,gQ[0]);
  for(const[B,k]of[[gQ,1],[gE,1]]){
    if(B===gE){copyMat.uniforms.t.value=gQ[0].texture;glowPass(copyMat,gE[0])}
    blurMat.uniforms.t.value=B[0].texture;blurMat.uniforms.d.value.set(k/B[0].width,0);glowPass(blurMat,B[1]);
    blurMat.uniforms.t.value=B[1].texture;blurMat.uniforms.d.value.set(0,k/B[0].height);glowPass(blurMat,B[0]);
  }
  const u=glowMat.uniforms;u.t.value=glowRT.texture;u.b1.value=gQ[0].texture;u.b2.value=gE[0].texture;u.ex.value=renderer.toneMappingExposure*GLOW.lift;u.tilt.value=multi||LITE?0:GLOW.tilt;u.grain.value=LITE?0:GLOW.grain;
  // the additions: grain that moves (still with reduced motion), a vignette that tightens with the leader's speed on a
  // shared view, the far haze in the colour of the horizon, and drops on the lens when it rains
  {const racing=state==='race'&&!multi&&typeof leader!=='undefined'&&leader&&!calmView,sp=racing?clamp(Math.hypot(leader.vx,leader.vz)/46-.55,0,.45)/.45:0;
    u.time.value=calmView?0:performance.now()*.001%1000;u.vig.value=GLOW.vig+GLOW.speedVig*sp;u.haze.value=multi?0:GLOW.haze;u.hazeC.value.copy(scene.fog.color);
    u.drops.value=TH.rain&&!calmView&&state!=='lobby'?GLOW.drops:0;
    u.dep.value=glowRT.depthTexture;u.ao.value=multi||LITE?0:GLOW.ao;u.cam.value.set(camera.near,camera.far,Math.tan(HALF_FOV)*camera.aspect,Math.tan(HALF_FOV))}
  renderer.setScissorTest(false);glowPass(glowMat,null);
}
const LOOKS=glowOK?['clean','glow','ps1']:['clean','ps1'],LOOKNAME={ps1:'Look: PS1',clean:'Look: Clean',glow:'Look: Glow'};
// with no choice saved, a computer starts in the Glow look and a phone or tablet in the lighter Clean one
let look=store.get('lr2-look',glowOK&&!(typeof matchMedia==='function'&&matchMedia('(pointer: coarse)').matches)?'glow':'clean');if(!LOOKS.includes(look))look='clean';
// PS1 pixel size: how many rows of pixels the small picture has (the slider next to the Look button).
// 180 is the chunkiest; the old fixed look was 300 rows on most screens. A window shorter than the setting
// simply draws at its own height, so it never gets blown up from more rows than it has.
const PXROWS={min:180,max:720,step:20,def:360};
let pxRows=+store.get('lr2-pxrows',PXROWS.def);
if(!(pxRows>=PXROWS.min&&pxRows<=PXROWS.max))pxRows=PXROWS.def;
function setPxRows(n){pxRows=Math.max(PXROWS.min,Math.min(PXROWS.max,Math.round(n/PXROWS.step)*PXROWS.step));store.set('lr2-pxrows',pxRows);resize()}
function resize(){
  renderer.setSize(innerWidth,innerHeight,false);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
  const h=Math.max(1,Math.min(pxRows,Math.round(innerHeight))),w=Math.max(1,Math.round(h*camera.aspect));
  rt.setSize(w,h);postMat.uniforms.res.value.set(w,h);
  if(glowOK){const b=renderer.getDrawingBufferSize(new THREE.Vector2()),W=Math.max(8,b.x),H=Math.max(8,b.y);
    glowRT.setSize(W,H);for(const q of gQ)q.setSize(W>>2,H>>2);for(const q of gE)q.setSize(W>>3,H>>3);
    brightMat.uniforms.px.value.set(1/W,1/H);glowMat.uniforms.px.value.set(1/W,1/H)}
  $('fx').textContent=LOOKNAME[look];$('stage').classList.toggle('px',look==='ps1');
  const ps=$('pxs');ps.hidden=look!=='ps1';const r=$('pxr');if(+r.value!==pxRows)r.value=pxRows;
}
$('fx').onclick=()=>{look=LOOKS[(LOOKS.indexOf(look)+1)%LOOKS.length];store.set('lr2-look',look);resize()};
{const r=$('pxr');r.min=PXROWS.min;r.max=PXROWS.max;r.step=PXROWS.step;r.value=pxRows;
  r.oninput=()=>setPxRows(+r.value);r.onchange=()=>r.blur()} // let go: the keyboard goes back to the cars
addEventListener('resize',resize);resize();
// Slow motion for the knock-off that wins a round: for a moment the game runs at a quarter speed, then eases back.
// It only changes how much game time passes per frame on screen. The game still steps in fixed STEPs and every
// timer, lap and record counts those steps, so times stay true; a network guest slows its own drawing to match.
const SLOW={dur:1.25,hold:.55,low:.25};let slowT=0;
function slowMo(){slowT=SLOW.dur}
function timeScale(){if(slowT<=0)return 1;const t=SLOW.dur-slowT;if(t<SLOW.hold)return SLOW.low;
  const k=(t-SLOW.hold)/(SLOW.dur-SLOW.hold);return SLOW.low+(1-SLOW.low)*k*k}
// The frame counter (the FPS button in the lobby, or F3): frames a second and the longest frame over the last half
// second, then what one frame drew: draw calls and thousands of triangles. Off unless asked for.
const FPS={on:store.get('lr2-fps')==='1',n:0,t:0,worst:0};
function fpsShow(){$('fps').hidden=!FPS.on;$('fpsb').setAttribute('aria-pressed',FPS.on);renderer.info.autoReset=!FPS.on;if(!FPS.on)renderer.info.reset()}
function fpsToggle(){FPS.on=!FPS.on;store.set('lr2-fps',FPS.on?'1':'0');FPS.n=FPS.t=FPS.worst=0;fpsShow()}
// The drawing engine: Classic is three's WebGL renderer, WebGPU its new one (still being built). The choice is kept as a
// plain '1' so index.html can read it before any script of the game has loaded, and changing it reloads the page.
{const b=$('gpub');b.textContent='Engine: '+(GPU?'WebGPU':'Classic');
  b.onclick=()=>{try{if(GPU)localStorage.removeItem('lr2-gpu');else localStorage.setItem('lr2-gpu','1')}catch(e){}
    const u=location.href.replace(/([?&])gpu=1(&|$)/,'$1').replace(/[?&]$/,'');if(u!==location.href)location.href=u;else location.reload()}}
$('lensb').onclick=()=>{setLens(LENS.id==='wide'?'long':'wide');store.set('lr2-lens',LENS.id)};setLens(store.get('lr2-lens','wide'));
$('fpsb').onclick=fpsToggle;addEventListener('keydown',e=>{if(e.code==='F3'){e.preventDefault();fpsToggle()}});fpsShow();
function fpsTick(ms){
  const i=renderer.info.render;FPS.n++;FPS.t+=ms;FPS.worst=Math.max(FPS.worst,ms);
  if(FPS.t>=500){$('fps').textContent=Math.round(FPS.n*1000/FPS.t)+' fps  worst '+Math.round(FPS.worst)+' ms\n'+i.calls+' draws  '+Math.round(i.triangles/1000)+'k tris'+(LITE?'  lite':'');FPS.n=FPS.t=FPS.worst=0}
  renderer.info.reset()}
let acc=0,last=performance.now();
function frame(now){
  requestAnimationFrame(frame);
  if(FPS.on)fpsTick(now-last);
  const real=Math.min(.05,(now-last)/1000);last=now;
  const ts=state==='lobby'?(slowT=0,1):timeScale(),dt=real*ts;slowT=Math.max(0,slowT-real);acc+=dt;
  $('stage').classList.toggle('slow',ts<.99);
  pollPadList();
  while(acc>=STEP){update(STEP);acc-=STEP}
  netTick();
  sync(dt);
  audioTick(dt);
  if(state==='lobby'&&$('lobby').style.display!=='none')pvTick(dt);
}
