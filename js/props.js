// Ledge Rush · Meshes for pickups, weapons and hazards on the road, particles and tyre marks.
// pickup: a floating badge that shows the power-up it holds, in that power-up's own icon and colour (ITEMS in js/game.js),
// over a glow and a ring of that colour on the road, so you can tell from afar what you are about to grab
const pickTex={},pickMats={},pickRingG=new THREE.RingGeometry(1.05,1.45,32);pickRingG.rotateX(-Math.PI/2);
function badgeTex(k){
  if(pickTex[k])return pickTex[k];
  const it=ITEMS[k]||ITEMS.gun,S=256,c=S/2,cv=document.createElement('canvas');cv.width=cv.height=S;const g=cv.getContext('2d');
  const disc=()=>{g.clearRect(0,0,S,S);
    g.beginPath();g.arc(c,c,122,0,7);g.fillStyle='#1e1b18';g.fill();                                // outer dark lacquer rim
    g.beginPath();g.arc(c,c,115,0,7);g.fillStyle=it.col;g.fill();                                  // power-up motorsport bezel
    const rim=g.createLinearGradient(0,13,0,243);
    rim.addColorStop(0,'rgba(255,255,255,.34)');rim.addColorStop(.45,'rgba(255,255,255,0)');rim.addColorStop(1,'rgba(0,0,0,.28)');
    g.fillStyle=rim;g.fill();
    g.save();g.strokeStyle='#fffaf0';g.globalAlpha=.55;g.lineWidth=4.8;g.lineCap='round';          // subtle motorsport bezel notches
    g.beginPath();g.moveTo(c,18);g.lineTo(c,28);g.moveTo(c,228);g.lineTo(c,238);g.moveTo(18,c);g.lineTo(28,c);g.moveTo(228,c);g.lineTo(238,c);g.stroke();g.restore();
    g.beginPath();g.arc(c,c,91,0,7);g.fillStyle='rgba(30,27,24,.35)';g.fill();                     // recessed face shadow
    const face=g.createRadialGradient(c,97,0,c,c,88);
    face.addColorStop(0,'#fffdf8');face.addColorStop(.78,'#f7efe0');face.addColorStop(1,'#e8dcc8');
    g.beginPath();g.arc(c,c,88,0,7);g.fillStyle=face;g.fill();                                     // warm cream enamel face
    g.save();g.beginPath();g.arc(c,c,84,0,7);g.strokeStyle=it.col;g.globalAlpha=.22;g.lineWidth=2.6;g.stroke();g.restore()};
  const gloss=()=>{const gl=g.createLinearGradient(0,44,0,114);
    gl.addColorStop(0,'rgba(255,255,255,.44)');gl.addColorStop(1,'rgba(255,255,255,0)');
    g.beginPath();g.arc(c,c,84,Math.PI+.395,-.395);g.quadraticCurveTo(c,120,c-77.67,96);g.closePath();g.fillStyle=gl;g.fill()};
  disc();gloss();
  const t=new THREE.CanvasTexture(cv);t.colorSpace=THREE.SRGBColorSpace;pickTex[k]=t;
  const img=new Image();
  img.onload=()=>{disc();g.save();g.shadowColor='rgba(20,23,29,.26)';g.shadowBlur=6;g.shadowOffsetY=5;
    g.drawImage(img,S*.208,S*.212,S*.584,S*.584);g.restore();gloss();t.needsUpdate=true};
  img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="160" height="160" fill="none">${it.svg}</svg>`);
  return t;
}
function pickMat(k){
  if(pickMats[k])return pickMats[k];const col=srgb(parseInt((ITEMS[k]||ITEMS.gun).col.slice(1),16));
  return pickMats[k]={
    badge:new THREE.SpriteMaterial({map:badgeTex(k),transparent:true,depthWrite:false}),
    glow:new THREE.SpriteMaterial({map:glowTex,color:col,transparent:true,opacity:.6,blending:THREE.AdditiveBlending,depthWrite:false}),
    ring:new THREE.MeshBasicMaterial({color:col,transparent:true,opacity:.7,side:THREE.DoubleSide,depthWrite:false})};
}
function pickupMesh(k){
  const m=pickMat(k),root=new THREE.Group();
  const glow=new THREE.Sprite(m.glow);glow.scale.setScalar(5.4);root.add(glow);
  const b=new THREE.Sprite(m.badge);b.scale.setScalar(2.9);b.renderOrder=2;root.add(b);
  const ring=new THREE.Mesh(pickRingG,m.ring);ring.position.y=-1.3;root.add(ring); // on the road under it
  root.userData.k=k;scene.add(root);return root}
// Seeker missile: slate body, red nose, four fins and a glowing tail; it flies nose first along +z
const misBodyG=new THREE.CylinderGeometry(.32,.36,2.3,8),misNoseG=new THREE.ConeGeometry(.32,.8,8),misFinG=new THREE.BoxGeometry(1.25,.08,.5),
  misGlowG=new THREE.SphereGeometry(.34,8,6),misGlowM=new THREE.MeshBasicMaterial({color:srgb(0xffb13b)});
misBodyG.rotateX(Math.PI/2);misNoseG.rotateX(Math.PI/2);misNoseG.translate(0,0,1.55);
function missileMesh(){const root=new THREE.Group();
  const b=new THREE.Mesh(misBodyG,lam(0x6f8296));b.castShadow=true;root.add(b);
  root.add(new THREE.Mesh(misNoseG,lam(0xd8342c)));
  for(const r of[0,Math.PI/2]){const f=new THREE.Mesh(misFinG,lam(0x2b2f36));f.position.z=-.85;f.rotation.z=r;root.add(f)}
  const g=new THREE.Mesh(misGlowG,misGlowM);g.position.z=-1.25;root.add(g);
  scene.add(root);return root}
// Rattler round: a short bright tracer, stretched along its flight
const shotG=new THREE.BoxGeometry(.22,.22,1.7),shotM=new THREE.MeshBasicMaterial({color:srgb(0xffe27a)});
function shotMesh(){const m=new THREE.Mesh(shotG,shotM);scene.add(m);return m}
// mortar shell, and the ring on the road where it is going to land
const MORTAR_R=9;
const shellG=new THREE.SphereGeometry(.62,10,8),shellBandG=new THREE.TorusGeometry(.6,.1,5,12),markG=new THREE.RingGeometry(.84,1,28),markFillG=new THREE.CircleGeometry(1,28);
markG.rotateX(-Math.PI/2);markFillG.rotateX(-Math.PI/2);
const markM=new THREE.MeshBasicMaterial({color:srgb(0xff3b2a),transparent:true,opacity:.75,side:THREE.DoubleSide,depthWrite:false}),
  markFillM=new THREE.MeshBasicMaterial({color:srgb(0xff3b2a),transparent:true,opacity:.16,side:THREE.DoubleSide,depthWrite:false});
function shellMesh(){const m=new THREE.Mesh(shellG,lam(0x2f3326));m.castShadow=true;
  const band=new THREE.Mesh(shellBandG,lam(0xf2bd29));band.rotation.x=Math.PI/2;m.add(band);scene.add(m);return m}
function markMesh(){const g=new THREE.Group();g.add(new THREE.Mesh(markG,markM),new THREE.Mesh(markFillG,markFillM));
  g.scale.setScalar(MORTAR_R);scene.add(g);return g}
// oil slick: a wide glossy black pool with a purple sheen
const oilG=new THREE.CircleGeometry(1,9);oilG.rotateX(-Math.PI/2);
const oilM=new THREE.MeshPhongMaterial({color:srgb(0x120f14),shininess:90,specular:srgb(0x6a5f8c)}),
  sheenM=new THREE.MeshBasicMaterial({color:srgb(0x5b4f8a),transparent:true,opacity:.5,depthWrite:false});
function oilMesh(){const root=new THREE.Group();
  for(const[x,z,s]of[[0,0,2.8],[1.9,.8,1.5],[-1.6,1.3,1.3],[-.8,-2,1.4],[1.6,-1.6,1.1],[-2.4,-.6,1]]){const m=new THREE.Mesh(oilG,oilM);m.position.set(x,0,z);m.scale.setScalar(s);m.rotation.y=x+z;root.add(m)}
  for(const[x,z,s]of[[-.6,.5,.9],[1.7,.9,.5]]){const m=new THREE.Mesh(oilG,sheenM);m.position.set(x,.02,z);m.scale.set(s,1,s*.45);m.rotation.y=.6;root.add(m)}
  scene.add(root);return root}
// mine: charcoal puck, yellow collar, blinking red cap and a trigger ring on the road
const mineBaseG=new THREE.CylinderGeometry(1.28,1.42,.36,8),mineRingG=new THREE.CylinderGeometry(1.02,1.12,.42,8),
  mineCapG=new THREE.CylinderGeometry(.48,.6,.32,8),mineZoneG=new THREE.RingGeometry(2.35,2.7,18);
mineZoneG.rotateX(-Math.PI/2);
const mineZoneArmM=new THREE.MeshBasicMaterial({color:srgb(0xf7f0df),transparent:true,opacity:.32,side:THREE.DoubleSide,depthWrite:false}),
  mineZoneHotM=new THREE.MeshBasicMaterial({color:srgb(0xe0392d),transparent:true,opacity:.65,side:THREE.DoubleSide,depthWrite:false});
function mineMesh(){const root=new THREE.Group();
  const b=new THREE.Mesh(mineBaseG,lam(0x36312d));b.position.y=.18;b.castShadow=true;root.add(b);
  const r=new THREE.Mesh(mineRingG,lam(0xf2bd29));r.position.y=.22;root.add(r);
  const cap=new THREE.Mesh(mineCapG,lam(0xe0392d));cap.position.y=.48;cap.castShadow=true;root.add(cap);
  const zone=new THREE.Mesh(mineZoneG,mineZoneArmM);zone.position.y=.04;root.add(zone);
  root.userData={cap,zone};scene.add(root);return root}
// hazard kinds on the road: 0 oil slick, 1 mine
const hazMesh=k=>k===1?mineMesh():oilMesh();
const ringG=new THREE.RingGeometry(.82,1,20);ringG.rotateX(-Math.PI/2);
const rings=[];for(let k=0;k<6;k++){const m=new THREE.Mesh(ringG,new THREE.MeshBasicMaterial({color:srgb(0xffffff),side:THREE.DoubleSide}));m.visible=false;scene.add(m);rings.push({m,t:0})}
function ring(x,z,max=14,color=0xffffff,y=.5){const r=rings.find(r=>r.t<=0)||rings[0];r.t=.4;r.max=max;r.m.material.color.setHex(color).convertSRGBToLinear();r.m.position.set(x,y,z);r.m.scale.setScalar(1);r.m.visible=true}

// particles: little balls for smoke and dust, scraps for debris. All of them are one batch (a single draw
// call), lit by the sun and the sky like everything else and, at night, by the headlights they drift through.
// Smoke and dust (grav 0) thin out into the haze of the look as they age; debris (grav above 0) keeps its colour.
const PUFFS=320,puffG=new THREE.IcosahedronGeometry(.6,1),puffIM=new THREE.InstancedMesh(puffG,new THREE.MeshLambertMaterial({color:srgb(0xffffff)}),PUFFS),puffs=[];
puffIM.frustumCulled=false;puffIM.instanceMatrix.setUsage(THREE.DynamicDrawUsage);scene.add(puffIM);
{const z=new THREE.Matrix4().makeScale(0,0,0),c=new THREE.Color(1,1,1);for(let k=0;k<PUFFS;k++){puffIM.setMatrixAt(k,z);puffIM.setColorAt(k,c);puffs.push({life:0,k,col:new THREE.Color(),x:0,y:0,z:0,rx:0,rz:0})}}
let puffNext=0;
function puff(x,y,z,color,vx,vy,vz,life,size,grav){
  const p=puffs[puffNext=(puffNext+1)%puffs.length];
  p.col.setHex(color).convertSRGBToLinear();
  Object.assign(p,{x,y,z,vx,vy,vz,life,max:life,size,grav});
}
// what the wheels kick up off loose ground: the colour of the bare earth of the look (the first of its ground colours),
// white in a snowy look and on a stretch of packed snow (su: the surface the car is on)
const dustHex=su=>TH.snow||su==='snow'?0xf4f7fa:TH.dust||hexMix(TH.ground[0],0xd9c7a3,.35);
// speed lines: thin white streaks that whip past a boosting car
const lineG=new THREE.BoxGeometry(.07,.07,1),lineM=new THREE.MeshBasicMaterial({color:srgb(0xffffff),transparent:true,opacity:.75,depthWrite:false}),lines=[];
for(let k=0;k<70;k++){const m=new THREE.Mesh(lineG,lineM);m.visible=false;m.renderOrder=2;scene.add(m);lines.push({m,life:0})}
let lineNext=0;
function speedLine(c){
  const l=lines[lineNext=(lineNext+1)%lines.length],sp=Math.hypot(c.vx,c.vz);if(sp<6)return;
  const fx=c.vx/sp,fz=c.vz/sp,side=(Math.random()<.5?-1:1)*(1.6+Math.random()*1.6),ahead=1+Math.random()*4;
  l.m.position.set(c.x+fx*ahead-fz*side,c.y+.3+Math.random()*1.8,c.z+fz*ahead+fx*side);l.m.rotation.set(0,Math.atan2(fx,fz),0);
  Object.assign(l,{vx:c.vx*.45,vz:c.vz*.45,len:2.5+sp*.09,life:.22,max:.22});l.m.visible=true;
}
// Pieces of a broken thing (a fence, a sign, a stack of crates): boards that fly off the way they were hit, come down,
// bounce, tumble to rest and are gone after a moment. One batch. CHIPS: how many at once, how long one lasts (seconds),
// its weight, how much of its speed it keeps off the ground, and how fast it spins (turns a second, at most).
const CHIPS={n:150,life:3.4,grav:27,bounce:.36,spin:9};
const chipIM=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshLambertMaterial({color:srgb(0xffffff)}),CHIPS.n),chips=[];
chipIM.frustumCulled=false;chipIM.castShadow=true;chipIM.instanceMatrix.setUsage(THREE.DynamicDrawUsage);scene.add(chipIM);
{const z=new THREE.Matrix4().makeScale(0,0,0),c=new THREE.Color(1,1,1);for(let k=0;k<CHIPS.n;k++){chipIM.setMatrixAt(k,z);chipIM.setColorAt(k,c);chips.push({life:0,k,col:new THREE.Color(),e:new THREE.Euler(),s:new THREE.Vector3()})}}
let chipNext=0;
// the boards of one thing at (x, y, z), thrown along (vx, vz): list holds [long, high, thick, colour, how many] per kind of board
// spread: thrown outward all round at about that speed as well (a blast)
function scatter(x,y,z,vx,vz,list,spread=0){const sp=Math.hypot(vx,vz)+spread*2.5,R=Math.random;
  for(const[l,h,t,color,n]of list)for(let i=0;i<n;i++){const p=chips[chipNext=(chipNext+1)%chips.length],w=()=>(R()-.5)*CHIPS.spin;
    p.col.setHex(color).convertSRGBToLinear();p.s.set(l,h,t);p.e.set(R()*6,R()*6,R()*6);
    Object.assign(p,{x:x+(R()-.5)*1.4,y:y+.3+R()*1.1,z:z+(R()-.5)*1.4,vx:vx*(.5+R()*.6)+(R()-.5)*(4+sp*.3),vy:3+R()*5+sp*.22,vz:vz*(.5+R()*.6)+(R()-.5)*(4+sp*.3),wx:w(),wy:w(),wz:w(),floor:y+Math.min(l,h,t)*.5+.03,life:CHIPS.life*(.8+R()*.4),rest:false})}}
function chipTick(dt){let any=false;
  for(const p of chips){if(p.life<=0)continue;p.life-=dt;any=true;
    if(p.life<=0){chipIM.setMatrixAt(p.k,puffM4.makeScale(0,0,0));continue}
    if(!p.rest){p.vy-=CHIPS.grav*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;p.e.x+=p.wx*dt;p.e.y+=p.wy*dt;p.e.z+=p.wz*dt;
      if(p.y<p.floor&&p.vy<0){p.y=p.floor;
        if(p.vy<-3){p.vy*=-CHIPS.bounce;p.vx*=.6;p.vz*=.6;p.wx*=.5;p.wy*=.5;p.wz*=.5}
        else{p.rest=true;p.e.x=0;p.e.z=Math.round(p.e.z/(Math.PI/2))*(Math.PI/2)}}} // lies flat
    const k=Math.min(1,p.life/.4); // shrinks away at the end
    chipIM.setMatrixAt(p.k,puffM4.compose(puffV.set(p.x,p.y,p.z),puffQ.setFromEuler(p.e),puffS.copy(p.s).multiplyScalar(k)));chipIM.setColorAt(p.k,p.col)}
  if(any){chipIM.instanceMatrix.needsUpdate=true;chipIM.instanceColor.needsUpdate=true}}
// An explosion, drawn: a ball of fire that swells and burns out from white through yellow and orange to soot, a black
// mark it leaves on the ground for a while, clods of earth thrown up, and smoke that rises after it. BOOM: fire is how
// long the ball lasts (seconds), how large it gets (a share of the blast's reach) and how large the brighter heart
// inside it is (a share of the ball), scorch how long the mark stays and how large it is,
// clods how many are thrown, smoke how many puffs and how long they hang; hot the colours it burns through, glow how
// much brighter than those it is drawn, so that it glows (GLOW in js/render.js).
const BOOM={fire:[.42,.36,.6],scorch:[9,.42],clods:9,smoke:[9,1.7],hot:[0xfffbe0,0xffd23a,0xff7a1c,0x3a2c26],glow:2.4};
const fireG=new THREE.IcosahedronGeometry(1,2),fires=[],scorchG=new THREE.CircleGeometry(1,20),scorches=[];scorchG.rotateX(-Math.PI/2);
for(let k=0;k<8;k++){const m=new THREE.Mesh(fireG,new THREE.MeshBasicMaterial({color:srgb(0xffffff),transparent:true,depthWrite:false}));m.visible=false;m.renderOrder=3;scene.add(m);fires.push({m,t:0})}
for(let k=0;k<8;k++){const m=new THREE.Mesh(scorchG,new THREE.MeshBasicMaterial({color:srgb(0x15110f),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3}));m.visible=false;scene.add(m);scorches.push({m,t:0})}
const boomHot=BOOM.hot.map(h=>srgb(h));let fireNext=0,scorchNext=0;
function boom(x,y,z,R){
  for(const heart of[0,1]){const f=fires[fireNext=(fireNext+1)%fires.length];f.t=BOOM.fire[0];f.R=R*BOOM.fire[1]*(heart?BOOM.fire[2]:1);f.heart=heart;f.m.renderOrder=3+heart;f.m.position.set(x,y+R*BOOM.fire[1]*.45,z);f.m.scale.setScalar(.1);f.m.visible=true}
  const s=scorches[scorchNext=(scorchNext+1)%scorches.length];s.t=BOOM.scorch[0];s.m.position.set(x,y+.06,z);s.m.scale.setScalar(R*BOOM.scorch[1]);s.m.rotation.y=Math.random()*6;s.m.visible=true;
  scatter(x,y,z,0,0,[[.42,.3,.36,TH.snow?0xe9eef2:TH.ground[0],BOOM.clods]],R*.55);
  for(let k=0;k<BOOM.smoke[0];k++){const a=Math.random()*6.283,d=Math.random()*R*.25;puff(x+Math.cos(a)*d,y+1+Math.random()*2,z+Math.sin(a)*d,k%3?0x2b2622:0x4a403a,Math.cos(a)*1.5,2.5+Math.random()*3,Math.sin(a)*1.5,BOOM.smoke[1]*(.6+Math.random()*.5),.9+Math.random()*.9,0)}}
function boomTick(dt){
  for(const f of fires){if(f.t<=0)continue;f.t-=dt;if(f.t<=0){f.m.visible=false;continue}
    const k=1-f.t/BOOM.fire[0],q=f.heart?k*1.6:.9+k*2.1,i=Math.min(2,Math.floor(q));f.m.scale.setScalar(f.R*(1-(1-k)**3));
    f.m.material.color.copy(boomHot[i]).lerp(boomHot[i+1],q-i).multiplyScalar(BOOM.glow);f.m.material.opacity=k<.55?1:1-(k-.55)/.45}
  for(const s of scorches){if(s.t<=0)continue;s.t-=dt;if(s.t<=0){s.m.visible=false;continue}s.m.material.opacity=.62*Math.min(1,s.t/(BOOM.scorch[0]*.5))}}
function burst(x,z,color,n,speed,y=1){for(let k=0;k<n;k++)puff(x,y,z,k%3?color:0xffffff,(Math.random()-.5)*speed,5+Math.random()*speed*.5,(Math.random()-.5)*speed,.5+Math.random()*.6,.25+Math.random()*.3,30)}
// The call-out when a car takes a pickup: the item's name in big letters in its colour, right there on the road for a
// moment, so everyone on the screen sees who got what. A few sprites are reused; each name is drawn once.
// Two call-outs are not items: what a car made of the start (TURBO in js/core.js). They are smaller, as the view sits close on the grid, and ride along over the car.
const callTex={},calls=[],CALLS={turbo:{name:'Turbo start',col:'#ffb020'},bog:{name:'Bogged down',col:'#c3c8cf'}};
function callName(k){
  if(callTex[k])return callTex[k];
  const it=ITEMS[k]||CALLS[k],W=512,H=128,cv=document.createElement('canvas');cv.width=W;cv.height=H;const g=cv.getContext('2d');
  g.font='italic 800 76px '+FACE;g.textAlign='center';g.textBaseline='middle';g.lineJoin='round';
  const t=it.name.toUpperCase(),w=Math.min(W-28,g.measureText(t).width);
  g.lineWidth=16;g.strokeStyle='#1c1d20';g.strokeText(t,W/2,H/2+4,w);g.lineWidth=7;g.strokeStyle='#fffaf0';g.strokeText(t,W/2,H/2+4,w); // a cream edge on a dark one: the Oil slick's own colour is near black
  g.fillStyle=it.col;g.fillText(t,W/2,H/2+4,w);
  const tex=new THREE.CanvasTexture(cv);tex.colorSpace=THREE.SRGBColorSpace;return callTex[k]=tex;
}
function callOut(x,y,z,k,size=1,car=null){
  if(!ITEMS[k]&&!CALLS[k])return;
  let c=calls.find(c=>c.t<=0);
  if(!c){if(calls.length>=6)c=calls.reduce((a,b)=>a.t<b.t?a:b);else{const m=new THREE.Sprite(new THREE.SpriteMaterial({transparent:true,depthTest:false,depthWrite:false}));m.renderOrder=6;scene.add(m);calls.push(c={m,t:0})}}
  c.m.material.map=callName(k);c.m.material.needsUpdate=true;c.m.position.set(x,y+3,z);c.t=GEM.call;c.y=y+3;c.s=size;c.car=car;c.m.visible=true;
}
// Grapple cable: a few stretched dark boxes, each drawn for a moment between two points (the host sends one every few steps)
const cableG=new THREE.BoxGeometry(.3,.3,1),cableM=new THREE.MeshBasicMaterial({color:srgb(0xff9a2e)}),
  cables=[];for(let k=0;k<6;k++){const m=new THREE.Mesh(cableG,cableM);m.visible=false;scene.add(m);cables.push({m,t:0})}
function cable(x1,y1,z1,x2,y2,z2){
  const c=cables.find(c=>c.t<=0)||cables[0],len=Math.hypot(x2-x1,y2-y1,z2-z1);c.t=.09;
  c.m.position.set((x1+x2)/2,(y1+y2)/2,(z1+z2)/2);c.m.lookAt(x2,y2,z2);c.m.scale.set(1,1,Math.max(.1,len));c.m.visible=true;
}
const puffM4=new THREE.Matrix4(),puffV=new THREE.Vector3(),puffQ=new THREE.Quaternion(),puffE=new THREE.Euler(),puffS=new THREE.Vector3(),puffC=new THREE.Color();
// A part knocked off a car (dentCar in js/cars.js): a copy of it tumbles away from where it sat and is gone after a moment.
// The part's shape is drawn about the middle of the car, so the copy hangs in a holder that sits at the part's own middle.
// A part that breaks off a wreck (own, from wreckStart in js/cars.js) is thrown out from the middle of the wreck, bounces
// where it comes down, lies there, and is cleared with the wreck (dropParts); in water it goes under with a splash.
const flying=[];
function flyPart(p,dir,own){
  if(flying.length>=(own?WRECK.parts:8))return;
  const h=new THREE.Group();p.updateWorldMatrix(true,false);p.matrixWorld.decompose(h.position,h.quaternion,h.scale);
  if(p.geometry){if(!p.geometry.boundingBox)p.geometry.computeBoundingBox();const mid=p.geometry.boundingBox.getCenter(new THREE.Vector3());
    const m=new THREE.Mesh(p.geometry,p.material);m.position.copy(mid).multiplyScalar(-1);h.add(m);h.position.copy(mid).applyMatrix4(p.matrixWorld)}
  else{const m=p.clone();m.position.set(0,0,0);m.quaternion.set(0,0,0,1);m.scale.set(1,1,1);m.traverse(o=>{if(o.userData.sil)o.visible=false});h.add(m)} // a wheel or a chunk of the body: the whole of it
  const f=new THREE.Vector3(0,0,dir).applyQuaternion(h.quaternion);scene.add(h);
  if(own){const ox=h.position.x-own.x,oz=h.position.z-own.z,l=Math.hypot(ox,oz)||1,sp=5+Math.random()*7;
    flying.push({h,vx:ox/l*sp+(Math.random()-.5)*4,vy:5+Math.random()*6,vz:oz/l*sp+(Math.random()-.5)*4,sx:(Math.random()-.5)*14,sz:(Math.random()-.5)*14,t:WRECK.lie,own:own.m,wet:own.wet,r:p.geometry?.14:p.userData.r?p.userData.r*.5:.2})}
  else flying.push({h,vx:f.x*7+(Math.random()-.5)*6,vy:7+Math.random()*4,vz:f.z*7+(Math.random()-.5)*6,sx:(Math.random()-.5)*10,sz:(Math.random()-.5)*10,t:1.8});
}
const partGone=f=>{scene.remove(f.h);f.h.traverse(o=>{if(o.geometry&&o.geometry.userData.chunk)o.geometry.dispose()})}; // a torn-off chunk has a shape of its own
function dropParts(m){for(let k=flying.length-1;k>=0;k--)if(flying[k].own===m){partGone(flying[k]);flying.splice(k,1)}}
function updateFx(dt){
  for(let k=flying.length-1;k>=0;k--){const f=flying[k],P=f.h.position;f.t-=dt;
    if(!f.rest){f.vy-=G*.6*dt;P.x+=f.vx*dt;P.y+=f.vy*dt;P.z+=f.vz*dt;f.h.rotation.x+=f.sx*dt;f.h.rotation.z+=f.sz*dt;
      if(f.own&&f.vy<0){const g=groundAt(P.x,P.z); // a part of a wreck comes down on the land
        if(P.y<g.y+f.r){
          if(g.water){for(let n=0;n<4;n++)puff(P.x,g.y+.2,P.z,0xd8fffe,(Math.random()-.5)*4,4+Math.random()*4,(Math.random()-.5)*4,.5,.3,22);f.t=0}
          else{P.y=g.y+f.r;if(f.vy<-4){f.vy*=-.36;f.vx*=.55;f.vz*=.55;f.sx*=.5;f.sz*=.5;puff(P.x,P.y,P.z,dustHex(),f.vx*.3,1.2,f.vz*.3,.5,.4,2)}else f.rest=true}}}}
    if(f.t<=0){partGone(f);flying.splice(k,1)}}
  for(const c of calls){if(c.t<=0)continue;c.t-=dt;if(c.t<=0){c.m.visible=false;continue}
    const k=1-c.t/GEM.call,s=(14+6*Math.min(1,k*5))*c.s;c.m.scale.set(s,s/4,1);c.m.position.y=c.y+k*2.5;if(c.car){c.m.position.x=c.car.x;c.m.position.z=c.car.z}c.m.material.opacity=Math.min(1,(1-k)*2.5)} // pops up, rises and fades
  for(const c of cables)if(c.t>0&&(c.t-=dt)<=0)c.m.visible=false;
  chipTick(dt);boomTick(dt);
  {let any=false;const haze=scene.fog.color;
    for(const p of puffs){if(p.life<=0)continue;p.life-=dt;any=true;
      if(p.life<=0){puffIM.setMatrixAt(p.k,puffM4.makeScale(0,0,0));continue}
      p.vy-=p.grav*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;p.rx+=dt*3;p.rz+=dt*2;
      const k=p.life/p.max,s=p.size*(p.grav?Math.min(1,k*3):Math.min(1,k*2.5)*(1.5-.5*k));
      puffIM.setMatrixAt(p.k,puffM4.compose(puffV.set(p.x,p.y,p.z),puffQ.setFromEuler(puffE.set(p.rx,0,p.rz)),puffS.set(s,s,s)));
      puffIM.setColorAt(p.k,p.grav?p.col:puffC.copy(p.col).lerp(haze,(1-k)*.65));
    }
    if(any){puffIM.instanceMatrix.needsUpdate=true;puffIM.instanceColor.needsUpdate=true}}
  for(const l of lines){if(l.life<=0)continue;l.life-=dt;if(l.life<=0){l.m.visible=false;continue}
    const k=l.life/l.max;l.m.position.x+=l.vx*dt;l.m.position.z+=l.vz*dt;l.m.scale.set(1,1,l.len*Math.sin(k*Math.PI))}
  for(const r of rings){if(r.t<=0)continue;r.t-=dt;if(r.t<=0){r.m.visible=false;continue}r.m.scale.setScalar(1+(1-r.t/.4)*r.max)}
}
// tire marks: a ring buffer of thin dark quads laid on the road
const SK=1100,skPos=new Float32Array(SK*18),skGeo=new THREE.BufferGeometry();
skGeo.setAttribute('position',new THREE.BufferAttribute(skPos,3));
const skid=new THREE.Mesh(skGeo,new THREE.MeshBasicMaterial({color:srgb(0x1b1d22),transparent:true,opacity:.34,depthWrite:false,side:THREE.DoubleSide}));
skid.frustumCulled=false;scene.add(skid);
let skN=0;
function skidQuad(ax,az,cx,cz,y){
  const dx=cx-ax,dz=cz-az,l=Math.hypot(dx,dz);if(l<.08||l>4)return;
  const px=-dz/l*.18,pz=dx/l*.18;
  skPos.set([ax+px,y,az+pz,ax-px,y,az-pz,cx-px,y,cz-pz,ax+px,y,az+pz,cx-px,y,cz-pz,cx+px,y,cz+pz],(skN++%SK)*18);
  skGeo.attributes.position.needsUpdate=true;
}
function clearSkids(){skPos.fill(0);skGeo.attributes.position.needsUpdate=true}

// the temporary start fence (fenceAt in js/road.js): low red and white barrier boards on the open edges of the first
// stretch from the grid. Rebuilt whenever the grid moves; it stands through the countdown and sinks into the road
// START.fenceT seconds after GO.
const fenceMat=new THREE.MeshPhongMaterial({vertexColors:true,flatShading:true,shininess:0,specular:0});
let fenceMesh=null,fenceKey='',fenceDrop=0;
function buildFence(){
  if(fenceMesh){scene.remove(fenceMesh);fenceMesh.geometry.dispose();fenceMesh=null}
  if(!(START.fence>0))return;
  const pos=[],col=[],c=new THREE.Color(),H=1.45,B=.2;
  const push=(p,k)=>{pos.push(p[0],p[1],p[2]);col.push(c.r,c.g,c.b)};
  const quad=(a,b,d,e)=>{for(const p of[a,b,d,a,d,e])push(p)};
  const at=(i,o,y)=>[PX[i]+NX[i]*o,PY[i]+y,PZ[i]+NZ[i]*o];
  const ahead=Math.ceil(START.fence/SPACING),back=Math.ceil(START.row*1.5+6);
  for(let k=-back;k<ahead;k++){
    const i=wrapI(lastBase+k),j=wrapI(i+1);
    if(RAIL[i]||RAIL[j]||!fenceSpan(i)||!fenceSpan(j))continue;
    for(const s of[-1,1]){
      const oi=s*(HW[i]-.35),oj=s*(HW[j]-.35);
      c.set(Math.floor((k+400)/3)%2?0xd8342c:0xf4efe4).convertSRGBToLinear();
      quad(at(i,oi,B),at(j,oj,B),at(j,oj,H),at(i,oi,H));                  // the board, seen from both sides
      quad(at(i,oi,H),at(j,oj,H),at(j,oj,B),at(i,oi,B));
      if(k%4===0){c.set(0x2c3037).convertSRGBToLinear();const w=.16,o2=oi-s*.08; // a post
        quad(at(i,o2-w,0),at(i,o2+w,0),at(i,o2+w,H+.15),at(i,o2-w,H+.15));quad(at(i,o2+w,0),at(i,o2-w,0),at(i,o2-w,H+.15),at(i,o2+w,H+.15))}
    }
  }
  if(!pos.length)return;
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));g.computeVertexNormals();
  fenceMesh=new THREE.Mesh(g,fenceMat);fenceMesh.castShadow=true;scene.add(fenceMesh);
}
function fenceSync(dt){
  const show=START.fence>0&&!battle&&!practice&&!trial&&(state==='countdown'||state==='race'||state==='roundover');
  const key=show?N+':'+PX[0]+':'+lastBase:'';
  if(key!==fenceKey){fenceKey=key;if(show)buildFence();else if(fenceMesh){scene.remove(fenceMesh);fenceMesh.geometry.dispose();fenceMesh=null}fenceDrop=0}
  if(!fenceMesh)return;
  fenceDrop=fenceUp()?0:Math.min(1,fenceDrop+dt*2.5);   // sinks into the road over 0.4 s
  fenceMesh.visible=fenceDrop<1;fenceMesh.position.y=-1.3*fenceDrop*fenceDrop;
}
