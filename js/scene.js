// Ledge Rush · The renderer, the scene, lights, paper textures and materials, and the meadow around the track.
// ================= renderer & scene =================
const renderer=new THREE.WebGLRenderer({antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.outputEncoding=THREE.sRGBEncoding;
renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.02;
$('stage').appendChild(renderer.domElement);
const srgb=c=>new THREE.Color(c).convertSRGBToLinear();
const scene=new THREE.Scene(),SKY=0xe6d3b6;
scene.background=srgb(SKY);scene.fog=new THREE.Fog(srgb(SKY),135,410);
const camera=new THREE.PerspectiveCamera(42,1,20,1400);
const hemi=new THREE.HemisphereLight(srgb(0xfff0d4),srgb(0x2d4532),.68);scene.add(hemi);
const sun=new THREE.DirectionalLight(srgb(0xffe1b0),1.08);
sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);
Object.assign(sun.shadow.camera,{left:-75,right:75,top:75,bottom:-75,near:1,far:260});
sun.shadow.bias=-.0005;sun.shadow.normalBias=.05;scene.add(sun,sun.target);
function canvasTex(size,draw,nearest,isLinear){
  const cv=document.createElement('canvas');cv.width=cv.height=size;draw(cv.getContext('2d'),size);
  const t=new THREE.CanvasTexture(cv);t.wrapS=t.wrapT=THREE.RepeatWrapping;
  if(!isLinear)t.encoding=THREE.sRGBEncoding;
  if(nearest){t.magFilter=THREE.NearestFilter;t.minFilter=THREE.NearestMipmapNearestFilter}
  return t;
}
const rnd=mulberry(7);
// subtle matte texture for cars, pines and cabins
const paperTex=canvasTex(64,(g,S)=>{g.fillStyle='#f6f4ef';g.fillRect(0,0,S,S);
  for(let k=0;k<320;k++){const v=rnd()<.5?0:255;g.fillStyle=`rgba(${v},${v},${v},${.025+rnd()*.03})`;g.fillRect(rnd()*S|0,rnd()*S|0,1+(rnd()*2|0),1)}
},true);
const mats={};
const lam=(c,o)=>{const k=c+JSON.stringify(o||{});return mats[k]||(mats[k]=new THREE.MeshPhongMaterial(Object.assign({color:srgb(c),map:paperTex,flatShading:true,shininess:0,specular:0},o)))};
const carPaint=c=>{const k='cp'+c;return mats[k]||(mats[k]=new THREE.MeshPhongMaterial({color:srgb(c),map:paperTex,flatShading:true,shininess:10,specular:srgb(0x4a4338)}))};
function bx(w,h,d,color,x,y,z,parent,mat){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat||lam(color));m.position.set(x,y,z);m.castShadow=true;parent.add(m);return m}

// Scandinavian Minimalist Meadow textures: ultra-subtle matte moss, calm Nordic tarn water, fine slate-asphalt grain
const grassTex=canvasTex(128,(g,S)=>{
  g.fillStyle='#f4f5f1';g.fillRect(0,0,S,S);
  for(let k=0;k<520;k++){const v=rnd()<.5?20:255;g.fillStyle=`rgba(${v},${v},${v},${.016+rnd()*.02})`;g.fillRect(rnd()*S|0,rnd()*S|0,1+(rnd()*3|0),1+(rnd()*2|0))}
});
grassTex.anisotropy=4;grassTex.repeat.set(22,22);
const waterTex=canvasTex(256,(g,S)=>{
  g.fillStyle='#2c5d6b';g.fillRect(0,0,S,S);
  for(let k=0;k<600;k++){const v=rnd()<.5?20:255;g.fillStyle=`rgba(${v},${v},${v},${.014+rnd()*.018})`;g.fillRect(rnd()*S|0,rnd()*S|0,1+(rnd()*3|0),1)}
  for(let i=0;i<14;i++){
    const x=rnd()*S,y=rnd()*S,len=40+rnd()*64;
    g.strokeStyle=i%2?'rgba(255,244,218,.075)':'rgba(18,44,54,.07)';
    g.lineWidth=1.5+rnd()*1.2;g.lineCap='round';
    for(const dy of[-S,0,S]){
      g.beginPath();g.moveTo(x,y+dy);
      g.bezierCurveTo(x+3,y+dy+len*.33,x-3,y+dy+len*.66,x,y+dy+len);
      g.stroke();
    }
  }
});
waterTex.anisotropy=4;waterTex.repeat.set(16,16);
// fine matte asphalt micro-grain for the dark slate road
const grain=canvasTex(128,(g,S)=>{
  g.fillStyle='#f2f3f4';g.fillRect(0,0,S,S);
  for(let k=0;k<900;k++){const v=rnd()<.5?30:255;g.fillStyle=`rgba(${v},${v},${v},${.022+rnd()*.028})`;g.fillRect(rnd()*S|0,rnd()*S|0,1+(rnd()*2|0),1+(rnd()*2|0))}
});
grain.anisotropy=4;
function crateMesh(s=1,parent=scene){
  const root=new THREE.Group(),w=2*s,h=1.7*s;
  if(TH.toy){for(const p of toyModel('crate')){const m=new THREE.Mesh(p.g,toyMat(p.m));m.scale.set(w,h,w);m.castShadow=m.receiveShadow=true;root.add(m)}parent.add(root);return{root}}
  bx(w,h,w,0xd8a768,0,h/2,0,root);bx(w*.3,.04,w+.04,0xf8edd0,0,h+.01,0,root);bx(w+.04,.04,w*.3,0xf8edd0,0,h+.02,0,root);
  bx(w*.3,h*.4,w+.04,0xf8edd0,0,h*.8,0,root);
  parent.add(root);return{root};
}

// ================= Scandinavian Minimalist Meadow: smooth undulating valley, calm Nordic tarn & pine groves =================
const riverX=z=>z*.30+Math.sin(z*.011)*46;
function hillY(x,z){
  // Smooth low-frequency Nordic valley: gentle floor under the track, rising softly into rolling hills around the perimeter
  const r=Math.hypot(x*.88,z*1.02);
  const undul=Math.sin(x*.0085+.6)*Math.cos(z*.0095-.3)*2.2+Math.sin((x-z)*.013)*.95;
  const d=Math.abs(x-riverX(z));
  const channel=-4.8*Math.exp(-(d*d)/1350);
  const rim=Math.max(0,(r-158)/185);
  const ang=Math.atan2(z,x);
  const outer=Math.min(34,rim*rim*(15+6*Math.sin(ang*3+.9)+3.5*Math.cos(ang*5-.4)));
  return FLOOR+1.1+undul+channel+outer;
}
function groundAt(x,z){
  if(TH.wood)return woodGround(x,z); // terraced hills on a board (js/wood.js)
  if(TH.toy)return{y:TOY_FLOOR,water:toyRiver(x,z),onBoard:true}; // the playroom floor is flat, with a strip of toy river (js/toy.js)
  const h=hillY(x,z);
  return h<WATER_Y?{y:WATER_Y,water:true,onBoard:true}:{y:h,water:false,onBoard:true};
}
// Minimalist Nordic timber cabin (Falu red / warm ochre / slate walls, dark charcoal pitched roof)
function makeCabin(wallCol,roofCol,s=1){
  const g=new THREE.Group();
  const w=9.2*s,h=5.6*s,d=7.4*s;
  const walls=bx(w,h,d,wallCol,0,h/2,0,g);walls.receiveShadow=true;
  bx(w+.6*s,.6*s,d+.7*s,0x585e63,0,.3*s,0,g);
  const rLen=Math.hypot(d*.62,4.0*s),rAng=Math.atan2(4.0*s,d*.62);
  for(const sz of[-1,1]){
    const sl=bx(w+1.4*s,.45*s,rLen,roofCol,0,h+1.75*s,sz*d*.31,g);
    sl.rotation.x=sz*rAng;sl.receiveShadow=true;
  }
  const hw=w/2,hd=d/2,gh=3.7*s,gp=[
    -hw,h,hd, -hw,h,-hd, -hw,h+gh,0,
     hw,h,-hd, hw,h,hd,  hw,h+gh,0,
    -hw,h,hd, hw,h,hd, hw,h+gh,0, -hw,h,hd, hw,h+gh,0, -hw,h+gh,0,
     hw,h,-hd, -hw,h,-hd, -hw,h+gh,0, hw,h,-hd, -hw,h+gh,0, hw,h+gh,0];
  const gabG=new THREE.BufferGeometry();
  gabG.setAttribute('position',new THREE.Float32BufferAttribute(gp,3));
  gabG.computeVertexNormals();
  const gab=new THREE.Mesh(gabG,lam(wallCol));gab.castShadow=true;gab.receiveShadow=true;g.add(gab);
  const zf=d/2+.06*s;
  bx(1.7*s,2.9*s,.18*s,0xede3d2,0,1.75*s,zf,g);
  for(const sx of[-1,1])bx(1.3*s,1.3*s,.18*s,0xf6e6be,sx*2.8*s,3.2*s,zf,g,TH.windowM);
  return g;
}
const pineTopG=new THREE.ConeGeometry(2.1,6.4,5),pineBotG=new THREE.ConeGeometry(3.0,5.8,5),trunkG=new THREE.CylinderGeometry(.45,.62,2.4,5);
const rockG=new THREE.DodecahedronGeometry(1.8,0);
const sceneryGroup=new THREE.Group();scene.add(sceneryGroup);
function buildScenery(T){
  while(sceneryGroup.children.length)sceneryGroup.remove(sceneryGroup.children[0]);
  if(TH.wood){buildWoodScenery(T);themeDecor(T);return}
  if(TH.toy){buildToyScenery(T);themeDecor(T);return}
  const r=mulberry(91+(T.seed||0)*31);
  const nearTrack=(x,z,pad)=>{
    for(let i=0;i<T.n;i+=3){const dx=x-T.px[i],dz=z-T.pz[i],lim=T.hw[i]+pad;if(dx*dx+dz*dz<lim*lim)return true}
    return false;
  };
  // 1. 3 quiet Nordic cabins tucked out on the outer hillsides
  const cabinSpots=[
    [-195,-145,0x9c3b32,TH.roof,.32,1.05],
    [188,-138,0xc4914a,TH.roof,-.38,1.02],
    [-176,162,0x4c6878,TH.roof,-.45,.98]];
  const cabins=[];
  for(const[cx,cz,wc,rc,rot,sc]of cabinSpots){
    const g=groundAt(cx,cz);
    if(g.water||g.y<WATER_Y+1.2||nearTrack(cx,cz,28))continue;
    const h=makeCabin(wc,rc,sc);
    h.position.set(cx,g.y-.25,cz);h.rotation.y=rot;sceneryGroup.add(h);
    cabins.push([cx,cz]);
  }
  const nearCabin=(x,z,pad=22)=>cabins.some(([cx,cz])=>Math.hypot(x-cx,z-cz)<pad);
  const mx=new THREE.Matrix4(),q=new THREE.Quaternion(),sv=new THREE.Vector3(),eu=new THREE.Euler();
  // 2. Tightly clustered stylized dark-emerald Nordic pine groves leaving calm open meadow around the track
  const groves=[];
  for(let k=0;k<160&&groves.length<15;k++){
    const gx=(r()-.5)*560,gz=(r()-.5)*480,g=groundAt(gx,gz);
    if(g.water||g.y<WATER_Y+1.4||nearTrack(gx,gz,26)||nearCabin(gx,gz,20))continue;
    if(groves.some(([ox,oz])=>Math.hypot(gx-ox,gz-oz)<44))continue;
    groves.push([gx,gz]);
  }
  const treeCoords=[];
  for(const[gx,gz]of groves){
    let left=4+Math.floor(r()*4);
    for(let a=0;a<26&&left>0&&treeCoords.length<76;a++){
      const ang=r()*Math.PI*2,rad=4+r()*24,x=gx+Math.cos(ang)*rad,z=gz+Math.sin(ang)*rad,g=groundAt(x,z);
      if(g.water||g.y<WATER_Y+1.0||nearTrack(x,z,19)||nearCabin(x,z,18))continue;
      if(treeCoords.some(([tx,,tz])=>Math.hypot(x-tx,z-tz)<6.0))continue;
      treeCoords.push([x,g.y,z]);
      left--;
    }
    if(treeCoords.length>=76)break;
  }
  const nT=treeCoords.length,half=Math.ceil(nT/2);
  const tops=[new THREE.InstancedMesh(pineTopG,lam(TH.pine[0]),half),new THREE.InstancedMesh(pineTopG,lam(TH.pine[1]),nT-half)];
  const bots=[new THREE.InstancedMesh(pineBotG,lam(TH.pine[2]),half),new THREE.InstancedMesh(pineBotG,lam(TH.pine[3]),nT-half)];
  const trunks=new THREE.InstancedMesh(trunkG,lam(TH.trunk),nT);
  treeCoords.forEach(([x,gy,z],k)=>{
    const s=.78+r()*.58,sy=s*(.96+r()*.36),ry=r()*Math.PI;
    q.setFromEuler(eu.set(0,ry,0));sv.set(s,sy,s);
    mx.compose(new THREE.Vector3(x,gy+1.1*sy,z),q,sv);trunks.setMatrixAt(k,mx);
    mx.compose(new THREE.Vector3(x,gy+4.3*sy,z),q,sv);bots[k%2].setMatrixAt(k>>1,mx);
    q.setFromEuler(eu.set(0,ry+.38,0));
    mx.compose(new THREE.Vector3(x,gy+7.9*sy,z),q,sv);tops[k%2].setMatrixAt(k>>1,mx);
  });
  for(const m of[...tops,...bots,trunks]){m.castShadow=true;m.receiveShadow=true;sceneryGroup.add(m)}
  // 3. A handful of quiet low-poly Nordic granite boulders along the tarn shoreline and outer slopes
  const rockCoords=[];
  for(let k=0;k<140&&rockCoords.length<20;k++){
    const x=(r()-.5)*480,z=(r()-.5)*420,g=groundAt(x,z);
    if(g.water||nearTrack(x,z,16)||nearCabin(x,z,16))continue;
    if(rockCoords.some(([rx,,rz])=>Math.hypot(x-rx,z-rz)<14))continue;
    rockCoords.push([x,g.y,z]);
  }
  const rockIM=new THREE.InstancedMesh(rockG,lam(TH.rock),rockCoords.length);
  rockIM.castShadow=true;rockIM.receiveShadow=true;
  rockCoords.forEach(([x,gy,z],k)=>{
    const sx=.85+r()*1.1,sy=.55+r()*.55,sz=.85+r()*1.1;
    q.setFromEuler(eu.set((r()-.5)*.4,r()*Math.PI,(r()-.5)*.4));sv.set(sx,sy,sz);
    mx.compose(new THREE.Vector3(x,gy+.35*sy,z),q,sv);rockIM.setMatrixAt(k,mx);
  });
  sceneryGroup.add(rockIM);
  themeDecor(T); // lamps, snow banks and the like for the current theme (js/theme.js)
}
// The smooth undulating low-poly valley, the tarn water plane and the gradient sky dome.
// Their colours come from the theme: paintGround and paintSky are called by applyTheme (js/theme.js).
const GROUND_SIZE=1600;
const groundGeo=new THREE.PlaneGeometry(GROUND_SIZE,GROUND_SIZE,88,88);groundGeo.rotateX(-Math.PI/2);
{const pos=groundGeo.attributes.position;for(let i=0;i<pos.count;i++)pos.setY(i,hillY(pos.getX(i),pos.getZ(i)));
  groundGeo.setAttribute('color',new THREE.BufferAttribute(new Float32Array(pos.count*3),3));groundGeo.computeVertexNormals()}
const ground=new THREE.Mesh(groundGeo,new THREE.MeshLambertMaterial({vertexColors:true,map:grassTex,flatShading:true}));
ground.receiveShadow=true;scene.add(ground);
// shore, valley floor, mid slopes and hill tops
function paintGround(shore,valley,mid,hill){
  const pos=groundGeo.attributes.position,cols=groundGeo.attributes.color.array;
  const cShore=srgb(shore),cValley=srgb(valley),cMid=srgb(mid),cHill=srgb(hill),cTmp=new THREE.Color();
  for(let i=0;i<pos.count;i++){
    const y=pos.getY(i);
    if(y<WATER_Y+1.0)cTmp.copy(cShore).lerp(cValley,clamp((y-(WATER_Y-1.5))/2.5,0,1));
    else if(y<FLOOR+4)cTmp.copy(cValley).lerp(cMid,clamp((y-(WATER_Y+1.0))/(FLOOR+4-(WATER_Y+1.0)),0,1));
    else cTmp.copy(cMid).lerp(cHill,clamp((y-(FLOOR+4))/22,0,1));
    cols[i*3]=cTmp.r;cols[i*3+1]=cTmp.g;cols[i*3+2]=cTmp.b;
  }
  groundGeo.attributes.color.needsUpdate=true;
}
const waterMat=new THREE.MeshPhongMaterial({color:srgb(0xffffff),map:waterTex,specular:srgb(0x5c6866),shininess:8});
const water=new THREE.Mesh(new THREE.PlaneGeometry(GROUND_SIZE,GROUND_SIZE,8,8),waterMat);
water.rotation.x=-Math.PI/2;water.position.y=WATER_Y;water.receiveShadow=true;scene.add(water);
const skyGeo=new THREE.SphereGeometry(950,24,16);
skyGeo.setAttribute('color',new THREE.BufferAttribute(new Float32Array(skyGeo.attributes.position.count*3),3));
scene.add(new THREE.Mesh(skyGeo,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.BackSide,fog:false,depthWrite:false})));
// horizon, a third of the way up, and straight overhead
function paintSky(hor,midC,zen){
  const sp=skyGeo.attributes.position,sc=skyGeo.attributes.color.array,cH=srgb(hor),cM=srgb(midC),cZ=srgb(zen),cSky=new THREE.Color();
  for(let i=0;i<sp.count;i++){
    const h=clamp(sp.getY(i)/950,0,1);
    if(h<.32)cSky.copy(cH).lerp(cM,h/.32);else cSky.copy(cM).lerp(cZ,(h-.32)/.68);
    sc[i*3]=cSky.r;sc[i*3+1]=cSky.g;sc[i*3+2]=cSky.b;
  }
  skyGeo.attributes.color.needsUpdate=true;
}
// Soft slow-drifting low-poly Nordic clouds high above the valley
const cloudGroup=new THREE.Group();scene.add(cloudGroup);
const cloudMat=new THREE.MeshBasicMaterial({color:srgb(0xfaf0df),transparent:true,opacity:.68,fog:false});
{
  const cMat=cloudMat;
  const cr=mulberry(313);
  for(let k=0;k<7;k++){
    const cg=new THREE.Group(),ang=k/7*Math.PI*2+cr()*.4,rad=340+cr()*220,y=145+cr()*55;
    cg.position.set(Math.cos(ang)*rad,y,Math.sin(ang)*rad);cg.rotation.y=cr()*Math.PI;
    for(let p=0;p<3;p++){
      const m=new THREE.Mesh(new THREE.IcosahedronGeometry(16+cr()*14,0),cMat);
      m.position.set((p-1)*18,(cr()-.5)*4,(cr()-.5)*8);m.scale.set(1.8,.42,1.1);cg.add(m);
    }
    cloudGroup.add(cg);
  }
}

