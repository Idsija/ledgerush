// Ledge Rush · Car models (folded paper bodies, wheels, wreck flames, dents) and the lobby car previews.
// ================= meshes =================
const INK=0x26221f,WHITE=0xfbf8f0;
const wheelG=new THREE.CylinderGeometry(.52,.52,.46,8);wheelG.rotateZ(Math.PI/2);
const hubG=new THREE.CylinderGeometry(.22,.22,.5,6);hubG.rotateZ(Math.PI/2);
// a box whose top face is pulled in, like a folded paper cabin
function taperGeo(w,h,d,sx,sz,dz){const g=new THREE.BoxGeometry(w,h,d),p=g.attributes.position;
  for(let k=0;k<p.count;k++)if(p.getY(k)>0){p.setX(k,p.getX(k)*sx);p.setZ(k,p.getZ(k)*sz+dz)}g.computeVertexNormals();return g}
const cabG={rally:taperGeo(1.8,.7,1.9,.8,.72,-.12),dart:taperGeo(1.45,.62,1.3,.78,.7,-.1),slider:taperGeo(1.75,.5,1.9,.8,.6,-.2)};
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
// the toy cars' wheels [x, z, radius, width], exhaust pipe ends, contact shadow size and dent size; the wheels match WHEELS in blender/build_assets.py
const TOY_CARS={
  rally:{wp:[[-1,1.22,.6,.5],[1,1.22,.6,.5],[-1,-1.22,.6,.5],[1,-1.22,.6,.5]],pipes:[[.62,.36,-2.2]],cw:3.2,cd:5.1,size:[1.05,1.9]},
  hauler:{wp:[[-1.16,1.45,.64,.54],[1.16,1.45,.64,.54],[-1.16,-1.45,.64,.54],[1.16,-1.45,.64,.54]],pipes:[[.7,.5,-2.6]],cw:3.8,cd:6.2,size:[1.25,2.35]},
  dart:{wp:[[-.98,.98,.54,.44],[.98,.98,.54,.44],[-1.02,-.95,.72,.62],[1.02,-.95,.72,.62]],pipes:[[-.3,1.5,-2.1],[.3,1.5,-2.1]],cw:2.8,cd:4.2,size:[.85,1.6]},
  slider:{wp:[[-1.04,1.32,.52,.44],[1.04,1.32,.52,.44],[-1.06,-1.3,.58,.6],[1.06,-1.3,.58,.6]],pipes:[[-.22,.42,-2.27],[.22,.42,-2.27]],cw:3.4,cd:5.4,size:[1.15,2.05]}};
// ---- car parts shared by every car: a ten-sided paper tyre and a three-spoke rim on both faces, so the spin reads from above
const SHARED=new Set(),shared=g=>{SHARED.add(g);return g};
const tireG=shared((()=>{const g=new THREE.CylinderGeometry(1,1,1,10);g.rotateZ(Math.PI/2);return g})());
const rimG=shared((()=>{const parts=[];
  for(const s of[-1,1]){const cap=new THREE.CylinderGeometry(.6,.6,.06,8);cap.rotateZ(Math.PI/2);cap.translate(s*.5,0,0);parts.push(cap);
    for(let k=0;k<3;k++){const sp=new THREE.BoxGeometry(.07,.82,.22);sp.translate(0,.41,0);sp.rotateX(k*Math.PI*2/3);sp.translate(s*.55,0,0);parts.push(sp)}}
  return mergeGeos(parts)})());
const nutG=shared((()=>{const g=new THREE.CylinderGeometry(.2,.2,1.18,6);g.rotateZ(Math.PI/2);return g})());
const pipeG=shared((()=>{const g=new THREE.CylinderGeometry(.11,.13,.5,6);g.rotateX(Math.PI/2);return g})());
const discG=shared((()=>{const g=new THREE.CylinderGeometry(1,1,.04,10);g.rotateZ(Math.PI/2);return g})());
const headG=shared(new THREE.IcosahedronGeometry(.3,0));
Object.values(cabG).forEach(shared);
function mergeGeos(list){ // concatenate non-indexed position/normal/uv buffers into one geometry
  const src=list.map(g=>g.index?g.toNonIndexed():g);let n=0;for(const g of src)n+=g.attributes.position.count;
  const pos=new Float32Array(n*3),nor=new Float32Array(n*3),uv=new Float32Array(n*2);let o=0;
  for(const g of src){const c=g.attributes.position.count;pos.set(g.attributes.position.array,o*3);nor.set(g.attributes.normal.array,o*3);
    if(g.attributes.uv)uv.set(g.attributes.uv.array,o*2);o+=c}
  for(const g of list)if(!SHARED.has(g))g.dispose();for(const g of src)if(!list.includes(g))g.dispose();
  const out=new THREE.BufferGeometry();out.setAttribute('position',new THREE.BufferAttribute(pos,3));
  out.setAttribute('normal',new THREE.BufferAttribute(nor,3));out.setAttribute('uv',new THREE.BufferAttribute(uv,2));out.computeBoundingSphere();return out;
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
function bar(a,b,t,color,parent,mat){const A=new THREE.Vector3(...a),B=new THREE.Vector3(...b),m=bx(t,t,A.distanceTo(B),color,0,0,0,parent,mat);
  m.position.copy(A).add(B).multiplyScalar(.5);m.lookAt(B);return m}
function tilt(m,x,y,z){m.rotation.set(x||0,y||0,z||0);return m}
function carMesh(id,color){
  const root=new THREE.Group(),rig=new THREE.Group(),body=new THREE.Group();root.add(rig);rig.add(body);
  const paint=carPaint(color),brakes=[],P=(w,h,d,x,y,z)=>bx(w,h,d,color,x,y,z,body,paint);
  // the main hull gets extra folds so a dent creases it instead of just shortening the box
  const hull=(w,h,d,x,y,z)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d,2,1,3),paint);m.position.set(x,y,z);body.add(m);return m};
  const cab=(g,y,z)=>{const m=new THREE.Mesh(g,paint);m.position.set(0,y,z);body.add(m);return m};
  const tail=(w,h,d,x,y,z)=>{const m=bx(w,h,d,0xa62620,x,y,z,body,tailIdleM);brakes.push(m);return m};
  const lamp=(w,h,x,y,z)=>bx(w,h,.06,0xfff3c4,x,y,z,body,headLightM);
  const pipe=(x,y,z,s)=>{const m=new THREE.Mesh(pipeG,lam(0x4a4440));m.position.set(x,y,z);if(s)m.scale.setScalar(s);body.add(m);return m};
  const disc=(r,x,y,z,c)=>{const m=new THREE.Mesh(discG,lam(c));m.scale.set(1,r,r);m.position.set(x,y,z);body.add(m);return m};
  // wheels: [x, z, radius, width]; rim colour per car
  let wp,rim=0xe3d5b8,cw=3.2,cd=5.1,pipes,size=[1.05,1.9];
  const toy=TH.toy&&typeof MODELS!=='undefined'&&MODELS[id];
  if(toy){ // the glossy toy car from Blender (js/toy.js); same size, wheels and collider as the paper one
    for(const p of toyModel(id)){SHARED.add(p.g);const m=new THREE.Mesh(p.g,p.m==='paint'?toyPaint(color):p.m==='tail'?toyTailIdleM:toyMat(p.m));
      if(p.m==='tail'){brakes.push(m);body.add(m)}else body.add(m)}
    const T=TOY_CARS[id];wp=T.wp;pipes=T.pipes;cw=T.cw;cd=T.cd;size=T.size;
  }else if(id==='dart'){ // open dune buggy: roll cage, driver in a helmet, big rear tyres and an engine out back
    hull(1.5,.5,2.6,0,.72,-.1);
    tilt(P(1.36,.14,1.05,0,.9,1.42),.32);P(1.2,.3,.5,0,.62,1.62);
    bx(.36,.03,2.62,WHITE,0,.975,-.1,body);tilt(bx(.3,.03,1.06,WHITE,0,.98,1.42,body),.32);
    bx(.84,.12,.62,INK,0,1.02,-.2,body);tilt(bx(.84,.62,.14,INK,0,1.3,-.55,body),-.2);
    const helmet=new THREE.Mesh(headG,lam(WHITE));helmet.position.set(0,1.62,-.18);body.add(helmet);
    bx(.42,.14,.12,INK,0,1.64,.07,body);
    for(const s of[-1,1]){
      bar([s*.66,.95,.72],[s*.58,1.98,-.62],.09,INK,body);bar([s*.6,.95,-.62],[s*.58,1.98,-.62],.09,INK,body);
      bar([s*.58,1.98,-.62],[s*.48,1.15,-1.45],.09,INK,body);
      lamp(.26,.2,s*.42,.8,1.88);tail(.24,.14,.06,s*.5,.9,-1.42);
      P(.44,.08,.9,s*.98,1.08,.95);P(.64,.08,1.15,s*1.02,1.4,-.95);
      bar([s*.72,.85,.95],[s*.92,1.06,.95],.07,INK,body);bar([s*.7,1.0,-.95],[s*.92,1.37,-.95],.07,INK,body);
    }
    bar([-.6,1.98,-.62],[.6,1.98,-.62],.09,INK,body);bar([-.7,.55,2.0],[.7,.55,2.0],.11,INK,body);
    bx(1.0,.5,.62,0x6e6559,0,1.0,-1.45,body);bx(1.05,.06,.66,INK,0,1.27,-1.45,body);
    for(const s of[-1,1])tilt(pipe(s*.28,1.38,-1.78,.9),.9);
    pipes=[[-.28,1.55,-1.95],[.28,1.55,-1.95]];
    wp=[[-.98,.95,.5,.42],[.98,.95,.5,.42],[-1.02,-.95,.66,.6],[1.02,-.95,.66,.6]];rim=color;cw=2.8;cd=4.2;size=[.85,1.6];
  }else if(id==='hauler'){ // tall pickup: bull bar, roof lights, exhaust stack, a crate in the bed
    hull(2.4,.9,4.6,0,1.05,0);P(2.3,1,1.5,0,2.0,.95);
    bx(1.9,.5,.05,INK,0,2.1,1.71,body);bx(.4,.32,.06,WHITE,-.55,2.13,1.72,body);
    bx(1.6,.42,.06,INK,0,1.1,2.32,body);for(let k=-1;k<=1;k++)bx(1.5,.05,.07,0xe3d5b8,0,1.1+k*.13,2.34,body);
    bar([-1.0,.75,2.55],[1.0,.75,2.55],.13,INK,body);bar([-1.0,1.3,2.55],[1.0,1.3,2.55],.11,INK,body);
    for(const s of[-.6,.6])bar([s,.62,2.5],[s,1.36,2.5],.11,INK,body);
    bx(1.6,.12,.18,INK,0,2.56,1.25,body);for(let k=0;k<4;k++)lamp(.24,.14,-.54+k*.36,2.58,1.35);
    for(const s of[-1,1]){P(.14,.5,2.4,s*1.13,1.75,-1.05);bx(.32,.03,1.52,WHITE,s*.34,2.515,.95,body);
      lamp(.5,.22,s*.75,1.4,2.32);tail(.45,.2,.06,s*.8,1.1,-2.32);
      bx(.12,.22,.3,INK,s*1.28,2.05,1.55,body);bx(.3,.08,1.5,INK,s*1.28,.62,.1,body);
      for(const z of[1.45,-1.45])bx(.2,.18,1.62,INK,s*1.24,1.52,z,body);}
    P(2.4,.5,.14,0,1.75,-2.23);bx(2.0,.08,.15,WHITE,0,1.8,-2.31,body);
    bar([.9,1.4,.02],[.9,3.05,.02],.2,0x4a4440,body);bx(.26,.08,.26,INK,.9,3.07,.02,body);
    pipes=[[.9,3.15,.02]];
    crateMesh(.6,body).root.position.set(.1,1.5,-1.1);
    wp=[[-1.2,1.45,.72,.6],[1.2,1.45,.72,.6],[-1.2,-1.45,.72,.6],[1.2,-1.45,.72,.6]];cw=3.8;cd=6.2;size=[1.25,2.35];
  }else if(id==='slider'){ // low wedge: sloped hood, splitter, side intakes, big wing with end plates
    hull(2.1,.45,4,0,.62,0);tilt(P(2.0,.3,1.55,0,.88,1.25),.2);cab(cabG.slider,1.13,-.15);
    bx(.5,.03,4.02,WHITE,.5,.86,0,body);tilt(bx(.5,.03,1.56,WHITE,.5,1.04,1.25,body),.2);bx(.4,.03,.95,WHITE,.4,1.39,-.45,body);
    bx(1.25,.02,.5,INK,0,1.17,.57,body);bx(.32,.025,.32,WHITE,-.32,1.185,.57,body);
    bx(2.25,.06,.45,INK,0,.38,2.05,body);
    bx(2.3,.08,.62,INK,0,1.52,-1.78,body);
    for(const s of[-1,1]){bx(.1,.6,.1,INK,s*.7,1.15,-1.75,body);P(.06,.42,.7,s*1.15,1.5,-1.78);
      bx(.04,.2,.75,INK,s*1.06,.64,-.55,body);P(.24,.24,1.05,s*1.1,.94,1.3);P(.26,.24,1.2,s*1.12,.96,-1.3);
      lamp(.44,.14,s*.62,.74,2.0);tail(.4,.14,.06,s*.66,.7,-2.02)}
    pipe(-.2,.44,-2.08,.8);pipe(.2,.44,-2.08,.8);pipes=[[-.2,.44,-2.3],[.2,.44,-2.3]];
    wp=[[-1.05,1.3,.48,.42],[1.05,1.3,.48,.42],[-1.08,-1.3,.54,.6],[1.08,-1.3,.54,.6]];rim=0xf2c14e;cw=3.4;cd=5.4;size=[1.15,2.05];
  }else{ // rally coupe: twin stripes, roof light pod, flared arches, ducktail and mud flaps
    hull(2.1,.75,3.8,0,.8,0);cab(cabG.rally,1.52,-.25);
    bx(1.3,.02,.5,INK,0,1.52,.68,body);bx(.34,.025,.32,WHITE,-.34,1.535,.68,body);bx(1.2,.02,.36,INK,0,1.5,-1.02,body);
    bx(2.18,.22,.2,INK,0,.52,1.95,body);bx(2.18,.22,.2,INK,0,.52,-1.95,body);
    bx(1.0,.14,.2,INK,0,1.92,.28,body);for(let k=0;k<3;k++)lamp(.2,.16,-.32+k*.32,1.92,.39);
    tilt(P(1.9,.07,.42,0,1.27,-1.8),-.25);
    for(const s of[-1,1]){bx(.26,.03,3.82,WHITE,s*.22,1.185,0,body);bx(.22,.03,1,WHITE,s*.18,1.88,-.37,body);
      lamp(.42,.2,s*.62,.87,1.92);tail(.4,.18,.06,s*.66,.87,-1.92);
      for(const z of[1.2,-1.2])P(.2,.26,1.2,s*1.1,1.0,z);
      disc(.36,s*1.06,.84,0,WHITE);bx(.4,.34,.04,INK,s*1.0,.4,-1.82,body)}
    pipe(.62,.42,-1.98);pipes=[[.62,.42,-2.2]];
    wp=[[-1.02,1.2,.52,.46],[1.02,1.2,.52,.46],[-1.02,-1.2,.52,.46],[1.02,-1.2,.52,.46]];
  }
  const keep=brakes.slice(),panels=foldBody(body,keep);
  const wheels=[],front=[],rimM=toy?(id==='dart'?toyPaint(color):toyMat('rim')):id==='dart'?paint:woodMat(rim,.35);
  for(const[x,z,r,wd]of wp){
    const piv=new THREE.Group();piv.position.set(x,r,z);rig.add(piv);
    let w;
    if(toy){w=new THREE.Group();for(const p of toyModel('wheel')){SHARED.add(p.g);w.add(new THREE.Mesh(p.g,p.m==='rim'?rimM:toyMat(p.m)))}}
    else{w=new THREE.Mesh(tireG,lam(INK));const hub=new THREE.Mesh(rimG,rimM);w.add(hub);const nut=new THREE.Mesh(nutG,brassMat);w.add(nut)}
    w.scale.set(wd,r,r);piv.add(w);
    w.userData.r=r;wheels.push(w);if(z>0)front.push(piv);
  }
  // every car gets its own copies of its materials that also mark the car's visible pixels in the stencil
  // buffer, so its see-through silhouette is only drawn where the car itself is hidden (under a bridge deck)
  const own=new Map(),mine=mt=>{let c=own.get(mt);if(!c){c=stencilMark(mt.clone());own.set(mt,c)}return c};
  const sil=[],silM=silMat(color);
  rig.traverse(o=>{if(o.isMesh&&!o.userData.sil){o.castShadow=true;o.material=mine(o.material);o.userData.mat=o.material;
    const g=new THREE.Mesh(o.geometry,silM);g.userData.sil=true;g.renderOrder=10;g.visible=false;g.frustumCulled=false;o.add(g);sil.push(g)}});
  const shield=new THREE.Group();shield.add(new THREE.Mesh(shieldG,shellM),new THREE.Mesh(shieldG,shellM));shield.position.y=1;shield.visible=false;rig.add(shield);
  const spring=springMesh();spring.position.y=.22;rig.add(spring);
  const contact=new THREE.Mesh(new THREE.PlaneGeometry(cw,cd),contactM);contact.rotation.x=-Math.PI/2;contact.position.y=.055;root.add(contact);
  const scorch=new THREE.Mesh(scorchGeo,scorchM);scorch.position.y=.04;scorch.visible=false;root.add(scorch);
  const flames=flamesMesh();flames.group.position.y=.12;root.add(flames.group);
  const ripple=new THREE.Mesh(splashRingGeo,splashRingM);ripple.position.y=.06;ripple.visible=false;root.add(ripple);
  scene.add(root);
  return{root,rig,body,wheels,front,brakes,shield,spring,contact,scorch,flames,ripple,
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
