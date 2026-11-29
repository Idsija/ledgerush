// Ledge Rush · The Playroom theme: a toy track on a wooden floor. Decodes the Blender models (js/models.js), makes the
// glossy toy materials and their reflections, the floor, play rug, toy river, room and window light, the block and book
// stacks that hold the road up, and the toys scattered on the floor. js/road.js and js/cars.js call in here when
// TH.toy is set; nothing here changes how the game plays.
const TOY_FLOOR=FLOOR+1.1,TOY_RIVER=12; // the floor's height, and half the width of the blue toy river
const toyRiver=(x,z)=>Math.abs(x-riverX(z))<TOY_RIVER;
// ---------- models ----------
const toyGeos={};
function b64(s,T){const b=atob(s),u=new Uint8Array(b.length);for(let k=0;k<b.length;k++)u[k]=b.charCodeAt(k);return new T(u.buffer)}
// the parts of a Blender model, one geometry per material name: [{m, g}]
function toyModel(name){
  if(toyGeos[name])return toyGeos[name];
  const M=MODELS[name];
  return toyGeos[name]=M.parts.map(p=>{
    const P=b64(p.p,Int16Array),Nn=b64(p.n,Int8Array),pos=new Float32Array(P.length),nor=new Float32Array(Nn.length);
    for(let k=0;k<P.length;k++)pos[k]=P[k]*M.q;
    for(let k=0;k<Nn.length;k++)nor[k]=Nn[k]/127;
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('normal',new THREE.BufferAttribute(nor,3));
    g.setIndex(new THREE.BufferAttribute(b64(p.i,Uint16Array),1));g.computeBoundingSphere();return{m:p.m,g}});
}
// ---------- materials ----------
// [colour, roughness, metalness, emissive] for hero PBR car/gem materials; scenery materials use fast glossy/satin Phong/Lambert
const TOY_MATS={
  white:[0xf6f3ec,.28,0],trim:[0x1f2024,.5,0],glass:[0x243a52,.06,.2],chrome:[0xdfe2e6,.22,1],lamp:[0xfff6d8,.3,0,0xffe7a8],
  tail:[0xc0231a,.35,0],tyre:[0x202024,.72,0],rim:[0xd9dbde,.28,.35],wood:[0xd39a5a,.62,0],woodDark:[0x6e4220,.7,0],
  helmet:[0xf6f4ef,.2,0],visor:[0x0e1820,.05,.3],suit:[0x2c5bb5,.5,0],engine:[0x5a5c62,.4,.6],
  block:[0xffffff,.42,0],cover:[0xffffff,.55,0],pages:[0xf3ead6,.8,0],gem:[0xa84cf0,.08,.1,0x5a1690],paint:[0xffffff,.3,0],
  plastic:[0xffffff,.2,0],pineGreen:[0xffffff,.24,0],
  toyRed:[0xe02c24,.2,0],toyOrange:[0xf26e1d,.2,0],toyYellow:[0xf6be1a,.2,0],toyGreen:[0x2b9c3f,.2,0],toyBlue:[0x2268d8,.2,0]};
const TOY_PHONG={
  plastic:[0xfff4e2,88],pineGreen:[0xe8ffe8,76],white:[0xfff8ee,64],
  toyRed:[0xfff0e6,90],toyOrange:[0xfff2e4,90],toyYellow:[0xfff6e0,90],toyGreen:[0xecffec,90],toyBlue:[0xe8f2ff,90]};
const TOY_LAMB=new Set(['pages','block','wood','woodDark','cover','tyre','trim','suit']);
const toyMats={};
function toyMat(name,color){
  const k=name+':'+(color===undefined?'':color);if(toyMats[k])return toyMats[k];
  const d=TOY_MATS[name]||TOY_MATS.white,col=srgb(color===undefined?d[0]:color);
  if(TOY_LAMB.has(name))return toyMats[k]=new THREE.MeshLambertMaterial({color:col});
  if(TOY_PHONG[name]){const[sp,sh]=TOY_PHONG[name];return toyMats[k]=new THREE.MeshPhongMaterial({color:col,specular:srgb(sp),shininess:sh})}
  const m=new THREE.MeshStandardMaterial({color:col,roughness:d[1],metalness:d[2]});
  if(d[3])m.emissive=srgb(d[3]);
  if(name==='gem')m.flatShading=true;
  return toyMats[k]=m;
}
// toy plastic reads deeper than the flat player colour under the playroom sun: a richer, slightly darker shade of it
const toyPaint=c=>{const h={};new THREE.Color(c).getHSL(h);return toyMat('paint',new THREE.Color().setHSL(h.h,Math.min(1,h.s*1.15),h.l*.78).getHex())};
// reflections: a warm playroom with ceiling light and bright window, turned once into an environment map
let toyEnv=null;
function toyEnvMap(){
  if(toyEnv)return toyEnv;
  const cv=document.createElement('canvas');cv.width=128;cv.height=64;const g=cv.getContext('2d');
  const gr=g.createLinearGradient(0,0,0,64);
  gr.addColorStop(0,'#f3ead8');gr.addColorStop(.16,'#cfc2ad');gr.addColorStop(.48,'#9c886e');gr.addColorStop(.52,'#7c5432');gr.addColorStop(1,'#5a3418');
  g.fillStyle=gr;g.fillRect(0,0,128,64);
  // soft glowing ceiling lamp + sunny window highlight for glossy plastic reflections
  const rg=g.createRadialGradient(28,22,2,28,22,18);rg.addColorStop(0,'rgba(255,250,235,1)');rg.addColorStop(.45,'rgba(255,240,210,.75)');rg.addColorStop(1,'rgba(255,240,210,0)');
  g.fillStyle=rg;g.fillRect(4,4,48,36);
  g.fillStyle='#fff6e2';g.fillRect(20,16,16,12);
  const tex=new THREE.CanvasTexture(cv);tex.encoding=THREE.sRGBEncoding;tex.mapping=THREE.EquirectangularReflectionMapping;
  const pm=new THREE.PMREMGenerator(renderer);toyEnv=pm.fromEquirectangular(tex).texture;pm.dispose();tex.dispose();
  return toyEnv;
}
// ---------- canvas textures ----------
const toyTex={};
function woodFloorTex(){
  if(toyTex.floor)return toyTex.floor;
  const r=mulberry(1201);
  const t=canvasTex(512,(g,S)=>{
    const rows=12,h=S/rows;
    for(let y=0;y<rows;y++){
      let x=-r()*S*.5;
      while(x<S){const len=S*(.45+r()*.5),tone=r();
        const base=[200-tone*38,128-tone*30,66-tone*22].map(v=>v|0);
        for(const dx of[0,S]){ // drawn twice so a board running off the edge carries on on the other side
          g.fillStyle=`rgb(${base})`;g.fillRect(x+dx-S,y*h,len,h);g.fillRect(x+dx,y*h,len,h);
          for(let k=0;k<18;k++){const yy=y*h+r()*h,a=.04+r()*.08;g.strokeStyle=r()<.5?`rgba(90,45,15,${a})`:`rgba(255,220,170,${a*.7})`;g.lineWidth=.5+r()*1.2;
            g.beginPath();g.moveTo(x+dx-S,yy);for(let s=0;s<=6;s++)g.lineTo(x+dx-S+len*s/6,yy+Math.sin(s*1.3+k)*r()*1.6);g.stroke()}
          g.fillStyle='rgba(60,30,12,.55)';g.fillRect(x+dx-S+len-1,y*h,1.5,h);g.fillRect(x+dx+len-1,y*h,1.5,h);
        }
        x+=len}
      g.fillStyle='rgba(55,28,10,.7)';g.fillRect(0,y*h,S,1.5);
    }
  });
  t.anisotropy=8;return toyTex.floor=t;
}
// a play rug with a little printed town: grass, roads with dashes, houses, trees and a pond
function rugTex(){
  if(toyTex.rug)return toyTex.rug;
  const r=mulberry(77);
  const cv=document.createElement('canvas');cv.width=768;cv.height=576;const g=cv.getContext('2d'),W=1024,H=768;g.scale(.75,.75);
  g.fillStyle='#2f6fb3';g.fillRect(0,0,W,H);g.fillStyle='#f4ead2';g.fillRect(14,14,W-28,H-28);
  g.fillStyle='#7cc35a';g.fillRect(30,30,W-60,H-60);
  for(let k=0;k<140;k++){g.fillStyle=r()<.5?'rgba(60,140,50,.35)':'rgba(170,220,120,.3)';g.beginPath();g.arc(30+r()*(W-60),30+r()*(H-60),4+r()*16,0,7);g.fill()}
  const road=(pts,w)=>{g.lineCap='round';g.lineJoin='round';g.strokeStyle='#6b6f76';g.lineWidth=w;g.beginPath();pts.forEach((p,k)=>k?g.lineTo(...p):g.moveTo(...p));g.stroke();
    g.strokeStyle='#f6f1e4';g.lineWidth=4;g.setLineDash([18,16]);g.stroke();g.setLineDash([])};
  g.fillStyle='#5ab0e0';g.beginPath();g.ellipse(790,560,120,70,.3,0,7);g.fill();g.strokeStyle='#e9f6ff';g.lineWidth=5;g.stroke();
  road([[30,250],[300,250],[420,180],[1000,180]],46);road([[260,740],[260,250]],46);road([[260,470],[700,470],[700,30]],46);
  road([[700,330],[994,330]],40);
  const house=(x,y,w,c,roof)=>{g.fillStyle='rgba(0,0,0,.18)';g.fillRect(x+5,y+5,w,w*.8);g.fillStyle=c;g.fillRect(x,y,w,w*.8);
    g.fillStyle=roof;g.beginPath();g.moveTo(x-6,y+2);g.lineTo(x+w/2,y-w*.45);g.lineTo(x+w+6,y+2);g.fill();
    g.fillStyle='#f8f0d8';g.fillRect(x+w*.18,y+w*.2,w*.22,w*.2);g.fillRect(x+w*.6,y+w*.2,w*.22,w*.2);g.fillStyle='#7a4a2a';g.fillRect(x+w*.4,y+w*.42,w*.2,w*.38)};
  for(const[x,y,w,c,rf]of[[80,300,70,'#e85b4a','#8a2b22'],[160,320,60,'#f2c341','#b2482c'],[330,300,72,'#4a8ad8','#c43a30'],[440,300,64,'#f08a3c','#7a2f24'],
    [330,520,70,'#f2efe6','#d1452f'],[440,520,62,'#e85b4a','#5a3a2a'],[80,520,74,'#57b06a','#9a3a2a'],[780,220,66,'#f2c341','#c43a30'],[880,220,70,'#4a8ad8','#8a2b22'],
    [560,60,60,'#f08a3c','#5a3a2a'],[760,380,62,'#e85b4a','#7a2f24'],[100,60,70,'#4a8ad8','#c43a30']])house(x,y,w,c,rf);
  for(let k=0;k<26;k++){const x=40+r()*(W-80),y=40+r()*(H-80);g.fillStyle='#2f8a3e';g.beginPath();g.arc(x,y,11+r()*7,0,7);g.fill();g.fillStyle='rgba(255,255,255,.18)';g.beginPath();g.arc(x-4,y-4,5,0,7);g.fill()}
  const t=new THREE.CanvasTexture(cv);t.encoding=THREE.sRGBEncoding;t.anisotropy=8;return toyTex.rug=t;
}
function softTexOf(draw){const t=canvasTex(128,draw,false);t.wrapS=t.wrapT=THREE.ClampToEdgeWrapping;return t}
// sunlight through a window, laid on the floor as a soft bright patch
function windowTex(){
  return toyTex.win||(toyTex.win=softTexOf((g,S)=>{g.filter='blur(5px)';g.fillStyle='#fff';
    for(let a=0;a<2;a++)for(let b=0;b<3;b++)g.fillRect(12+a*54,10+b*37,48,31)}));
}
function checkerTex(){
  return toyTex.check||(toyTex.check=canvasTex(64,(g,S)=>{for(let y=0;y<4;y++)for(let x=0;x<8;x++){g.fillStyle=(x+y)%2?'#1d1e22':'#f6f3ec';g.fillRect(x*S/8,y*S/8,S/8,S/8);g.fillRect(x*S/8,(y+4)*S/8,S/8,S/8)}},true));
}
const toyRiverTex=()=>toyTex.river||(toyTex.river=(()=>{const t=canvasTex(256,(g,S)=>{g.fillStyle='#1f6cc6';g.fillRect(0,0,S,S);const r=mulberry(5);
  for(let k=0;k<40;k++){g.strokeStyle=`rgba(220,240,255,${.12+r()*.18})`;g.lineWidth=2+r()*3;g.lineCap='round';const x=r()*S,y=r()*S,l=20+r()*40;
    g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+l/2,y-6,x+l,y);g.stroke()}});t.anisotropy=4;return t})());
// ---------- the room ----------
const toyGroup=new THREE.Group();toyGroup.visible=false;scene.add(toyGroup);
let toyRoomBuilt=false;
function buildToyRoom(){
  if(toyRoomBuilt)return;toyRoomBuilt=true;
  const ft=woodFloorTex();ft.repeat.set(1600/72,1600/72);
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(1600,1600).rotateX(-Math.PI/2),new THREE.MeshLambertMaterial({map:ft}));
  floor.position.y=TOY_FLOOR;floor.receiveShadow=true;toyGroup.add(floor);
  // the walls far away, with a skirting board
  const wallM=new THREE.MeshLambertMaterial({color:srgb(0xeadfca)}),skirtM=new THREE.MeshLambertMaterial({color:srgb(0xf7f3ea)});
  for(let k=0;k<4;k++){const a=k*Math.PI/2,R=560;
    const w=new THREE.Mesh(new THREE.PlaneGeometry(1200,420),wallM);w.position.set(Math.sin(a)*R,TOY_FLOOR+210,Math.cos(a)*R);w.rotation.y=a+Math.PI;toyGroup.add(w);
    const s=new THREE.Mesh(new THREE.BoxGeometry(1200,14,3),skirtM);s.position.set(Math.sin(a)*(R-1.5),TOY_FLOOR+7,Math.cos(a)*(R-1.5));s.rotation.y=a;toyGroup.add(s)}
}
// ---------- per track: rug, river, window light and the toys on the floor ----------
const toyTrackGroup=new THREE.Group();toyGroup.add(toyTrackGroup);
// collects instances of one model and turns them into one InstancedMesh per part
function toyBatch(name,tintPart){const list=[];return{
  add(x,y,z,sx,sy,sz,ry,color,rx=0,rz=0){list.push({p:[x,y,z],s:[sx,sy,sz],r:[rx,ry,rz],c:color})},
  flush(parent){if(!list.length)return;const mx=new THREE.Matrix4(),q=new THREE.Quaternion(),eu=new THREE.Euler(),v=new THREE.Vector3(),sv=new THREE.Vector3(),c=new THREE.Color();
    for(const pt of toyModel(name)){
      const tinted=pt.m===tintPart,mat=tinted?toyMat(pt.m):toyMat(pt.m),im=new THREE.InstancedMesh(pt.g,mat,list.length);
      list.forEach((o,k)=>{q.setFromEuler(eu.set(o.r[0],o.r[1],o.r[2]));mx.compose(v.set(...o.p),q,sv.set(...o.s));im.setMatrixAt(k,mx);
        if(tinted)im.setColorAt(k,c.set(o.c).convertSRGBToLinear())});
      im.castShadow=true;im.receiveShadow=false;parent.add(im)}}}}
const BLOCK_COLS=[0xd8382e,0x2f6fd0,0x3a9a3e,0xf2b81f,0xdcaa6a,0xe8742a,0xd9a25c];
const BOOK_COLS=[0x9b2a22,0x2a4a7a,0x2f7a78,0xc89a2c,0x3d6a3a,0x7a3a6a,0x2c3e5c];
const BRICK_COLS=[0xe02c24,0x2268d8,0xf6be1a,0x2b9c3f,0xf26e1d];
const PINE_COLS=[0x2a943c,0x238236,0x36a444,0x1e7330];
const TRAIN_COLS=[0xd8322a,0x2668cc,0x2b9444,0xebaa1a];
// the road's supports: stacks of wooden blocks and books from the floor up to the underside of the deck at sample i.
// Called by js/road.js in place of the timber trestles; `blocks`/`books` are toyBatch()es it flushes afterwards.
function toyStack(i,blocks,books,cyls,r){
  const top=PY[i]-2.05,H=top-TOY_FLOOR;if(H<2||SOLID)return; // a quay stands in the water on its own walls
  const x0=PX[i],z0=PZ[i],ry=Math.atan2(TX[i],TZ[i]),S=clamp(HW[i]*.78,5.4,7.2);
  let y=TOY_FLOOR;
  const bookAt=(t,len)=>{books.add(x0+(r()-.5)*.6,y,z0+(r()-.5)*.6,len,t/.15,len*.95,ry+Math.PI/2+(r()-.5)*.35,BOOK_COLS[r()*BOOK_COLS.length|0]);y+=t};
  const allBooks=r()<.22&&H<26;
  if(allBooks){ // a pile of big books, biggest at the bottom
    const n=Math.max(2,Math.round(H/2.4)),t=H/n;for(let k=0;k<n;k++)bookAt(t,S*1.9-k*.35);return}
  let n=Math.floor(H/S),rest=H-n*S;
  if(n===0){n=1;rest=0}
  const nb=rest>=1.2?Math.max(1,Math.round(rest/1.7)):0,bs=nb?S:H/n; // what blocks cannot fill, books do
  const bookFirst=nb&&r()<.4;
  if(bookFirst)for(let k=0;k<nb;k++)bookAt(rest/nb,S*1.45+(r()-.5));
  for(let k=0;k<n;k++){
    const round=k===n-1&&!nb&&r()<.18,yaw=ry+(r()-.5)*.3,c=BLOCK_COLS[r()*BLOCK_COLS.length|0];
    if(round)cyls.add(x0,y,z0,bs*1.05,bs,bs*1.05,yaw,c);else blocks.add(x0+(r()-.5)*.5,y,z0+(r()-.5)*.5,bs,bs,bs,yaw,c);
    y+=bs}
  if(!bookFirst)for(let k=0;k<nb;k++)bookAt(rest/nb,S*1.45+(r()-.5));
}
// the floor around a track: rug, river, window light and scattered toys. Called from buildScenery (js/scene.js).
function buildToyScenery(T){
  buildToyRoom();
  for(const o of[...toyTrackGroup.children]){toyTrackGroup.remove(o);if(o.geometry&&o.isInstancedMesh)o.dispose&&o.dispose()}
  if(seaY!==null)return; // a sea-level track floods the room: the toys on the floor are under water
  const r=mulberry(515+(T.seed||0)*13);
  let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9;
  for(let i=0;i<T.n;i++){x0=Math.min(x0,T.px[i]);x1=Math.max(x1,T.px[i]);z0=Math.min(z0,T.pz[i]);z1=Math.max(z1,T.pz[i])}
  const cx=(x0+x1)/2,cz=(z0+z1)/2;
  const nearTrack=(x,z,pad)=>{for(let i=0;i<T.n;i+=3){const dx=x-T.px[i],dz=z-T.pz[i],l=T.hw[i]+pad;if(dx*dx+dz*dz<l*l)return true}return false};
  // the play rug: the spot near the middle of the track that keeps clear of the river
  const RW=190,RD=142;let best=null,bs=-1e9;
  for(let k=0;k<60;k++){const x=cx+(r()-.5)*240,z=cz+(r()-.5)*160;let s=-Math.hypot(x-cx,z-cz)*.22;
    for(let a=-1;a<=1;a+=.25)for(let b=-1;b<=1;b+=.25)if(Math.abs(x+a*RW/2-riverX(z+b*RD/2))<TOY_RIVER+4)s-=80;
    if(s>bs){bs=s;best=[x,z]}}
  const rugYaw=(r()-.5)*.2,rugC=Math.cos(-rugYaw),rugS=Math.sin(-rugYaw);
  const rugEdgeM=new THREE.MeshLambertMaterial({color:srgb(0x2f6fb3)});
  const rug=new THREE.Mesh(new THREE.BoxGeometry(RW,.22,RD),[rugEdgeM,rugEdgeM,new THREE.MeshLambertMaterial({map:rugTex()}),rugEdgeM,rugEdgeM,rugEdgeM]);
  rug.position.set(best[0],TOY_FLOOR+.11,best[1]);rug.rotation.y=rugYaw;rug.receiveShadow=true;toyTrackGroup.add(rug);
  // surface height: toys on the rug sit flush on its top surface instead of sinking into it
  const floorY=(x,z)=>{const dx=x-best[0],dz=z-best[1],lx=dx*rugC-dz*rugS,lz=dx*rugS+dz*rugC;
    return Math.abs(lx)<RW*.5-1&&Math.abs(lz)<RD*.5-1?TOY_FLOOR+.22:TOY_FLOOR};
  // the toy river: a glossy blue strip with pale rims, along the same line as the meadow river
  {const pos=[],uv=[],idx=[],rim=[],Z0=z0-260,Z1=z1+260,steps=120;
    for(let k=0;k<=steps;k++){const z=Z0+(Z1-Z0)*k/steps,x=riverX(z),dx=(riverX(z+1)-riverX(z-1))/2,l=Math.hypot(dx,1),nx=1/l,nz=-dx/l;
      for(const s of[-1,1]){pos.push(x+nx*s*TOY_RIVER,TOY_FLOOR+.30,z+nz*s*TOY_RIVER);uv.push(s<0?0:2,(z-Z0)/24)}
      if(k){const a=(k-1)*2;idx.push(a,a+2,a+1,a+1,a+2,a+3)}
      rim.push([x,z,nx,nz])}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();
    const t=toyRiverTex();t.repeat.set(1,1);
    const m=new THREE.Mesh(g,new THREE.MeshPhongMaterial({map:t,specular:srgb(0xd8eeff),shininess:82}));m.receiveShadow=true;toyTrackGroup.add(m);toyTrackGroup.userData.river=t;
    for(const s of[-1,1]){const rp=[],ri=[];
      rim.forEach(([x,z,nx,nz],k)=>{for(const[o,y]of[[TOY_RIVER-.2,.28],[TOY_RIVER+.4,.74],[TOY_RIVER+1.6,.74],[TOY_RIVER+2.2,.24]])rp.push(x+nx*s*o,TOY_FLOOR+y,z+nz*s*o);
        if(k){const a=(k-1)*4,b=k*4;for(let q=0;q<3;q++)ri.push(a+q,b+q,a+q+1,a+q+1,b+q,b+q+1)}});
      const rg=new THREE.BufferGeometry();rg.setAttribute('position',new THREE.Float32BufferAttribute(rp,3));rg.setIndex(ri);rg.computeVertexNormals();
      const rm=new THREE.Mesh(rg,new THREE.MeshLambertMaterial({color:srgb(0xeaf4fb),side:THREE.DoubleSide}));rm.receiveShadow=true;toyTrackGroup.add(rm)}}
  // window light on the floor
  const wm=new THREE.MeshBasicMaterial({map:windowTex(),color:srgb(0xffcf8a),transparent:true,opacity:.16,blending:THREE.AdditiveBlending,depthWrite:false});
  for(const[ox,oz,s]of[[-.55,-.35,.82],[.35,-.75,.68],[-.1,.55,.76]]){const m=new THREE.Mesh(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),wm);
    m.scale.set(130*s,1,84*s);m.position.set(cx+ox*(x1-x0),TOY_FLOOR+.6,cz+oz*(z1-z0));m.rotation.y=.5;toyTrackGroup.add(m)}
  // toys on the floor: studded bricks, plastic pines, rolled dice, ring stackers, toy trains, domino chains, blocks, books & crates
  const blocks=toyBatch('block','block'),roofs=toyBatch('roof','block'),cyls=toyBatch('cylblock','block'),arches=toyBatch('archblock','block'),
    books=toyBatch('book','cover'),crates=toyBatch('crate'),
    bricks=toyBatch('brick','plastic'),pines=toyBatch('pine','pineGreen'),dice=toyBatch('die'),
    rings=toyBatch('rings'),trains=toyBatch('train','plastic'),dominoes=toyBatch('domino');
  const qA=new THREE.Quaternion(),qB=new THREE.Quaternion(),eu=new THREE.Euler(),off=new THREE.Vector3();
  const DIE_FACE=[[0,0],[Math.PI,0],[-Math.PI/2,0],[Math.PI/2,0],[0,-Math.PI/2],[0,Math.PI/2]];
  const addDie=(x,z,s,yaw,face)=>{
    const [fx,fz]=DIE_FACE[face%6];
    qA.setFromAxisAngle(new THREE.Vector3(0,1,0),yaw);qB.setFromEuler(eu.set(fx,0,fz,'XYZ'));qA.multiply(qB);
    eu.setFromQuaternion(qA,'XYZ');off.set(0,s*.5,0).applyQuaternion(qA);
    const y=floorY(x,z);dice.add(x-off.x,y+s*.5-off.y,z-off.z,s,s,s,eu.y,0,eu.x,eu.z)};
  const addDomino=(x,z,s,yaw,tilt)=>{
    qA.setFromAxisAngle(new THREE.Vector3(0,1,0),yaw);qB.setFromAxisAngle(new THREE.Vector3(1,0,0),tilt);qA.multiply(qB);
    eu.setFromQuaternion(qA,'XYZ');dominoes.add(x,floorY(x,z),z,s,s,s,eu.y,0,eu.x,eu.z)};
  const pick=a=>a[r()*a.length|0],spots=[];
  // guarantee one of every new toy family appears near the track, then fill the playroom richly
  const first=['pine','brick','train','rings','die','domino'];
  for(let k=0;k<2200&&spots.length<44;k++){
    const x=x0-56+r()*(x1-x0+112),z=z0-56+r()*(z1-z0+112);
    if(toyRiver(x,z)||toyRiver(x+10,z)||toyRiver(x-10,z)||nearTrack(x,z,10.5)||!nearTrack(x,z,40)||spots.some(([a,b])=>Math.hypot(x-a,z-b)<19.5))continue;
    const idx=spots.length;spots.push([x,z]);
    const yaw=r()*Math.PI*2,s=5+r()*2.4,y=floorY(x,z),c=()=>pick(BLOCK_COLS);
    let type=idx<first.length?first[idx]:null;
    if(!type){
      const w=r();
      type=w<.18?'pine':w<.34?'brick':w<.44?'die':w<.52?'rings':w<.60?'train':w<.68?'domino'
        :w<.78?'house':w<.85?'tower':w<.90?'arch':w<.96?'books':'crate';
    }
    if(type==='pine'){ // cluster of 2–3 glossy molded plastic pines
      const n=2+(r()<.4?1:0),ps=5+r()*1.8;
      pines.add(x,y,z,ps,ps,ps,yaw,pick(PINE_COLS));
      for(let m=1;m<n;m++){const a=yaw+m*2.15+(r()-.5)*.6,d=5.2+r()*3.4,px=x+Math.cos(a)*d,pz=z+Math.sin(a)*d;
        if(!toyRiver(px,pz)&&!nearTrack(px,pz,9)){const ss=ps*(.7+r()*.26);pines.add(px,floorY(px,pz),pz,ss,ss,ss,r()*6,pick(PINE_COLS))}}
    }else if(type==='brick'){ // stacked 2x4 interlocking plastic bricks + an extra loose brick nearby
      const bs=3.9+r()*.9,c1=pick(BRICK_COLS),c2=pick(BRICK_COLS.filter(v=>v!==c1));
      bricks.add(x,y,z,bs,bs,bs,yaw,c1);
      if(r()<.82){const cross=r()<.55?Math.PI/2:0,ox=cross?0:Math.sin(yaw)*bs*.5,oz=cross?0:Math.cos(yaw)*bs*.5;
        bricks.add(x+ox,y+bs*.62,z+oz,bs,bs,bs,yaw+cross,c2)}
      if(r()<.65){const a=yaw+1.7+r()*1.8,d=bs*1.65,bx=x+Math.cos(a)*d,bz=z+Math.sin(a)*d;
        if(!toyRiver(bx,bz)&&!nearTrack(bx,bz,9))bricks.add(bx,floorY(bx,bz),bz,bs,bs,bs,yaw+.6+r(),pick(BRICK_COLS))}
    }else if(type==='die'){ // pair of tumbled rounded toy dice on different faces
      const ds=4.2+r()*1.1,f1=r()*6|0,f2=(f1+1+(r()*5|0))%6;
      addDie(x,z,ds,yaw,f1);
      const a=yaw+.9+r()*1.4,d=ds*1.55,dx=x+Math.cos(a)*d,dz=z+Math.sin(a)*d;
      if(!toyRiver(dx,dz)&&!nearTrack(dx,dz,9))addDie(dx,dz,ds*(.92+r()*.14),yaw+1.1+r(),f2);
    }else if(type==='rings'){ // colorful ring-stacking pyramid
      const rs=5.2+r()*1.5;rings.add(x,y,z,rs,rs,rs,yaw);
    }else if(type==='train'){ // miniature painted wooden locomotive (+ occasional wooden cargo block behind)
      const ts=4.5+r()*.95,tc=pick(TRAIN_COLS);
      trains.add(x,y,z,ts,ts,ts,yaw,tc);
      if(r()<.55){const bx=x-Math.sin(yaw)*ts*1.85,bz=z-Math.cos(yaw)*ts*1.85;
        if(!toyRiver(bx,bz)&&!nearTrack(bx,bz,9))blocks.add(bx,floorY(bx,bz),bz,ts*.95,ts*.72,ts*1.15,yaw,pick(BLOCK_COLS))}
    }else if(type==='domino'){ // curved chain of 3 standing and tipping dominoes
      const ds=4.1+r()*.9,n=3+(r()<.35?1:0),tilts=[0,0,.22,.46];
      let px=x,pz=z,ang=yaw;
      for(let m=0;m<n;m++){
        if(!toyRiver(px,pz)&&!nearTrack(px,pz,9))addDomino(px,pz,ds,ang,tilts[m]||0);
        ang+=.2;px+=Math.sin(ang)*ds*.66;pz+=Math.cos(ang)*ds*.66}
    }else if(type==='house'){blocks.add(x,y,z,s,s,s,yaw,c());roofs.add(x,y+s,z,s*1.05,s*1.1,s*1.05,yaw,c())}
    else if(type==='tower'){let yy=y;for(let n=2+(r()*2|0);n>0;n--){const ss=s*(.8+r()*.26);blocks.add(x+(r()-.5),yy,z+(r()-.5),ss,ss,ss,yaw+(r()-.5)*.4,c());yy+=ss}}
    else if(type==='arch'){arches.add(x,y,z,s,s,s*.9,yaw,c());if(r()<.45)cyls.add(x,y+s,z,s*.72,s*.82,s*.72,0,c())}
    else if(type==='books'){let yy=y;for(let n=2+(r()*2|0);n>0;n--){const L=9+r()*4;books.add(x+(r()-.5)*1.5,yy,z+(r()-.5)*1.5,L,10,L*.95,yaw+(r()-.5)*.5,pick(BOOK_COLS));yy+=1.5}}
    else{crates.add(x,y,z,s*1.1,s*1.1,s*1.1,yaw)}
  }
  for(const b of[blocks,roofs,cyls,arches,books,crates,bricks,pines,dice,rings,trains,dominoes])b.flush(toyTrackGroup);
}
// the start gantry: two posts with a chequered banner, over the line at sample 0
function toyGantry(parent){
  const hw0=HW[0]+1.1,g=new THREE.Group();g.position.set(PX[0],PY[0],PZ[0]);g.rotation.y=Math.atan2(TX[0],TZ[0]);
  const postM=toyMat('rim'),postG=new THREE.CylinderGeometry(.32,.32,9.6,14);
  for(const s of[-1,1]){const p=new THREE.Mesh(postG,postM);p.position.set(s*hw0,4.8,0);p.castShadow=true;g.add(p);
    const k=new THREE.Mesh(new THREE.SphereGeometry(.5,14,10),toyMat('trim'));k.position.set(s*hw0,9.75,0);g.add(k);
    const f=new THREE.Mesh(new THREE.CylinderGeometry(.7,.85,.35,16),toyMat('trim'));f.position.set(s*hw0,.17,0);g.add(f)}
  const t=checkerTex().clone();t.needsUpdate=true;t.repeat.set(hw0*2/2.2,1);
  const ban=new THREE.Mesh(new THREE.BoxGeometry(hw0*2,1.9,.25),new THREE.MeshLambertMaterial({map:t}));ban.position.y=8.4;ban.castShadow=true;g.add(ban);
  parent.add(g);
}
// the theme turned on or off: the room, reflections and the bits of scene.js the playroom does not use
function toyApply(on){
  toyGroup.visible=on;
  ground.visible=water.visible=cloudGroup.visible=!on;
  scene.environment=on?toyEnvMap():null;
  if(on)buildToyRoom();
  // smooth round dust puffs instead of crumpled paper balls
  const pg=on?toyPuffG:puffG;for(const p of puffs)if(p.m.geometry!==pg){p.m.geometry=pg;p.m.material.flatShading=!on;p.m.material.needsUpdate=true}
}
const toyPuffG=new THREE.IcosahedronGeometry(.62,1);
