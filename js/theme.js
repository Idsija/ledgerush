// Ledge Rush · Looks: the same track in a different scenery, time of day and weather. A look sets the sky, fog,
// lights, ground and scenery colours, and adds its own touches: stars, street lamps and working car lights at night,
// snowfall, snow banks and ice floes in snow, falling rain and a wet road in rain. Scenery, time and snow only change
// how things look; rain also makes the road wet (SURFACES in js/core.js). The host's look goes to guests with the
// lobby message (js/net.js). THEMES holds the hand-made rows; SCENERY below says how they combine.
const THEMES={
  day:{name:'Day',
    sky:[0xefe0c2,0xc8deea,0x80b2d4],fog:0xebd9bc,fogK:1.05,
    hemi:[0xeef6ff,0x7c5e3c,.72],sun:[0xffe8c2,1.32],rim:.36,
    ground:[0xc4a46b,0x6b965a,0x7aa664,0x90ba76],water:[0xffffff,0xc6ecff,70],cloud:[0xfaf2e2,.72],
    pine:[0x2a5a38,0x356c42,0x224c30,0x1e4028],trunk:0xd8ae78,rock:0xa49b8c,roof:0x2d333b,window:0xf7ecd4},
  night:{name:'Night',
    sky:[0x1d2a4a,0x111a33,0x050913],fog:0x0e1426,fogK:.78,
    hemi:[0x7d92d4,0x18202a,.78],sun:[0xa9bcff,.46],rim:.12,
    ground:[0x2a4048,0x264444,0x31504a,0x3c5a52],water:[0x5f7aa8,0x8aa2d8,30],cloud:[0x323c62,.42],
    pine:[0x1f3a2c,0x1a3226,0x1c3427,0x152a20],trunk:0x3a2a20,rock:0x4b5560,roof:0x1d2128,window:0xffc45a,
    glowWindows:true,lights:true,stars:true,lamps:true},
  winter:{name:'Winter',
    sky:[0xe4ebf0,0xc9d6e1,0x93afc8],fog:0xdce4ea,fogK:.72,
    hemi:[0xf2f6ff,0x7d8a9a,.74],sun:[0xfff3e4,.92],rim:.40,
    ground:[0x9fb0bb,0xc9d4dc,0xdbe3e9,0xeaeff3],water:[0x9ec4d6,0xd8eef8,40],cloud:[0xe2e7ec,.85],
    pine:[0xe8eef2,0xdde6ec,0x2c4a3d,0x23402f],trunk:0x4e3a2c,rock:0x7f8a92,roof:0xeef2f6,window:0xf3dfae,
    snow:true,banks:true,floes:true},
  // Three more sceneries. Each has its own shape of land (`terrain`, TERRAINS in js/scene.js), terrace colours (`strata`)
  // and scenery (`dress`: cabins, groves, trees, trees per grove, rocks and their size, leafy or cactus trees).
  forest:{name:'Forest',terrain:'forest',strata:[0x8d6c44,0x735638],dress:{groves:46,trees:230,per:5,rocks:14,leafy:true},
    sky:[0xdde8d0,0xb7d6de,0x6aa3c4],fog:0xcbdac0,fogK:.92,
    hemi:[0xe6f3e0,0x4d5a32,.7],sun:[0xfff0c6,1.22],rim:.3,
    ground:[0x8f7d52,0x35643a,0x3f7240,0x4d8048],water:[0xffffff,0xc6ecff,70],cloud:[0xf4f4e6,.7],
    pine:[0x1f5a30,0x2b6a39,0x5a9e3e,0x1e4028],trunk:0x8a6844,rock:0x7f8a80,roof:0x2d333b,window:0xf7ecd4},
  mountain:{name:'Mountain',terrain:'mountain',strata:[0x9da2a6,0x7e858b],dress:{cabins:true,groves:10,trees:34,per:2,rocks:64,rockSize:1.9},
    sky:[0xe6eef4,0xa9cdea,0x4f8fd0],fog:0xd5e2ee,fogK:1.18,
    hemi:[0xf0f6ff,0x5c5f66,.74],sun:[0xfff4dc,1.36],rim:.42,
    ground:[0x9a9484,0x7c9668,0x8a8f92,0xf3f6f8],water:[0xffffff,0xd6f0ff,80],cloud:[0xffffff,.8],
    pine:[0x24503a,0x2c5c40,0x1f4632,0x1e4028],trunk:0x7a5c40,rock:0x8e949a,roof:0x3a3f46,window:0xf7ecd4},
  desert:{name:'Desert',terrain:'desert',dry:true,strata:[0xc8794a,0xa85e38],dress:{cabins:false,groves:18,trees:44,per:1,rocks:40,rockSize:1.4,cactus:true},
    sky:[0xf8e6c4,0xc4dde8,0x5fa6d6],fog:0xf1dcb6,fogK:1.2,
    hemi:[0xfff2d8,0x9a6a3a,.8],sun:[0xffe2a8,1.5],rim:.3,
    ground:[0xe6d4a6,0xdcbd82,0xd2a468,0xc98a52],water:[0xffffff,0xc6ecff,70],cloud:[0xfff4e0,.3],
    pine:[0x4f8a4a,0x5c9652,0x437c44,0x3a6e3c],trunk:0xb08a5a,rock:0xc07a4a,roof:0x8a5a3a,window:0xf7ecd4},
  // a toy track on the playroom floor: wooden blocks and books hold it up (js/toy.js)
  playroom:{name:'Playroom',toy:true,
    sky:[0xf1e4cc,0xf1e4cc,0xf6ecda],fog:0xead9bd,fogK:1.6,
    hemi:[0xfff3e0,0x8a5832,.74],sun:[0xffdca8,1.34],sunAt:[-70,105,-45],exposure:.90,rim:.24,
    ground:[0x4b5d47,0x3a5b40,0x4a6d4b,0x5d7e52],water:[0xffffff,0x5c6866,8],cloud:[0xfaf0df,0],
    pine:[0x2d533a,0x244530,0x274a33,0x1f3d2a],trunk:0x5b412e,rock:0x6d7579,roof:0x2a2f36,window:0xf6e6be,
    // a closer, lower camera, so the toy cars read bigger and the blocks show under the road (it also means less road ahead)
    cam:{grid:26,base:39,wide:68,tilt:[34,41,58],chase:{dist:21,tilt:26}}},
  // a wooden toy track over a model landscape board: terraced hills, cone trees, block houses and a river (js/wood.js)
  wood:{name:'Wooden Playset',toy:true,wood:true,
    sky:[0xf4ecdd,0xf2e8d6,0xf7f1e6],fog:0xf1e7d5,fogK:1.7,
    hemi:[0xfff4e2,0x8a6a48,.5],sun:[0xffe2b8,1.5],sunAt:[-80,120,-30],exposure:.86,
    ground:[0x4b5d47,0x3a5b40,0x4a6d4b,0x5d7e52],water:[0xffffff,0x5c6866,8],cloud:[0xfaf0df,0],
    pine:[0x2d533a,0x244530,0x274a33,0x1f3d2a],trunk:0x5b412e,rock:0x6d7579,roof:0x2a2f36,window:0xf6e6be,
    cam:{grid:26,base:39,wide:58,tilt:[34,41,54],chase:{dist:21,tilt:26}}}};
// the camera settings each theme starts from (CAM in js/core.js); a theme's `cam` is laid over them
const CAM_BASE=JSON.parse(JSON.stringify(CAM));
function themeCam(){for(const k in CAM_BASE){const v=CAM_BASE[k],o=TH.cam&&TH.cam[k];
  CAM[k]=v&&typeof v==='object'&&!Array.isArray(v)?Object.assign({},v,o||{}):o!==undefined?o:Array.isArray(v)?v.slice():v}}
// ---------- a look is three choices: scenery, time of day and weather ----------
const TIMES={day:{name:'Day'},night:{name:'Night'}};
const WEATHERS={clear:{name:'Clear'},rain:{name:'Rain',surface:'wet'},snow:{name:'Snow'}};
// Each scenery names its hand-made rows in THEMES. A night, rain or snow row it does not have is worked out from its
// day row (nightLook, rainLook, snowLook). indoor: no time of day and no weather. weather: the kinds that happen
// there, all of them when not given.
const SCENERY={
  valley:{name:'Valley',day:'day',night:'night',snow:'winter'},
  forest:{name:'Forest',day:'forest'},
  mountain:{name:'Mountain',day:'mountain'},
  desert:{name:'Desert',day:'desert',weather:['clear','rain']}, // it never snows in the desert
  playroom:{name:'Playroom',day:'playroom',indoor:true},
  wood:{name:'Wooden Playset',day:'wood',indoor:true}};
const SCENERYORDER=Object.keys(SCENERY);
const timesOf=s=>SCENERY[s].indoor?['day']:Object.keys(TIMES);
const weathersOf=s=>SCENERY[s].indoor?['clear']:SCENERY[s].weather||Object.keys(WEATHERS);
// A look's id is 'scenery/time/weather'. The five looks from before the split keep their short names.
const LOOKNAMES={day:'valley/day/clear',night:'valley/night/clear',winter:'valley/day/snow',playroom:'playroom/day/clear',wood:'wood/day/clear'};
function parseLook(id){
  let[s,t,w]=String(LOOKNAMES[id]||id||'').split('/');
  if(!SCENERY[s])s='playroom';
  if(!timesOf(s).includes(t))t='day';
  if(!weathersOf(s).includes(w))w='clear';
  return[s,t,w];
}
const lookId=(s,t,w)=>{const k=s+'/'+t+'/'+w;for(const n in LOOKNAMES)if(LOOKNAMES[n]===k)return n;return k};
const lookKnown=id=>typeof id==='string'&&lookId(...parseLook(id))===id;
const hexMix=(a,b,k)=>{const m=s=>Math.round((a>>s&255)+((b>>s&255)-(a>>s&255))*k);return m(16)<<16|m(8)<<8|m(0)};
// overcast and wet: grey sky, flat light, darker ground
function rainLook(p){
  const wet=c=>hexMix(hexMix(c,0,.2),0x5f6f7c,.2);
  return Object.assign({},p,{rain:true,sky:[0xa3acb3,0x8d98a2,0x69757f],fog:0x9ba4ab,fogK:Math.min(p.fogK,.8),
    hemi:[0xd3dbe3,0x5c5a52,.7],sun:[0xe2e8ee,.5],rim:.18,ground:p.ground.map(wet),water:[0x8fa2ad,0xbfd0da,55],cloud:[0x7f8991,.95],
    pine:p.pine.map(c=>hexMix(c,0x20303a,.25)),rock:wet(p.rock),roof:wet(p.roof),strata:p.strata&&p.strata.map(wet)});
}
// snowed in: the winter sky and light over this scenery's ground, mostly white
function snowLook(p){
  const W=THEMES.winter;
  return Object.assign({},p,{snow:true,banks:true,floes:true,sky:W.sky,fog:W.fog,fogK:W.fogK,hemi:W.hemi,sun:W.sun,rim:W.rim,
    ground:p.ground.map((c,i)=>hexMix(c,W.ground[i],.82)),water:W.water,cloud:W.cloud,pine:p.pine.map((c,i)=>i<2?hexMix(c,0xe8eef2,.85):c),roof:W.roof});
}
// after dark: the night sky and light, everything dimmed toward blue; no stars under rain or snow clouds
function nightLook(p){
  const D=THEMES.night,dull=!!(p.rain||p.snow),dim=c=>hexMix(hexMix(c,0,p.rain?.48:p.snow?.4:.62),0x1c3350,p.snow?.2:.3);
  return Object.assign({},p,{glowWindows:true,lights:true,lamps:true,stars:!dull,
    sky:dull?[0x1b2233,0x121826,0x07090f]:D.sky,fog:dull?0x121722:D.fog,fogK:Math.min(p.fogK,D.fogK),
    hemi:[D.hemi[0],D.hemi[1],D.hemi[2]*(dull?1.15:1)],sun:[D.sun[0],D.sun[1]*(dull?.85:1)],rim:D.rim,
    ground:p.ground.map(dim),water:D.water,cloud:dull?[0x242a3c,.6]:D.cloud,pine:p.pine.map(dim),trunk:dim(p.trunk),rock:dim(p.rock),roof:dim(p.roof),window:D.window,strata:(p.strata||[0xd8b07b,0xc0925c]).map(dim)});
}
const lookCache={};
function lookTheme(s,t,w){
  const S=SCENERY[s],k=s+'/'+t+'/'+w;
  if(S.indoor)return THEMES[S.day];
  if(lookCache[k])return lookCache[k];
  let p=THEMES[S.day];
  if(w==='snow')p=S.snow?THEMES[S.snow]:snowLook(p);else if(w==='rain')p=S.rain?THEMES[S.rain]:rainLook(p);
  if(t==='night')p=w==='clear'&&S.night?THEMES[S.night]:nightLook(p);
  return lookCache[k]=p;
}
let[sceneryId,timeId,weatherId]=parseLook(store.get('lr2-theme','playroom'));
let themeId=lookId(sceneryId,timeId,weatherId),TH=lookTheme(sceneryId,timeId,weatherId);
// the road surface: the track's own (META in js/track.js) or the weather's, whichever is slicker. True when it changed.
function refreshSurface(){
  const order=Object.keys(SURFACES),a=typeof trackId!=='undefined'&&(META[trackId]||{}).surface||'dry',b=WEATHERS[weatherId].surface||'dry',was=surfId;
  setSurface(order.indexOf(a)>=order.indexOf(b)?a:b);return was!==surfId;
}

// ---------- once-built extras, shown or hidden by the theme ----------
const themeGroup=new THREE.Group();scene.add(themeGroup); // rebuilt with each track
const softTex=(draw)=>{const t=canvasTex(64,draw,false);t.wrapS=t.wrapT=THREE.ClampToEdgeWrapping;return t};
const glowTex=softTex((g,S)=>{const r=g.createRadialGradient(S/2,S/2,0,S/2,S/2,S/2);
  r.addColorStop(0,'rgba(255,255,255,1)');r.addColorStop(.45,'rgba(255,255,255,.45)');r.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=r;g.fillRect(0,0,S,S)});
// headlight beam: bright at the car, fading out ahead and toward the sides
const beamTex=softTex((g,S)=>{const img=g.createImageData(S,S);
  for(let y=0;y<S;y++)for(let x=0;x<S;x++){const v=y/(S-1),u=Math.abs(x/(S-1)-.5)*2,a=Math.pow(1-v,1.4)*Math.pow(1-u*u,1.5)*(.35+.65*Math.min(1,v*6)),k=(y*S+x)*4;
    img.data[k]=img.data[k+1]=img.data[k+2]=255;img.data[k+3]=a*255|0}
  g.putImageData(img,0,0)});
const addM=(map,color,opacity)=>new THREE.MeshBasicMaterial({map,color:srgb(color),transparent:true,opacity,blending:THREE.AdditiveBlending,depthWrite:false,fog:false});
const beamM=addM(beamTex,0xfff0c8,.5),brakeGlowM=addM(glowTex,0xff2a1c,.4),poolM=addM(glowTex,0xffbe6a,.32),bulbM=new THREE.MeshBasicMaterial({color:srgb(0xffe2a0)});
const tailGlow=new THREE.Color();
const glowWindowM=new THREE.MeshBasicMaterial({color:srgb(0xffc45a)});
// a trapezoid on the road, from just in front of the bumper to 17 units ahead
const beamG=new THREE.BufferGeometry();
beamG.setAttribute('position',new THREE.Float32BufferAttribute([-1.1,0,1.6, 1.1,0,1.6, 5.2,0,17, -1.1,0,1.6, 5.2,0,17, -5.2,0,17],3));
beamG.setAttribute('uv',new THREE.Float32BufferAttribute([0,0, 1,0, 1,1, 0,0, 1,1, 0,1],2));
const flatG=new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2);
// stars and a moon for the night sky
const stars=(()=>{const r=mulberry(57),p=[];
  for(let k=0;k<700;k++){const a=r()*Math.PI*2,h=.12+r()*.88,rr=Math.sqrt(1-h*h)*900;p.push(Math.cos(a)*rr,h*900,Math.sin(a)*rr)}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  const s=new THREE.Points(g,new THREE.PointsMaterial({color:srgb(0xdfe6ff),size:1.6,sizeAttenuation:false,fog:false,depthWrite:false}));
  s.visible=false;scene.add(s);return s})();
const moon=new THREE.Mesh(new THREE.CircleGeometry(34,20),new THREE.MeshBasicMaterial({color:srgb(0xf2f0e2),fog:false,depthWrite:false}));
moon.position.set(-380,520,-640);moon.lookAt(0,0,0);moon.visible=false;scene.add(moon);
// snowfall: one box of flakes over the whole track, so every split-screen view sees it
const SNOW=2600,snowPos=new Float32Array(SNOW*3),snowBox={x0:-200,x1:200,z0:-200,z1:200,y0:-30,y1:40};
const snowGeo=new THREE.BufferGeometry();snowGeo.setAttribute('position',new THREE.BufferAttribute(snowPos,3));
const snow=new THREE.Points(snowGeo,new THREE.PointsMaterial({color:srgb(0xffffff),size:.38,sizeAttenuation:true,transparent:true,opacity:.9,depthWrite:false}));
snow.frustumCulled=false;snow.visible=false;scene.add(snow);
function resetSnow(){const r=mulberry(777),B=snowBox;
  for(let k=0;k<SNOW;k++){snowPos[k*3]=B.x0+r()*(B.x1-B.x0);snowPos[k*3+1]=B.y0+r()*(B.y1-B.y0);snowPos[k*3+2]=B.z0+r()*(B.z1-B.z0)}
  snowGeo.attributes.position.needsUpdate=true}
// rain: short slanted streaks in the same box
const RAIN=5200,RAIN_V=[9,-62,4],rainPos=new Float32Array(RAIN*6);
const rainGeo=new THREE.BufferGeometry();rainGeo.setAttribute('position',new THREE.BufferAttribute(rainPos,3));
const rain=new THREE.LineSegments(rainGeo,new THREE.LineBasicMaterial({color:srgb(0xdbe6ee),transparent:true,opacity:.42,depthWrite:false}));
rain.frustumCulled=false;rain.visible=false;scene.add(rain);
function resetRain(){const r=mulberry(778),B=snowBox;
  for(let k=0;k<RAIN;k++){const i=k*6,x=B.x0+r()*(B.x1-B.x0),y=B.y0+r()*(B.y1-B.y0),z=B.z0+r()*(B.z1-B.z0);
    rainPos[i]=x;rainPos[i+1]=y;rainPos[i+2]=z;rainPos[i+3]=x-RAIN_V[0]*.045;rainPos[i+4]=y-RAIN_V[1]*.045;rainPos[i+5]=z-RAIN_V[2]*.045}
  rainGeo.attributes.position.needsUpdate=true}
// four headlight spots, given to the first four cars; unused ones stay on at zero so the light count never changes
const spots=[0,1,2,3].map(()=>{const s=new THREE.SpotLight(srgb(0xfff0d0),0,46,.5,.55,1);s.visible=false;scene.add(s,s.target);return s});

// ---------- per-track touches ----------
function themeDecor(T){
  for(const o of[...themeGroup.children])themeGroup.remove(o);
  if(!N)return;
  const r=mulberry(4242+(T.seed||0)*17),mx=new THREE.Matrix4(),q=new THREE.Quaternion(),sv=new THREE.Vector3(),eu=new THREE.Euler();
  let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9,y0=1e9,y1=-1e9;
  for(let i=0;i<N;i++){x0=Math.min(x0,PX[i]);x1=Math.max(x1,PX[i]);z0=Math.min(z0,PZ[i]);z1=Math.max(z1,PZ[i]);y0=Math.min(y0,PY[i]);y1=Math.max(y1,PY[i])}
  Object.assign(snowBox,{x0:x0-70,x1:x1+70,z0:z0-70,z1:z1+70,y0:Math.min(y0,FLOOR)-4,y1:y1+45});resetSnow();resetRain();
  const busy=i=>{for(let k=-12;k<=12;k++){const j=((i+k)%N+N)%N;if(CROSS[j]||BRIDGE[j])return true}return false};
  if(TH.lamps){ // street lamps on the outside of the road, each with a warm pool of light on the deck
    const postG=new THREE.CylinderGeometry(.18,.24,1,5),armG=new THREE.BoxGeometry(.16,.16,2.4),bulbG=new THREE.BoxGeometry(.9,.3,.9);
    const postM=lam(0x2a2f36);let side=1;
    for(let i=14;i<N-8;i+=58){
      if(busy(i))continue;side=-side;
      const off=HW[i]+1.3,lx=PX[i]+NX[i]*off*side,lz=PZ[i]+NZ[i]*off*side,gy=groundAt(lx,lz).y,top=PY[i]+6.2;
      if(top-gy>26)continue; // too high above the ground for a post
      const post=new THREE.Mesh(postG,postM);post.scale.y=top-gy;post.position.set(lx,(top+gy)/2,lz);post.castShadow=true;themeGroup.add(post);
      const ang=Math.atan2(-NX[i]*side,-NZ[i]*side),arm=new THREE.Mesh(armG,postM);
      arm.position.set(lx-NX[i]*side*1.1,top,lz-NZ[i]*side*1.1);arm.rotation.y=ang;themeGroup.add(arm);
      const bulb=new THREE.Mesh(bulbG,bulbM);bulb.position.set(lx-NX[i]*side*2.1,top-.2,lz-NZ[i]*side*2.1);themeGroup.add(bulb);
      const pool=new THREE.Mesh(flatG,poolM),R=Math.min(HW[i]*1.9,15);pool.scale.set(R,1,R);
      pool.position.set(PX[i]+NX[i]*side*HW[i]*.25,PY[i]+.09,PZ[i]+NZ[i]*side*HW[i]*.25);themeGroup.add(pool);
    }
  }
  if(TH.banks){ // low snow banks behind the rails
    const pts=[];
    for(let i=0;i<N;i+=3)if(RAIL[i]&&!busy(i))for(const s of[-1,1])pts.push([PX[i]+NX[i]*s*(HW[i]+1.5),PY[i],PZ[i]+NZ[i]*s*(HW[i]+1.5)]);
    const im=new THREE.InstancedMesh(rockG,lam(0xf1f5f8),pts.length);im.receiveShadow=true;
    pts.forEach(([x,y,z],k)=>{q.setFromEuler(eu.set(0,r()*Math.PI,0));sv.set(.9+r()*.6,.32+r()*.18,.9+r()*.6);mx.compose(sv.clone().set(x,y-.2,z),q,sv);im.setMatrixAt(k,mx)});
    themeGroup.add(im);
  }
  if(TH.floes){ // ice floes drifting on the tarn
    const pts=[];
    for(let k=0;k<300&&pts.length<34;k++){const x=(r()-.5)*600,z=(r()-.5)*540;
      if(hillY(x,z)>waterLevel()-.4)continue;let near=false;for(let i=0;i<N;i+=6)if((x-PX[i])**2+(z-PZ[i])**2<(HW[i]+8)**2){near=true;break}
      if(!near)pts.push([x,z])}
    const im=new THREE.InstancedMesh(new THREE.CylinderGeometry(1,1,.3,6),lam(0xeef4f8),pts.length);im.receiveShadow=true;
    pts.forEach(([x,z],k)=>{const s=2+r()*5;q.setFromEuler(eu.set(0,r()*Math.PI,0));sv.set(s,1,s*(.6+r()*.5));mx.compose(new THREE.Vector3(x,waterLevel()+.08,z),q,sv);im.setMatrixAt(k,mx)});
    themeGroup.add(im);
  }
}

// ---------- switching ----------
function applyTheme(id){
  const kind=()=>TH.wood?'wood':TH.toy?'toy':'paper',was=kind();
  [sceneryId,timeId,weatherId]=parseLook(id);themeId=lookId(sceneryId,timeId,weatherId);TH=lookTheme(sceneryId,timeId,weatherId);
  const resurfaced=refreshSurface();
  toyApply(!!TH.toy&&!TH.wood);woodApply(!!TH.wood);themeCam();renderer.toneMappingExposure=TH.exposure||.96;document.body.classList.toggle('toy',!!TH.toy);
  scene.background=srgb(TH.sky[0]);scene.fog.color=srgb(TH.fog);
  hemi.color=srgb(TH.hemi[0]);hemi.groundColor=srgb(TH.hemi[1]);hemi.intensity=TH.hemi[2];
  sun.color=srgb(TH.sun[0]);sun.intensity=TH.sun[1];rimLight.intensity=TH.rim!==undefined?TH.rim:.25;
  paintSky(...TH.sky);if(typeof curTrack!=='undefined')shapeGround(curTrack);paintGround(...TH.ground);
  waterMat.color=srgb(TH.water[0]);waterMat.specular=srgb(TH.water[1]);waterMat.shininess=TH.water[2];placeWater();
  cloudMat.color=srgb(TH.cloud[0]);cloudMat.opacity=TH.cloud[1];
  TH.windowM=TH.glowWindows?glowWindowM:lam(TH.window);
  stars.visible=moon.visible=!!TH.stars;snow.visible=!!TH.snow;rain.visible=!!TH.rain;
  for(const s of spots){s.visible=!!TH.lights;s.intensity=0}
  // tail lights glow a little even off the brakes at night, so you can see who is ahead of you
  tailGlow.copy(srgb(TH.lights?0x6a120c:0x000000));tailIdleM.emissive.copy(tailGlow);
  if(typeof curTrack!=='undefined'&&curTrack){ // curTrack is declared later, in js/game.js
    if(was!==kind()){buildTrack(curTrack);refreshLooks()}
    else if(resurfaced)buildTrack(curTrack); // the road is drawn wet or dry // the playroom and the playset have their own road, supports, cars, crates and gems
    else buildScenery(curTrack)}
}
// new meshes for the crates and gems on the road, and for the lobby car previews, after a switch to or from the playroom
function refreshLooks(){
  for(const b of crates){const v=b.mesh.root.visible;scene.remove(b.mesh.root);b.mesh=crateMesh();b.mesh.root.visible=v;b.mesh.root.position.set(b.x,b.y,b.z);b.mesh.root.rotation.y=b.h}
  for(const p of pickups){const v=p.mesh.visible;scene.remove(p.mesh);p.mesh=gemMesh();p.mesh.visible=v;p.mesh.position.set(p.x,p.y+1.6,p.z)}
  for(const k in PV.cars){PV.scene.remove(PV.cars[k].root);disposeCar(PV.cars[k]);delete PV.cars[k]}
  for(const k in PV.thumbs)delete PV.thumbs[k];
  PV.last=[-1,-1,-1,-1];
}
// one of the three choices changed: keep the other two where the new scenery allows them
function setLook(part,id){const p=[sceneryId,timeId,weatherId];p[part]=id;setTheme(p.join('/'))}
function setTheme(id){applyTheme(id);store.set('lr2-theme',themeId);
  // the playroom is meant to be seen clean, without the PS1 filter (the Look button still switches it)
  if(TH.toy&&typeof look!=='undefined'&&look!=='clean'){look='clean';store.set('lr2-look',look);resize()}}
// car lights and snowfall; called once a frame from sync (js/render.js)
function themeTick(dt){
  if(TH.wood)woodTick(dt);
  if(TH.snow){const B=snowBox,h=B.y1-B.y0,t=performance.now()*.001;
    for(let k=0;k<SNOW;k++){const i=k*3;let y=snowPos[i+1]-dt*(5+(k%7)*.6);if(y<B.y0)y+=h;snowPos[i+1]=y;snowPos[i]+=Math.sin(t*.7+k)*dt*1.2}
    snowGeo.attributes.position.needsUpdate=true}
  if(TH.rain){const B=snowBox,h=B.y1-B.y0,w=B.x1-B.x0,dx=RAIN_V[0]*dt,dy=RAIN_V[1]*dt,dz=RAIN_V[2]*dt;
    for(let k=0;k<RAIN;k++){const i=k*6;let sx=dx,sy=dy;if(rainPos[i+1]+dy<B.y0)sy+=h;if(rainPos[i]+dx>B.x1)sx-=w;
      rainPos[i]+=sx;rainPos[i+1]+=sy;rainPos[i+2]+=dz;rainPos[i+3]+=sx;rainPos[i+4]+=sy;rainPos[i+5]+=dz;if(rainPos[i+2]>B.z1){const d=B.z1-B.z0;rainPos[i+2]-=d;rainPos[i+5]-=d}}
    rainGeo.attributes.position.needsUpdate=true}
  let si=0;
  for(const c of cars){
    const m=c.mesh;if(!m||!m.root)continue;
    if(!m.night&&TH.lights){ // made once per car, the first night it is needed
      const holder=m.rig||m.root,beam=new THREE.Mesh(beamG,beamM),glow=new THREE.Mesh(flatG,brakeGlowM.clone());
      beam.position.y=.1;glow.position.set(0,.12,-(c.spec.len+1.6));holder.add(beam,glow);m.night={beam,glow};
    }
    if(m.tailIdle&&m.tailIdle.emissive)m.tailIdle.emissive.copy(tailGlow); // each car has its own copy of the tail light material
    if(!m.night)continue;
    const lit=!!TH.lights&&c.alive&&!c.crashed&&!c.falling&&m.root.visible,ground=lit&&c.y-c.gy<.6;
    m.night.beam.visible=ground&&!m.phased;m.night.glow.visible=ground;
    if(ground){const br=m.brakes&&m.brakes[0]&&m.brakes[0].material===(m.tailBrake||tailBrakeM),g=m.night.glow;
      g.material.opacity+=((br?.85:.2)-g.material.opacity)*Math.min(1,dt*14);const s=br?3.6:1.9;g.scale.set(s*1.3,1,s)}
    if(si<4&&TH.lights){const s=spots[si++];
      if(lit){const fx=Math.sin(c.h),fz=Math.cos(c.h);s.intensity=2.4;
        s.position.set(c.x+fx*1.4,c.y+2.2,c.z+fz*1.4);s.target.position.set(c.x+fx*16,c.gy,c.z+fz*16);s.target.updateMatrixWorld()}
      else s.intensity=0}
  }
  if(TH.lights)for(;si<4;si++)spots[si].intensity=0;
}
applyTheme(themeId);
