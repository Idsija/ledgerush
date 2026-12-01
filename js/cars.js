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
// silMat: the car drawn flat in its player colour, only where something is in front of it (depth test reversed).
// Only the large shapes of the body are drawn so (SIL_TRIS triangles and up): they give the car's outline, and the
// wheels and small parts would each cost a draw for a few pixels.
// and where none of the car's own pixels are showing (stencil not 1), so it never paints over the visible car.
const silMats={},SIL_TRIS=150;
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
// lamps are brighter than white, so they stand out bright (LAMP: head lamps and brake lights)
const LAMP=[2.2,2];
const headLightM=new THREE.MeshBasicMaterial({color:srgb(0xfff5d4).multiplyScalar(LAMP[0])});
const tailIdleM=lam(0xa62620),tailBrakeM=new THREE.MeshBasicMaterial({color:srgb(0xff3e2e).multiplyScalar(LAMP[1])});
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
  const{B,brakes,loose,M}=buildCar(id,color,body),wheels=[],front=[],pivots=[];
  const keep=brakes.concat(loose),panels=foldBody(body,keep);
  for(const[x,z,r,wd]of B.wheels){
    const piv=new THREE.Group();piv.position.set(x,r,z);rig.add(piv);
    const{w,brake}=buildWheel(B,M);w.scale.set(wd,r,r);brake.scale.set(wd,r,r);piv.add(w,brake);
    w.userData.r=r;piv.userData={x,z,r};wheels.push(w);pivots.push(piv);if(z>0)front.push(piv);
  }
  if(B.crate){const[cx,cy,cz,cs]=B.crate;crateMesh(cs,body).root.position.set(cx,cy,cz)}
  const pipes=B.pipes,cw=B.cw,cd=B.cd,size=B.size;
  // every car gets its own copies of its materials that also mark the car's visible pixels in the stencil
  // buffer, so its see-through silhouette is only drawn where the car itself is hidden (under a bridge deck)
  const own=new Map(),mine=mt=>{let c=own.get(mt);if(!c){c=stencilMark(mt.clone());own.set(mt,c)}return c};
  const sil=[],silM=silMat(color);
  rig.traverse(o=>{if(o.isMesh&&!o.userData.sil){o.castShadow=o.geometry.attributes.position.count/3>=SIL_TRIS; // small parts cast no shadow of their own: it would fall inside the body's
    o.material=mine(o.material);if(o.geometry.attributes.color)o.material.vertexColors=true;o.userData.mat=o.material;
    let inBody=false;for(let p=o.parent;p;p=p.parent)if(p===body)inBody=true;
    if(!inBody||o.geometry.attributes.position.count/3<SIL_TRIS)return;
    const g=new THREE.Mesh(o.geometry,silM);g.userData.sil=true;g.renderOrder=10;g.visible=false;g.frustumCulled=false;o.add(g);sil.push(g)}});
  const shield=new THREE.Group();shield.add(new THREE.Mesh(shieldG,shellM),new THREE.Mesh(shieldG,shellM));shield.position.y=1;shield.visible=false;rig.add(shield);
  const spring=springMesh();spring.position.y=.22;rig.add(spring);
  const contact=new THREE.Mesh(new THREE.PlaneGeometry(cw,cd),contactM);contact.rotation.x=-Math.PI/2;contact.position.y=.055;root.add(contact);
  const scorch=new THREE.Mesh(scorchGeo,scorchM);scorch.position.y=.04;scorch.visible=false;root.add(scorch);
  const flames=flamesMesh();flames.group.position.y=.12;root.add(flames.group);
  const ripple=new THREE.Mesh(splashRingGeo,splashRingM);ripple.position.y=.06;ripple.visible=false;root.add(ripple);
  scene.add(root);
  let hh=1;for(const pn of panels){pn.geometry.computeBoundingBox();hh=Math.max(hh,pn.geometry.boundingBox.max.y)} // how tall the body is
  return{root,rig,body,wheels,front,pivots,hh,wreck:null,ride:B.ride,brakes,shield,spring,contact,scorch,flames,ripple,
    panels,pipes,size,loose,dmg:{front:0,rear:0,left:0,right:0},engine:0,shed:{front:false,rear:false},hits:0,crumple:0,acc:0,pvf:0,jolt:0,puffT:0,sil,silOn:false,mats:[...own.values()],tailIdle:mine(tailIdleM),tailBrake:mine(tailBrakeM)};
}
function disposeCar(m){if(!m||!m.panels)return;for(const mt of m.mats)mt.dispose();for(const p of m.panels)p.geometry.dispose();m.contact.geometry.dispose()}
// crumple the folded paper body in toward a hit that came from local direction angle a (0 = nose), strength k 0..1
const crinkle=(x,y,z)=>{const h=Math.sin(x*12.9898+y*78.233+z*37.719)*43758.5453;return(h-Math.floor(h))*2-1};
// Damage shows, and it shows where the car was hit. Each of the four sides counts its own knocks (m.dmg), by where
// they landed, and a knock lighter than DMG.tap only dents. An end: at DMG.hang its loose parts (a bumper, a wing, a
// tailgate; js/blueprints.js) hang askew, at DMG.off they come off and tumble away. A side: at DMG.bend the wheels on
// it are bent and stand crooked. The engine (m.engine) is hurt by knocks on the nose in full and by knocks on a side
// for DMG.side of their strength, never by one on the tail: it smokes from DMG.smoke, black from DMG.black, and
// burns from DMG.fire. All of it is looks: a battered car drives like a whole one.
const DMG={tap:.15,hang:.2,off:.35,bend:.3,side:.3,smoke:.4,black:.65,fire:.9,askew:.12,camber:.2};
const dmgZone=a=>{const f=Math.cos(a);return f>.707?'front':f<-.707?'rear':Math.sin(a)>0?'right':'left'};
function dentCar(m,a,k){
  if(!m.panels||k<=0)return;const k0=k;k=Math.min(k,1-m.crumple);m.crumple+=k; // the body only folds so far (crumple), the count of what each part has taken goes on
  if(k0>=DMG.tap){const zone=dmgZone(a),end=zone==='front'||zone==='rear';m.dmg[zone]+=k0;
    m.engine=Math.min(1,m.engine+(zone==='front'?k0:end?0:k0*DMG.side));
    if(end&&!m.shed[zone]){const off=m.dmg[zone]>=DMG.off,sg=zone==='front'?1:-1;if(off)m.shed[zone]=true;
      for(const p of m.loose)if(p.userData.loose===zone&&p.visible){
        if(off){p.rotation.set(0,0,0);p.position.y=0;p.visible=false;if(typeof flyPart==='function')flyPart(p,sg)}
        else if(m.dmg[zone]>=DMG.hang){p.rotation.set(DMG.askew*.5*sg,0,DMG.askew*(Math.sin(a*7+m.hits)>0?1:-1));p.position.y=-.05}}}
    if(!end&&m.dmg[zone]>=DMG.bend)for(const pv of m.pivots)if(pv.userData.x*(zone==='right'?1:-1)>0)pv.rotation.z=DMG.camber*(zone==='right'?-1:1)}
  m.jolt=Math.max(m.jolt,.15+k0*.5);if(k<=0)return;
  const lx=Math.sin(a),lz=Math.cos(a),[hw,hd]=m.size,px=lx*hw,pz=lz*hd,R=1.5,amt=.7*k;
  for(const p of m.panels){const at=p.geometry.attributes.position,v=at.array,r=p.geometry.userData.rest;
    for(let i=0;i<v.length;i+=3){const x=r[i],y=r[i+1],z=r[i+2],d=Math.hypot(x-px,z-pz);if(d>=R)continue;
      const f=(1-d/R)**2*amt,n=crinkle(x,y,z);v[i]-=lx*f*(.8+.4*n);v[i+2]-=lz*f*(.8+.4*n);v[i+1]+=f*.35*n}
    at.needsUpdate=true}
  m.jolt=Math.max(m.jolt,.15+k*.5);
}
function undentCar(m){if(!m.panels||!m.crumple)return;m.crumple=0;m.engine=0;for(const z in m.dmg)m.dmg[z]=0;m.shed.front=m.shed.rear=false;for(const p of m.loose){p.visible=true;p.rotation.set(0,0,0);p.position.y=0}for(const pv of m.pivots)pv.rotation.z=0;
  for(const p of m.panels){const at=p.geometry.attributes.position;at.array.set(p.geometry.userData.rest);at.needsUpdate=true}}
// A wreck lies the way it landed. A falling car tumbles (js/physics.js); when it hits the ground the part of it that
// is lowest hits first: the nose, the tail, a side, a corner, the roof or the wheels. The body is crushed in there
// (WRECK.crush metres deep at the point of the hit, fading out over WRECK.reach) and torn open (the panels within
// WRECK.tear come away as WRECK.chunks chunks), the loose parts at that end and the wheels at that corner break off
// and tumble away, and the rest of the car hops (WRECK.hop) and rolls over, in
// WRECK.settle seconds, onto whatever is nearest: its wheels, its roof or a side. In water it then sinks WRECK.sink of
// its height. The broken parts lie where they stop for WRECK.lie seconds (flyPart in js/props.js), WRECK.parts at most.
// Each device works this out from its own picture of the tumble, so two screens can show the same wreck lying differently.
const WRECK={settle:.6,hop:.75,reach:2.5,crush:.9,tear:1.05,chunks:4,dig:.16,sink:.42,lie:16,parts:36,splay:.55};
const wreckV=new THREE.Vector3(),wreckDown=new THREE.Vector3(0,-1,0);
function wreckStart(m,c){
  const q0=m.rig.quaternion.clone(),d=wreckDown.clone().applyQuaternion(q0.clone().invert()),[hw,hd]=m.size,hh=m.hh; // d: which way is down, as the car sees it
  const sx=clamp(d.x*2.2,-1,1),sz=clamp(d.z*2.2,-1,1),p=new THREE.Vector3(hw*sx,hh*clamp(.5+d.y*1.4,0,1),hd*sz);   // the point that hits
  const face=Math.abs(d.x)>Math.abs(d.y)?'side':d.y>.15?'roof':'wheels',a=face==='side'?new THREE.Vector3(Math.sign(d.x),0,0):new THREE.Vector3(0,face==='roof'?1:-1,0);
  const q1=new THREE.Quaternion().setFromUnitVectors(a.clone().applyQuaternion(q0).normalize(),wreckDown).multiply(q0);
  const W=m.wreck={q0,q1,face,p,d,hop:WRECK.hop*(.35+q0.angleTo(q1)/Math.PI*1.3),part:Math.abs(d.z)>.5?(d.z>0?'nose':'tail'):face,off:[]};
  if(m.panels){const R=WRECK.reach;
    for(const pn of m.panels){const at=pn.geometry.attributes.position,v=at.array,r=pn.geometry.userData.rest;
      for(let i=0;i<v.length;i+=3){const x=r[i],y=r[i+1],z=r[i+2],dist=Math.hypot(x-p.x,y-p.y,z-p.z);if(dist>=R)continue;
        const f=(1-dist/R)**2*WRECK.crush,n=crinkle(x,y,z),g=f*(.75+.45*n);v[i]=x-d.x*g+f*.22*crinkle(z,x,y);v[i+1]=y-d.y*g;v[i+2]=z-d.z*g+f*.22*crinkle(y,z,x)}
      at.needsUpdate=true}
    m.crumple=1}
  // the body tears open where it hit: the panels within WRECK.tear of the point come away as a few chunks
  const torn=[];
  if(m.panels&&typeof flyPart==='function'){const by=new Map();
    for(const pn of m.panels){const at=pn.geometry.attributes.position,v=at.array,r=pn.geometry.userData.rest,cl=pn.geometry.attributes.color;
      for(let i=0;i<v.length;i+=9){const cx=(r[i]+r[i+3]+r[i+6])/3,cy=(r[i+1]+r[i+4]+r[i+7])/3,cz=(r[i+2]+r[i+5]+r[i+8])/3;if(Math.hypot(cx-p.x,cy-p.y,cz-p.z)>=WRECK.tear)continue;
        const key=Math.floor((crinkle(Math.round(cx*1.6),Math.round(cy*1.6),Math.round(cz*1.6))*.5+.5)*WRECK.chunks)%WRECK.chunks;let ch=by.get(key);if(!ch)by.set(key,ch=new Map());
        let l=ch.get(pn.material);if(!l)ch.set(pn.material,l={pos:[],col:[]});
        for(let q=0;q<9;q++){l.pos.push(r[i+q]);l.col.push(cl?cl.array[i+q]:1)}
        for(let q=0;q<9;q+=3){v[i+q]=v[i];v[i+q+1]=v[i+1];v[i+q+2]=v[i+2]}} // gone from the body (undentCar puts it back)
      at.needsUpdate=true}
    for(const ch of by.values()){const g=new THREE.Group(),mid=new THREE.Vector3();let n=0;
      for(const l of ch.values())for(let q=0;q<l.pos.length;q+=3){mid.x+=l.pos[q];mid.y+=l.pos[q+1];mid.z+=l.pos[q+2];n++}
      mid.multiplyScalar(1/n);
      for(const[mat,l]of ch){const geo=new THREE.BufferGeometry(),pos=new Float32Array(l.pos);for(let q=0;q<pos.length;q+=3){pos[q]-=mid.x;pos[q+1]-=mid.y;pos[q+2]-=mid.z}
        geo.setAttribute('position',new THREE.BufferAttribute(pos,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(l.col,3));geo.computeVertexNormals();geo.userData.chunk=true;
        const cm=new THREE.Mesh(geo,mat);cm.castShadow=true;g.add(cm)}
      g.position.copy(mid);m.rig.add(g);torn.push(g)}}
  // what breaks off: the loose parts at the end that hit (both ends when it lands flat) and the wheels at that corner
  const own={m,x:c.x,z:c.z,wet:!!c.inWater},ends=d.z>.3?['front']:d.z<-.3?['rear']:['front','rear'];
  for(const zone of ends){m.shed[zone]=true;for(const pt of m.loose)if(pt.userData.loose===zone&&pt.visible){pt.visible=false;if(typeof flyPart==='function')flyPart(pt,zone==='front'?1:-1,own)}}
  for(const g of torn){flyPart(g,g.position.z>0?1:-1,own);m.rig.remove(g)}
  W.torn=torn.length;
  const flat=Math.abs(sx)<=.4&&Math.abs(sz)<=.4,nW=m.pivots.length;
  m.pivots.forEach((pv,k)=>{const u=pv.userData,at=(Math.abs(sx)>.4?u.x*sx>0:true)&&(Math.abs(sz)>.4?u.z*sz>0:true),off=flat?(face==='roof'?k===c.slot%nW:(k+c.slot)%2===0):at;
    if(off){pv.visible=false;W.off.push(k);if(typeof flyPart==='function')flyPart(m.wheels[k],u.z>0?1:-1,own)}
    else pv.rotation.z=(u.x>0?-1:1)*WRECK.splay*(at?1:.35)*(.6+.4*crinkle(k,c.slot,1))}); // the ones that stay hang on bent axles
  // the hit itself, where it lands: sparks and bits in the car's colour, and dust (or spray) thrown out along the ground
  if(typeof puff==='function'){m.rig.updateWorldMatrix(true,false);const wp=wreckV.copy(p).applyMatrix4(m.rig.matrixWorld),wet=own.wet,dust=wet?0xd8fffe:dustHex(),rnd=Math.random;
    burst(wp.x,wp.z,wet?0xbff6f4:0xffd27a,wet?16:10,wet?16:22,wp.y+.3);burst(wp.x,wp.z,COLORS[c.slot],8,13,wp.y+.4);
    puff(wp.x,wp.y+.6,wp.z,wet?0xffffff:0xfff0c0,0,1,0,.14,1.5,0);
    for(let k=0;k<14;k++){const an=k/14*Math.PI*2+rnd(),sp=7+rnd()*7;puff(c.x+Math.cos(an)*1.2,c.y+.3,c.z+Math.sin(an)*1.2,dust,Math.cos(an)*sp,wet?5+rnd()*5:.8+rnd()*1.6,Math.sin(an)*sp,.7+rnd()*.5,.6+rnd()*.5,wet?26:2)}
    ring(c.x,c.z,wet?13:10,dust,c.y+.2)}
}
// the wreck this frame: from the pose it hit in to the pose it rests in, sitting on its lowest corner
function wreckPose(m,c){
  const W=m.wreck,k=Math.min(1,c.crashT/WRECK.settle),e=k*k*(3-2*k),[hw,hd]=m.size;
  m.rig.quaternion.copy(W.q0).slerp(W.q1,e);
  let lo=1e9;for(let n=0;n<8;n++){wreckV.set(n&1?hw:-hw,n&2?m.hh:0,n&4?hd:-hd).applyQuaternion(m.rig.quaternion);if(wreckV.y<lo)lo=wreckV.y}
  m.rig.position.y=-lo-WRECK.dig+Math.sin(k*Math.PI)*W.hop-(c.inWater?WRECK.sink*m.hh*Math.min(1,c.crashT/1.6):0);
}
function unwreck(m){if(!m.wreck)return;m.wreck=null;m.rig.position.y=0;for(const pv of m.pivots){pv.visible=true;pv.rotation.z=0}if(typeof dropParts==='function')dropParts(m)}
// host side: remember where a hard knock landed on a car so every device can crumple it the same way
function bodyHit(b,px,pz,hard){
  if(b.crate||!b.mesh||!b.mesh.panels)return;
  const dx=px-b.x,dz=pz-b.z,s=Math.sin(b.h),c=Math.cos(b.h);
  b.hitA=Math.atan2(dx*c-dz*s,dx*s+dz*c);b.hitK=clamp((hard-7)/22,0,.45);if(b.hitK>.02){b.hits=(b.hits|0)+1;hurtAdd(b,b.hitA,b.hitK)}
}
// Damage is felt a little (HURT). The car itself counts what the picture of it shows (dentCar): how hurt its engine
// is (hurtE) and how much each side has taken (hurtL, hurtR). An engine that smokes loses up to HURT.top of its top
// speed as it gets worse, and a side with bent wheels pulls the steering that way by HURT.pull of full lock. Never
// enough to decide a round alone. A guest counts the same from the knocks the host reports, for its own car.
const HURT={top:.07,pull:.03};
function hurtAdd(b,a,k){if(k<DMG.tap)return;const z=dmgZone(a);
  if(z==='front')b.hurtE=Math.min(1,(b.hurtE||0)+k);else if(z==='left'){b.hurtL=(b.hurtL||0)+k;b.hurtE=Math.min(1,(b.hurtE||0)+k*DMG.side)}else if(z==='right'){b.hurtR=(b.hurtR||0)+k;b.hurtE=Math.min(1,(b.hurtE||0)+k*DMG.side)}}
const hurtTop=b=>1-HURT.top*clamp(((b.hurtE||0)-DMG.smoke)/(1-DMG.smoke),0,1),
  hurtPull=b=>HURT.pull*(((b.hurtR||0)>=DMG.bend?1:0)-((b.hurtL||0)>=DMG.bend?1:0));
function hurtReset(b){b.hurtE=b.hurtL=b.hurtR=0}
// ================= car previews =================
// A second small renderer draws the real car models: a turntable on each lobby card, and a still thumbnail for the race chips.
const PV={r:null,scene:new THREE.Scene(),cam:new THREE.PerspectiveCamera(28,1.6,1,80),cars:{},spin:[0,0,0,0],pop:[0,0,0,0],last:[-1,-1,-1,-1],thumbs:{}};
function pvInit(){
  if(PV.r)return PV.r;
  const r=PV.r=GPU?new THREE.WebGPURenderer({antialias:true,alpha:true,stencil:true,forceWebGL:renderer.backend.isWebGLBackend}):new THREE.WebGLRenderer({antialias:true,alpha:true,stencil:true,preserveDrawingBuffer:true});
  r.setPixelRatio(1);r.outputColorSpace=GPU?THREE.LinearSRGBColorSpace:THREE.SRGBColorSpace;r.toneMapping=GPU?THREE.NoToneMapping:THREE.ACESFilmicToneMapping;r.toneMappingExposure=1.05;
  r.shadowMap.enabled=true;r.shadowMap.type=THREE.PCFShadowMap;r.setClearColor(0,0);
  PV.scene.add(new THREE.HemisphereLight(srgb(0xfff6e5),srgb(0x6e5a42),.82));
  const l=new THREE.DirectionalLight(srgb(0xffebc8),1.25);l.position.set(5,9,6);l.castShadow=true;l.shadow.mapSize.set(512,512);
  Object.assign(l.shadow.camera,{left:-5,right:5,top:5,bottom:-5,near:1,far:30});l.shadow.bias=-.001;PV.scene.add(l);
  const rimL=new THREE.DirectionalLight(srgb(0xb8dcff),.42);rimL.position.set(-6,5,-6);PV.scene.add(rimL);
  // a turned beechwood turntable pedestal for the car to sit on
  const disc=PV.disc=new THREE.Mesh(new THREE.CylinderGeometry(3.6,3.6,.22,20),woodMat(0xdcb47e,.38));disc.position.y=-.11;disc.receiveShadow=true;PV.scene.add(disc);
  const rim=PV.rim=new THREE.Mesh(new THREE.CylinderGeometry(3.75,3.75,.16,20),woodMat(0x523b26,.42));rim.position.y=-.2;PV.scene.add(rim);
  return r;
}
if(GPU)gpuInits.push(renderer.init().then(()=>pvInit().init())); // the preview's own renderer is started with the game's
function pvCar(id,slot){ // one model per car type and colour, built with the same code as the race cars
  const k=id+slot;if(PV.cars[k])return PV.cars[k];
  const m=carMesh(id,COLORS[slot]);scene.remove(m.root);
  for(const o of[m.shield,m.spring,m.scorch,m.flames.group,m.ripple,m.contact])o.visible=false;
  for(const f of m.front)f.rotation.y=.32; // pose: front wheels turned a little, like a parked car
  m.root.visible=false;PV.scene.add(m.root);return PV.cars[k]=m;
}
function pvShot(id,slot,w,h,ang,s,thumb){
  const r=pvInit(),m=id&&pvCar(id,slot);if(GPU)rawU.value=0;
  PV.disc.visible=PV.rim.visible=!thumb;
  if(thumb)PV.cam.position.set(0,6.2,6.4);else PV.cam.position.set(0,5.1,8.9);PV.cam.lookAt(0,thumb?.9:.95,0);
  for(const k in PV.cars)PV.cars[k].root.visible=PV.cars[k]===m;
  if(m){m.root.rotation.y=ang;m.root.scale.setScalar(s||1)}
  r.setSize(w,h,false);PV.cam.aspect=w/h;PV.cam.updateProjectionMatrix();r.render(PV.scene,PV.cam);return r.domElement;
}
const carThumb=(id,slot)=>PV.thumbs[id+slot]||(PV.thumbs[id+slot]=pvShot(id,slot,138,88,-.75,1,true).toDataURL());
function pvTick(dt){ // spin the cars on the lobby cards
  const cvs=document.querySelectorAll('#slots canvas[data-k]');if(!cvs.length)return;
  const px=true,w=192,h=120; // small, as the picture itself is drawn
  for(const cv of cvs){
    if(cv.width!==w){cv.width=w;cv.height=h}cv.classList.toggle('px',px);
    const g=cv.getContext('2d');
    const k=+cv.dataset.k,s=slots[k];if(!s)continue;
    if(PV.last[k]!==s.car){PV.last[k]=s.car;PV.pop[k]=1}
    PV.spin[k]+=dt*.7;PV.pop[k]=Math.max(0,PV.pop[k]-dt*3.5);
    const p=PV.pop[k],sc=1-.35*p*p+.12*Math.sin(p*Math.PI);
    const ang=PV.spin[k]+k*1.4-.6;
    const src=pvShot(SPECS[s.car].id,k,w,h,ang,sc);
    g.clearRect(0,0,w,h);g.drawImage(src,0,0)}
}
