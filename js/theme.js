// Ledge Rush · Looks: the same track in a different scenery, time of day and weather. A look sets the sky, fog,
// lights, ground and scenery colours, and adds its own touches: stars, street lamps and working car lights at night,
// snowfall, snow banks and ice floes in snow and ice, falling rain and a wet road in rain. Scenery, time and snow only
// change how things look; rain also makes the road wet, and ice freezes it (SURFACES in js/core.js). The host's look goes to guests with the
// lobby message (js/net.js). THEMES holds the hand-made rows; SCENERY below says how they combine.
const THEMES={
  day:{name:'Day',road:'gravel',strata:[0xa58d6c,0x8a7359],
    sky:[0xf6dcb4,0xcfdde2,0x7fb0d2],fog:0xf0d6ae,fogK:1.05,
    hemi:[0xfff0dc,0x8a6238,.64],sun:[0xffd9a0,1.46],rim:.3,
    ground:[0xc99a5c,0x5c9c4a,0x6cae54,0x84c062],water:[0xffffff,0xc6ecff,70],cloud:[0xfaf2e2,.72],
    pine:[0x2a5a38,0x356c42,0x224c30,0x1e4028],trunk:0xd8ae78,rock:0xcdb9b6,roof:0x2d333b,window:0xf7ecd4},
  night:{name:'Night',road:'gravel',strata:[0x3b4652,0x303a45],
    sky:[0x1d2a4a,0x111a33,0x050913],fog:0x0e1426,fogK:.78,
    hemi:[0x7d92d4,0x18202a,.78],sun:[0xa9bcff,.46],rim:.12,
    ground:[0x2a4048,0x264444,0x31504a,0x3c5a52],water:[0x5f7aa8,0x8aa2d8,30],cloud:[0x323c62,.42],
    pine:[0x1f3a2c,0x1a3226,0x1c3427,0x152a20],trunk:0x3a2a20,rock:0x4b5560,roof:0x1d2128,window:0xffc45a,
    glowWindows:true,lights:true,stars:true,lamps:true},
  winter:{name:'Winter',
    sky:[0xe4ebf0,0xc9d6e1,0x93afc8],fog:0xdce4ea,fogK:.72,
    hemi:[0xf2f4fa,0x8a8a92,.7],sun:[0xffe4c2,1.04],rim:.40,
    ground:[0x9fb0bb,0xc9d4dc,0xdbe3e9,0xeaeff3],water:[0x9ec4d6,0xd8eef8,40],cloud:[0xe2e7ec,.85],
    pine:[0xe8eef2,0xdde6ec,0x2c4a3d,0x23402f],trunk:0x4e3a2c,rock:0x7f8a92,roof:0xeef2f6,window:0xf3dfae,
    snow:true,banks:true,floes:true},
  // Three more sceneries. Each has its own shape of land (`terrain`, TERRAINS in js/scene.js), terrace colours (`strata`)
  // and scenery (`dress`: cabins, groves, trees, trees per grove, rocks and their size, leafy or cactus trees; crags:
  // clusters of rock beside the road, peaks and peakH: small mountains and how tall, skyline and skyH: the far ones,
  // snowcap: snow on the high ones, tall: some crags stand up as spires).
  forest:{name:'Forest',road:'gravel',terrain:'forest',strata:[0x8d6c44,0x735638],dress:{groves:46,trees:230,per:5,rocks:14,leafy:true,crags:8,peaks:5,peakH:30,skyline:14,skyH:100},
    sky:[0xeee2c0,0xbcd6d8,0x6aa3c4],fog:0xdcd8b4,fogK:.92,
    hemi:[0xf4f0d4,0x5a5a30,.62],sun:[0xffdda0,1.36],rim:.26,
    ground:[0x8f7d52,0x35643a,0x3f7240,0x4d8048],water:[0xffffff,0xc6ecff,70],cloud:[0xf4f4e6,.7],
    pine:[0x1f5a30,0x2b6a39,0x5a9e3e,0x1e4028],trunk:0x8a6844,rock:0xc4b4ba,roof:0x2d333b,window:0xf7ecd4},
  mountain:{name:'Mountain',road:'gravel',terrain:'mountain',strata:[0x9da2a6,0x7e858b],dress:{cabins:true,groves:10,trees:34,per:2,rocks:64,rockSize:1.9,crags:22,peaks:14,peakH:70,skyline:22,skyH:230,snowcap:true,tall:true},
    sky:[0xf0e6d6,0xb0cee6,0x4f8fd0],fog:0xe4ddd0,fogK:1.18,
    hemi:[0xf6f2ea,0x6a6258,.66],sun:[0xffe2b0,1.48],rim:.38,
    ground:[0x9a9484,0x7c9668,0x8a8f92,0xf3f6f8],water:[0xffffff,0xd6f0ff,80],cloud:[0xffffff,.8],
    pine:[0x24503a,0x2c5c40,0x1f4632,0x1e4028],trunk:0x7a5c40,rock:0xb9b4be,roof:0x3a3f46,window:0xf7ecd4},
  desert:{name:'Desert',road:'dirt',terrain:'desert',dry:true,strata:[0xc8794a,0xa85e38],dress:{cabins:false,groves:18,trees:44,per:1,rocks:40,rockSize:1.4,cactus:true,crags:18,peaks:11,peakH:44,skyline:14,skyH:110,tall:true},
    sky:[0xfadcaa,0xcadce0,0x5fa6d6],fog:0xf4d4a0,fogK:1.2,
    hemi:[0xffe8c0,0xa86a34,.7],sun:[0xffcf86,1.62],rim:.24,
    ground:[0xe6d4a6,0xdcbd82,0xd2a468,0xc98a52],water:[0xffffff,0xc6ecff,70],cloud:[0xfff4e0,.3],
    pine:[0x4f8a4a,0x5c9652,0x437c44,0x3a6e3c],trunk:0xb08a5a,rock:0xc07a4a,roof:0x8a5a3a,window:0xf7ecd4}};
// ---------- a look is three choices: scenery, time of day and weather ----------
const TIMES={day:{name:'Day'},night:{name:'Night'}};
// Ice is the snow look on a frozen road: every stretch is ice, played as in the Mashed games (SURFACES in js/core.js).
const WEATHERS={clear:{name:'Clear'},rain:{name:'Rain',surface:'wet'},snow:{name:'Snow'},ice:{name:'Ice',surface:'ice'}};
// Each scenery names its hand-made rows in THEMES. A night, rain or snow row it does not have is worked out from its
// day row (nightLook, rainLook, snowLook). weather: the kinds that happen there, all of them when not given.
const SCENERY={
  valley:{name:'Valley',day:'day',night:'night',snow:'winter'},
  forest:{name:'Forest',road:'gravel',day:'forest'},
  mountain:{name:'Mountain',road:'gravel',day:'mountain'},
  desert:{name:'Desert',road:'dirt',day:'desert',weather:['clear','rain']}}; // it never snows or freezes in the desert
const SCENERYORDER=Object.keys(SCENERY);
const timesOf=s=>Object.keys(TIMES);
const weathersOf=s=>SCENERY[s].weather||Object.keys(WEATHERS);
// A look's id is 'scenery/time/weather'. The three looks from before the split keep their short names. A saved look
// that names a scenery the game no longer has (the Playroom, the Wooden Playset) loads as the valley.
const LOOKNAMES={day:'valley/day/clear',night:'valley/night/clear',winter:'valley/day/snow'};
function parseLook(id){
  let[s,t,w]=String(LOOKNAMES[id]||id||'').split('/');
  if(!Object.prototype.hasOwnProperty.call(SCENERY,s))s='valley';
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
  if(lookCache[k])return lookCache[k];
  let p=THEMES[S.day];
  if(w==='snow'||w==='ice')p=S.snow?THEMES[S.snow]:snowLook(p);else if(w==='rain')p=S.rain?THEMES[S.rain]:rainLook(p);
  if(t==='night')p=w==='clear'&&S.night?THEMES[S.night]:nightLook(p);
  return lookCache[k]=p;
}
let[sceneryId,timeId,weatherId]=parseLook(store.get('lr2-theme','day'));
let themeId=lookId(sceneryId,timeId,weatherId),TH=lookTheme(sceneryId,timeId,weatherId);
// the road surface: the track's own (META in js/track.js, or a stretch's own in its recipe) or the weather's, whichever
// is slicker, stretch by stretch. True when it changed.
function refreshSurface(){
  const T=typeof curTrack!=='undefined'?curTrack:null,a=SURFKEYS.indexOf(trackMeta(T).surface||'dry'),b=SURFKEYS.indexOf(WEATHERS[weatherId].surface||'dry'),was=surfSig;
  let at=null;
  if(T&&T.sf&&T.sf.some(k=>k)){at=new Uint8Array(T.n);for(let i=0;i<T.n;i++)at[i]=Math.max(T.sf[i]?T.sf[i]-1:a,b)}
  setSurface(SURFKEYS[Math.max(a,b)],at);return was!==surfSig;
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
// Dots of a set size (stars, snowflakes). WebGPU has no points wider than one pixel, so each dot is a small square of
// its own, placed by the same list of positions.
function dots(g,o){
  const a=g.attributes.position,ia=new THREE.InstancedBufferAttribute(a.array,3);g.setAttribute('position',ia); // the game keeps writing to g's positions
  const m=new THREE.PointsNodeMaterial(o);m.positionNode=THREE.TSL.instancedDynamicBufferAttribute(ia);
  const s=new THREE.Sprite(m);s.count=a.count;s.frustumCulled=false;return s}
// stars and a moon for the night sky
const stars=(()=>{const r=mulberry(57),p=[];
  for(let k=0;k<700;k++){const a=r()*Math.PI*2,h=.12+r()*.88,rr=Math.sqrt(1-h*h)*900;p.push(Math.cos(a)*rr,h*900,Math.sin(a)*rr)}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  const s=dots(g,{color:srgb(0xdfe6ff),size:1.6,sizeAttenuation:false,fog:false,depthWrite:false});
  s.visible=false;scene.add(s);return s})();
const moon=new THREE.Mesh(new THREE.CircleGeometry(34,20),new THREE.MeshBasicMaterial({color:srgb(0xf2f0e2),fog:false,depthWrite:false}));
moon.position.set(-380,520,-640);moon.lookAt(0,0,0);moon.visible=false;scene.add(moon);
// snowfall: one box of flakes over the whole track, so every split-screen view sees it
const SNOW=2600,snowPos=new Float32Array(SNOW*3),snowBox={x0:-200,x1:200,z0:-200,z1:200,y0:-30,y1:40};
const snowGeo=new THREE.BufferGeometry();snowGeo.setAttribute('position',new THREE.BufferAttribute(snowPos,3));
const snow=dots(snowGeo,{color:srgb(0xffffff),size:.38,sizeAttenuation:true,transparent:true,opacity:.9,depthWrite:false});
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
// The mood of the light. What the sun reaches is warm, and what it does not reach is violet instead of grey or brown:
// the sky light and the light off the ground (`shade`) lean violet and are turned down (`fill`), the sun leans peach
// (`light`) and is turned up (`sun`). k: how far a look's own colours move toward these; fog: how far the haze does.
// lift: a colour and how much of it every surface gives off by itself, so the shade is that colour and not a darker ground.
const MOOD={
  day:{shade:[0xa89cff,0x5a34e0],light:0xffbe90,k:.8,fill:.8,sun:1.5,rim:.4,fog:.12,lift:[0x7a3cff,.04]},
  snow:{shade:[0xa9a4ff,0x7a6ae0],light:0xffd2b8,k:.45,fill:.95,sun:1.2,rim:.7,fog:.1,lift:[0x6a5cff,.035]},
  rain:{shade:[0x8a90d8,0x5a52a8],light:0xe2e2f0,k:.3,fill:1,sun:1,rim:1,fog:.08,lift:[0x5a60c0,.02]},
  night:{shade:[0x5a50ff,0x2f10c0],light:0x8f9cff,k:.4,fill:.95,sun:1.25,rim:1,fog:.1,lift:[0x3a30ff,.015]}};
function applyTheme(id){
  [sceneryId,timeId,weatherId]=parseLook(id);themeId=lookId(sceneryId,timeId,weatherId);TH=lookTheme(sceneryId,timeId,weatherId);
  refreshSurface();
  setDetail(landU,TH.snow?'snow':TH.dry?'sand':'grass'); // what the land is made of (js/detail.js)
  scene.background=srgb(TH.sky[0]);scene.fog.color=srgb(TH.fog);
  {const m=TH.lights?MOOD.night:TH.rain?MOOD.rain:TH.snow?MOOD.snow:MOOD.day;
  hemi.color=srgb(hexMix(TH.hemi[0],m.shade[0],m.k));hemi.groundColor=srgb(hexMix(TH.hemi[1],m.shade[1],m.k));hemi.intensity=TH.hemi[2]*m.fill;
  sun.color=srgb(hexMix(TH.sun[0],m.light,m.k));sun.intensity=TH.sun[1]*m.sun;rimLight.intensity=(TH.rim!==undefined?TH.rim:.25)*m.rim;
  scene.fog.color=srgb(hexMix(TH.fog,m.shade[0],m.fog));
  liftU.value.copy(srgb(m.lift?m.lift[0]:0)).multiplyScalar(m.lift?m.lift[1]:0)}
  paintSky(...TH.sky);if(typeof curTrack!=='undefined')shapeGround(curTrack);paintGround(...TH.ground);
  waterMat.color=srgb(TH.water[0]);waterMat.specular=srgb(TH.water[1]);waterMat.shininess=TH.water[2];placeWater();
  cloudMat.color=srgb(TH.cloud[0]);cloudMat.opacity=TH.cloud[1];
  shadeGroup.visible=!TH.lights&&!TH.rain;shadeMat.opacity=SHADE.dark*(TH.snow?SHADE.snow:1);swayU.value.y=SWAY.amp*(TH.rain?SWAY.rain:1); // cloud shade by day in dry weather; more wind in the rain
  TH.windowM=TH.glowWindows?glowWindowM:lam(TH.window);
  stars.visible=moon.visible=!!TH.stars;snow.visible=!!TH.snow;rain.visible=!!TH.rain;
  for(const s of spots){s.visible=!!TH.lights;s.intensity=0}
  // tail lights glow a little even off the brakes at night, so you can see who is ahead of you
  tailGlow.copy(srgb(TH.lights?0x6a120c:0x000000));tailIdleM.emissive.copy(tailGlow);
  if(typeof curTrack!=='undefined'&&curTrack){ // curTrack is declared later, in js/game.js
    buildTrack(curTrack)} // the road takes its kind and its colours from the look, and is drawn wet, icy or dry (it builds the scenery too)
}
// one of the three choices changed: keep the other two where the new scenery allows them
function setLook(part,id){const p=[sceneryId,timeId,weatherId];p[part]=id;setTheme(p.join('/'))}
function setTheme(id){applyTheme(id);store.set('lr2-theme',themeId)}
// car lights and snowfall; called once a frame from sync (js/render.js)
function themeTick(dt){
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
