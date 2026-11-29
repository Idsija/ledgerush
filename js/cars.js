// Ledge Rush · Car meshes (built from js/blueprints.js by js/carbuild.js), wreck flames, dents and the lobby car previews.
// ================= meshes =================
const WHITE=0xfbf8f0;
const shieldG=new THREE.IcosahedronGeometry(2.9,0),shieldM=new THREE.MeshBasicMaterial({color:srgb(0xffffff),wireframe:true}),
  shellM=new THREE.MeshBasicMaterial({color:srgb(0x58c8ff),transparent:true,opacity:.3,depthWrite:false});
// see-through materials for the time trial ghost, one per player colour
const ghostMats=COLORS.map(c=>{const g=new THREE.Color(c).lerp(new THREE.Color(0xf7f5ec),.55).convertSRGBToLinear();
  return new THREE.MeshPhongMaterial({color:g,map:paperTex,flatShading:true,transparent:true,opacity:.45,depthWrite:false,shininess:0,specular:0})});
for(const g of ghostMats)stencilMark(g);
// ---------- seeing a car through a bridge deck ----------
// stencilMark: drawing this material writes 1 to the stencil buffer wherever it is visible.
function stencilMark(mt){return Object.assign(mt,{stencilWrite:true,stencilRef:1,stencilFunc:THREE.AlwaysStencilFunc,stencilZPass:THREE.ReplaceStencilOp,stencilFail:THREE.KeepStencilOp,stencilZFail:THREE.KeepStencilOp})}
// silMat: the car drawn flat in its player colour, only where something is in front of it (depth test reversed)
// and where none of the car's own pixels are showing (stencil not 1), so it never paints over the visible car.
const silMats={};
function silMat(color){return silMats[color]||(silMats[color]=new THREE.MeshBasicMaterial({color:srgb(color).multiplyScalar(1.38),transparent:true,opacity:.78,toneMapped:false,depthWrite:false,depthFunc:THREE.GreaterDepth,
  stencilWrite:true,stencilWriteMask:0,stencilRef:1,stencilFunc:THREE.NotEqualStencilFunc,stencilZPass:THREE.KeepStencilOp,stencilFail:THREE.KeepStencilOp,stencilZFail:THREE.KeepStencilOp}))}
function showSil(m,on){if(!m.sil||m.silOn===on)return;m.silOn=on;for(const g of m.sil)g.visible=on}
const springSlatG=new THREE.BoxGeometry(1.15,.08,.75);
function springMesh(){const g=new THREE.Group();
  for(let k=0;k<4;k++){const m=new THREE.Mesh(springSlatG,lam(k%2?0x2ec49c:0xfbf8f0));m.position.y=-.16-k*.26;m.rotation.z=k%2?.28:-.28;g.add(m)}
  g.visible=false;return g}
// soft dark contact shadow oval under cars on the cardboard deck
const contactTex=canvasTex(64,(g,S)=>{const gr=g.createRadialGradient(S/2,S/2,4,S/2,S/2,S/2);
  gr.addColorStop(0,'rgba(43,38,34,.42)');gr.addColorStop(.68,'rgba(43,38,34,.22)');gr.addColorStop(1,'rgba(43,38,34,0)');
  g.fillStyle=gr;g.fillRect(0,0,S,S)});
contactTex.wrapS=contactTex.wrapT=THREE.ClampToEdgeWrapping;
const contactM=new THREE.MeshBasicMaterial({map:contactTex,transparent:true,depthWrite:false});
// charred paper scorch star + layered zig-zag cut-out papercraft flames for flattened wrecks
const scorchGeo=(()=>{const sh=new THREE.Shape(),pts=14;
  for(let k=0;k<pts;k++){const a=k/pts*Math.PI*2,r=k%2?3.1:1.95+(k%4===0?.45:0);
    if(k===0)sh.moveTo(Math.cos(a)*r,Math.sin(a)*r);else sh.lineTo(Math.cos(a)*r,Math.sin(a)*r)}
  sh.closePath();const g=new THREE.ShapeGeometry(sh);g.rotateX(-Math.PI/2);return g})();
const scorchM=new THREE.MeshBasicMaterial({color:srgb(0x1e1917),transparent:true,opacity:.78,depthWrite:false});
function flameCutoutGeo(w,h){
  const sh=new THREE.Shape();
  sh.moveTo(-w*.55,0);sh.lineTo(-w*.95,h*.36);sh.lineTo(-w*.5,h*.44);sh.lineTo(-w*.68,h*.82);
  sh.lineTo(-w*.24,h*.64);sh.lineTo(0,h);sh.lineTo(.26*w,h*.62);sh.lineTo(.72*w,h*.78);
  sh.lineTo(.48*w,h*.42);sh.lineTo(.92*w,h*.32);sh.lineTo(.55*w,0);sh.closePath();
  return new THREE.ShapeGeometry(sh);
}
const flameGeos=[flameCutoutGeo(1.75,3.4),flameCutoutGeo(1.25,2.45),flameCutoutGeo(.8,1.55)];
const flameMats=[0xe83b1e,0xff8a1f,0xffe033].map(c=>new THREE.MeshBasicMaterial({color:srgb(c),side:THREE.DoubleSide}));
const splashRingGeo=(()=>{const g=new THREE.RingGeometry(1.7,2.45,14);g.rotateX(-Math.PI/2);return g})();
const splashRingM=new THREE.MeshBasicMaterial({color:srgb(0xe8fffd),transparent:true,opacity:.88,side:THREE.DoubleSide,depthWrite:false});
function flamesMesh(){
  const g=new THREE.Group(),layers=[];
  for(let l=0;l<3;l++){
    const sub=new THREE.Group();
    for(const ry of[0,Math.PI/2,Math.PI/4]){
      const m=new THREE.Mesh(flameGeos[l],flameMats[l]);
      m.rotation.y=ry;m.position.y=.05+l*.02;sub.add(m);
    }
    // second smaller side flame tongue for fuller papercraft fire
    const side=new THREE.Mesh(flameGeos[l],flameMats[l]);
    side.scale.setScalar(.62);side.position.set(l%2?.85:-.85,.05,l===1?.7:-.6);side.rotation.y=l*1.1;sub.add(side);
    g.add(sub);layers.push(sub);
  }
  g.visible=false;return{group:g,layers};
}
const headLightM=new THREE.MeshBasicMaterial({color:srgb(0xfff5d4)});
const tailIdleM=lam(0xa62620),tailBrakeM=new THREE.MeshBasicMaterial({color:srgb(0xff3e2e)}),toyTailIdleM=toyMat('tail');
const SHARED=new Set(); // geometries shared by many cars, never disposed with one
function mergeGeos(list){ // concatenate non-indexed position/normal/uv buffers into one geometry
  const src=list.map(g=>g.index?g.toNonIndexed():g);let n=0;for(const g of src)n+=g.attributes.position.count;
  const pos=new Float32Array(n*3),nor=new Float32Array(n*3),uv=new Float32Array(n*2),col=new Float32Array(n*3).fill(1);let o=0;
  for(const g of src){const c=g.attributes.position.count;pos.set(g.attributes.position.array,o*3);nor.set(g.attributes.normal.array,o*3);
    if(g.attributes.uv)uv.set(g.attributes.uv.array,o*2);if(g.attributes.color)col.set(g.attributes.color.array,o*3);o+=c}
  for(const g of list)if(!SHARED.has(g))g.dispose();for(const g of src)if(!list.includes(g))g.dispose();
  const out=new THREE.BufferGeometry();out.setAttribute('position',new THREE.BufferAttribute(pos,3));
  out.setAttribute('normal',new THREE.BufferAttribute(nor,3));out.setAttribute('uv',new THREE.BufferAttribute(uv,2));out.setAttribute('color',new THREE.BufferAttribute(col,3));out.computeBoundingSphere();return out;
}
// fold every little paper box of a car body into one mesh per material: far fewer draw calls with four split views,
// and one dentable sheet per colour for crumpling after hard hits
function foldBody(body,keep){
  body.updateMatrixWorld(true);const by=new Map(),drop=[];
  body.traverse(o=>{if(o===body||!o.isMesh||keep.includes(o))return;
    const g=o.geometry.clone();g.applyMatrix4(o.matrixWorld);if(!by.has(o.material))by.set(o.material,[]);by.get(o.material).push(g);
    if(!SHARED.has(o.geometry))o.geometry.dispose();drop.push(o)});
  for(const o of drop)o.parent.remove(o);
  for(const o of body.children.slice())if(!o.isMesh&&!o.children.length)body.remove(o);
  const out=[];
  for(const[mat,list]of by){const geo=mergeGeos(list);geo.userData.rest=geo.attributes.position.array.slice();
    const m=new THREE.Mesh(geo,mat);m.castShadow=true;body.add(m);out.push(m)}
  return out;
}
// a thin paper tube between two points in body space
function carMesh(id,color){
  const root=new THREE.Group(),rig=new THREE.Group(),body=new THREE.Group();root.add(rig);rig.add(body);
  // the car is built from its blueprint (js/blueprints.js) by js/carbuild.js; the theme picks the materials
  const{B,brakes,M}=buildCar(id,color,body),wheels=[],front=[],pivots=[];
  const keep=brakes.slice(),panels=foldBody(body,keep);
  for(const[x,z,r,wd]of B.wheels){
    const piv=new THREE.Group();piv.position.set(x,r,z);rig.add(piv);
    const{w,brake}=buildWheel(B,M);w.scale.set(wd,r,r);brake.scale.set(wd,r,r);piv.add(w,brake);
    w.userData.r=r;piv.userData={x,z,r};wheels.push(w);pivots.push(piv);if(z>0)front.push(piv);
  }
  if(B.crate){const[cx,cy,cz,cs]=B.crate;crateMesh(cs,body).root.position.set(cx,cy,cz)}
  const pipes=B.pipes,cw=B.cw,cd=B.cd,size=B.size,toy=!!TH.toy;
  // every car gets its own copies of its materials that also mark the car's visible pixels in the stencil
  // buffer, so its see-through silhouette is only drawn where the car itself is hidden (under a bridge deck)
  const own=new Map(),mine=mt=>{let c=own.get(mt);if(!c){c=stencilMark(mt.clone());own.set(mt,c)}return c};
  const sil=[],silM=silMat(color);
  rig.traverse(o=>{if(o.isMesh&&!o.userData.sil){o.castShadow=true;o.material=mine(o.material);if(o.geometry.attributes.color)o.material.vertexColors=true;o.userData.mat=o.material;
    const g=new THREE.Mesh(o.geometry,silM);g.userData.sil=true;g.renderOrder=10;g.visible=false;g.frustumCulled=false;o.add(g);sil.push(g)}});
  const shield=new THREE.Group();shield.add(new THREE.Mesh(shieldG,shellM),new THREE.Mesh(shieldG,shellM));shield.position.y=1;shield.visible=false;rig.add(shield);
  const spring=springMesh();spring.position.y=.22;rig.add(spring);
  const contact=new THREE.Mesh(new THREE.PlaneGeometry(cw,cd),contactM);contact.rotation.x=-Math.PI/2;contact.position.y=.055;root.add(contact);
  const scorch=new THREE.Mesh(scorchGeo,scorchM);scorch.position.y=.04;scorch.visible=false;root.add(scorch);
  const flames=flamesMesh();flames.group.position.y=.12;root.add(flames.group);
  const ripple=new THREE.Mesh(splashRingGeo,splashRingM);ripple.position.y=.06;ripple.visible=false;root.add(ripple);
  scene.add(root);
  return{root,rig,body,wheels,front,pivots,ride:B.ride,brakes,shield,spring,contact,scorch,flames,ripple,
    panels,pipes,size,hits:0,crumple:0,acc:0,pvf:0,jolt:0,puffT:0,sil,silOn:false,mats:[...own.values()],tailIdle:mine(toy?toyTailIdleM:tailIdleM),tailBrake:mine(tailBrakeM)};
}
function disposeCar(m){if(!m||!m.panels)return;for(const mt of m.mats)mt.dispose();for(const p of m.panels)p.geometry.dispose();m.contact.geometry.dispose()}
// crumple the folded paper body in toward a hit that came from local direction angle a (0 = nose), strength k 0..1
const crinkle=(x,y,z)=>{const h=Math.sin(x*12.9898+y*78.233+z*37.719)*43758.5453;return(h-Math.floor(h))*2-1};
function dentCar(m,a,k){
  if(!m.panels||m.crumple>=1||k<=0)return;k=Math.min(k,1-m.crumple);m.crumple+=k;
  const lx=Math.sin(a),lz=Math.cos(a),[hw,hd]=m.size,px=lx*hw,pz=lz*hd,R=1.5,amt=.7*k;
  for(const p of m.panels){const at=p.geometry.attributes.position,v=at.array,r=p.geometry.userData.rest;
    for(let i=0;i<v.length;i+=3){const x=r[i],y=r[i+1],z=r[i+2],d=Math.hypot(x-px,z-pz);if(d>=R)continue;
      const f=(1-d/R)**2*amt,n=crinkle(x,y,z);v[i]-=lx*f*(.8+.4*n);v[i+2]-=lz*f*(.8+.4*n);v[i+1]+=f*.35*n}
    at.needsUpdate=true}
  m.jolt=Math.max(m.jolt,.15+k*.5);
}
function undentCar(m){if(!m.panels||!m.crumple)return;m.crumple=0;
  for(const p of m.panels){const at=p.geometry.attributes.position;at.array.set(p.geometry.userData.rest);at.needsUpdate=true}}
// host side: remember where a hard knock landed on a car so every device can crumple it the same way
function bodyHit(b,px,pz,hard){
  if(b.crate||!b.mesh||!b.mesh.panels)return;
  const dx=px-b.x,dz=pz-b.z,s=Math.sin(b.h),c=Math.cos(b.h);
  b.hitA=Math.atan2(dx*c-dz*s,dx*s+dz*c);b.hitK=clamp((hard-7)/22,0,.45);if(b.hitK>.02)b.hits=(b.hits|0)+1;
}
// ================= car previews =================
// A second small renderer draws the real car models: a turntable on each lobby card, and a still thumbnail for the race chips.
const PV={r:null,scene:new THREE.Scene(),cam:new THREE.PerspectiveCamera(28,1.6,1,80),cars:{},spin:[0,0,0,0],pop:[0,0,0,0],last:[-1,-1,-1,-1],thumbs:{}};
function pvInit(){
  if(PV.r)return PV.r;
  const r=PV.r=new THREE.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});
  r.setPixelRatio(1);r.outputEncoding=THREE.sRGBEncoding;r.toneMapping=THREE.ACESFilmicToneMapping;r.toneMappingExposure=1.06;
  r.shadowMap.enabled=true;r.shadowMap.type=THREE.PCFSoftShadowMap;r.setClearColor(0,0);
  PV.scene.add(new THREE.HemisphereLight(srgb(0xfff6e5),srgb(0x6e5a42),.82));
  const l=new THREE.DirectionalLight(srgb(0xffebc8),1.25);l.position.set(5,9,6);l.castShadow=true;l.shadow.mapSize.set(512,512);
  Object.assign(l.shadow.camera,{left:-5,right:5,top:5,bottom:-5,near:1,far:30});l.shadow.bias=-.001;PV.scene.add(l);
  const rimL=new THREE.DirectionalLight(srgb(0xb8dcff),.42);rimL.position.set(-6,5,-6);PV.scene.add(rimL);
  // a turned beechwood turntable pedestal for the car to sit on
  const disc=PV.disc=new THREE.Mesh(new THREE.CylinderGeometry(3.6,3.6,.22,20),woodMat(0xdcb47e,.38));disc.position.y=-.11;disc.receiveShadow=true;PV.scene.add(disc);
  const rim=PV.rim=new THREE.Mesh(new THREE.CylinderGeometry(3.75,3.75,.16,20),woodMat(0x523b26,.42));rim.position.y=-.2;PV.scene.add(rim);
  // in the toy themes the car stands on a round wooden plinth with a softly rounded top edge
  const prof=[[0,-.75],[3.3,-.75],[3.38,-.68],[3.38,-.24],[3.34,-.09],[3.22,-.01],[3.05,0],[0,0]].map(([x,y])=>new THREE.Vector2(x,y));
  const pl=PV.plinth=new THREE.Mesh(new THREE.LatheGeometry(prof,48),new THREE.MeshStandardMaterial({map:woodGrainTex(),color:srgb(0xf3d6a6),roughness:.5,metalness:0}));
  pl.receiveShadow=true;pl.castShadow=true;PV.scene.add(pl);
  return r;
}
function pvCar(id,slot){ // one model per car type and colour, built with the same code as the race cars
  const k=id+slot;if(PV.cars[k])return PV.cars[k];
  const m=carMesh(id,COLORS[slot]);scene.remove(m.root);
  for(const o of[m.shield,m.spring,m.scorch,m.flames.group,m.ripple,m.contact])o.visible=false;
  for(const f of m.front)f.rotation.y=.32; // pose: front wheels turned a little, like a parked car
  m.root.visible=false;PV.scene.add(m.root);return PV.cars[k]=m;
}
function pvShot(id,slot,w,h,ang,s,thumb){
  const r=pvInit(),m=id&&pvCar(id,slot),toy=!!TH.toy;
  PV.disc.visible=PV.rim.visible=!thumb&&!toy;PV.plinth.visible=!thumb&&toy;
  r.toneMappingExposure=toy?.95:1.05;PV.scene.environment=toy?toyEnvMap():null;
  if(thumb)PV.cam.position.set(0,6.2,6.4);else if(toy)PV.cam.position.set(0,4.5,9.3);else PV.cam.position.set(0,5.1,8.9);PV.cam.lookAt(0,thumb?.9:toy?.6:.95,0);
  for(const k in PV.cars)PV.cars[k].root.visible=PV.cars[k]===m;
  if(m){m.root.rotation.y=ang;m.root.scale.setScalar(s||1)}
  r.setSize(w,h,false);PV.cam.aspect=w/h;PV.cam.updateProjectionMatrix();r.render(PV.scene,PV.cam);return r.domElement;
}
const carThumb=(id,slot)=>PV.thumbs[id+slot]||(PV.thumbs[id+slot]=pvShot(id,slot,138,88,-.75,1,true).toDataURL());
function pvTick(dt){ // spin the cars on the lobby cards; in the toy themes they sway on their plinths, three-quarters on
  const cvs=document.querySelectorAll(TH.toy?'#slots canvas[data-k],#slots canvas[data-e]':'#slots canvas[data-k]');if(!cvs.length)return;
  const px=look!=='clean',w=px?192:384,h=px?120:240;
  for(const cv of cvs){
    if(cv.width!==w){cv.width=w;cv.height=h}cv.classList.toggle('px',px);
    const g=cv.getContext('2d');
    if(cv.dataset.e!==undefined){if(cv.dataset.drawn===w+'')continue;cv.dataset.drawn=w; // an empty seat: just the plinth, drawn once
      g.clearRect(0,0,w,h);g.drawImage(pvShot(null,0,w,h,0,1),0,0);continue}
    const k=+cv.dataset.k,s=slots[k];if(!s)continue;
    if(PV.last[k]!==s.car){PV.last[k]=s.car;PV.pop[k]=1}
    PV.spin[k]+=dt*.7;PV.pop[k]=Math.max(0,PV.pop[k]-dt*3.5);
    const p=PV.pop[k],sc=1-.35*p*p+.12*Math.sin(p*Math.PI);
    const ang=TH.toy?-1.15+Math.sin(PV.spin[k]*.8+k*1.7)*.28:PV.spin[k]+k*1.4-.6;
    const src=pvShot(SPECS[s.car].id,k,w,h,ang,sc);
    g.clearRect(0,0,w,h);g.drawImage(src,0,0)}
}
